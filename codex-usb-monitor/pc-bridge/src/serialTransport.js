const chalk = require('chalk');

class SerialTransport {
  constructor(config) {
    this.config = config;
    this.port = null;
    this.boundLog = null;
    this.rxBuffer = '';
    this._closing = false;

    this.onDisconnect = null;
    this.onReconnect = null;
    this.onData = null;
  }

  setEventHandlers({ onDisconnect, onReconnect, onData }) {
    this.onDisconnect = onDisconnect || null;
    this.onReconnect = onReconnect || null;
    this.onData = onData || null;
  }

  setLogger(logFn) {
    this.boundLog = logFn;
  }

  log(level, msg) {
    if (this.boundLog) {
      this.boundLog(level, msg);
    }
  }

  async listPorts() {
    const { SerialPort } = require('serialport');
    const ports = await SerialPort.list();
    return ports;
  }

  async connect(portPath) {
    const { SerialPort } = require('serialport');

    if (this.port) {
      await this.close();
    }

    const targetPort = portPath || this.config.serial.port;
    if (!targetPort) {
      throw new Error('No serial port selected');
    }

    this.log('info', `Attempting to connect to serial port: ${targetPort} at ${this.config.serial.baudRate} baud`);

    return new Promise((resolve, reject) => {
      const serialPort = new SerialPort({
        path: targetPort,
        baudRate: this.config.serial.baudRate,
        autoOpen: false,
      });

      serialPort.open((err) => {
        if (err) {
          reject(new Error(`Failed to open serial port ${targetPort}: ${err.message}`));
          return;
        }
        this.port = serialPort;
        this._currentPath = targetPort;
        this.rxBuffer = '';
        this._closing = false;
        this._setupEventListeners();
        this.log('info', `Serial port connected: ${targetPort}`);
        this._isConnected = true;
        resolve();
      });
    });
  }

  _setupEventListeners() {
    if (!this.port) return;

    this.port.on('error', (err) => {
      this.log('error', `Serial port error: ${err.message}`);
      this._isConnected = false;
      if (this.onDisconnect) {
        this.onDisconnect(err);
      }
    });

    this.port.on('close', () => {
      this.log(this._closing ? 'debug' : 'warn', 'Serial port closed');
      this._isConnected = false;
      if (!this._closing && this.onDisconnect) {
        this.onDisconnect(new Error('Serial port closed'));
      }
    });

    this.port.on('data', (data) => {
      this.rxBuffer += data.toString('utf-8');
      let newlineIndex = this.rxBuffer.indexOf('\n');

      while (newlineIndex >= 0) {
        const line = this.rxBuffer.slice(0, newlineIndex).replace(/\r$/, '').trim();
        this.rxBuffer = this.rxBuffer.slice(newlineIndex + 1);

        if (line && this.onData) {
          this.onData(line);
        }

        newlineIndex = this.rxBuffer.indexOf('\n');
      }
    });
  }

  get isConnected() {
    return this.port && this._isConnected === true && this.port.isOpen;
  }

  async sendJson(json) {
    if (!this.isConnected) {
      throw new Error('Serial port not connected');
    }

    const line = (typeof json === 'string' ? json : JSON.stringify(json)) + '\n';

    return new Promise((resolve, reject) => {
      this.port.write(line, (err) => {
        if (err) {
          reject(new Error(`Serial write failed: ${err.message}`));
          return;
        }
        this.port.drain((drainErr) => {
          if (drainErr) {
            reject(new Error(`Serial drain failed: ${drainErr.message}`));
            return;
          }
          resolve();
        });
      });
    });
  }

  async close() {
    if (this.port) {
      this._closing = true;
      return new Promise((resolve) => {
        const portRef = this.port;
        const timeout = setTimeout(() => {
          this.port = null;
          this._isConnected = false;
          this._closing = false;
          resolve();
        }, 2000);

        portRef.close((err) => {
          clearTimeout(timeout);
          if (err) {
            this.log('warn', `Serial close warning: ${err.message}`);
          }
          this.port = null;
          this._isConnected = false;
          this._closing = false;
          resolve();
        });
      });
    }
  }
}

module.exports = SerialTransport;
