# Curtroller

Control Cursor with a PlayStation controller. Full vibe coding.

## Requirements

- **cliclick** for Wispr Flow fn key hold: `brew install cliclick`
- **VS Code Speech** extension for Cursor voice: `ext install ms-vscode.vscode-speech`

## Setup

1. Run `npm install && npm run compile` in this folder.
2. Press `F5` to launch the Extension Development Host.
3. Run **Curtroller: Start** from the Command Palette (`Cmd+Shift+P`).
4. The HUD panel opens alongside your editor — keep it visible, the Gamepad API requires the webview to be in the foreground.
5. Press any button on your controller to connect.

## Button Map

| Button | Symbol | Action |
|--------|--------|--------|
| X | ✕ | Accept inline suggestion |
| O | ○ | Hide inline suggestion |
| Square | □ | Trigger IntelliSense |
| Triangle | △ | New AI Chat |
| L1 | | Previous inline suggestion |
| R1 | | Next inline suggestion |
| L2 | | Reject inline diff / suggestion |
| R2 | | Accept inline diff / suggestion |
| Select | | Toggle Cursor voice dictation |
| Start | | Stop dictation + submit to Composer |
| L3 (hold) | | Hold fn → Wispr Flow push-to-talk |
| R3 | | Toggle terminal |
| D-pad Up | ▲ | Scroll up |
| D-pad Down | ▼ | Scroll down |

## Voice Input

### Cursor built-in voice (Select + Start)
1. Press **Select** to start Cursor voice dictation.
2. Speak your prompt.
3. Press **Start** to stop and submit to the Composer.

### Wispr Flow (L3 hold)
1. Hold **L3** — fn key is held, Wispr Flow starts recording.
2. Release **L3** — Wispr Flow stops, transcribes, and inserts text wherever your cursor is.

Requires `cliclick` (`brew install cliclick`). Wispr Flow shortcut should remain set to `fn`.

## Notes

- **Accept/Reject (R2/L2)** works for Cmd+K inline diffs. Cursor Agent "Keep All" has no exposed command as of early 2026.
- The HUD must remain visible — Chromium's Gamepad API does not return inputs from hidden/background webviews.

## Building

```bash
npm install
npm run compile
```
