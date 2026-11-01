import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { setImmediate as yieldToSignals } from 'node:timers/promises';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const deny = (code) => { throw new Error(code); };
const inside = (root, path) => path === root || path.startsWith(root + sep);
function manifestBytes(root, name) {
  const path = join(root, name), st = lstatSync(path);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink > 1 || st.size > 16 * 1024 * 1024) deny('INVALID_MANIFEST_FILE');
  return readFileSync(path);
}
function directory(path) {
  const p = resolve(path);
  if (realpathSync(p) !== p || !lstatSync(p).isDirectory()) deny('INVALID_DIRECTORY');
  return p;
}

// Integrity seal, not proof of dependency trust. External links are forbidden.
export function treeHash(root) {
  root = directory(root);
  const hash = createHash('sha256');
  function walk(dir) {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name), st = lstatSync(path), rel = relative(root, path);
      hash.update(JSON.stringify([rel, st.mode & 0o777]));
      if (st.isSymbolicLink()) {
        if (!inside(root, realpathSync(path))) deny('SNAPSHOT_LINK_ESCAPE');
        hash.update('link:' + readlinkSync(path));
      } else if (st.isDirectory()) { hash.update('dir'); walk(path); }
      else if (st.isFile()) hash.update('file:' + digest(readFileSync(path)));
      else deny('SPECIAL_FILE');
    }
  }
  walk(root);
  return hash.digest('hex');
}

export function sealSnapshot(snapshot) {
  snapshot = directory(snapshot);
  if (existsSync(join(snapshot, 'seal.json'))) deny('ALREADY_SEALED');
  for (const name of ['.tmp', '.vite', '.vite-temp']) {
    const cache = join(snapshot, 'node_modules', name);
    if (!existsSync(cache)) mkdirSync(cache);
    directory(cache);
  }
  const seal = { version: 1,
    package: digest(manifestBytes(snapshot, 'package.json')),
    lock: digest(manifestBytes(snapshot, 'package-lock.json')),
    modules: treeHash(join(snapshot, 'node_modules')),
    browsers: existsSync(join(snapshot, 'browsers')) ? treeHash(join(snapshot, 'browsers')) : null,
  };
  writeFileSync(join(snapshot, 'seal.json'), JSON.stringify(seal) + '\n', { flag: 'wx', mode: 0o600 });
  return seal;
}

function verifySnapshot(source, snapshot) {
  const seal = JSON.parse(manifestBytes(snapshot, 'seal.json').toString('utf8'));
  if (seal.version !== 1 || seal.package !== digest(manifestBytes(source, 'package.json')) ||
      seal.lock !== digest(manifestBytes(source, 'package-lock.json'))) deny('SNAPSHOT_MANIFEST_MISMATCH');
  if (seal.modules !== treeHash(join(snapshot, 'node_modules')) ||
      (seal.browsers !== null && seal.browsers !== treeHash(join(snapshot, 'browsers')))) deny('SNAPSHOT_INTEGRITY');
  return seal;
}

function copySource(source, destination) {
  const excluded = new Set(['node_modules', '.git', 'dist', 'test-results', 'playwright-report']);
  const filter = (p) => {
    const rel = relative(source, p);
    if (rel.split(sep).some((part) => excluded.has(part))) return false;
    if (rel.split(sep).some((part) => /^\.env/i.test(part))) deny('SOURCE_SECRET_FILE');
    const st = lstatSync(p);
    if (!st.isDirectory() && !st.isFile()) deny('SOURCE_LINK_OR_SPECIAL_FILE');
    if (st.isFile() && st.nlink > 1) deny('SOURCE_HARDLINK');
    return true;
  };
  cpSync(source, destination, { recursive: true, filter, preserveTimestamps: false });
}

export function sandboxArgs({ app, snapshot, hosts, browsers }) {
  const a = ['--unshare-all', '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--clearenv',
    '--ro-bind', '/usr', '/usr', '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib',
    '--symlink', 'usr/lib64', '/lib64', '--proc', '/proc', '--dev', '/dev',
    '--tmpfs', '/tmp', '--tmpfs', '/home/check', '--ro-bind', hosts, '/etc/hosts',
    '--bind', app, '/work/app', '--ro-bind', join(snapshot, 'node_modules'), '/work/app/node_modules',
    // Fixed disposable tool-cache overlays, never writable package directories.
    '--tmpfs', '/work/app/node_modules/.tmp', '--tmpfs', '/work/app/node_modules/.vite',
    '--tmpfs', '/work/app/node_modules/.vite-temp',
    '--setenv', 'PATH', '/usr/bin:/bin', '--setenv', 'HOME', '/home/check',
    '--setenv', 'CI', '1', '--setenv', 'LANG', 'C.UTF-8',
    '--setenv', 'npm_config_cache', '/tmp/npm-cache', '--setenv', 'npm_config_offline', 'true',
    '--setenv', 'npm_config_update_notifier', 'false', '--chdir', '/work/app'];
  if (browsers) a.push('--ro-bind', join(snapshot, 'browsers'), '/browsers', '--setenv', 'PLAYWRIGHT_BROWSERS_PATH', '/browsers');
  a.push('/usr/bin/npm', 'run', 'check');
  return a;
}

export async function runCheck({ source, snapshot, pauseFile, timeoutMs = 1200000, signal, bwrap = '/usr/bin/bwrap' }) {
  let temp;
  try {
    if (process.platform !== 'linux') deny('LINUX_REQUIRED');
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 1200000) deny('INVALID_TIMEOUT');
    if (signal?.aborted || (pauseFile && existsSync(pauseFile))) return { ok: false, reason: 'CANCELLED' };
    source = directory(source); snapshot = directory(snapshot);
    if (inside(source, snapshot) || inside(snapshot, source)) deny('SNAPSHOT_MUST_BE_SEPARATE');
    const seal = verifySnapshot(source, snapshot);
    temp = mkdtempSync(join(tmpdir(), 'cw-check-'));
    const app = join(temp, 'app'), hosts = join(temp, 'hosts');
    copySource(source, app);
    verifySnapshot(app, snapshot);
    mkdirSync(join(app, 'node_modules'), { recursive: true });
    writeFileSync(hosts, '127.0.0.1 localhost\n::1 localhost\n');
    await yieldToSignals();
    if (signal?.aborted || (pauseFile && existsSync(pauseFile))) return { ok: false, reason: 'CANCELLED' };
    return await new Promise((done) => {
      const child = spawn(bwrap, sandboxArgs({ app, snapshot, hosts, browsers: seal.browsers !== null }), {
        cwd: temp, detached: true, env: { PATH: '/usr/bin:/bin' }, stdio: ['ignore', 'pipe', 'pipe'],
      });
      let reason = null, bytes = 0;
      const stop = (why) => {
        reason ??= why;
        if (child.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') reason = 'TERMINATION_FAILED'; } }
      };
      const cancel = () => stop('CANCELLED');
      const timer = setTimeout(() => stop('TIMEOUT'), timeoutMs);
      const poll = setInterval(() => { if (pauseFile && existsSync(pauseFile)) cancel(); }, 100);
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) cancel();
      for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > 8 * 1024 * 1024) stop('OUTPUT_LIMIT');
      });
      child.on('error', () => { reason = 'SANDBOX_START_FAILED'; });
      child.on('close', (code) => {
        clearTimeout(timer); clearInterval(poll); signal?.removeEventListener('abort', cancel);
        done({ ok: reason === null && code === 0, reason: reason ?? (code === 0 ? 'PASSED' : 'CHECK_FAILED'), exitCode: code });
      });
    });
  } catch (e) {
    const known = new Set(['INVALID_MANIFEST_FILE', 'LINUX_REQUIRED', 'INVALID_TIMEOUT', 'INVALID_DIRECTORY', 'SNAPSHOT_LINK_ESCAPE', 'SPECIAL_FILE',
      'SNAPSHOT_MANIFEST_MISMATCH', 'SNAPSHOT_INTEGRITY', 'SOURCE_LINK_OR_SPECIAL_FILE', 'SOURCE_SECRET_FILE', 'SOURCE_HARDLINK', 'SNAPSHOT_MUST_BE_SEPARATE']);
    return { ok: false, reason: known.has(e.message) ? e.message : 'PREPARATION_FAILED' };
  } finally {
    if (temp) {
      try { rmSync(temp, { recursive: true, force: true }); }
      catch { return { ok: false, reason: 'CLEANUP_FAILED' }; }
    }
  }
}
