import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync, appendFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { runCheck, sandboxArgs, sealSnapshot, treeHash } from '../isolation.mjs';
import { MAX_MANIFEST_BYTES, PREPARATION_CHUNK_BYTES, copySourceAsync, createCheckpoint, manifestBytesAsync, treeHashAsync } from '../preparation.mjs';

// All temporary data (fixtures and runCheck's cw-check-* trees) lives under one unique base so
// leftover detection is deterministic even when other test files run in parallel processes.
const BASE = mkdtempSync(join(tmpdir(), 'cw-prep-'));
process.env.TMPDIR = BASE;
after(() => {
  spawnSync('/usr/bin/chmod', ['-R', 'u+rwX', '--', BASE]);
  rmSync(BASE, { recursive: true, force: true });
});

const trees = () => readdirSync(BASE).filter((n) => n.startsWith('cw-check-'));
const farCheckpoint = () => createCheckpoint({ deadline: performance.now() + 600000 });

function scratch(t) {
  const root = mkdtempSync(join(BASE, 'sc-'));
  t.after(() => {
    spawnSync('/usr/bin/chmod', ['-R', 'u+rwX', '--', root]);
    rmSync(root, { recursive: true, force: true });
  });
  return root;
}

function fixture(t, { probe = '', browsers = false, big = 0 } = {}) {
  const root = scratch(t);
  const source = join(root, 'app'), snapshot = join(root, 'snapshot');
  mkdirSync(source); mkdirSync(join(snapshot, 'node_modules'), { recursive: true });
  for (const base of [source, snapshot]) {
    writeFileSync(join(base, 'package.json'), JSON.stringify({ name: 'mock-check', version: '1.0.0', scripts: { check: 'node probe.mjs' } }));
    writeFileSync(join(base, 'package-lock.json'), '{"lockfileVersion":3}');
  }
  writeFileSync(join(snapshot, 'node_modules', 'sentinel'), 'approved');
  if (big) {
    writeFileSync(join(snapshot, 'node_modules', 'big.bin'), Buffer.alloc(big, 7));
    writeFileSync(join(source, 'big.bin'), Buffer.alloc(big, 9));
  }
  if (browsers) {
    mkdirSync(join(snapshot, 'browsers'));
    writeFileSync(join(snapshot, 'browsers', 'chrome'), 'fake-browser');
  }
  writeFileSync(join(source, 'probe.mjs'), probe);
  sealSnapshot(snapshot);
  return { root, source, snapshot };
}

// Fake launcher: records each launch in a marker file and runs no check command.
function launcher(root, { hold = false } = {}) {
  const marker = join(root, 'launch-marker'), path = join(root, 'fake-bwrap.mjs');
  writeFileSync(path, `#!${process.execPath}
import { appendFileSync } from 'node:fs';
appendFileSync(${JSON.stringify(marker)}, 'x');
${hold ? 'setInterval(() => {}, 1000);' : ''}
`);
  chmodSync(path, 0o755);
  return { path, launches: () => (existsSync(marker) ? statSync(marker).size : 0) };
}

const run = (f, L, opts = {}) => runCheck({ source: f.source, snapshot: f.snapshot, bwrap: L.path, timeoutMs: 20000, ...opts });
const state = (f) => [treeHash(f.source), treeHash(f.snapshot)];
const onceAt = (stage, fn) => {
  let done = false;
  return async (e) => { if (e.stage === stage && !done) { done = true; await fn(e); } };
};

test('pre-aborted signal and missing source never launch', async (t) => {
  const f = fixture(t), L = launcher(f.root), before = state(f);
  const c = new AbortController(); c.abort();
  assert.equal((await run(f, L, { signal: c.signal })).reason, 'CANCELLED');
  assert.equal((await run({ ...f, source: join(f.root, 'absent') }, L)).reason, 'PREPARATION_FAILED');
  assert.equal(L.launches(), 0);
  assert.deepEqual(trees(), []);
  assert.deepEqual(state(f), before);
});

const treesDuring = { 'hash-chunk': 0, 'copy-chunk': 1, 'copy-write': 1, 'before-spawn': 1 };
for (const mode of ['abort', 'pause']) {
  for (const stage of Object.keys(treesDuring)) {
    test(`${mode} during ${stage} stops: no launch, no leftovers, inputs unchanged`, async (t) => {
      const f = fixture(t), L = launcher(f.root), before = state(f);
      const c = new AbortController(), pauseFile = join(f.root, 'PAUSE'), seen = [];
      let during = -1;
      const r = await run(f, L, {
        signal: c.signal, pauseFile,
        onPreparationProgress: async (e) => {
          seen.push(e.stage);
          if (e.stage === stage && during === -1) {
            during = trees().length;
            if (mode === 'abort') c.abort(); else writeFileSync(pauseFile, '');
          }
        },
      });
      assert.equal(r.reason, 'CANCELLED');
      assert.equal(during, treesDuring[stage]);
      assert.equal(seen.at(-1), stage, 'nothing runs after the trigger');
      assert.equal(L.launches(), 0);
      assert.deepEqual(trees(), []);
      assert.deepEqual(state(f), before);
    });
  }
}

for (const stage of ['start', 'hash-chunk', 'copy-chunk', 'before-spawn']) {
  test(`deadline expiring at ${stage} yields TIMEOUT with zero launches`, async (t) => {
    const f = fixture(t), L = launcher(f.root), before = state(f);
    let reached = false;
    const r = await run(f, L, { timeoutMs: 500, onPreparationProgress: onceAt(stage, async () => { reached = true; await delay(650); }) });
    assert.equal(reached, true, 'the intended preparation stage must have been exercised');
    assert.equal(r.reason, 'TIMEOUT');
    assert.equal(L.launches(), 0);
    assert.deepEqual(trees(), []);
    assert.deepEqual(state(f), before);
  });
}

test('execution timer receives only the remaining part of the total deadline', async (t) => {
  const f = fixture(t), L = launcher(f.root, { hold: true });
  const started = performance.now();
  const r = await run(f, L, { timeoutMs: 1200, onPreparationProgress: onceAt('start', () => delay(700)) });
  const elapsed = performance.now() - started;
  assert.equal(r.reason, 'TIMEOUT');
  assert.equal(L.launches(), 1);
  assert.ok(elapsed >= 1100 && elapsed < 1650, `elapsed ${elapsed}`);
  assert.deepEqual(trees(), []);
});

test('no abort listeners during preparation and none left afterwards', async (t) => {
  const f = fixture(t), L = launcher(f.root), c = new AbortController(), counts = [];
  const r = await run(f, L, {
    signal: c.signal,
    onPreparationProgress: async () => { counts.push(getEventListeners(c.signal, 'abort').length); },
  });
  assert.equal(r.reason, 'PASSED');
  assert.equal(L.launches(), 1);
  assert.ok(counts.length > 0);
  assert.deepEqual([...new Set(counts)], [0]);
  assert.equal(getEventListeners(c.signal, 'abort').length, 0);
});

test('progress events carry only fixed stage names and byte counts', async (t) => {
  const f = fixture(t), L = launcher(f.root), events = [];
  const r = await run(f, L, { onPreparationProgress: async (e) => { events.push(e); } });
  assert.equal(r.reason, 'PASSED');
  for (const e of events) {
    assert.deepEqual(Object.keys(e).sort(), ['bytes', 'stage']);
    assert.match(e.stage, /^[a-z-]+$/);
    assert.ok(Number.isSafeInteger(e.bytes) && e.bytes >= 0);
  }
  assert.equal(events.at(-1).stage, 'before-spawn');
});

test('reads stay within 64 KiB chunks and large files are streamed', async (t) => {
  const f = fixture(t, { big: 5 * PREPARATION_CHUNK_BYTES + 123 }), L = launcher(f.root);
  const handle = await open(join(f.source, 'package.json'));
  const proto = Object.getPrototypeOf(handle);
  await handle.close();
  const originalRead = proto.read, lengths = [], events = [];
  proto.read = function (...args) {
    lengths.push(typeof args[2] === 'number' ? args[2] : Infinity);
    return originalRead.apply(this, args);
  };
  let r;
  try { r = await run(f, L, { onPreparationProgress: async (e) => { events.push(e); } }); }
  finally { proto.read = originalRead; }
  assert.equal(r.reason, 'PASSED');
  assert.ok(lengths.length >= 6, 'large file needs several reads');
  assert.ok(Math.max(...lengths) <= PREPARATION_CHUNK_BYTES);
  assert.ok(events.every((e) => e.bytes <= PREPARATION_CHUNK_BYTES));
  const copied = events.filter((e) => e.stage === 'copy-chunk').reduce((n, e) => n + e.bytes, 0);
  const expected = readdirSync(f.source).reduce((n, name) => n + statSync(join(f.source, name)).size, 0);
  assert.equal(copied, expected);
});

test('copied manifests are validated after the copy', async (t) => {
  const f = fixture(t), L = launcher(f.root), before = state(f);
  const r = await run(f, L, {
    onPreparationProgress: onceAt('copy-verify', () => writeFileSync(join(BASE, trees()[0], 'app', 'package.json'), 'changed')),
  });
  assert.equal(r.reason, 'SNAPSHOT_MANIFEST_MISMATCH');
  assert.equal(L.launches(), 0);
  assert.deepEqual(trees(), []);
  assert.deepEqual(state(f), before);
});

test('async treeHash is identical to sync treeHash (files, modes, empty, internal links)', async (t) => {
  const root = scratch(t), tree = join(root, 'tree');
  mkdirSync(join(tree, 'dir', 'deep'), { recursive: true });
  writeFileSync(join(tree, 'empty'), '');
  writeFileSync(join(tree, 'a.txt'), 'alpha'); chmodSync(join(tree, 'a.txt'), 0o444);
  writeFileSync(join(tree, 'run.sh'), '#!/bin/sh'); chmodSync(join(tree, 'run.sh'), 0o755);
  writeFileSync(join(tree, 'B'), 'upper'); writeFileSync(join(tree, '_u'), 'under'); writeFileSync(join(tree, 'a'), 'lower');
  writeFileSync(join(tree, 'dir', 'deep', 'secret.bin'), Buffer.from(Uint8Array.from({ length: 3 * PREPARATION_CHUNK_BYTES + 17 }, (_, i) => (i * 31 + 7) & 255)));
  chmodSync(join(tree, 'dir', 'deep', 'secret.bin'), 0o600);
  chmodSync(join(tree, 'dir'), 0o750);
  symlinkSync('a.txt', join(tree, 'link-file'));
  symlinkSync('dir/deep', join(tree, 'link-dir'));
  symlinkSync('../a.txt', join(tree, 'dir', 'up'));
  const first = treeHash(tree);
  assert.equal(await treeHashAsync(tree, farCheckpoint()), first);
  chmodSync(join(tree, 'a.txt'), 0o600);
  const second = treeHash(tree);
  assert.notEqual(second, first);
  assert.equal(await treeHashAsync(tree, farCheckpoint()), second);
  const empty = join(root, 'emptytree'); mkdirSync(empty);
  assert.equal(await treeHashAsync(empty, farCheckpoint()), treeHash(empty));
});

test('async treeHash rejects escaping links and special files like the sync one', async (t) => {
  const root = scratch(t), a = join(root, 'a'), b = join(root, 'b');
  mkdirSync(a); mkdirSync(b);
  symlinkSync('/etc/passwd', join(a, 'escape'));
  await assert.rejects(treeHashAsync(a, farCheckpoint()), { message: 'SNAPSHOT_LINK_ESCAPE' });
  assert.equal(spawnSync('/usr/bin/mkfifo', [join(b, 'pipe')]).status, 0);
  await assert.rejects(treeHashAsync(b, farCheckpoint()), { message: 'SPECIAL_FILE' });
});

test('async manifest reader enforces regular, single-link, max 16 MiB', async (t) => {
  const dir = scratch(t), cp = farCheckpoint();
  writeFileSync(join(dir, 'ok.json'), '{"a":1}');
  assert.equal((await manifestBytesAsync(dir, 'ok.json', cp)).toString(), '{"a":1}');
  writeFileSync(join(dir, 'limit.json'), ''); truncateSync(join(dir, 'limit.json'), MAX_MANIFEST_BYTES);
  assert.equal((await manifestBytesAsync(dir, 'limit.json', cp)).length, MAX_MANIFEST_BYTES);
  writeFileSync(join(dir, 'big.json'), ''); truncateSync(join(dir, 'big.json'), MAX_MANIFEST_BYTES + 1);
  symlinkSync('ok.json', join(dir, 'link.json'));
  writeFileSync(join(dir, 'h1.json'), 'x'); linkSync(join(dir, 'h1.json'), join(dir, 'h2.json'));
  assert.equal(spawnSync('/usr/bin/mkfifo', [join(dir, 'pipe.json')]).status, 0);
  mkdirSync(join(dir, 'dir.json'));
  for (const name of ['big.json', 'link.json', 'h1.json', 'h2.json', 'pipe.json', 'dir.json']) {
    await assert.rejects(manifestBytesAsync(dir, name, cp), { message: 'INVALID_MANIFEST_FILE' }, name);
  }
});

test('async copy keeps modes, empty files, nested dist; excludes only generated top-level and vcs/deps', async (t) => {
  const root = scratch(t), src = join(root, 'src'), dest = join(root, 'dest');
  const put = (rel, body = 'x') => { mkdirSync(join(src, rel, '..'), { recursive: true }); writeFileSync(join(src, rel), body); };
  put('exec.sh', '#!/bin/sh'); chmodSync(join(src, 'exec.sh'), 0o755);
  put('empty.txt', '');
  put('ro/file'); chmodSync(join(src, 'ro', 'file'), 0o444); chmodSync(join(src, 'ro'), 0o555);
  put('sub/dist/real.txt'); put('sub/test-results/real.txt');
  put('sub/node_modules/x.txt'); put('sub/.git/config');
  put('dist/x'); put('test-results/x'); put('playwright-report/x'); put('node_modules/x'); put('.git/.env');
  const before = treeHash(src);
  await copySourceAsync(src, dest, farCheckpoint());
  assert.deepEqual(readdirSync(dest, { recursive: true }).sort(),
    ['empty.txt', 'exec.sh', 'ro', 'ro/file', 'sub', 'sub/dist', 'sub/dist/real.txt', 'sub/test-results', 'sub/test-results/real.txt']);
  assert.equal(statSync(join(dest, 'exec.sh')).mode & 0o777, 0o755);
  assert.equal(statSync(join(dest, 'ro')).mode & 0o777, 0o555);
  assert.equal(statSync(join(dest, 'ro', 'file')).mode & 0o777, 0o444);
  assert.equal(statSync(join(dest, 'empty.txt')).size, 0);
  assert.equal(treeHash(src), before, 'source is never written');
});

test('async copy rejects symlink, special, hardlink and .env entries', async (t) => {
  const root = scratch(t);
  const cases = [
    ['SOURCE_LINK_OR_SPECIAL_FILE', (d) => symlinkSync('/etc/passwd', join(d, 'escape'))],
    ['SOURCE_LINK_OR_SPECIAL_FILE', (d) => symlinkSync('/etc', join(d, 'dirlink'))],
    ['SOURCE_LINK_OR_SPECIAL_FILE', (d) => assert.equal(spawnSync('/usr/bin/mkfifo', [join(d, 'pipe')]).status, 0)],
    ['SOURCE_HARDLINK', (d) => { writeFileSync(join(d, 'a.txt'), 'x'); linkSync(join(d, 'a.txt'), join(d, 'b.txt')); }],
    ['SOURCE_SECRET_FILE', (d) => writeFileSync(join(d, '.env.local'), 'FAKE_SECRET')],
  ];
  let i = 0;
  for (const [code, setup] of cases) {
    const src = join(root, `src${i}`);
    mkdirSync(src); writeFileSync(join(src, 'ok.txt'), 'ok'); setup(src);
    const before = readdirSync(src).sort();
    await assert.rejects(copySourceAsync(src, join(root, `dest${i}`), farCheckpoint()), { message: code }, code);
    assert.deepEqual(readdirSync(src).sort(), before);
    i++;
  }
});

test('optional browsers snapshot is verified; tampering is rejected before launch', async (t) => {
  const f = fixture(t, { browsers: true }), L = launcher(f.root);
  assert.equal((await run(f, L)).reason, 'PASSED');
  assert.equal(L.launches(), 1);
  writeFileSync(join(f.snapshot, 'browsers', 'chrome'), 'tampered');
  assert.equal((await run(f, L)).reason, 'SNAPSHOT_INTEGRITY');
  assert.equal(L.launches(), 1);
  assert.deepEqual(trees(), []);
});

test('sandboxArgs flags are unchanged', () => {
  const a = sandboxArgs({ app: '/a', snapshot: '/s', hosts: '/h', browsers: true });
  for (const flag of ['--unshare-all', '--die-with-parent', '--new-session', '--clearenv']) assert.ok(a.includes(flag), flag);
  const at = (...seq) => a.some((_, i) => seq.every((v, j) => a[i + j] === v));
  assert.ok(at('--cap-drop', 'ALL'));
  assert.ok(at('--ro-bind', '/s/node_modules', '/work/app/node_modules'));
  assert.ok(at('--ro-bind', '/s/browsers', '/browsers', '--setenv', 'PLAYWRIGHT_BROWSERS_PATH', '/browsers'));
  assert.deepEqual(a.slice(-3), ['/usr/bin/npm', 'run', 'check']);
  assert.ok(!sandboxArgs({ app: '/a', snapshot: '/s', hosts: '/h', browsers: false }).includes('/browsers'));
});

test('real bwrap smoke: copied tree keeps modes/empty files/nested dist; originals untouched', async (t) => {
  const probe = `import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
assert.equal(statSync('ro.txt').mode & 0o777, 0o444);
assert.equal(statSync('run.sh').mode & 0o777, 0o755);
assert.equal(statSync('src').mode & 0o777, 0o750);
assert.equal(statSync('empty.txt').size, 0);
assert.equal(readFileSync('src/dist/n.txt', 'utf8'), 'n');
`;
  const f = fixture(t, { probe, big: 3 * PREPARATION_CHUNK_BYTES + 5 });
  writeFileSync(join(f.source, 'ro.txt'), 'r'); chmodSync(join(f.source, 'ro.txt'), 0o444);
  writeFileSync(join(f.source, 'run.sh'), '#!/bin/sh'); chmodSync(join(f.source, 'run.sh'), 0o755);
  writeFileSync(join(f.source, 'empty.txt'), '');
  mkdirSync(join(f.source, 'src', 'dist'), { recursive: true });
  writeFileSync(join(f.source, 'src', 'dist', 'n.txt'), 'n');
  chmodSync(join(f.source, 'src'), 0o750);
  const before = state(f);
  const r = await runCheck({ source: f.source, snapshot: f.snapshot, timeoutMs: 20000 });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(trees(), []);
  assert.deepEqual(state(f), before);
});
const openHandlesWithin = (root) => readdirSync('/proc/self/fd').filter(fd=>{
  try { return readlinkSync('/proc/self/fd/'+fd).startsWith(root+'/'); } catch { return false; }
}).length;
for(const stage of ['hash-chunk','copy-chunk','copy-write'])test('abort at '+stage+' closes all fixture handles',async t=>{
  const f=fixture(t),L=launcher(f.root),c=new AbortController();
  let observedOpen=false;
  const r=await run(f,L,{signal:c.signal,onPreparationProgress:onceAt(stage,()=>{
    observedOpen=openHandlesWithin(f.root)>0;c.abort();
  })});
  assert.equal(observedOpen,true,'abort must occur while a fixture handle is open');
  assert.equal(r.reason,'CANCELLED');
  assert.equal(openHandlesWithin(f.root),0);
  assert.equal(openHandlesWithin(BASE),0,'temporary output handles must also close');
  assert.equal(getEventListeners(c.signal,'abort').length,0);
  assert.equal(L.launches(),0);assert.deepEqual(trees(),[]);
});
test('observer exception closes handles without leaking output',async t=>{
  const f=fixture(t),L=launcher(f.root);
  const r=await run(f,L,{onPreparationProgress:onceAt('copy-write',()=>{throw new Error('FAKE_SECRET');})});
  assert.equal(r.reason,'PREPARATION_FAILED');assert.ok(!JSON.stringify(r).includes('FAKE_SECRET'));
  assert.equal(openHandlesWithin(f.root),0);assert.equal(L.launches(),0);assert.deepEqual(trees(),[]);
  assert.equal(openHandlesWithin(BASE),0,'observer failure must close temporary output handles');
});
test('partial writes preserve copied content and zero-progress writes fail closed',async t=>{
  const f=fixture(t),L=launcher(f.root),before=state(f);
  const handle=await open(join(f.source,'package.json'));const proto=Object.getPrototypeOf(handle);await handle.close();
  const original=proto.write;let copied=false;
  proto.write=function(buffer,offset,length,position){return original.call(this,buffer,offset,Math.min(length,7),position);};
  try{
    const r=await run(f,L,{onPreparationProgress:onceAt('copy-verify',()=>{
      copied=true;assert.equal(treeHash(join(BASE,trees()[0],'app')),treeHash(f.source));
    })});
    assert.equal(r.reason,'PASSED');assert.equal(copied,true);
  }finally{proto.write=original;}
  assert.deepEqual(state(f),before);
  const g=fixture(t),M=launcher(g.root);
  proto.write=async()=>({bytesWritten:0});
  try{assert.equal((await run(g,M)).reason,'PREPARATION_FAILED');}finally{proto.write=original;}
  assert.equal(M.launches(),0);assert.equal(openHandlesWithin(g.root),0);assert.deepEqual(trees(),[]);
  assert.equal(openHandlesWithin(BASE),0,'failed writes must close temporary output handles');
});
