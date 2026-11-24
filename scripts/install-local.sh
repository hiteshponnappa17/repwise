#!/usr/bin/env bash
# Rewise local installer — thin wrapper around the @rewise/cli package.
# Publish packages/cli to npm before using the remote form.
# Usage: curl -fsSL <repo>/scripts/install-local.sh | bash
set -euo pipefail

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 24+ is required. Install from https://nodejs.org"
  exit 1
fi

exec npx --yes @rewise/cli@latest init "$@"
