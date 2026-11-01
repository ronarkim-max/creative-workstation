#!/usr/bin/env node
// Operator action only, for already reviewed dependencies; no install/download.
import { sealSnapshot } from './isolation.mjs';
try {
  if (process.argv.length !== 3) throw new Error('usage');
  sealSnapshot(process.argv[2]); console.log('SNAPSHOT_SEALED');
} catch { console.error('SNAPSHOT_SEAL_FAILED'); process.exitCode = 1; }
