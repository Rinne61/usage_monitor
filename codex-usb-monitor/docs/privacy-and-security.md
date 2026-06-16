# Privacy And Security

Codex USB Monitor is designed as a local USB dashboard.

## Data Flow

```text
Host PC bridge
  reads local quota/status/system signals
  normalizes them into display state
        |
        | USB CDC serial, one JSON object per line
        v
ESP32 firmware
  renders normalized values locally
```

The firmware does not receive Codex or Claude credentials.

## Local Files That Must Stay Private

Do not commit or paste these into issues:

- `pc-bridge/.env`
- `pc-bridge/platforms/*/.env`
- `~/.codex/auth.json`
- Claude Code Keychain credentials
- `~/.claude/settings.local.json`
- `~/.cache/codex-usb-monitor/claude-usage.json`
- screenshots or logs containing account IDs, private window titles, local
  usernames, serial numbers, or tokens

The repository `.gitignore` excludes the project-local generated files above.

## Network Behavior

- Firmware runtime transport is USB CDC serial only.
- Codex and Claude quota requests, when enabled, are made by the host bridge.
- Claude statusLine HTTP ingest is disabled by default.
- When HTTP ingest is bound to anything other than loopback, the bridge refuses
  to start unless `CLAUDE_INGEST_TOKEN` is set.

## Pre-Publish Checklist

Before publishing a fork or release:

```bash
git status --short --ignored
git grep -n -I -E "(access[_-]?token|refresh[_-]?token|api[_-]?key|secret|password|bearer|authorization|private[_-]?key)" -- .
git grep -n -I -E "(/home/[^ /]+|/Users/[^ /]+|C:\\\\Users\\\\|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})" -- .
```

Review any matches manually. Template variable names and source code that reads
tokens are expected; real token values are not.
