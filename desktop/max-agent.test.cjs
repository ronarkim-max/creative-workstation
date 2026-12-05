// MAX-AGENT-01 시험 — Max MCP 에이전트 파일 준비 · 5002 확인 · 다리만 붙고 에이전트가 없으면 에이전트 패치를 엶.
// 등급: 단위(임시 폴더·가짜 포트). 실제 Max 안에서 5002가 열리고 server.py가 붙는지는 실기기(PC 11-21: 원인 확인 — 다리만 있는 패치로는 5002가 닫혀 있었음).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');
const { prepareMaxAgent, portOpen, waitPort, MCP_PATCH } = require('./max-agent.cjs');
const { createAutoOpen } = require('./app-autoopen.cjs');

function dirs() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-maxagent-')), live = path.join(root, 'live-max'), src = path.join(root, 'maxmsp-mcp'), ag = path.join(src, 'MaxMSP_Agent')
  fs.mkdirSync(live, { recursive: true }); fs.mkdirSync(path.join(ag, 'node_modules', 'socket.io'), { recursive: true })
  fs.writeFileSync(path.join(live, MCP_PATCH), '{}'); fs.writeFileSync(path.join(ag, 'max_mcp.js'), 'a'); fs.writeFileSync(path.join(ag, 'max_mcp_v8_add_on.js'), 'bb')
  fs.writeFileSync(path.join(ag, 'node_modules', 'socket.io', 'package.json'), '{}')
  return { root, live, src, ag }
}

test('prepareMaxAgent: 없을 때만 패치 옆으로 복사(js 두 개 · socket.io) · 두 번째는 복사 없음 · 원본은 그대로', () => {
  const d = dirs()
  const r1 = prepareMaxAgent({ liveMax: d.live, src: d.src })
  assert.equal(r1.ok, true); assert.deepEqual(r1.copied, ['max_mcp.js', 'max_mcp_v8_add_on.js', 'node_modules'])
  assert.ok(fs.existsSync(path.join(d.live, 'node_modules', 'socket.io', 'package.json')))
  assert.deepEqual(prepareMaxAgent({ liveMax: d.live, src: d.src }).copied, [])
  fs.writeFileSync(path.join(d.ag, 'max_mcp.js'), 'new-version'); assert.deepEqual(prepareMaxAgent({ liveMax: d.live, src: d.src }).copied, ['max_mcp.js'])
  assert.equal(fs.readFileSync(path.join(d.ag, 'max_mcp.js'), 'utf8'), 'new-version')
})

test('prepareMaxAgent: 패치·에이전트 파일·socket.io가 없으면 정직한 이유', () => {
  const d = dirs()
  assert.match(prepareMaxAgent({ liveMax: path.join(d.root, 'nope'), src: d.src }).why, /creative_workstation_max_mcp\.maxpat가 없어요/)
  fs.rmSync(path.join(d.ag, 'max_mcp.js')); assert.match(prepareMaxAgent({ liveMax: d.live, src: d.src }).why, /max_mcp\.js/)
  const e = dirs(); fs.rmSync(path.join(e.ag, 'node_modules'), { recursive: true }); assert.match(prepareMaxAgent({ liveMax: e.live, src: e.src }).why, /socket\.io/)
})

test('portOpen · waitPort: 받는 포트는 참, 닫힌 포트는 시간 안에 거짓', async () => {
  const srv = net.createServer((s) => s.end()); await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  assert.equal(await portOpen(port, 1000), true)
  srv.close(); await new Promise((r) => setTimeout(r, 50))
  assert.equal(await waitPort(port, 600), false)
})

test('깨우기(max): 다리는 붙었는데 에이전트가 없으면(agent:false) 에이전트 패치를 한 번 열고 → 붙으면 ok', async () => {
  let n = 0, opened = 0, t = 0
  const runner = { exePath: () => 'C:\\Max.exe', run: () => {}, start: async () => ({ status: 'attached' }), openAgentPatch: () => { opened++; return { ok: true, detail: '' } } }
  const o = createAutoOpen({ runner, ensure: async () => (++n >= 3 ? { ok: true } : { ok: false, agent: false, detail: '5002 닫힘' }), read: () => null, write: () => {}, now: () => t, sleep: async (ms) => { t += ms } })
  assert.deepEqual(await o.wake('max', 60_000), { ok: true, woke: true })
  assert.equal(opened, 1)
  const bad = createAutoOpen({ runner: { ...runner, openAgentPatch: () => ({ ok: false, detail: 'socket.io가 없어요' }) }, ensure: async () => ({ ok: false, agent: false, detail: 'x' }), read: () => null, write: () => {}, now: () => t, sleep: async (ms) => { t += ms } })
  assert.match((await bad.wake('max', 60_000)).detail, /socket\.io가 없어요/)
})

test('mcpEnsure(max): 다리가 붙어도 5002가 닫혀 있으면 ok가 아님(agent:false · 이유) · 열려 있으면 ok', async () => {
  const c = require('./connections-mcp.cjs'), { maxBridge } = require('./connections-live-max.cjs')
  const orig = maxBridge.request
  maxBridge.request = async () => ({ status: 'ok' }) // 다리는 붙어 있음(시험 — 'mcp start'를 받음)
  try {
    c.setAgentPortWait(async () => false)
    const r = await c.mcpEnsure('max')
    assert.equal(r.ok, false); assert.equal(r.agent, false); assert.match(r.detail, /Max MCP 에이전트\(127\.0\.0\.1:5002\)가 안 켜져 있어요/)
    c.setAgentPortWait(async () => true)
    assert.deepEqual(await c.mcpEnsure('max'), { ok: true })
  } finally { maxBridge.request = orig; c.setAgentPortWait(null) }
})

test('TD-MCP-WAIT-01 mcpEnsure(td): 다리가 붙어도 TDMCP(13316)가 안 열리면 ok가 아님(이유) · 열리면 ok', async () => {
  const c = require('./connections-mcp.cjs'), { tdPicture } = require('./connections-td.cjs')
  const orig = tdPicture.request
  tdPicture.request = async () => ({ status: 'applied', detail: 'TDMCP on port 13316' })
  const asked = []
  try {
    c.setTdPortWait(async (port, ms) => { asked.push([port, ms]); return false })
    const r = await c.mcpEnsure('td')
    assert.equal(r.ok, false); assert.match(r.detail, /TDMCP, 127\.0\.0\.1:13316\)가 25초 안에 안 열렸어요/)
    assert.deepEqual(asked, [[13316, 25000]])
    c.setTdPortWait(async () => true)
    assert.deepEqual(await c.mcpEnsure('td'), { ok: true })
  } finally { tdPicture.request = orig; c.setTdPortWait(null) }
})
