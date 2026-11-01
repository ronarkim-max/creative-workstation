#!/usr/bin/env bash
# Current PoC exercises the production sandbox, not a second set of flags.
# No credentials, model calls, installs, DNS or external network requests.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec node --test "$DIR/test/isolation.test.mjs"
