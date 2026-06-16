#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
BRIDGE_DIR=$(CDPATH= cd "$SCRIPT_DIR/../.." && pwd)
ENV_FILE="platforms/linux/.env"

cd "$BRIDGE_DIR"

if [ ! -f "$ENV_FILE" ]; then
  cp "platforms/linux/.env.example" "$ENV_FILE"
  printf 'Created %s from the Linux template. Review SERIAL_PORT before production use.\n' "$ENV_FILE"
fi

BRIDGE_ENV_FILE="$ENV_FILE" npm start
