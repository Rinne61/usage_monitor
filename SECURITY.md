# Security Policy

## Supported Versions

Security fixes target the default branch until versioned releases are created.

## Reporting A Vulnerability

Please do not open a public issue with secrets, tokens, local auth files, or
exploit details. Use a private vulnerability report on the hosting platform, or
contact the maintainers through the private channel listed by the repository
owner.

If no private channel is available yet, open a public issue that says only that
you have a security report and wait for a maintainer to provide a private
contact method.

## Project Security Boundaries

- Codex and Claude credentials must remain on the host PC.
- The ESP32 firmware receives only normalized display state over USB serial.
- `.env`, `~/.codex/auth.json`, Claude Code credentials, and status cache files
  must not be committed.
- If HTTP ingest is enabled on a non-loopback host, `CLAUDE_INGEST_TOKEN` is
  required.
