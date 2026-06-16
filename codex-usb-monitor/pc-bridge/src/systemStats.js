const si = require('systeminformation');
const os = require('os');
const { execFile } = require('child_process');

function execFileQuick(cmd, args, timeoutMs = 1500) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs }, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve(String(stdout));
    });
  });
}

const CACHE_TTL_MS = {
  uptime: 10000,
  disk: 60000,
};

class SystemStats {
  constructor(config) {
    this.config = config;
    this.previous = {
      cpu_percent: null,
      ram_percent: null,
    };
    this._lockState = {
      lastValue: null,
      sessionId: null,
      desktop: this._detectLinuxDesktop(),
    };
    this._cache = {
      uptime: { value: 0, populated: false, lastFetch: 0 },
      disk: { value: null, populated: false, lastFetch: 0 },
    };
  }

  async _cached(key, fetcher) {
    const slot = this._cache[key];
    const ttl = CACHE_TTL_MS[key];
    const now = Date.now();
    if (slot.populated && now - slot.lastFetch < ttl) {
      return slot.value;
    }
    try {
      slot.value = await fetcher();
      slot.populated = true;
      slot.lastFetch = now;
    } catch {
      // keep last value
    }
    return slot.value;
  }

  async collect() {
    const [cpuResult, ramResult, uptimeResult, diskResult, networkResult, lockResult] = await Promise.allSettled([
      this._collectCpu(),
      this._collectRam(),
      this._cached('uptime', () => this._collectUptime()),
      this._cached('disk', () => this._collectDisk()),
      this._collectNetworkOnline(),
      this._collectScreenLocked(),
    ]);

    const cpuPercent = cpuResult.status === 'fulfilled' ? cpuResult.value : 0;
    const ramPercent = ramResult.status === 'fulfilled' ? ramResult.value : 0;
    const uptimeSeconds = uptimeResult.status === 'fulfilled' ? uptimeResult.value : 0;
    const diskPercent = diskResult.status === 'fulfilled' ? diskResult.value : null;
    const networkOnline = networkResult.status === 'fulfilled' ? networkResult.value : null;
    const screenLocked = lockResult.status === 'fulfilled' ? lockResult.value : null;

    return {
      cpu_percent: Math.round(this._smooth('cpu_percent', cpuPercent) * 10) / 10,
      ram_percent: Math.round(this._smooth('ram_percent', ramPercent) * 10) / 10,
      uptime_seconds: uptimeSeconds,
      disk_percent: diskPercent,
      network_online: networkOnline,
      screen_locked: screenLocked,
    };
  }

  async _collectCpu() {
    try {
      const load = await si.currentLoad();
      return load.currentLoad || 0;
    } catch {
      return 0;
    }
  }

  async _collectRam() {
    try {
      const mem = await si.mem();
      return ((mem.total - mem.available) / mem.total) * 100;
    } catch {
      return 0;
    }
  }

  async _collectUptime() {
    try {
      return Math.round(si.time().uptime || 0);
    } catch {
      return 0;
    }
  }

  async _collectDisk() {
    try {
      const disks = await si.fsSize();
      const mainDisk = disks.find((disk) => disk.mount === '/' || /^[A-Z]:\\?$/i.test(disk.mount)) || disks[0];
      if (!mainDisk || typeof mainDisk.use !== 'number') return null;
      return Math.round(mainDisk.use * 10) / 10;
    } catch {
      return null;
    }
  }

  async _collectNetworkOnline() {
    try {
      const ifaces = os.networkInterfaces();
      for (const name of Object.keys(ifaces)) {
        for (const addr of ifaces[name] || []) {
          if (addr.internal) continue;
          if (addr.family !== 'IPv4' && addr.family !== 'IPv6') continue;
          if (addr.family === 'IPv6' && /^fe80::/i.test(addr.address)) continue;
          return true;
        }
      }
      return false;
    } catch {
      return null;
    }
  }

  async _collectScreenLocked() {
    if (this.config.pc && this.config.pc.detectLock === false) {
      return null;
    }
    try {
      if (process.platform === 'linux') {
        return await this._lockedLinux();
      }
      if (process.platform === 'win32') {
        return await this._lockedWindows();
      }
      if (process.platform === 'darwin') {
        return await this._lockedMacOS();
      }
    } catch {
      // fall through
    }
    return null;
  }

  _detectLinuxDesktop() {
    const xdg = String(process.env.XDG_CURRENT_DESKTOP || '').toLowerCase();
    if (xdg.includes('gnome')) return 'gnome';
    if (xdg.includes('kde') || xdg.includes('plasma')) return 'kde';
    if (xdg.includes('cinnamon')) return 'cinnamon';
    if (xdg.includes('mate')) return 'mate';
    if (xdg.includes('xfce')) return 'xfce';
    return 'unknown';
  }

  async _resolveLinuxSessionId() {
    if (this._lockState.sessionId) return this._lockState.sessionId;
    try {
      const out = await execFileQuick('loginctl', ['show-user', os.userInfo().username, '-p', 'Display', '--value']);
      const sid = out.trim();
      if (sid) {
        this._lockState.sessionId = sid;
        return sid;
      }
    } catch {
      // try fallback
    }
    return null;
  }

  async _lockedLinux() {
    const sessionId = await this._resolveLinuxSessionId();
    if (sessionId) {
      try {
        const out = await execFileQuick('loginctl', ['show-session', sessionId, '-p', 'LockedHint', '--value']);
        const v = out.trim().toLowerCase();
        if (v === 'yes') return true;
        if (v === 'no') {
          // LockedHint may be stale on some DEs; cross-check with screensaver DBus if applicable.
          const ss = await this._lockedLinuxScreensaver();
          if (ss !== null) return ss;
          return false;
        }
      } catch {
        // fall through
      }
    }
    const ss = await this._lockedLinuxScreensaver();
    return ss;
  }

  async _lockedLinuxScreensaver() {
    const candidates = [];
    if (this._lockState.desktop === 'gnome') {
      candidates.push(['org.gnome.ScreenSaver', '/org/gnome/ScreenSaver', 'org.gnome.ScreenSaver.GetActive']);
    } else if (this._lockState.desktop === 'kde') {
      candidates.push(['org.freedesktop.ScreenSaver', '/ScreenSaver', 'org.freedesktop.ScreenSaver.GetActive']);
    }
    candidates.push(
      ['org.gnome.ScreenSaver', '/org/gnome/ScreenSaver', 'org.gnome.ScreenSaver.GetActive'],
      ['org.freedesktop.ScreenSaver', '/ScreenSaver', 'org.freedesktop.ScreenSaver.GetActive'],
      ['org.freedesktop.ScreenSaver', '/org/freedesktop/ScreenSaver', 'org.freedesktop.ScreenSaver.GetActive']
    );
    for (const [dest, path, method] of candidates) {
      try {
        const out = await execFileQuick('gdbus', [
          'call', '--session', '--dest', dest, '--object-path', path, '--method', method,
        ]);
        const trimmed = out.trim();
        if (trimmed.includes('true')) return true;
        if (trimmed.includes('false')) return false;
      } catch {
        // try next candidate
      }
    }
    return null;
  }

  async _lockedWindows() {
    try {
      const out = await execFileQuick('tasklist', ['/FI', 'IMAGENAME eq LogonUI.exe', '/FO', 'CSV', '/NH']);
      return out.toLowerCase().includes('logonui.exe');
    } catch {
      return null;
    }
  }

  async _lockedMacOS() {
    try {
      const out = await execFileQuick('ioreg', ['-n', 'Root', '-d1']);
      const match = out.match(/"CGSSessionScreenIsLocked"\s*=\s*(Yes|No|true|false|1|0)/i);
      if (match) {
        return /^(yes|true|1)$/i.test(match[1]);
      }
    } catch {
      // try Quartz fallback
    }

    try {
      const out = await execFileQuick('python3', [
        '-c',
        'import sys\nimport Quartz\nd = Quartz.CGSessionCopyCurrentDictionary()\nprint(int(bool(d.get("CGSSessionScreenIsLocked", 0))) if d else 0)',
      ]);
      return out.trim() === '1';
    } catch {
      return null;
    }
  }

  _smooth(key, value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return this.previous[key] ?? 0;
    }

    const alpha = Number.isFinite(this.config.timing.smoothingAlpha)
      ? Math.min(1, Math.max(0, this.config.timing.smoothingAlpha))
      : 0.3;
    const previous = this.previous[key];
    const smoothed = previous === null
      ? numeric
      : (alpha * numeric) + ((1 - alpha) * previous);

    this.previous[key] = smoothed;
    return smoothed;
  }
}

module.exports = SystemStats;
