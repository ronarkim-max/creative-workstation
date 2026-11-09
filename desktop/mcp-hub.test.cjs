// PK-18 MCP 짓기 거래(허브 쪽): 보낸 뒤 시간 초과·허브가 멈춤 = "됐는지 모름"(unknown, 거절 아님) · 보내기 전 실패는 unknown 아님 ·
// 포기한 뒤에 온 답은 기록(정말 끝났는지 나중에 앎) · 들어 있는 짓기는 모두 into:'own'(사용자 원본 파일 짓기 없음).
// 가짜 허브 프로세스(spawnImpl) — 진짜 uv·MCP 서버 아님. 등급: fake.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-hub-'));
process.env.CW_UV = path.join(dir, 'uv'); process.env.CW_BLENDER_MCP_DIR = dir;
const hubModule = require('./mcp-hub.cjs');

/** 가짜 허브: 받은 줄마다 onLine(msg, reply)를 부른다 */
function fakeSpawn(onLine) {
  const kids = [];
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    child.kill = () => { child.emit('exit', null); };
    let b = '';
    child.stdin.setEncoding('utf8');
    child.stdin.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const l = b.slice(0, i); b = b.slice(i + 1); onLine(JSON.parse(l), (o) => child.stdout.write(JSON.stringify(o) + '\n'), child); } });
    kids.push(child);
    return child;
  };
  return { spawnImpl, kids };
}
const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));

test('PK-18 허브: 보낸 뒤 시간 안에 답이 없으면 unknown(어디까지 됐는지 모름) · 늦게 온 답은 late에 남음', async () => {
  let held = null;
  const { spawnImpl } = fakeSpawn((m, reply) => { held = () => reply({ id: m.id, ok: true, text: 'built', isError: false }); });
  const hub = hubModule.createHub({ spawnImpl });
  try {
    const r = await hub.request({ server: 'blender', tool: 'execute_blender_code', args: { code: '' }, opId: 'op-1' }, 40);
    assert.equal(r.ok, false); assert.equal(r.unknown, true);
    assert.match(r.error, /어디까지 됐는지 몰라요/);
    held(); await tick();
    const late = hub.status().late;
    assert.equal(late.length, 1); assert.equal(late[0].ok, true); assert.equal(late[0].opId, 'op-1'); assert.equal(late[0].server, 'blender');
  } finally { hub.stop(); }
});

test('PK-18 허브: 짓는 중 허브가 멈추면 기다리던 짓기는 unknown(묶음 중간 죽음) · 다음 요청은 새 허브로', async () => {
  const { spawnImpl, kids } = fakeSpawn((m, reply, child) => { if (m.die) setTimeout(() => child.emit('exit', 3), 5); else reply({ id: m.id, ok: true, text: 'ok' }); });
  const hub = hubModule.createHub({ spawnImpl });
  try {
    const r = await hub.request({ server: 'max', steps: [], die: true }, 2000);
    assert.equal(r.unknown, true); assert.match(r.error, /MCP 허브가 멈췄어요\(3\)/); assert.match(r.error, /어디까지 됐는지 몰라요/);
    const again = await hub.request({ server: 'max', list: true }, 2000);
    assert.equal(again.ok, true); assert.equal(kids.length, 2);
  } finally { hub.stop(); }
});

test('PK-18 허브: 보내기 전 실패(허브를 못 띄움)는 unknown이 아님 — 아무것도 보내지 않았음', async () => {
  const saved = process.env.CW_BLENDER_MCP_DIR;
  process.env.CW_BLENDER_MCP_DIR = path.join(dir, 'no-such-server');
  try {
    const hub = hubModule.createHub({ spawnImpl: () => { throw new Error('must not spawn'); } });
    const r = await hub.request({ server: 'blender', list: true }, 100);
    assert.equal(r.ok, false); assert.notEqual(r.unknown, true); assert.match(r.error, /서버 폴더가 없어요/);
  } finally { process.env.CW_BLENDER_MCP_DIR = saved; }
});

test('PK-18 짓기 목록: 모두 앱이 만든 시험 장면(into:own)이고 되돌릴 길이 있음 — 사용자 원본 파일 짓기는 사본 길(MCP-COPY-01) 전엔 없음', () => {
  assert.deepEqual(hubModule.ownOnly(), []);
  assert.deepEqual(hubModule.ownOnly({ a: { into: 'own' }, b: { into: 'user-file' } }), ['b']);
  for (const [id, b] of Object.entries(hubModule.BUILDS)) {
    const integrations = hubModule.integrationsDir();
    assert.ok(fs.existsSync(path.join(integrations, b.file)), `${id} 짓기 파일`);
    if (b.target === 'max') assert.ok(Array.isArray(JSON.parse(fs.readFileSync(path.join(integrations, b.file), 'utf8')).varnames), `${id} 지울 이름 목록`);
    else assert.ok(b.undo && fs.existsSync(path.join(integrations, b.undo)), `${id} 되돌리기 파일`);
  }
});
