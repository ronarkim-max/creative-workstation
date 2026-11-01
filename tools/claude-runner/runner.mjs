#!/usr/bin/env node
// Approved stage: local credential-free checks. Agent execution is disabled.
import { runCheck } from './isolation.mjs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const args = process.argv.slice(2);
if (args[0] !== '--check-only' || args.length < 3 || args.length > 4) {
  console.error('CHECK_ONLY_REQUIRED: runner.mjs --check-only APP_DIR SNAPSHOT_DIR [PAUSE_FILE]; --once disabled pending Claude isolation approval');
  process.exitCode = 2;
} else {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  const result = await runCheck({ source: args[1], snapshot: args[2], pauseFile: args[3] ?? join(homedir(), '.claude-runner', 'PAUSE'), signal: controller.signal });
  process.off('SIGINT', stop); process.off('SIGTERM', stop);
  console.log(JSON.stringify(result));
  process.exitCode = result.ok ? 0 : 1;
}
