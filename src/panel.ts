export function getHudHtml(): string {
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Curtroller</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #0d0d0d;
      color: #e0e0e0;
      font-family: 'Courier New', Courier, monospace;
      padding: 20px;
      user-select: none;
    }
    h1 {
      color: #00e5ff;
      font-size: 28px;
      letter-spacing: 4px;
      text-align: center;
      margin-bottom: 6px;
    }
    #status {
      text-align: center;
      font-size: 13px;
      margin-bottom: 20px;
      padding: 6px 12px;
      border-radius: 4px;
    }
    .waiting  { color: #ffa726; }
    .connected { color: #66bb6a; }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th {
      text-align: left;
      color: #00e5ff;
      border-bottom: 1px solid #333;
      padding: 6px 8px;
      font-weight: normal;
      letter-spacing: 1px;
    }
    td {
      padding: 5px 8px;
      border-bottom: 1px solid #1a1a1a;
      transition: background 0.15s;
    }
    tr.active td {
      background: #1a3a4a;
    }
    .sym { width: 50px; text-align: center; font-size: 15px; }
    .name { width: 80px; color: #999; }
    .cmd { color: #b0bec5; font-size: 12px; }

    .hint {
      margin-top: 20px;
      text-align: center;
      font-size: 12px;
      color: #555;
    }
  </style>
</head>
<body>
  <h1>CURTROLLER</h1>
  <div id="status" class="waiting">Press any button on your controller to connect</div>

  <table>
    <thead>
      <tr><th></th><th>Button</th><th>Action</th></tr>
    </thead>
    <tbody>
      <tr data-btn="0"><td class="sym">\u2715</td><td class="name">X</td><td class="cmd">Accept Suggestion</td></tr>
      <tr data-btn="1"><td class="sym">\u25CB</td><td class="name">O</td><td class="cmd">Hide Suggestion</td></tr>
      <tr data-btn="2"><td class="sym">\u25A1</td><td class="name">Square</td><td class="cmd">Trigger IntelliSense</td></tr>
      <tr data-btn="3"><td class="sym">\u25B3</td><td class="name">Triangle</td><td class="cmd">New AI Chat</td></tr>
      <tr data-btn="4"><td class="sym">L1</td><td class="name">L1</td><td class="cmd">Prev Suggestion</td></tr>
      <tr data-btn="5"><td class="sym">R1</td><td class="name">R1</td><td class="cmd">Next Suggestion</td></tr>
      <tr data-btn="6"><td class="sym">L2</td><td class="name">L2</td><td class="cmd">Reject Pending / Diff / Suggestion</td></tr>
      <tr data-btn="7"><td class="sym">R2</td><td class="name">R2</td><td class="cmd">Accept Pending / Diff / Suggestion</td></tr>
      <tr data-btn="8"><td class="sym">SEL</td><td class="name">Select</td><td class="cmd">Start Voice Dictation</td></tr>
      <tr data-btn="9"><td class="sym">STA</td><td class="name">Start</td><td class="cmd">Submit Prompt / Stop Voice</td></tr>
      <tr data-btn="10"><td class="sym">L3</td><td class="name">L3</td><td class="cmd">Hold: Wispr Flow (fn)</td></tr>
      <tr data-btn="11"><td class="sym">R3</td><td class="name">R3</td><td class="cmd">Toggle Terminal</td></tr>
      <tr data-btn="12"><td class="sym">\u25B2</td><td class="name">D-Up</td><td class="cmd">Up Arrow (universal)</td></tr>
      <tr data-btn="13"><td class="sym">\u25BC</td><td class="name">D-Down</td><td class="cmd">Down Arrow (universal)</td></tr>
      <tr data-btn="14"><td class="sym">\u25C4</td><td class="name">D-Left</td><td class="cmd">Focus Editor</td></tr>
      <tr data-btn="15"><td class="sym">\u25BA</td><td class="name">D-Right</td><td class="cmd">Focus Composer / Chat</td></tr>
      <tr data-btn="16"><td class="sym">PS</td><td class="name">PS/Opt</td><td class="cmd">Undo</td></tr>
      <tr data-btn="17"><td class="sym">&#x25A3;</td><td class="name">Touch</td><td class="cmd">Cancel AI Generation</td></tr>
    </tbody>
  </table>

  <div class="hint">Hold SELECT \u2192 dictate &nbsp;|&nbsp; START \u2192 submit</div>

  <script>
    const vscode = acquireVsCodeApi();
    const statusEl = document.getElementById('status');
    const rows = document.querySelectorAll('tr[data-btn]');
    const rowMap = {};
    rows.forEach(r => { rowMap[r.getAttribute('data-btn')] = r; });

    let prevPressed = [];
    let connected = false;
    let activeTimers = {};

    window.addEventListener('gamepadconnected', (e) => {
      connected = true;
      statusEl.textContent = 'Connected: ' + e.gamepad.id;
      statusEl.className = 'connected';
    });

    window.addEventListener('gamepaddisconnected', () => {
      connected = false;
      prevPressed = [];
      statusEl.textContent = 'Controller disconnected. Press any button to reconnect.';
      statusEl.className = 'waiting';
    });

    function poll() {
      const gamepads = navigator.getGamepads();
      if (!gamepads) return;

      const gp = gamepads[0];
      if (!gp) return;

      for (let i = 0; i < gp.buttons.length; i++) {
        const pressed = gp.buttons[i].pressed;
        const wasPressed = !!prevPressed[i];

        if (pressed && !wasPressed) {
          vscode.postMessage({ type: 'buttonPress', index: i });
          highlightRow(i, true);
        } else if (!pressed && wasPressed) {
          vscode.postMessage({ type: 'buttonRelease', index: i });
          highlightRow(i, false);
        }
        prevPressed[i] = pressed;
      }
    }

    function highlightRow(index, pressed) {
      const row = rowMap[String(index)];
      if (!row) return;

      if (pressed) {
        if (activeTimers[index]) clearTimeout(activeTimers[index]);
        activeTimers[index] = null;
        row.classList.add('active');
      } else {
        // Brief fade on release for tap buttons; immediate clear for hold buttons
        activeTimers[index] = setTimeout(() => row.classList.remove('active'), 150);
      }
    }

    setInterval(poll, 32);
  </script>
</body>
</html>`;
}
