// 독립 검토 PK-02 #1(총괄 고침): Blender MCP 짓기 뒤 "새 그림"의 기준은 짓기가 **끝난 뒤** 장 번호.
// 짓는 도중 한 장이 오고 그 뒤 멈추면(실제 PC 결함 모양) 'ready'라고 하면 안 된다. 진짜 mcpBuild·진짜 7422 그림 서버 + 가짜 uv(허브)·가짜 Blender 다리.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-mcpb-'));
const server = path.join(dir, 'blender-lab-server'); fs.mkdirSync(server);
// 가짜 uv: 허브처럼 한 줄 JSON을 받아 HUB_DELAY_MS 뒤 성공 답(짓기 시간 흉내)
const uv = path.join(dir, 'uv');
fs.writeFileSync(uv, `#!/usr/bin/env node\nlet b='';process.stdin.setEncoding('utf8');process.stdin.on('data',d=>{b+=d;let i;while((i=b.indexOf('\\n'))>=0){const l=b.slice(0,i);b=b.slice(i+1);const m=JSON.parse(l);setTimeout(()=>process.stdout.write(JSON.stringify({id:m.id,ok:true,text:'built',isError:false})+'\\n'),Number(process.env.HUB_DELAY_MS||300));}});\n`, { mode: 0o755 });
process.env.CW_UV = uv; process.env.CW_BLENDER_MCP_DIR = server;
const c = require('./connections.cjs');
c.setPictureWaits({ firstMs: 400, againMs: 400, askMs: 300 });

const raw = () => { const body = Buffer.alloc(4 + 16 * 16 * 4); body.writeUInt16BE(16, 0); body.writeUInt16BE(16, 2); const h = Buffer.alloc(8); h.write('CWR1'); h.writeUInt32BE(body.length, 4); return Buffer.concat([h, body]); };
const ack = (id, data) => { const b = Buffer.from(JSON.stringify({ v: 1, ack: id, status: 'applied', detail: '', ...(data ? { data } : {}) })); const h = Buffer.alloc(8); h.write('CWK1'); h.writeUInt32BE(b.length, 4); return Buffer.concat([h, b]); };

/** 가짜 다리: mcp start·picture reset/status에 답, onCmd로 장 보내기 조절 */
async function bridge(onCmd) {
  await c.startBlenderPicture(() => {});
  const s = await new Promise((ok) => { const x = net.connect(7422, '127.0.0.1', () => ok(x)); });
  let buf = Buffer.alloc(0);
  s.on('data', (d) => { buf = Buffer.concat([buf, d]); while (buf.length >= 8) { const n = buf.readUInt32BE(4); if (buf.length < 8 + n) break; const j = JSON.parse(buf.toString('utf8', 8, 8 + n)); buf = buf.subarray(8 + n); onCmd(j, s); } });
  await new Promise((r) => setTimeout(r, 50));
  return s;
}

test('짓는 도중 한 장만 오고 그 뒤 멈추면 ready가 아니다(reset → 이유)', { skip: process.platform === 'win32' }, async () => {
  const s = await bridge((j, sock) => {
    if (j.mcp === 'start') { sock.write(ack(j.ack)); setTimeout(() => sock.write(raw()), 100); return } // 짓는 중(허브 300ms 안) 한 장
    if (j.picture) sock.write(ack(j.ack, j.picture === 'status' ? { picture: { fails: 2, error: 'boom', retry_in: 1 }, timer: { fails: 0 }, framesDrawn: 3, framesSent: 1, scene: 'CW_Probe' } : { picture: { fails: 0 } }));
  });
  try {
    s.write(raw()); await new Promise((r) => setTimeout(r, 50)); // 짓기 전에도 그림이 왔음
    const r = await c.mcpBuild({ build: 'probe-test' });
    assert.equal(r.status, 'applied');
    assert.notEqual(r.picture.state, 'ready', `짓는 도중 장으로 ready라고 함: ${JSON.stringify(r.picture)}`);
    assert.equal(r.picture.state, 'no-frames'); assert.match(r.picture.reason, /boom/); assert.doesNotMatch(r.picture.reason, /짓기 전에도/);
  } finally { s.destroy(); c.stopBlenderPicture(); c.stopMcp(); }
});

test('짓기가 끝난 뒤 새 장이 오면 ready', { skip: process.platform === 'win32' }, async () => {
  let done = false;
  const s = await bridge((j, sock) => { if (j.mcp === 'start') { sock.write(ack(j.ack)); setTimeout(() => { done = true; sock.write(raw()) }, 450) } });
  try {
    const r = await c.mcpBuild({ build: 'probe-test' });
    assert.ok(done); assert.equal(r.picture.state, 'ready');
  } finally { s.destroy(); c.stopBlenderPicture(); c.stopMcp(); }
});
