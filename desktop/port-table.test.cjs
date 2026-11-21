// I119-B 포트 한 표 시험 — 표의 각 줄을 그 원본 파일의 상수와 대조 · 원본에 표에 없는 포트 상수가 생기면 실패 · 충돌 0(우리 쪽 두 곳이 같은 자리를 듣지 않음).
// I119-A loopback — 앱 시퀀서 OSC 인코더의 진짜 UDP 패킷이 OS loopback으로 받는 소켓에 닿는지 · 보낸 사건과 받은 사건을 seq로 짝지어 누락·중복 0.
// 등급: 단위(원본 대조) + loopback(진짜 UDP 소켓 — 받는 쪽은 시험 소켓, TD·Max 아님).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), dgram = require('node:dgram');
const { PORTS, portConflicts } = require('./port-table.cjs');
const { encodeSeqOsc } = require('./connections-seq.cjs');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('표의 각 줄 = 원본 파일의 그 상수(이름 = 번호 또는 이름: 번호)', () => {
  for (const r of PORTS) {
    const f = path.join(ROOT, r.file);
    if (!fs.existsSync(f)) { assert.equal(r.status, 'branch', `${r.file}가 없는데 다른 가지 표시가 없어요`); continue; }
    const src = read(r.file);
    const n = r.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:\\b${n}\\s*[:=]\\s*(?:[^,;\\n]*\\|\\|\\s*)?|['"]${n}['"]\\s*,\\s*|[:/])${r.port}\\b`);
    assert.ok(re.test(src) || src.includes(`:${r.port}`), `${r.file}에서 ${r.name} = ${r.port}를 못 찾음`);
    for (const g of r.alsoIn ?? []) assert.ok(new RegExp(`\\b${r.port}\\b`).test(read(g)), `${g}에 ${r.port}가 없음`);
  }
});

test('데스크톱 원본에 표에 없는 포트 상수가 없음(새 포트를 쓰면 이 표에 먼저)', () => {
  const known = new Set(PORTS.map((r) => r.port));
  const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.cjs') && !f.endsWith('.test.cjs'));
  const unknown = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8');
    for (const m of src.matchAll(/\b(?:[A-Z_]*PORTS?|port)\s*[:=]\s*(?:[^,;\n]*\|\|\s*)?(\d{4,5})\b/g)) if (!known.has(Number(m[1]))) unknown.push(`${f}:${m[1]}`);
    for (const m of src.matchAll(/\b(touchdesigner|max):\s*(\d{4,5})\b/g)) if (!known.has(Number(m[2]))) unknown.push(`${f}:${m[2]}`);
  }
  assert.deepEqual(unknown, []);
});

test('충돌 0 · 충돌 판정이 진짜로 잡음(우리 둘이 같은 자리 · 듣는 자리로 보냄)', () => {
  assert.deepEqual(portConflicts(), []);
  const two = portConflicts([...PORTS, { port: 7414, proto: 'udp', side: 'listen', file: 'x', name: 'X', what: '새 받기' }]);
  assert.equal(two.length, 1); assert.match(two[0].why, /2곳/);
  const self = portConflicts([...PORTS, { port: 7411, proto: 'udp', side: 'target', file: 'x', name: 'X', what: '보냄' }]);
  assert.match(self[0].why, /되돌아옴/);
  assert.deepEqual(portConflicts([...PORTS, { port: 7411, proto: 'tcp', side: 'listen', file: 'x', name: 'X', what: '다른 프로토콜' }]), []);
  // TD-BACK-01(7414)이 들어와도 겹치지 않음(가지 claude/artwork-tidewell)
  assert.ok(PORTS.some((r) => r.port === 7414 && r.side === 'listen'));
});

test('I119-A loopback UDP: 인코더 패킷 ↔ 받은 패킷을 seq로 짝지음 — 누락·중복 0, 같은 시계 실측', async () => {
  const rx = dgram.createSocket('udp4'), tx = dgram.createSocket('udp4');
  await new Promise((r) => rx.bind(0, '127.0.0.1', r));
  const port = rx.address().port, sent = new Map(), got = new Map();
  let dup = 0;
  rx.on('message', (b) => { const at = process.hrtime.bigint(); const seq = Math.round(b.readFloatBE(b.length - 4)); if (got.has(seq)) dup++; else got.set(seq, at); });
  const N = 64;
  for (let i = 0; i < N; i++) { const p = encodeSeqOsc('/cw/seq/i119', [i]); sent.set(i, process.hrtime.bigint()); await new Promise((r) => tx.send(p, port, '127.0.0.1', r)); }
  const t0 = Date.now(); while (got.size < N && Date.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10));
  rx.close(); tx.close();
  assert.equal(dup, 0); assert.equal(got.size, N);
  const ms = [...got].map(([i, at]) => Number(at - sent.get(i)) / 1e6);
  assert.ok(ms.every((x) => x >= 0 && x < 1000), JSON.stringify(ms.slice(0, 5)));
});
