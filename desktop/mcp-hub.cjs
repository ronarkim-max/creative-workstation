'use strict';
// BACKGROUND-BUILD-01 (사용자 2026-11-08 19:16): 앱이 MCP로 뒤에서 짓는다 — 화면을 누르지 않는다.
// 데스크톱 본체가 integrations/mcp_hub.py를 한 번 띄우고(uv run --directory <blender-lab-server> python mcp_hub.py),
// 한 줄 JSON으로 요청·답을 주고받는다. 렌더러는 코드를 보내지 못하고, 앱에 들어 있는 짓기 파일의 이름만 고른다.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

/**
 * 앱에 들어 있는 짓기 파일(이름 → integrations 안 경로). 새 짓기는 여기에 더한다(사람이 검토한 코드만).
 * undo = 그 짓기가 만든 것만 지우는 파일(MCP-UNDO-01 — 앱 실행 취소 한 번). Max는 짓기 파일의 varnames를 지움.
 * into = 어디에 짓나(MCP-COPY-01, 사용자 2026-11-08): 'own' = 앱이 새로 만든 시험 장면(새 Blender 장면·/cw_probe 안 tree_*·우리 기본 패치) → 바로 짓는다.
 *   사용자 작품 파일에 짓는 짓기는 복사본에 짓고 결과만 여는 길이 생기기 전까지 넣지 않는다(mcpBuild가 'own'만 받음).
 */
const BUILDS = Object.freeze({
  'tree-test': { target: 'blender', file: path.join('tree', 'tree_blender.py'), undo: path.join('tree', 'tree_blender_off.py'), into: 'own', label: '세계수(시험) Blender 장면' },
  'tree-test-td': { target: 'td', file: path.join('tree', 'tree_td.py'), undo: path.join('tree', 'tree_td_off.py'), into: 'own', label: '세계수(시험) TD 움직임·이펙트' },
  // Max MCP에는 코드 실행 도구가 없다 → 구조 도구 순서(make_tree_maxpat.py가 씀). creative_workstation_max_mcp.maxpat 안에서 짓는다.
  'tree-test-max': { target: 'max', file: path.join('tree', 'tree_max_build.json'), into: 'own', label: '세계수(시험) Max 소리' },
});

/** TDMCP의 코드 실행 도구(1.1.56 도구 목록에서 확인 — 허브의 schema 목록으로 다시 확인할 수 있음). */
const TD_CODE_TOOL = Object.freeze({ tool: 'execute_code', arg: 'code' });

function integrationsDir() {
  for (const d of [path.join(__dirname, '..', '..', 'integrations'), path.join(__dirname, '..', 'integrations')]) {
    if (fs.existsSync(path.join(d, 'mcp_hub.py'))) return d;
  }
  return null;
}
const blenderServerDir = () => process.env.CW_BLENDER_MCP_DIR || path.join(os.homedir(), 'Documents', 'Creative-Workstation', 'mcp', 'blender-lab-server');
function findUv() {
  if (process.env.CW_UV) return process.env.CW_UV;
  try {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['uv'], { timeout: 4000, windowsHide: true, encoding: 'utf8' });
    const first = (r.stdout || '').split(/\r?\n/).find((l) => l.trim());
    if (r.status === 0 && first) return first.trim();
  } catch { /* fall through */ }
  return null;
}

function createHub({ spawnImpl = spawn } = {}) {
  let child = null, buf = '', nextId = 1, hello = null, lastError = '', notice = '';
  const waiting = new Map();
  const failAll = (why) => { for (const [, w] of waiting) { clearTimeout(w.timer); w.resolve({ ok: false, error: why }); } waiting.clear(); };
  function start() {
    if (child) return true;
    const dir = integrationsDir(), uv = findUv(), server = blenderServerDir();
    if (!dir) { lastError = 'integrations 폴더(mcp_hub.py)를 못 찾았어요'; return false; }
    if (!uv) { lastError = 'uv를 못 찾았어요(MCP 서버를 돌리는 도구)'; return false; }
    if (!fs.existsSync(server)) { lastError = `Blender MCP 서버 폴더가 없어요: ${server}`; return false; }
    child = spawnImpl(uv, ['run', '--directory', server, 'python', path.join(dir, 'mcp_hub.py')], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PYTHONUTF8: '1' } });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let msg; try { msg = JSON.parse(line); } catch { continue; }
        if (msg && msg.hello) { hello = msg; continue; }
        if (msg && typeof msg.notice === 'string') { notice = String(msg.text || msg.notice).slice(0, 200); continue; }
        const w = msg && waiting.get(msg.id);
        if (w) { waiting.delete(msg.id); clearTimeout(w.timer); w.resolve(msg); }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (t) => { lastError = String(t).slice(-600); });
    child.on('exit', (code) => { child = null; hello = null; failAll(`MCP 허브가 멈췄어요(${code}) ${lastError}`.trim()); });
    child.on('error', (e) => { lastError = String(e && e.message || e); });
    return true;
  }
  function request(body, timeoutMs = 130000) {
    if (!start()) return Promise.resolve({ ok: false, error: lastError });
    const id = nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => { waiting.delete(id); resolve({ ok: false, error: '시간 안에 답이 없어요' }); }, timeoutMs);
      waiting.set(id, { resolve, timer });
      child.stdin.write(JSON.stringify({ id, ...body }) + '\n');
    });
  }
  function stop() { if (child) { try { child.stdin.end(); child.kill(); } catch { /* already gone */ } child = null; } }
  return { request, stop, status: () => ({ running: !!child, ready: !!hello, lastError, notice }) };
}

module.exports = { BUILDS, TD_CODE_TOOL, createHub, integrationsDir, blenderServerDir, findUv };
