const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

function clampPct(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(100, Math.max(0, Math.round(numeric)));
}

function firstSome(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function shortModelName(displayName) {
  if (!displayName) return '?';
  const raw = String(displayName).trim();
  return raw.replace(/^Claude\s+/i, '');
}

function formatResetTime(epochSeconds, includeDate) {
  if (!epochSeconds) return includeDate ? 'rolling 7d' : 'rolling 5h';

  const date = new Date(Number(epochSeconds) * 1000);
  if (Number.isNaN(date.getTime())) {
    return includeDate ? 'rolling 7d' : 'rolling 5h';
  }

  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');

  if (!includeDate) return `${hh}:${mm}`;

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month} - ${hh}:${mm}`;
}

function formatResetValue(value, includeDate, fallback) {
  if (!value) return fallback;

  const date = typeof value === 'number'
    ? new Date(value * 1000)
    : new Date(String(value));
  if (Number.isNaN(date.getTime())) return fallback;

  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (!includeDate) return `${hh}:${mm}`;

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month} - ${hh}:${mm}`;
}

function quotaWindow(raw, ...keys) {
  for (const key of keys) {
    const value = raw && raw[key];
    if (value && typeof value === 'object') return value;
  }
  return {};
}

function quotaPercent(window) {
  return clampPct(firstSome(window.utilization, window.used_percentage, window.percentage), 0);
}

function normalizeClaudeOAuthQuota(raw = {}, overlay = {}) {
  const fiveHour = quotaWindow(raw, 'five_hour', 'session', 'primary', 'fiveHour');
  const sevenDay = quotaWindow(raw, 'seven_day', 'weekly_total', 'weekly', 'secondary', 'sevenDay');

  const five = quotaPercent(fiveHour);
  const week = quotaPercent(sevenDay);
  const limited = five >= 100 || week >= 100;

  return {
    primary_used_percent: five,
    primary_remaining_percent: 100 - five,
    primary_reset_time: formatResetValue(
      firstSome(fiveHour.resets_at, fiveHour.resetTime, fiveHour.reset_at),
      false,
      'rolling 5h'
    ),
    secondary_used_percent: week,
    secondary_remaining_percent: 100 - week,
    secondary_reset_time: formatResetValue(
      firstSome(sevenDay.resets_at, sevenDay.resetTime, sevenDay.reset_at),
      true,
      'rolling 7d'
    ),
    ctx_used_percent: clampPct(overlay.ctx_used_percent, 0),
    cache_hit_percent: clampPct(overlay.cache_hit_percent, 0),
    current_model: overlay.current_model || '?',
    plan: overlay.plan || 'pro',
    rate_limit_reached_type: limited ? 'LIMITED' : 'OK',
    availability: 'online (oauth quota)',
    last_update_time: new Date().toISOString(),
  };
}

function extractOAuthAccessToken(credentialsText) {
  const credentials = JSON.parse(String(credentialsText || '').trim());
  return firstSome(
    credentials.claudeAiOauth && credentials.claudeAiOauth.accessToken,
    credentials.claudeAiOauth && credentials.claudeAiOauth.access_token,
    credentials.accessToken,
    credentials.access_token,
    credentials.oauth && credentials.oauth.accessToken
  );
}

function normalizeClaudeState(raw = {}, ageMs = 0, staleThresholdMs = 60000) {
  const rateLimits = raw.rate_limits || {};
  const fiveHour = rateLimits.five_hour || {};
  const sevenDay = rateLimits.seven_day || {};
  const ctxWindow = raw.context_window || {};
  const currentUsage = ctxWindow.current_usage || {};

  const five = clampPct(fiveHour.used_percentage, 0);
  const week = clampPct(sevenDay.used_percentage, 0);
  const ctx = clampPct(ctxWindow.used_percentage, 0);

  const cacheRead = Number(currentUsage.cache_read_input_tokens) || 0;
  const cacheCreate = Number(currentUsage.cache_creation_input_tokens) || 0;
  const input = Number(currentUsage.input_tokens) || 0;
  const denom = cacheRead + cacheCreate + input;
  const cacheHit = denom > 0 ? Math.round((100 * cacheRead) / denom) : 0;

  const closed = ageMs > staleThresholdMs;
  const limited = five >= 100 || week >= 100;

  return {
    primary_used_percent: five,
    primary_remaining_percent: 100 - five,
    primary_reset_time: formatResetTime(fiveHour.resets_at, false),
    secondary_used_percent: week,
    secondary_remaining_percent: 100 - week,
    secondary_reset_time: formatResetTime(sevenDay.resets_at, true),
    ctx_used_percent: ctx,
    cache_hit_percent: clampPct(cacheHit, 0),
    current_model: shortModelName(raw.model && raw.model.display_name),
    plan: 'pro',
    rate_limit_reached_type: limited ? 'LIMITED' : 'OK',
    availability: closed ? 'stale (CC closed)' : 'online',
    last_update_time: new Date(Date.now() - ageMs).toISOString(),
  };
}

class ClaudeProvider {
  constructor(config) {
    this.config = config;
    this.lastGoodState = null;
    this.lastError = null;
    this.lastQuotaState = null;
    this.lastQuotaError = null;
    this.lastQuotaFetchMs = 0;
    this.quotaInFlight = null;
  }

  async getState() {
    if (this.config.mock.enabled) {
      return this._mockState();
    }

    if (!this.config.claude.enabled) {
      return this._offlineState('claude disabled');
    }

    const source = String(this.config.claude.dataSource || 'statusline').toLowerCase();
    if (source === 'oauth') {
      return this._getCachedOAuthQuotaState();
    }
    if (source === 'auto') {
      const statusLine = await this._readStatusLineState({ allowStale: false });
      if (statusLine && !String(statusLine.availability || '').startsWith('stale')) {
        return statusLine;
      }
      return this._getCachedOAuthQuotaState();
    }

    const statusLine = await this._readStatusLineState({ allowStale: true });
    if (statusLine) return statusLine;

    if (this.config.claude.fallbackToMock) {
      return this._mockState();
    }

    const reason = this.lastError && this.lastError.code === 'ENOENT'
      ? 'Claude Code not running'
      : this.lastError && this.lastError.message;
    return this._offlineState(reason);
  }

  async _readStatusLineState(options = {}) {
    const file = this.config.claude.usageFile;
    try {
      const stat = await fs.promises.stat(file);
      const ageMs = Date.now() - stat.mtimeMs;
      const raw = JSON.parse(await fs.promises.readFile(file, 'utf-8'));
      const state = normalizeClaudeState(raw, ageMs, this.config.claude.staleThresholdMs);
      this.lastGoodState = state;
      this.lastError = null;
      return state;
    } catch (err) {
      this.lastError = err;
      if (options.allowStale && this.lastGoodState) {
        return {
          ...this.lastGoodState,
          availability: 'stale: file unavailable',
        };
      }
      return null;
    }
  }

  async _getCachedOAuthQuotaState() {
    const now = Date.now();
    const pollMs = Math.max(1, Number(this.config.claude.oauthPollSeconds) || 60) * 1000;
    const cacheFresh = this.lastQuotaState && now - this.lastQuotaFetchMs < pollMs;

    if (!cacheFresh && !this.quotaInFlight) {
      this.quotaInFlight = this._fetchOAuthQuotaState()
        .then((state) => {
          this.lastQuotaState = state;
          this.lastQuotaFetchMs = Date.now();
          this.lastQuotaError = null;
          return state;
        })
        .catch((err) => {
          this.lastQuotaError = err;
          return null;
        })
        .finally(() => {
          this.quotaInFlight = null;
        });
    }

    if (this.lastQuotaState) {
      return {
        ...this.lastQuotaState,
        availability: this.lastQuotaError ? 'stale: oauth quota' : this.lastQuotaState.availability,
        rate_limit_reached_type: this.lastQuotaError ? 'ERROR' : this.lastQuotaState.rate_limit_reached_type,
      };
    }

    const fresh = await this.quotaInFlight;
    if (fresh) return fresh;

    if (this.config.claude.fallbackToMock) {
      return this._mockState();
    }
    return this._offlineState(this.lastQuotaError ? this.lastQuotaError.message : 'Claude OAuth quota unavailable');
  }

  async _fetchOAuthQuotaState() {
    const overlay = await this._readStatusLineState({ allowStale: true }).catch(() => null);
    const accessToken = this.config.claude.oauthAccessToken || await this._readOAuthTokenFromKeychain();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.claude.oauthRequestTimeoutMs);

    try {
      const res = await fetch(this.config.claude.oauthUsageUrl, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
          'anthropic-beta': this.config.claude.oauthBetaHeader,
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Claude OAuth usage request failed: HTTP ${res.status} ${body}`);
      }

      const payload = await res.json();
      if (payload && payload.error) {
        const message = payload.error.message || JSON.stringify(payload.error);
        throw new Error(`Claude OAuth usage error: ${message}`);
      }
      return normalizeClaudeOAuthQuota(payload, overlay || {});
    } finally {
      clearTimeout(timer);
    }
  }

  async _readOAuthTokenFromKeychain() {
    if (process.platform !== 'darwin') {
      throw new Error('Claude OAuth quota requires macOS Keychain credentials from Claude Code.');
    }

    const names = this.config.claude.oauthCredentialNames || [];
    const errors = [];
    for (const name of names) {
      try {
        const { stdout } = await execFileAsync(
          'security',
          ['find-generic-password', '-s', name, '-w'],
          { timeout: 3000, maxBuffer: 1024 * 1024 }
        );
        const token = extractOAuthAccessToken(stdout);
        if (token) return token;
      } catch (err) {
        errors.push(`${name}: ${err.message}`);
      }
    }

    throw new Error(`Claude OAuth token not found in macOS Keychain. Checked: ${names.join(', ')}. ${errors[0] || ''}`.trim());
  }

  _offlineState(message) {
    return {
      primary_used_percent: 0,
      primary_remaining_percent: 100,
      primary_reset_time: '--',
      secondary_used_percent: 0,
      secondary_remaining_percent: 100,
      secondary_reset_time: '--',
      ctx_used_percent: 0,
      cache_hit_percent: 0,
      current_model: '?',
      plan: 'pro',
      rate_limit_reached_type: 'OK',
      availability: message ? `offline: ${message}` : 'offline',
      last_update_time: new Date().toISOString(),
    };
  }

  _mockState() {
    const drift = Math.floor((Date.now() / 30000) % 30);
    const fiveResetEpoch = Math.floor(Date.now() / 1000) + 4 * 3600;
    const sevenResetEpoch = Math.floor(Date.now() / 1000) + 5 * 86400;
    return {
      primary_used_percent: 18 + drift,
      primary_remaining_percent: 100 - (18 + drift),
      primary_reset_time: formatResetTime(fiveResetEpoch, false),
      secondary_used_percent: 42,
      secondary_remaining_percent: 58,
      secondary_reset_time: formatResetTime(sevenResetEpoch, true),
      ctx_used_percent: 35 + (drift >> 1),
      cache_hit_percent: 74,
      current_model: 'Sonnet 4.6',
      plan: 'pro',
      rate_limit_reached_type: 'OK',
      availability: 'mock',
      last_update_time: new Date().toISOString(),
    };
  }
}

module.exports = ClaudeProvider;
module.exports.normalizeClaudeState = normalizeClaudeState;
module.exports.normalizeClaudeOAuthQuota = normalizeClaudeOAuthQuota;
module.exports.shortModelName = shortModelName;
