const config = require('./config');
const SerialTransport = require('./serialTransport');
const SystemStats = require('./systemStats');
const WindowStats = require('./windowStats');
const CodexProvider = require('./codexProvider');
const ClaudeProvider = require('./claudeProvider');
const ClaudeIngestServer = require('./claudeIngestServer');
const StateAggregator = require('./stateAggregator');
const chalk = require('chalk');
const readline = require('readline');
const pkg = require('../package.json');

const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLogLevel = Object.prototype.hasOwnProperty.call(LOG_LEVELS, config.logging.level)
  ? LOG_LEVELS[config.logging.level]
  : LOG_LEVELS.info;

function log(level, msg) {
  if (LOG_LEVELS[level] < currentLogLevel) return;

  const ts = new Date().toISOString();
  let output;

  if (config.logging.colors) {
    const coloredPrefix = getColoredPrefix(level);
    output = `${coloredPrefix} ${chalk.gray(ts)} ${msg}`;
  } else {
    output = `[${level.toUpperCase()}] ${ts} ${msg}`;
  }

  console.log(output);
}

function getColoredPrefix(level) {
  switch (level) {
    case 'debug':
      return chalk.cyan('[DEBUG]');
    case 'info':
      return chalk.green('[INFO ]');
    case 'warn':
      return chalk.yellow('[WARN ]');
    case 'error':
      return chalk.red('[ERROR]');
    default:
      return `[${level.toUpperCase()}]`;
  }
}

class PcBridge {
  constructor() {
    this.serialTransport = new SerialTransport(config);
    this.systemStats = new SystemStats(config);
    this.windowStats = new WindowStats(config);
    this.codexProvider = new CodexProvider(config);
    this.claudeProvider = new ClaudeProvider(config);
    this.claudeIngestServer = new ClaudeIngestServer(config, (level, msg) => log(level, msg));
    this.stateAggregator = new StateAggregator(
      config,
      this.systemStats,
      this.windowStats,
      this.codexProvider,
      this.claudeProvider
    );

    // Two independent loops decouple the 1 Hz heartbeat to the ESP32 from
    // collector latency: the firmware flips to STALE after 10 s without a
    // valid `state`, and any collector (dbus screensaver chain, HTTP)
    // can occasionally stall longer than that. Holding the most recent
    // snapshot in `latestState` lets the sender keep firing at a steady
    // cadence while the collector catches up in the background.
    this.collectLoopTimer = null;
    this.sendLoopTimer = null;
    this.latestState = null;
    this.collectInFlight = false;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.shuttingDown = false;
    this.sendInFlight = false;
    this.sentCount = 0;
    this.errorCount = 0;
  }

  async start() {
    this._printBanner();

    log('info', 'Starting PC Bridge...');
    log('info', `Mock mode: ${config.mock.enabled ? 'ENABLED' : chalk.dim('disabled')}`);
    log('info', `Codex data: ${config.codex.enabled ? 'ENABLED' : chalk.dim('disabled')}`);
    log('info', `Claude data: ${config.claude.enabled ? 'ENABLED' : chalk.dim('disabled')}`);
    log('info', `Claude ingest: ${config.claude.ingestEnabled ? 'ENABLED' : chalk.dim('disabled')}`);
    log('info', `Config file: ${chalk.cyan(config.runtime.envPath)}`);
    log('info', `Target serial port: ${config.serial.port ? chalk.cyan(config.serial.port) : chalk.yellow('not set')}`);
    log('info', `Send interval: ${config.timing.sendIntervalMs}ms`);

    this.serialTransport.setLogger((level, msg) => log(level, msg));

    this.serialTransport.setEventHandlers({
      onDisconnect: (err) => this._handleDisconnect(err),
      onReconnect: () => this._handleReconnect(),
      onData: (text) => this._handleSerialData(text),
    });

    await this.claudeIngestServer.start();
    await this._connectAndStart();
  }

  async _connectAndStart() {
    try {
      await this._ensureSerialPortSelected();
      await this.serialTransport.connect();
      this.reconnectAttempts = 0;
      this._startSending();
    } catch (err) {
      log('error', `Initial connection failed: ${err.message}`);
      await this._tryListAndRetry();
    }
  }

  async _ensureSerialPortSelected() {
    if (config.serial.port) {
      return;
    }

    const ports = await this.serialTransport.listPorts();
    if (ports.length === 0) {
      throw new Error('No serial ports detected. Set SERIAL_PORT in .env after connecting the ESP32.');
    }

    log('info', 'Available serial ports:');
    ports.forEach((port, index) => {
      log('info', `  ${index + 1}. ${chalk.cyan(port.path)} - ${port.manufacturer || 'Unknown'} (${port.pnpId || 'N/A'})`);
    });

    if (config.serial.autoSelectFirstPort || !process.stdin.isTTY) {
      config.serial.port = ports[0].path;
      log('info', `Selected serial port: ${chalk.cyan(config.serial.port)}`);
      return;
    }

    const answer = await this._prompt(`Select serial port [1-${ports.length}]: `);
    const selectedIndex = Number.parseInt(answer, 10) - 1;
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= ports.length) {
      throw new Error(`Invalid serial port selection: ${answer}`);
    }

    config.serial.port = ports[selectedIndex].path;
    log('info', `Selected serial port: ${chalk.cyan(config.serial.port)}`);
  }

  _prompt(question) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    return new Promise((resolve) => {
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    });
  }

  async _tryListAndRetry() {
    try {
      const ports = await this.serialTransport.listPorts();
      if (ports.length > 0) {
        log('info', 'Available serial ports:');
        ports.forEach((p) => {
          log('info', `  ${chalk.cyan(p.path)} - ${p.manufacturer || 'Unknown'} (${p.pnpId || 'N/A'})`);
        });
      } else {
        log('warn', 'No serial ports detected on system');
      }
    } catch {
      log('warn', 'Could not list serial ports');
    }

    this._scheduleReconnect();
  }

  _startSending() {
    this._startCollectLoop();
    this._startSendLoop();
  }

  // Background collector: refreshes `latestState` as fast as the aggregator
  // allows, but never blocks the send loop. Overlap is prevented with
  // `collectInFlight` so a slow tick can't pile up concurrent collectors.
  _startCollectLoop() {
    if (this.collectLoopTimer) {
      clearTimeout(this.collectLoopTimer);
      this.collectLoopTimer = null;
    }

    const collectTick = async () => {
      if (this.shuttingDown) return;
      if (this.collectInFlight) {
        this.collectLoopTimer = setTimeout(collectTick, config.timing.sendIntervalMs);
        return;
      }

      this.collectInFlight = true;
      try {
        this.latestState = await this.stateAggregator.collectState();
      } catch (err) {
        this.errorCount++;
        log('error', `Collect failed: ${err.message}`);
      } finally {
        this.collectInFlight = false;
        if (!this.shuttingDown) {
          this.collectLoopTimer = setTimeout(collectTick, config.timing.sendIntervalMs);
        }
      }
    };

    collectTick();
  }

  // Sender: fires at a fixed cadence regardless of collector progress. Sending
  // the same snapshot twice is harmless — the firmware only cares that a
  // valid `state` arrived inside STALE_TIMEOUT_MS. Per-provider freshness is
  // already conveyed via `availability` / `last_update_time` fields.
  _startSendLoop() {
    if (this.sendLoopTimer) {
      clearTimeout(this.sendLoopTimer);
      this.sendLoopTimer = null;
    }

    const sendTick = async () => {
      if (this.shuttingDown) return;
      if (!this.serialTransport.isConnected) return;

      const state = this.latestState;
      if (state) {
        this.sendInFlight = true;
        try {
          await this.serialTransport.sendJson(state);
          this.sentCount++;
          this._printStateSummary(state);
        } catch (err) {
          this.errorCount++;
          log('error', `Send failed: ${err.message}`);
          if (!this.serialTransport.isConnected && !this.shuttingDown) {
            this._handleDisconnect(err);
            return;
          }
        } finally {
          this.sendInFlight = false;
        }
      }

      if (!this.shuttingDown && this.serialTransport.isConnected) {
        this.sendLoopTimer = setTimeout(sendTick, config.timing.sendIntervalMs);
      }
    };

    sendTick();
  }

  _scheduleReconnect() {
    if (this.shuttingDown) return;
    if (this.reconnectTimer) return;

    if (this.reconnectAttempts >= config.serial.maxReconnectAttempts) {
      log('error', `Max reconnect attempts (${config.serial.maxReconnectAttempts}) reached. Giving up.`);
      return;
    }

    this.reconnectAttempts++;
    log('info', `Scheduling reconnect attempt ${this.reconnectAttempts}/${config.serial.maxReconnectAttempts} in ${config.serial.reconnectIntervalMs}ms`);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;

      try {
        log('info', `Reconnect attempt ${this.reconnectAttempts}...`);
        await this.serialTransport.connect();
        this.reconnectAttempts = 0;
        log('info', chalk.green('Reconnected successfully'));
        // Collector loop kept running across the disconnect; only the sender
        // was stopped in `_handleDisconnect`, so resume just that.
        this._startSendLoop();
      } catch (err) {
        log('warn', `Reconnect failed: ${err.message}`);
        this._scheduleReconnect();
      }
    }, config.serial.reconnectIntervalMs);
  }

  _handleDisconnect(err) {
    log('warn', `Serial disconnected: ${err.message}`);
    if (this.sendLoopTimer) {
      clearTimeout(this.sendLoopTimer);
      this.sendLoopTimer = null;
    }
    // Keep the collector running while disconnected so the cached snapshot is
    // already fresh when the link comes back.
    this._scheduleReconnect();
  }

  _handleReconnect() {
    log('info', chalk.green('Serial reconnected'));
    this.reconnectAttempts = 0;
    this._startSendLoop();
  }

  _handleSerialData(text) {
    try {
      const msg = JSON.parse(text);
      if (msg.type === 'error') {
        log('warn', `ESP32 error: ${msg.message || text}`);
        return;
      }
      if (msg.type === 'ready') {
        log('info', `ESP32 ready: ${msg.device || 'unknown'} fw=${msg.fw || 'unknown'}`);
        return;
      }
      if (msg.type === 'ack') {
        log('debug', `ESP32 ack ${msg.ts || ''}`.trim());
        return;
      }
    } catch {
      // Fall through to debug logging for non-JSON firmware lines.
    }
    log('debug', `ESP32 -> ${text}`);
  }

  _printBanner() {
    console.log('');
    console.log(chalk.cyan('  ╔══════════════════════════════════════╗'));
    console.log(chalk.cyan('  ║      ') + chalk.bold.white('Codex USB Monitor PC Bridge') + chalk.cyan('    ║'));
    console.log(chalk.cyan('  ║      ') + chalk.gray(`v${pkg.version}`.padEnd(30, ' ')) + chalk.cyan('║'));
    console.log(chalk.cyan('  ╚══════════════════════════════════════╝'));
    console.log('');
  }

  _printStateSummary(state) {
    log('info', [
      chalk.green(`sent #${this.sentCount}`),
      chalk.gray('|'),
      `codex 5h/wk ${state.codex.primary_used_percent}%/${state.codex.secondary_used_percent}%`,
      chalk.gray('|'),
      `claude 5h/7d ${state.claude.primary_used_percent}%/${state.claude.secondary_used_percent}% ctx ${state.claude.ctx_used_percent}%`,
      chalk.gray('|'),
      `CPU ${state.pc.cpu_percent}% RAM ${state.pc.ram_percent}%`,
    ].join(' '));
  }

  _clip(value, maxLength) {
    const text = String(value || '');
    if (text.length <= maxLength) return text;
    return `${text.slice(0, maxLength - 3)}...`;
  }

  _printSummary() {
    const uptime = process.uptime();
    const uptimeStr = this._formatUptime(uptime);

    log('info', [
      chalk.dim('Summary'),
      chalk.gray('|'),
      chalk.green(`sent: ${this.sentCount}`),
      chalk.gray('|'),
      chalk.red(`errors: ${this.errorCount}`),
      chalk.gray('|'),
      chalk.gray(`uptime: ${uptimeStr}`),
      chalk.gray('|'),
      this.serialTransport.isConnected ? chalk.green('connected') : chalk.red('disconnected'),
    ].join(' '));
  }

  _formatUptime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);

    const parts = [];
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${s}s`);
    return parts.join('');
  }

  async shutdown() {
    this.shuttingDown = true;
    log('info', 'Shutting down...');

    if (this.sendLoopTimer) {
      clearTimeout(this.sendLoopTimer);
      this.sendLoopTimer = null;
    }

    if (this.collectLoopTimer) {
      clearTimeout(this.collectLoopTimer);
      this.collectLoopTimer = null;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    await this.serialTransport.close();
    await this.claudeIngestServer.stop();

    log('info', 'PC Bridge stopped.');
    process.exit(0);
  }
}

if (require.main === module) {
  const bridge = new PcBridge();

  process.on('SIGINT', () => {
    console.log('');
    bridge.shutdown();
  });

  process.on('SIGTERM', () => {
    bridge.shutdown();
  });

  process.on('uncaughtException', (err) => {
    log('error', `Uncaught exception: ${err.message}`);
    log('debug', err.stack);
  });

  process.on('unhandledRejection', (reason) => {
    log('error', `Unhandled rejection: ${reason}`);
  });

  bridge.start().catch((err) => {
    log('error', `Fatal startup error: ${err.message}`);
    process.exit(1);
  });
}

module.exports = PcBridge;
