const dotenv = require('dotenv');
const path = require('path');
const os = require('os');

const bridgeRoot = path.resolve(__dirname, '..');
const envPath = process.env.BRIDGE_ENV_FILE
  ? path.resolve(bridgeRoot, process.env.BRIDGE_ENV_FILE)
  : path.join(bridgeRoot, '.env');
dotenv.config({ path: envPath });

function parseEnv(key, defaultValue, parser) {
  const raw = process.env[key];
  if (raw === undefined || raw === '') {
    return defaultValue;
  }
  if (parser) {
    const parsed = parser(raw);
    if (typeof parsed === 'number' && Number.isNaN(parsed)) {
      return defaultValue;
    }
    return parsed;
  }
  return raw;
}

function resolveHomePath(raw) {
  if (!raw) {
    return raw;
  }
  if (raw.startsWith('~/')) {
    return path.join(os.homedir(), raw.slice(2));
  }
  return raw;
}

function resolveCodexHome(raw) {
  return resolveHomePath(raw) || path.join(os.homedir(), '.codex');
}

const config = {
  runtime: {
    bridgeRoot,
    envPath,
  },

  serial: {
    port: parseEnv('SERIAL_PORT', null),
    baudRate: parseEnv('SERIAL_BAUD', 115200, parseInt),
    reconnectIntervalMs: parseEnv('RECONNECT_INTERVAL_MS', 3000, parseInt),
    maxReconnectAttempts: parseEnv('MAX_RECONNECT_ATTEMPTS', 10, parseInt),
    autoSelectFirstPort: parseEnv('AUTO_SELECT_FIRST_PORT', 'false') === 'true',
  },

  mock: {
    enabled: parseEnv('MOCK_MODE', 'true') === 'true',
  },

  codex: {
    enabled: parseEnv('CODEX_DATA_ENABLED', 'false') === 'true',
    homePath: resolveCodexHome(parseEnv('CODEX_HOME_PATH', null)),
    stateFile: parseEnv('CODEX_STATE_FILE', null),
    accessToken: parseEnv('CODEX_ACCESS_TOKEN', null),
    accountId: parseEnv('CHATGPT_ACCOUNT_ID', null),
    backendUrl: parseEnv('CODEX_BACKEND_URL', 'https://chatgpt.com/backend-api/wham/usage'),
    refreshUrl: parseEnv('CODEX_REFRESH_TOKEN_URL', 'https://auth.openai.com/oauth/token'),
    fallbackToMock: parseEnv('CODEX_FALLBACK_TO_MOCK', 'false') === 'true',
    proxyUrl: parseEnv('HTTPS_PROXY', parseEnv('https_proxy', parseEnv('HTTP_PROXY', parseEnv('http_proxy', null)))),
    pollSeconds: parseEnv('CODEX_POLL_SECONDS', 60, parseInt),
    requestTimeoutMs: parseEnv('CODEX_REQUEST_TIMEOUT_MS', 10000, parseInt),
  },

  claude: {
    enabled: parseEnv('CLAUDE_DATA_ENABLED', 'false') === 'true',
    dataSource: parseEnv('CLAUDE_DATA_SOURCE', 'statusline'),
    usageFile: resolveHomePath(
      parseEnv(
        'CLAUDE_USAGE_FILE',
        path.join(os.homedir(), '.cache', 'codex-usb-monitor', 'claude-usage.json')
      )
    ),
    staleThresholdMs: parseEnv('CLAUDE_STALE_MS', 60000, parseInt),
    fallbackToMock: parseEnv('CLAUDE_FALLBACK_TO_MOCK', 'false') === 'true',
    ingestEnabled: parseEnv('CLAUDE_INGEST_ENABLED', 'false') === 'true',
    ingestHost: parseEnv('CLAUDE_INGEST_HOST', '127.0.0.1'),
    ingestPort: parseEnv('CLAUDE_INGEST_PORT', 8765, parseInt),
    ingestToken: parseEnv('CLAUDE_INGEST_TOKEN', null),
    oauthUsageUrl: parseEnv('CLAUDE_OAUTH_USAGE_URL', 'https://api.anthropic.com/api/oauth/usage'),
    oauthBetaHeader: parseEnv('CLAUDE_OAUTH_BETA_HEADER', 'oauth-2025-04-20'),
    oauthAccessToken: parseEnv('CLAUDE_OAUTH_ACCESS_TOKEN', null),
    oauthCredentialNames: parseEnv(
      'CLAUDE_OAUTH_CREDENTIAL_NAMES',
      'Claude Code-credentials,claude-credentials,Claude-credentials,claudecode-credentials'
    ).split(',').map((name) => name.trim()).filter(Boolean),
    oauthPollSeconds: parseEnv('CLAUDE_OAUTH_POLL_SECONDS', 60, parseInt),
    oauthRequestTimeoutMs: parseEnv('CLAUDE_OAUTH_REQUEST_TIMEOUT_MS', 10000, parseInt),
  },

  pc: {
    detectLock: parseEnv('PC_DETECT_LOCK', 'true') === 'true',
  },

  logging: {
    level: parseEnv('LOG_LEVEL', 'info'),
    colors: parseEnv('LOG_COLORS', 'true') === 'true',
  },

  timing: {
    sendIntervalMs: parseEnv('SEND_INTERVAL_MS', 1000, parseInt),
    smoothingAlpha: parseEnv('SMOOTHING_ALPHA', 0.3, parseFloat),
  },
};

module.exports = config;
