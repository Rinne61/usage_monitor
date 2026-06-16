const MockCodex = require('./mockCodex');
const fs = require('fs');
const path = require('path');
const { ProxyAgent } = require('undici');

const CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann';

function clampPercent(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(100, Math.max(0, Math.round(numeric)));
}

function firstSome(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function formatResetTime(epochSeconds, includeDate) {
  if (!epochSeconds) return includeDate ? '--/-- - --:--' : '--:--';

  const date = new Date(Number(epochSeconds) * 1000);
  if (Number.isNaN(date.getTime())) {
    return includeDate ? '--/-- - --:--' : '--:--';
  }

  const time = new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  if (!includeDate) return time;

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month} - ${time}`;
}

function normalizeLimitStatus(status) {
  const value = status && typeof status === 'object' ? status.kind : status;
  if (!value || String(value).toLowerCase() === 'unknown') return 'OK';
  return String(value);
}

function isJwtExpired(token, skewSeconds = 120) {
  const parts = token && token.split('.');
  if (!parts || parts.length < 2) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    );
    if (!payload.exp) return false;
    return payload.exp <= Math.floor(Date.now() / 1000) + skewSeconds;
  } catch {
    return false;
  }
}

function normalizeBackendPayload(payload = {}) {
  const rateLimit = payload.rate_limit ?? payload.rateLimits ?? {};
  const primary = firstSome(rateLimit.primary_window, rateLimit.primary) ?? {};
  const secondary = firstSome(rateLimit.secondary_window, rateLimit.secondary) ?? {};
  const primaryUsed = clampPercent(primary.used_percent, 0);
  const secondaryUsed = clampPercent(secondary.used_percent, 0);

  return {
    primary_used_percent: primaryUsed,
    primary_remaining_percent: clampPercent(primary.remaining_percent, 100 - primaryUsed),
    primary_reset_time: formatResetTime(primary.reset_at, false),
    secondary_used_percent: secondaryUsed,
    secondary_remaining_percent: clampPercent(secondary.remaining_percent, 100 - secondaryUsed),
    secondary_reset_time: formatResetTime(secondary.reset_at, true),
    credits_balance: Number(payload.credits?.balance ?? 0) || 0,
    plan: String(payload.plan_type ?? payload.planType ?? 'unknown'),
    rate_limit_reached_type: normalizeLimitStatus(payload.rate_limit_reached_type),
    availability: 'online',
    last_update_time: new Date().toISOString(),
  };
}

function normalizeCodexState(raw = {}) {
  if (raw.codex && typeof raw.codex === 'object') {
    raw = raw.codex;
  }

  const primaryUsed = clampPercent(
    raw.primary_used_percent ?? raw.primaryUsedPercent ?? raw.primary?.used_percent ?? raw.fiveHour?.usedPercent,
    0
  );
  const secondaryUsed = clampPercent(
    raw.secondary_used_percent ?? raw.secondaryUsedPercent ?? raw.weekly?.used_percent ?? raw.weekly?.usedPercent,
    0
  );

  return {
    primary_used_percent: primaryUsed,
    primary_remaining_percent: clampPercent(
      raw.primary_remaining_percent ?? raw.primaryRemainingPercent ?? raw.primary?.remaining_percent ?? raw.fiveHour?.remainingPercent,
      100 - primaryUsed
    ),
    primary_reset_time: raw.primary_reset_time ?? raw.primaryResetTime ?? raw.primary?.reset_time ?? raw.fiveHour?.resetTime ?? '--:--',
    secondary_used_percent: secondaryUsed,
    secondary_remaining_percent: clampPercent(
      raw.secondary_remaining_percent ?? raw.secondaryRemainingPercent ?? raw.weekly?.remaining_percent ?? raw.weekly?.remainingPercent,
      100 - secondaryUsed
    ),
    secondary_reset_time: raw.secondary_reset_time ?? raw.secondaryResetTime ?? raw.weekly?.reset_time ?? raw.weekly?.resetTime ?? '--/-- - --:--',
    credits_balance: Number(raw.credits_balance ?? raw.creditsBalance ?? raw.credits?.balance ?? 0) || 0,
    plan: String(raw.plan ?? raw.subscription_plan ?? 'unknown'),
    rate_limit_reached_type: String(raw.rate_limit_reached_type ?? raw.rateLimitReachedType ?? raw.limit_status ?? 'OK'),
    availability: String(raw.availability ?? raw.status ?? 'online'),
    last_update_time: raw.last_update_time ?? raw.lastUpdateTime ?? raw.updated_at ?? new Date().toISOString(),
  };
}

class CodexProvider {
  constructor(config) {
    this.config = config;
    this.mock = new MockCodex(config);
    this.lastGoodState = null;
    this.lastError = null;
    this.lastFetchMs = 0;
    this.inFlightFetch = null;
    this.proxyAgent = config.codex.proxyUrl ? new ProxyAgent(config.codex.proxyUrl) : null;
  }

  async getState() {
    if (this.config.mock.enabled) {
      return this.mock.getMockState();
    }

    if (!this.config.codex.enabled) {
      return this._offlineState('codex disabled');
    }

    try {
      return await this._getCachedRealCodexData();
    } catch (err) {
      if (this.config.codex.fallbackToMock) {
        return this.mock.getMockState();
      }
      return this._offlineState(err.message);
    }
  }

  // Returns the latest snapshot for the 1 Hz state heartbeat. Must not await
  // network IO when a cached value is available: CODEX_REQUEST_TIMEOUT_MS can
  // reach 10 s, which would push the next `state` past the firmware's
  // STALE_TIMEOUT_MS and flash STALE on the display every poll cycle.
  async _getCachedRealCodexData() {
    const now = Date.now();
    const pollMs = Math.max(1, Number(this.config.codex.pollSeconds) || 60) * 1000;
    const cacheFresh = this.lastGoodState && now - this.lastFetchMs < pollMs;

    if (!cacheFresh && !this.inFlightFetch) {
      this.inFlightFetch = this._fetchRealCodexData()
        .then((state) => {
          this.lastGoodState = state;
          this.lastFetchMs = Date.now();
          this.lastError = null;
          return state;
        })
        .catch((err) => {
          this.lastError = err;
          return null;
        })
        .finally(() => {
          this.inFlightFetch = null;
        });
    }

    if (this.lastGoodState) {
      return {
        ...this.lastGoodState,
        availability: this.lastError ? 'stale' : 'online',
        rate_limit_reached_type: this.lastError ? 'ERROR' : this.lastGoodState.rate_limit_reached_type,
      };
    }

    // First call ever, no cache to serve: awaiting the in-flight fetch is
    // unavoidable, but only happens once per process lifetime.
    const fresh = await this.inFlightFetch;
    if (fresh) return fresh;
    throw this.lastError || new Error('Codex initial fetch failed');
  }

  async _fetchRealCodexData() {
    if (this.config.codex.stateFile) {
      return this._fetchStateFile();
    }

    const auth = await this._getBearerAuth();
    const headers = {
      Authorization: `Bearer ${auth.accessToken}`,
      'User-Agent': 'codex-usb-monitor-pc-bridge',
    };

    if (auth.accountId) {
      headers['ChatGPT-Account-Id'] = auth.accountId;
    }

    const res = await this._fetch(this.config.codex.backendUrl, { headers });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Codex usage request failed: HTTP ${res.status} ${body}`);
    }

    return normalizeBackendPayload(await res.json());
  }

  _fetchStateFile() {
    const stateFile = this.config.codex.stateFile;
    if (!fs.existsSync(stateFile)) {
      throw new Error(`Codex state file not found: ${stateFile}`);
    }
    const raw = fs.readFileSync(stateFile, 'utf-8');
    const state = JSON.parse(raw);
    return normalizeCodexState(state);
  }

  async _getBearerAuth() {
    if (this.config.codex.accessToken) {
      return {
        accessToken: this.config.codex.accessToken,
        accountId: this.config.codex.accountId,
      };
    }

    const authPath = path.join(this.config.codex.homePath, 'auth.json');
    let auth;
    try {
      auth = JSON.parse(fs.readFileSync(authPath, 'utf-8'));
    } catch (err) {
      throw new Error(`Codex auth.json could not be read from ${authPath}: ${err.message}`);
    }

    if (auth.agent_identity && !auth.tokens?.access_token) {
      throw new Error('Codex auth.json contains agent_identity auth but no bearer token. Set CODEX_ACCESS_TOKEN or log in with ChatGPT OAuth auth.');
    }

    const accessToken = auth?.tokens?.access_token;
    if (!accessToken) {
      throw new Error('Codex auth.json does not contain tokens.access_token.');
    }

    const freshToken = isJwtExpired(accessToken)
      ? await this._refreshAuthToken(authPath, auth)
      : accessToken;

    return {
      accessToken: freshToken,
      accountId: auth?.tokens?.account_id || this.config.codex.accountId,
    };
  }

  async _refreshAuthToken(authPath, auth) {
    const refreshToken = auth?.tokens?.refresh_token;
    if (!refreshToken) {
      throw new Error('Codex token expired and no refresh_token was found.');
    }

    const res = await this._fetch(this.config.codex.refreshUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Codex token refresh failed: HTTP ${res.status} ${body}`);
    }

    const refreshed = await res.json();
    auth.tokens = auth.tokens || {};
    if (refreshed.access_token) auth.tokens.access_token = refreshed.access_token;
    if (refreshed.refresh_token) auth.tokens.refresh_token = refreshed.refresh_token;
    auth.last_refresh = new Date().toISOString();
    fs.writeFileSync(authPath, `${JSON.stringify(auth, null, 2)}\n`, 'utf-8');
    return auth.tokens.access_token;
  }

  _fetch(url, options = {}) {
    const timeoutMs = Math.max(1000, Number(this.config.codex.requestTimeoutMs) || 10000);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const fetchOptions = {
      ...options,
      signal: options.signal || controller.signal,
    };

    if (!this.proxyAgent) {
      return fetch(url, fetchOptions)
        .catch((err) => {
          if (err.name === 'AbortError') {
            throw new Error(`Codex request timed out after ${timeoutMs}ms`);
          }
          throw err;
        })
        .finally(() => clearTimeout(timeout));
    }
    return fetch(url, {
      ...fetchOptions,
      dispatcher: this.proxyAgent,
    })
      .catch((err) => {
        if (err.name === 'AbortError') {
          throw new Error(`Codex request timed out after ${timeoutMs}ms`);
        }
        throw err;
      })
      .finally(() => clearTimeout(timeout));
  }

  _offlineState(message) {
    return {
      primary_used_percent: 0,
      primary_remaining_percent: 100,
      primary_reset_time: '--:--',
      secondary_used_percent: 0,
      secondary_remaining_percent: 100,
      secondary_reset_time: '--/-- - --:--',
      credits_balance: 0,
      plan: 'unknown',
      rate_limit_reached_type: 'ERROR',
      availability: message ? `offline: ${message}` : 'offline',
      last_update_time: new Date().toISOString(),
    };
  }
}

module.exports = CodexProvider;
module.exports.normalizeCodexState = normalizeCodexState;
