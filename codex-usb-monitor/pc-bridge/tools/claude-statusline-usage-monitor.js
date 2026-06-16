#!/usr/bin/env node

const fs = require('fs');
const os = require('os');
const path = require('path');

function expandHome(rawPath) {
  if (!rawPath) return rawPath;
  if (rawPath === '~') return os.homedir();
  if (rawPath.startsWith('~/')) return path.join(os.homedir(), rawPath.slice(2));
  return rawPath;
}

function defaultOutputFile() {
  return path.join(os.homedir(), '.cache', 'codex-usb-monitor', 'claude-usage.json');
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        reject(new Error('statusLine input is too large'));
        process.stdin.destroy();
      }
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}

function atomicWriteJson(file, rawJson) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });

  const tmp = path.join(dir, `.claude-usage-${process.pid}-${Date.now()}.tmp`);
  fs.writeFileSync(tmp, `${rawJson.trim()}\n`, 'utf8');
  fs.renameSync(tmp, file);
}

function numberOrNull(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function roundPct(value) {
  const numeric = numberOrNull(value);
  if (numeric === null) return null;
  return Math.min(100, Math.max(0, Math.round(numeric)));
}

function shortModelName(displayName) {
  if (!displayName) return 'Claude';
  return String(displayName).trim().replace(/^Claude\s+/i, '') || 'Claude';
}

function pctText(label, value) {
  const pct = roundPct(value);
  return pct === null ? null : `${label} ${pct}%`;
}

function formatStatusLine(raw) {
  const model = shortModelName(raw.model && raw.model.display_name);
  const parts = [
    pctText('5h', raw.rate_limits && raw.rate_limits.five_hour && raw.rate_limits.five_hour.used_percentage),
    pctText('7d', raw.rate_limits && raw.rate_limits.seven_day && raw.rate_limits.seven_day.used_percentage),
    pctText('ctx', raw.context_window && raw.context_window.used_percentage),
  ].filter(Boolean);

  return parts.length > 0 ? `[${model}] ${parts.join(' ')}` : `[${model}]`;
}

function authHeaders(token) {
  if (!token) return {};
  return {
    Authorization: `Bearer ${token}`,
    'X-Claude-Usage-Token': token,
  };
}

async function postUsage(url, rawJson, token, timeoutMs) {
  if (!url) return;
  if (typeof fetch !== 'function') {
    throw new Error('Node.js fetch is unavailable; use Node 18 or newer');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(token),
      },
      body: rawJson,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`usage ingest returned HTTP ${res.status}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const input = await readStdin();
  const raw = JSON.parse(input);
  const rawJson = JSON.stringify(raw);

  const outputFile = expandHome(process.env.CLAUDE_USAGE_OUTPUT_FILE || defaultOutputFile());
  if (outputFile) {
    atomicWriteJson(outputFile, rawJson);
  }

  try {
    await postUsage(
      process.env.CLAUDE_USAGE_POST_URL,
      rawJson,
      process.env.CLAUDE_USAGE_POST_TOKEN,
      Number(process.env.CLAUDE_USAGE_POST_TIMEOUT_MS) || 1000
    );
  } catch (err) {
    // Keep the Claude Code status line responsive. The bridge will mark data
    // stale if remote sync is down, while the local cache remains useful.
    process.stderr.write(`codex-usb-monitor sync warning: ${err.message}\n`);
  }

  process.stdout.write(`${formatStatusLine(raw)}\n`);
}

main().catch((err) => {
  process.stderr.write(`codex-usb-monitor statusLine failed: ${err.message}\n`);
  process.stdout.write('[Claude]\n');
  process.exitCode = 0;
});
