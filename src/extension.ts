import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';
import { getHudHtml } from './panel';

const execAsync = promisify(exec);

type ButtonAction = {
  label: string;
  commands: string[];
  runMode?: 'firstSuccess' | 'sequence';
};

const BUTTON_ACTIONS: Record<number, ButtonAction> = {
  0:  { label: '\u2715 X',       commands: ['editor.action.inlineSuggest.commit'] },
  1:  { label: '\u25CB O',       commands: ['editor.action.inlineSuggest.hide'] },
  2:  { label: '\u25A1 Square',  commands: ['editor.action.triggerSuggest'] },
  3:  { label: '\u25B3 Triangle', commands: ['aichat.newchataction', 'workbench.action.chat.open'] },
  4:  { label: 'L1',             commands: ['editor.action.inlineSuggest.showPrevious'] },
  5:  { label: 'R1',             commands: ['editor.action.inlineSuggest.showNext'] },
  6: {
    label: 'L2',
    runMode: 'sequence',
    commands: [
      'workbench.action.focusFirstEditorGroup',
      'editor.action.inlineDiffs.rejectAll',
      'editor.action.inlineDiffs.rejectAllAcrossAllEditors',
      'composer.rejectPendingFromNotification',
      'chatEditing.discardAllFiles',
      'editor.action.inlineSuggest.hide',
    ],
  },
  7: {
    label: 'R2',
    runMode: 'sequence',
    commands: [
      'workbench.action.focusFirstEditorGroup',
      'editor.action.inlineDiffs.acceptAll',
      'composer.acceptPendingFromNotification',
      'composer.acceptComposerStep',
      'chatEditing.acceptAllFiles',
      'editor.action.inlineSuggest.commit',
    ],
  },
  8:  { label: 'Select', commands: [] },  // Cursor voice dictation toggle
  9:  { label: 'Start',  commands: [] },  // voice stop + submit
  10: { label: 'L3',     commands: [] },  // Wispr Flow fn hold-to-talk
  11: { label: 'R3',     commands: ['workbench.action.terminal.toggleTerminal'] },
  12: { label: 'D-Up',   commands: [] },  // OS-level up arrow
  13: { label: 'D-Down', commands: [] },  // OS-level down arrow
  14: { label: 'D-Left',  commands: ['workbench.action.focusFirstEditorGroup'] },
  15: { label: 'D-Right', commands: ['composer.focusComposer', 'workbench.action.chat.open'] },
  16: { label: 'PS/Opt',  commands: ['undo'] },
  17: {
    label: 'Touch',
    runMode: 'sequence',
    commands: [
      'composer.cancelChat',
      'composer.cancelComposerStep',
      'workbench.action.chat.stopListening',
      'cursorai.action.cancelGenerateInTerminal',
    ],
  },
};

let hudPanel: vscode.WebviewPanel | undefined;
let voiceActive = false;

// Wispr Flow push-to-talk via cliclick (brew install cliclick).
// AppleScript key down/up only supports named modifier constants (command/control/option/shift) —
// fn is excluded. cliclick sends true CGKeyboardEvents at the HID level.
async function fnKeyDown(log: vscode.OutputChannel): Promise<void> {
  try {
    await execAsync(`cliclick kd:fn`);
    log.appendLine(`[wispr] fn down`);
  } catch (err) {
    const msg = String(err);
    if (msg.includes('not found') || msg.includes('command not found')) {
      log.appendLine(`[wispr] cliclick not installed — run: brew install cliclick`);
    } else {
      log.appendLine(`[wispr] fn down error: ${msg}`);
    }
  }
}

async function fnKeyUp(log: vscode.OutputChannel): Promise<void> {
  try {
    await execAsync(`cliclick ku:fn`);
    log.appendLine(`[wispr] fn up`);
  } catch (err) {
    log.appendLine(`[wispr] fn up error: ${String(err)}`);
  }
}

// macOS key codes: 126 = up arrow, 125 = down arrow
async function pressArrow(direction: 'up' | 'down', log: vscode.OutputChannel): Promise<void> {
  const keyCode = direction === 'up' ? 126 : 125;
  try {
    await execAsync(`osascript -e 'tell application "System Events" to key code ${keyCode}'`);
  } catch (err) {
    log.appendLine(`[arrow] ${direction} error: ${err}`);
  }
}

async function voiceToggle(log: vscode.OutputChannel): Promise<void> {
  voiceActive = !voiceActive;
  try {
    await vscode.commands.executeCommand('composer.toggleVoiceDictation');
    log.appendLine(`[voice] ${voiceActive ? 'started' : 'stopped'}`);
  } catch (err) {
    log.appendLine(`[voice] toggle error: ${err}`);
    voiceActive = !voiceActive;
  }
}

async function voiceSubmit(log: vscode.OutputChannel): Promise<void> {
  if (voiceActive) {
    // Cursor built-in voice was active — stop mic, wait for transcription,
    // then explicitly focus the Composer before submitting.
    try {
      await vscode.commands.executeCommand('composer.toggleVoiceDictation');
      log.appendLine(`[voice submit] mic stopped`);
    } catch (err) {
      log.appendLine(`[voice submit] stop error: ${err}`);
    }
    voiceActive = false;
    // No event/callback for transcription completion — brief wait is the only option.
    await new Promise<void>(resolve => setTimeout(resolve, 700));
    // Focus the Composer so Enter lands there, not the last focused element.
    try { await vscode.commands.executeCommand('composer.focusComposer'); } catch { /* best-effort */ }
  }
  // When voiceActive was false (Wispr Flow path, or typed text), do NOT move focus.
  // Enter goes to whatever the user was in — terminal, Composer, chat input, etc.

  try {
    await execAsync(`osascript -e 'tell application "System Events" to keystroke return'`);
    log.appendLine(`[voice submit] Enter sent`);
  } catch (err) {
    log.appendLine(`[voice submit] AppleScript error: ${err}`);
    try { await vscode.commands.executeCommand('composer.sendToAgent'); } catch { /* best-effort */ }
  }
}

function createOrRevealPanel(context: vscode.ExtensionContext, log: vscode.OutputChannel): vscode.WebviewPanel {
  if (hudPanel) {
    hudPanel.reveal(vscode.ViewColumn.Two);
    return hudPanel;
  }

  hudPanel = vscode.window.createWebviewPanel(
    'curtrollerHud',
    'Curtroller',
    vscode.ViewColumn.Two,
    { enableScripts: true, retainContextWhenHidden: true }
  );

  hudPanel.webview.html = getHudHtml();

  hudPanel.webview.onDidReceiveMessage(
    async (message: { type: string; index: number }) => {
      if (message.type !== 'buttonPress' && message.type !== 'buttonRelease') return;

      if (message.type === 'buttonRelease') {
        if (message.index === 10) await fnKeyUp(log);
        return;
      }

      // Statefully-handled buttons
      if (message.index === 8)  { await voiceToggle(log);         return; }
      if (message.index === 9)  { await voiceSubmit(log);         return; }
      if (message.index === 10) { await fnKeyDown(log);           return; }
      if (message.index === 12) { await pressArrow('up',   log);  return; }
      if (message.index === 13) { await pressArrow('down', log);  return; }

      const action = BUTTON_ACTIONS[message.index];
      if (!action) {
        log.appendLine(`[btn ${message.index}] unmapped`);
        return;
      }

      const runMode = action.runMode ?? 'firstSuccess';
      let ran = false;
      for (const commandId of action.commands) {
        log.appendLine(`[btn ${message.index} ${action.label}] → ${commandId}`);
        try {
          await vscode.commands.executeCommand(commandId);
          ran = true;
          log.appendLine(`  ok`);
          if (runMode === 'firstSuccess') break;
        } catch (err) {
          log.appendLine(`  error: ${err}`);
        }
      }
      if (!ran) log.appendLine(`  no command succeeded`);
    },
    undefined,
    context.subscriptions
  );

  hudPanel.onDidDispose(() => { hudPanel = undefined; }, null, context.subscriptions);
  return hudPanel;
}

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('Curtroller');

  context.subscriptions.push(
    vscode.commands.registerCommand('curtroller.start', () => {
      createOrRevealPanel(context, log);
      vscode.window.showInformationMessage('Curtroller active. Connect your controller.');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('curtroller.showHud', () => {
      createOrRevealPanel(context, log);
    })
  );

  context.subscriptions.push(log);
}

export function deactivate(): void {}
