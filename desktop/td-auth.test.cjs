// TD-TOKEN-01: TD 허가(출입증·등록 정보)를 암호화해 기억 — 가짜 safeStorage(진짜 DPAPI 아님) · 가짜 허브 프로세스. 등급: fake.
// 진짜 PC 확인(한 번 허가 → 앱 다시 켬 → 창 없이 연결)은 USER_ACTION_QUEUE.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { createTdAuthStore } = require('./td-auth.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-tdauth-'));
process.env.CW_UV = path.join(dir, 'uv'); process.env.CW_BLENDER_MCP_DIR = dir;
const hubModule = require('./mcp-hub.cjs');

/** 가짜 safeStorage: 앞에 표지를 붙이고 뒤집음(평문이 그대로 파일에 남지 않는지 볼 수 있게) */
const fakeSafe = (on = true) => ({
  isEncryptionAvailable: () => on,
  encryptString: (t) => Buffer.concat([Buffer.from('ENC1'), Buffer.from(t, 'utf8').reverse()]),
  decryptString: (b) => { if (b.subarray(0, 4).toString() !== 'ENC1') throw new Error('bad'); return Buffer.from(b.subarray(4)).reverse().toString('utf8'); },
});
const FAKE = { tokens: { access_token: 'fake-access', token_type: 'Bearer', refresh_token: 'fake-refresh' }, client: { client_id: 'fake-client' } };
const fileIn = (name) => path.join(fs.mkdtempSync(path.join(dir, name)), 'td-mcp-auth.bin');

test('TD-TOKEN-01 저장소: 암호화해 쓰고 다시 읽음 · 파일에 평문 없음 · 상태 글에 값 없음', () => {
  const file = fileIn('ok-'), s = createTdAuthStore({ file, fs, safe: fakeSafe() });
  assert.equal(s.load(), null);
  assert.equal(s.save(FAKE), true);
  const raw = fs.readFileSync(file).toString('latin1');
  assert.ok(!raw.includes('fake-access') && !raw.includes('fake-refresh'), '평문 출입증이 파일에 있음');
  assert.deepEqual(s.load(), FAKE);
  const st = s.status();
  assert.equal(st.mode, 'saved');
  assert.ok(!JSON.stringify(st).includes('fake'), '상태에 값이 새어 나옴');
});

test('TD-TOKEN-01 저장소: 암호화를 못 쓰면 아무 파일도 안 씀(평문 금지) · 메모리만이라고 알림', () => {
  const file = fileIn('off-'), s = createTdAuthStore({ file, fs, safe: fakeSafe(false) });
  assert.equal(s.save(FAKE), false);
  assert.equal(fs.existsSync(file), false);
  assert.equal(s.load(), null);
  assert.equal(s.status().mode, 'memory');
  const none = createTdAuthStore({ file, fs, safe: undefined }); // safeStorage가 없는 실행(시험 묶음 등)
  assert.equal(none.save(FAKE), false); assert.equal(fs.existsSync(file), false); assert.equal(none.status().mode, 'memory');
});

test('TD-TOKEN-01 저장소: 지우기 = 파일 없앰 · 깨진 파일은 버리고 없는 것으로(다시 한 번 허가)', () => {
  const file = fileIn('forget-'), s = createTdAuthStore({ file, fs, safe: fakeSafe() });
  s.save(FAKE);
  assert.equal(s.forget(), true); assert.equal(fs.existsSync(file), false); assert.equal(s.forget(), false);
  fs.writeFileSync(file, 'not encrypted at all');
  assert.equal(s.load(), null); assert.equal(fs.existsSync(file), false); assert.match(s.status().text, /깨져/);
  fs.writeFileSync(file, fakeSafe().encryptString(JSON.stringify({ tokens: { nope: 1 } })));
  assert.equal(s.load(), null, '모양이 틀린 기록은 없는 것');
  fs.writeFileSync(file, fakeSafe().encryptString('[1,2]'));
  assert.equal(s.load(), null);
});

function fakeHub(onLine) {
  const kids = [];
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    child.kill = () => { child.emit('exit', null); };
    let b = '';
    child.stdin.setEncoding('utf8');
    child.stdin.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const l = b.slice(0, i); b = b.slice(i + 1); onLine(JSON.parse(l), (o) => child.stdout.write(JSON.stringify(o) + '\n')); } });
    kids.push(child);
    return child;
  };
  return { spawnImpl, kids };
}
const tick = (ms = 15) => new Promise((r) => setTimeout(r, ms));

test('TD-TOKEN-01 허브: 띄우자마자 기억한 허가를 첫 줄로 · 허브가 돌려준 새 허가를 암호화해 둠 · 지우기는 허브에도 알림', async () => {
  const file = fileIn('hub-'), store = createTdAuthStore({ file, fs, safe: fakeSafe() });
  store.save(FAKE);
  const seen = [];
  const { spawnImpl } = fakeHub((m, reply) => {
    seen.push(m);
    if (m.server === 'blender') { reply({ store: 'td-auth', data: null }); reply({ id: m.id, ok: true, tools: [] }); }
    if (m.server === 'td') { reply({ store: 'td-auth', data: { tokens: { access_token: 'new-access', token_type: 'Bearer' }, client: FAKE.client } }); reply({ id: m.id, ok: true, tools: [] }); }
  });
  const hub = hubModule.createHub({ spawnImpl, auth: store });
  try {
    const r = await hub.request({ server: 'td', list: true }, 2000);
    assert.equal(r.ok, true);
    assert.deepEqual(seen[0], { auth: FAKE, persist: true }, '첫 줄 = 기억한 허가');
    assert.equal(seen[1].server, 'td');
    await tick();
    assert.equal(store.load().tokens.access_token, 'new-access');
    assert.equal(hub.authStatus().mode, 'saved');
    assert.equal(hub.forgetTd(), true);
    await tick();
    assert.deepEqual(seen.at(-1), { auth: null, persist: true, drop: 'td' });
    assert.equal(fs.existsSync(file), false);
    // 허브가 '기억한 것 거절됨'으로 지우라고 하면(data null) 지움
    store.save(FAKE);
    await hub.request({ server: 'blender', list: true }, 2000); await tick();
    assert.equal(fs.existsSync(file), false, '거절된 허가를 지우지 않음');
  } finally { hub.stop(); }
});

test('TD-TOKEN-01 허브: 저장소가 없으면 첫 줄 없음(예전처럼 메모리만) · 허브의 store 줄도 무시', async () => {
  const seen = [];
  const { spawnImpl } = fakeHub((m, reply) => { seen.push(m); reply({ store: 'td-auth', data: FAKE }); reply({ id: m.id, ok: true, tools: [] }); });
  const hub = hubModule.createHub({ spawnImpl });
  try {
    const r = await hub.request({ server: 'td', list: true }, 2000);
    assert.equal(r.ok, true); assert.equal(seen.length, 1); assert.equal(seen[0].server, 'td');
    assert.equal(hub.authStatus().mode, 'memory'); assert.equal(hub.forgetTd(), false);
  } finally { hub.stop(); }
});

test('TD-TOKEN-01 화면 채널(tdAuth): status·forget만 · 값 없음', () => {
  const c = require('./connections-mcp.cjs');
  const file = fileIn('conn-'), store = createTdAuthStore({ file, fs, safe: fakeSafe() });
  c.setTdAuthStore(store);
  store.save(FAKE);
  assert.equal(c.tdAuth({ action: 'status' }).mode, 'saved');
  assert.ok(!JSON.stringify(c.tdAuth({ action: 'status' })).includes('fake'));
  assert.equal(c.tdAuth({ action: 'nope' }).status, 'rejected');
  assert.equal(c.tdAuth(undefined).status, 'rejected');
  const f = c.tdAuth({ action: 'forget' });
  assert.equal(f.status, 'applied'); assert.match(f.detail, /지웠어요/); assert.equal(fs.existsSync(file), false);
  c.setTdAuthStore(null);
});
