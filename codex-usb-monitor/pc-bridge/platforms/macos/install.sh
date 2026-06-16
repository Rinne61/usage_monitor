#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BRIDGE_DIR=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)
ENV_FILE="$SCRIPT_DIR/.env"

cd "$BRIDGE_DIR"
npm install

if [ ! -f "$ENV_FILE" ]; then
  cp "$SCRIPT_DIR/.env.example" "$ENV_FILE"
  printf 'Created %s\n' "$ENV_FILE"
fi

printf 'macOS bridge setup complete. Edit %s, then run: npm run start:macos\n' "$ENV_FILE"
