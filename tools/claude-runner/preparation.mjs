// Bounded asynchronous preparation for runCheck.
// - Filesystem preparation is async, with checkpoints across directories, files and chunks.
// - File contents are streamed in chunks of at most 64 KiB; nothing large is read in one call.
// - No timers and no listeners are attached here: the signal, PAUSE file and monotonic
//   deadline are polled at checkpoints. A single OS syscall cannot be interrupted.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, lstat, mkdir, open, readdir, readlink, realpath } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { performance } from 'node:perf_hooks';

export const PREPARATION_CHUNK_BYTES = 64 * 1024;
export const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;

// O_NOFOLLOW: never follow a link swapped in after lstat. O_NONBLOCK: opening a FIFO cannot hang.
const READ_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const WRITE_FLAGS = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;

const deny = (code) => { throw new Error(code); };
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const inside = (root, path) => path === root || path.startsWith(root + sep);

// Returns an async checkpoint(stage, bytes). Order: signal, deadline, PAUSE (lstat ENOENT means
// absent, any other outcome stops). The optional observer receives only a fixed stage string and
// a byte count; the full gate runs again after the observer returns.
export function createCheckpoint({ signal, deadline, pausePath, onProgress } = {}) {
  if (onProgress !== undefined && typeof onProgress !== 'function') deny('PREPARATION_FAILED');
  if (!Number.isFinite(deadline)) deny('PREPARATION_FAILED');
  const limits = () => {
    if (signal?.aborted) deny('CANCELLED');
    if (performance.now() >= deadline) deny('TIMEOUT');
  };
  const gate = async () => {
    limits();
    if (pausePath !== undefined) {
      let present = true;
      try { await lstat(pausePath); } catch (e) { present = e?.code !== 'ENOENT'; }
      if (present) deny('CANCELLED');
    }
    limits();
  };
  return async (stage, bytes = 0) => {
    await gate();
    if (onProgress) {
      await onProgress(Object.freeze({ stage, bytes }));
      await gate();
    }
  };
}

export async function directoryAsync(path, checkpoint) {
  await checkpoint('directory');
  const p = resolve(path);
  if ((await realpath(p)) !== p || !(await lstat(p)).isDirectory()) deny('INVALID_DIRECTORY');
  return p;
}

// Streams a regular file in chunks of at most PREPARATION_CHUNK_BYTES. The handle is closed on
// every path (end, error, consumer break/throw) by the finally block of this generator.
// The yielded Buffer is reused: consumers must finish with it before requesting the next chunk.
async function* fileChunks(path, expected, codes, checkpoint, stage) {
  const handle = await open(path, READ_FLAGS);
  try {
    const st = await handle.stat();
    if (!st.isFile() || st.dev !== expected.dev || st.ino !== expected.ino) deny(codes.special);
    if (codes.hardlink && st.nlink > 1) deny(codes.hardlink);
    const buffer = Buffer.allocUnsafe(PREPARATION_CHUNK_BYTES);
    for (;;) {
      const { bytesRead } = await handle.read(buffer, 0, PREPARATION_CHUNK_BYTES, null);
      if (bytesRead === 0) return;
      await checkpoint(stage, bytesRead);
      yield buffer.subarray(0, bytesRead);
    }
  } finally {
    await handle.close();
  }
}

// Rejects non-regular, symlink, hardlinked and oversized manifests before reading any content.
export async function manifestBytesAsync(root, name, checkpoint) {
  await checkpoint('manifest-read');
  const path = join(root, name), st = await lstat(path);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink > 1 || st.size > MAX_MANIFEST_BYTES) deny('INVALID_MANIFEST_FILE');
  const parts = [];
  let total = 0;
  const codes = { special: 'INVALID_MANIFEST_FILE', hardlink: 'INVALID_MANIFEST_FILE' };
  for await (const chunk of fileChunks(path, st, codes, checkpoint, 'manifest-chunk')) {
    total += chunk.length;
    if (total > MAX_MANIFEST_BYTES) deny('INVALID_MANIFEST_FILE');
    parts.push(Buffer.from(chunk));
  }
  return Buffer.concat(parts, total);
}

async function digestFile(path, st, checkpoint) {
  await checkpoint('hash-file');
  const hash = createHash('sha256');
  for await (const chunk of fileChunks(path, st, { special: 'SPECIAL_FILE' }, checkpoint, 'hash-chunk')) hash.update(chunk);
  return hash.digest('hex');
}

// Byte-for-byte the same digest format as the synchronous treeHash in isolation.mjs.
export async function treeHashAsync(root, checkpoint) {
  root = await directoryAsync(root, checkpoint);
  const hash = createHash('sha256');
  async function walk(dir) {
    await checkpoint('hash-dir');
    for (const name of (await readdir(dir)).sort()) {
      await checkpoint('hash-entry');
      const path = join(dir, name), st = await lstat(path), rel = relative(root, path);
      hash.update(JSON.stringify([rel, st.mode & 0o777]));
      if (st.isSymbolicLink()) {
        if (!inside(root, await realpath(path))) deny('SNAPSHOT_LINK_ESCAPE');
        hash.update('link:' + await readlink(path));
      } else if (st.isDirectory()) { hash.update('dir'); await walk(path); }
      else if (st.isFile()) hash.update('file:' + await digestFile(path, st, checkpoint));
      else deny('SPECIAL_FILE');
    }
  }
  await walk(root);
  return hash.digest('hex');
}

export async function verifySnapshotAsync(source, snapshot, checkpoint) {
  const seal = JSON.parse((await manifestBytesAsync(snapshot, 'seal.json', checkpoint)).toString('utf8'));
  if (seal.version !== 1) deny('SNAPSHOT_MANIFEST_MISMATCH');
  if (seal.package !== digest(await manifestBytesAsync(source, 'package.json', checkpoint))) deny('SNAPSHOT_MANIFEST_MISMATCH');
  if (seal.lock !== digest(await manifestBytesAsync(source, 'package-lock.json', checkpoint))) deny('SNAPSHOT_MANIFEST_MISMATCH');
  if (seal.modules !== await treeHashAsync(join(snapshot, 'node_modules'), checkpoint)) deny('SNAPSHOT_INTEGRITY');
  if (seal.browsers !== null && seal.browsers !== await treeHashAsync(join(snapshot, 'browsers'), checkpoint)) deny('SNAPSHOT_INTEGRITY');
  return seal;
}

async function writeAll(handle, chunk, checkpoint) {
  let offset = 0;
  while (offset < chunk.length) {
    const { bytesWritten } = await handle.write(chunk, offset, chunk.length - offset, null);
    if (!Number.isInteger(bytesWritten) || bytesWritten <= 0) deny('PREPARATION_FAILED');
    offset += bytesWritten;
    await checkpoint('copy-write', bytesWritten);
  }
}

async function copyFileStream(from, to, st, checkpoint) {
  await checkpoint('copy-file');
  // Created owner-writable only for the duration of the copy; final mode is applied afterwards.
  const out = await open(to, WRITE_FLAGS, 0o600);
  try {
    const codes = { special: 'SOURCE_LINK_OR_SPECIAL_FILE', hardlink: 'SOURCE_HARDLINK' };
    for await (const chunk of fileChunks(from, st, codes, checkpoint, 'copy-chunk')) await writeAll(out, chunk, checkpoint);
    await out.chmod(st.mode & 0o777);
  } finally {
    await out.close();
  }
}

// Generated output is excluded only at the repository top level; nested directories with these
// names may be legitimate source. VCS/dependency trees are excluded at any depth.
export async function copySourceAsync(source, destination, checkpoint) {
  const topLevelExcluded = new Set(['dist', 'test-results', 'playwright-report']);
  const anyDepthExcluded = new Set(['node_modules', '.git']);
  async function copyDir(src, dest, srcStat, depth) {
    await checkpoint('copy-dir');
    await mkdir(dest, { mode: 0o700 });
    for (const name of (await readdir(src)).sort()) {
      await checkpoint('copy-entry');
      if (anyDepthExcluded.has(name) || (depth === 0 && topLevelExcluded.has(name))) continue;
      if (name.toLowerCase().startsWith('.env')) deny('SOURCE_SECRET_FILE');
      const from = join(src, name), to = join(dest, name), st = await lstat(from);
      if (st.isDirectory()) await copyDir(from, to, st, depth + 1);
      else if (st.isFile()) {
        if (st.nlink > 1) deny('SOURCE_HARDLINK');
        await copyFileStream(from, to, st, checkpoint);
      } else deny('SOURCE_LINK_OR_SPECIAL_FILE');
    }
    // Applied after the children so read-only directory modes survive the copy.
    await chmod(dest, srcStat.mode & 0o777);
  }
  await copyDir(source, destination, await lstat(source), 0);
}
