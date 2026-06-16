const fs = require('fs');
const http = require('http');
const path = require('path');

class ClaudeIngestServer {
  constructor(config, log) {
    this.config = config;
    this.log = log || (() => {});
    this.server = null;
  }

  async start() {
    if (!this.config.claude.ingestEnabled || this.server) return;

    if (!this.config.claude.ingestToken && !this._isLoopbackHost(this.config.claude.ingestHost)) {
      throw new Error('CLAUDE_INGEST_TOKEN is required when CLAUDE_INGEST_HOST is not loopback');
    }

    this.server = http.createServer((req, res) => {
      this._handleRequest(req, res).catch((err) => {
        this.log('warn', `Claude ingest failed: ${err.message}`);
        this._send(res, 500, { error: err.message });
      });
    });

    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.config.claude.ingestPort, this.config.claude.ingestHost, () => {
        this.server.off('error', reject);
        resolve();
      });
    });

    const host = this.config.claude.ingestHost;
    const port = this.config.claude.ingestPort;
    this.log('info', `Claude ingest: listening on http://${host}:${port}/claude/status`);
  }

  async stop() {
    if (!this.server) return;
    const server = this.server;
    this.server = null;
    await new Promise((resolve) => server.close(resolve));
  }

  async _handleRequest(req, res) {
    if (req.method === 'GET' && req.url === '/health') {
      this._send(res, 200, { ok: true });
      return;
    }

    if (req.method !== 'POST' || req.url !== '/claude/status') {
      this._send(res, 404, { error: 'not found' });
      return;
    }

    if (!this._authorized(req)) {
      this._send(res, 401, { error: 'unauthorized' });
      return;
    }

    const body = await this._readBody(req, 512 * 1024);
    const raw = JSON.parse(body);
    this._validatePayload(raw);
    await this._atomicWrite(this.config.claude.usageFile, JSON.stringify(raw));

    this._send(res, 204);
  }

  _authorized(req) {
    const token = this.config.claude.ingestToken;
    if (!token) return true;

    const auth = req.headers.authorization || '';
    const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null;
    const headerToken = req.headers['x-claude-usage-token'];

    return bearer === token || headerToken === token;
  }

  _isLoopbackHost(host) {
    const value = String(host || '').toLowerCase();
    return value === '127.0.0.1' || value === 'localhost' || value === '::1';
  }

  _validatePayload(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('payload must be a JSON object');
    }
    if (!raw.model && !raw.context_window && !raw.rate_limits) {
      throw new Error('payload does not look like Claude Code statusLine JSON');
    }
  }

  _readBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
      let body = '';
      let bytes = 0;
      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        bytes += Buffer.byteLength(chunk);
        if (bytes > maxBytes) {
          reject(new Error('request body too large'));
          req.destroy();
          return;
        }
        body += chunk;
      });
      req.on('end', () => resolve(body));
      req.on('error', reject);
    });
  }

  async _atomicWrite(file, rawJson) {
    const dir = path.dirname(file);
    await fs.promises.mkdir(dir, { recursive: true });
    const tmp = path.join(dir, `.claude-usage-${process.pid}-${Date.now()}.tmp`);
    await fs.promises.writeFile(tmp, `${rawJson}\n`, 'utf8');
    await fs.promises.rename(tmp, file);
  }

  _send(res, statusCode, payload) {
    res.statusCode = statusCode;
    if (!payload) {
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(payload));
  }
}

module.exports = ClaudeIngestServer;
