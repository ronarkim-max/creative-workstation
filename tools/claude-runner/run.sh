#!/usr/bin/env bash
# 단일 인스턴스 보장 래퍼. 상시 서비스가 아니다: 사람이 직접 실행하고 직접 끈다.
# 사용: tools/claude-runner/run.sh --check-only APP_DIR SNAPSHOT_DIR [PAUSE_FILE]
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE="${RUNNER_HOME:-$HOME/.claude-runner}"
mkdir -p "$STATE"
exec flock -n "$STATE/runner.lock" node "$DIR/runner.mjs" "$@"
