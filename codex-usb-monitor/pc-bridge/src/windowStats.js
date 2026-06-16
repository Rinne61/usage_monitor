const { execFile } = require('child_process');

function execFileQuick(cmd, args, timeoutMs = 1000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs }, (err, stdout) => {
      if (err) reject(err);
      else resolve(String(stdout));
    });
  });
}

class WindowStats {
  constructor(config) {
    this.config = config;
  }

  async collect() {
    const activeWindow = await this._activeWindow().catch(() => '');
    return {
      active_window: activeWindow,
    };
  }

  async _activeWindow() {
    if (process.platform === 'linux') {
      return this._activeWindowLinux();
    }
    if (process.platform === 'darwin') {
      return this._activeWindowMacOS();
    }
    return '';
  }

  async _activeWindowLinux() {
    const root = await execFileQuick('xprop', ['-root', '_NET_ACTIVE_WINDOW']);
    const idMatch = root.match(/window id #\s*(0x[0-9a-f]+)/i);
    const windowId = idMatch && idMatch[1];
    if (!windowId || /^0x0+$/i.test(windowId)) {
      return '';
    }

    const props = await execFileQuick('xprop', ['-id', windowId, '_NET_WM_NAME', 'WM_NAME']);
    return this._parseXpropWindowName(props);
  }

  _parseXpropWindowName(props) {
    const utf8 = props.match(/_NET_WM_NAME(?:\([^)]*\))?\s*=\s*"([^"]*)"/);
    if (utf8 && utf8[1]) return utf8[1];

    const legacy = props.match(/WM_NAME(?:\([^)]*\))?\s*=\s*"([^"]*)"/);
    if (legacy && legacy[1]) return legacy[1];

    return '';
  }

  async _activeWindowMacOS() {
    const script = [
      'tell application "System Events"',
      'set frontApp to first application process whose frontmost is true',
      'set appName to name of frontApp',
      'try',
      'set winName to name of front window of frontApp',
      'if winName is "" then return appName',
      'return appName & " - " & winName',
      'on error',
      'return appName',
      'end try',
      'end tell',
    ];
    const args = script.flatMap((line) => ['-e', line]);
    return (await execFileQuick('osascript', args, 1500)).trim();
  }
}

module.exports = WindowStats;
