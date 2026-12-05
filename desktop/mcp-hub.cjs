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
 * into = 어디에 짓나(MCP-COPY-01, 사용자 2026-11-08): 'own' = 앱이 새로 만든 시험 장면(새 Blender 장면·/cw_probe 안 probe_*·우리 기본 패치) → 바로 짓는다.
 *   사용자 작품 파일에 짓는 짓기는 복사본에 짓고 결과만 여는 길이 생기기 전까지 넣지 않는다(mcpBuild가 'own'만 받음).
 */
const BUILDS = Object.freeze({
  'probe-test': { target: 'blender', file: path.join('probe-build', 'probe_blender.py'), undo: path.join('probe-build', 'probe_blender_off.py'), into: 'own', label: '시험 짓기 · Blender 장면' },
  'probe-test-td': { target: 'td', file: path.join('probe-build', 'probe_td.py'), undo: path.join('probe-build', 'probe_td_off.py'), into: 'own', label: '시험 짓기 · TD 그림' },
  // Max MCP에는 코드 실행 도구가 없다 → 구조 도구 순서(JSON). creative_workstation_max_mcp.maxpat 안에서 짓는다.
  'probe-test-max': { target: 'max', file: path.join('probe-build', 'probe_max_build.json'), into: 'own', label: '시험 짓기 · Max 값 상자' },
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
/** V1-SETUP-02: 설치 프로그램이 MCP 도구(uv·Python 3.12)를 놓는 곳 — 다른 PC에는 PATH에 uv가 없다. */
const mcpToolsDir = () => process.env.CW_MCP_TOOLS_DIR || path.join(os.homedir(), 'Documents', 'Creative-Workstation', 'mcp', '_tools');
function findUv() {
  if (process.env.CW_UV) return process.env.CW_UV;
  const kit = path.join(mcpToolsDir(), process.platform === 'win32' ? 'uv.exe' : 'uv');
  if (fs.existsSync(kit)) return kit;
  try {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['uv'], { timeout: 4000, windowsHide: true, encoding: 'utf8' });
    const first = (r.stdout || '').split(/\r?\n/).find((l) => l.trim());
    if (r.status === 0 && first) return first.trim();
  } catch { /* fall through */ }
  return null;
}
const venvPython = (dir) => path.join(dir, '.venv', process.platform === 'win32' ? 'Scripts' : 'bin', process.platform === 'win32' ? 'python.exe' : 'python');
/**
 * V1-SETUP-02: 허브를 무엇으로 띄우나. 서버의 .venv Python이 있으면 그것으로 바로(네트워크·uv 필요 없음 — 설치 프로그램이 오프라인으로 만든 venv),
 * 없으면 예전처럼 uv run. 둘 다 없으면 null + 이유. PATH 앞에 uv 폴더를 붙여 허브가 띄우는 하위 서버도 uv를 찾게 한다.
 */
function venvAlive(dir) {
  // .venv의 바탕 Python(pyvenv.cfg home)이 사라졌으면(uv Python 갱신 등) 그 venv는 못 뜸 → uv run으로
  try { const m = /^home\s*=\s*(.+)$/m.exec(fs.readFileSync(path.join(dir, '.venv', 'pyvenv.cfg'), 'utf8')); return !m || fs.existsSync(m[1].trim()); } catch { return true; }
}
function hubCommand(server, script) {
  const py = venvPython(server), uv = findUv();
  const env = { ...process.env, PYTHONUTF8: '1' };
  if (uv && path.dirname(uv) === mcpToolsDir()) { const k = Object.keys(env).find((x) => x.toUpperCase() === 'PATH') || 'PATH'; env[k] = path.dirname(uv) + path.delimiter + (env[k] || ''); }
  if (uv) env.CW_UV = uv;
  if (fs.existsSync(py) && venvAlive(server)) return { cmd: py, args: [script], env };
  if (uv) return { cmd: uv, args: ['run', '--directory', server, 'python', script], env };
  return null;
}

/**
 * PK-18: 보낸 뒤의 실패(시간 초과·허브가 멈춤)는 "안 됨"이 아니라 "됐는지 모름" — 그 프로그램은 이미 짓기 일부를 했을 수 있다.
 * 답에 unknown:true와 이 문구를 넣는다(앱 external-tx.ts BUILD_UNKNOWN이 이 문구로 알아봄 — 바꾸면 거기도).
 * 보내기 전 실패(허브를 못 띄움)는 unknown이 아니다(아무것도 보내지 않음).
 */
const UNKNOWN_TEXT = '보낸 뒤라 그 프로그램에서 어디까지 됐는지 몰라요';
const LATE_KEEP = 20;

/**
 * TD-TOKEN-01: auth = desktop/td-auth.cjs 저장소(없으면 예전처럼 메모리만). 허브를 띄우자마자 첫 줄로 기억한 TD 허가를 넘기고
 * ({"auth": {...}|null, "persist": bool}), 허브가 새 출입증을 받으면 {"store": "td-auth", "data": ...}로 돌려줘 암호화해 둔다. 값은 적지 않는다.
 */
function createHub({ spawnImpl = spawn, auth = null } = {}) {
  let child = null, buf = '', nextId = 1, hello = null, lastError = '', notice = '';
  const waiting = new Map();
  /** 시간 초과로 포기한 뒤에 온 답(최근 LATE_KEEP개) — 정말 끝났는지 나중에 알 수 있게(작업 기록·상태에 보임) */
  const gaveUp = new Map(), late = [];
  const failAll = (why) => { for (const [id, w] of waiting) { clearTimeout(w.timer); w.resolve({ ok: false, unknown: true, error: `${why} — ${UNKNOWN_TEXT}`, id }); } waiting.clear(); gaveUp.clear(); };
  function start() {
    if (child) return true;
    const dir = integrationsDir(), server = blenderServerDir();
    if (!dir) { lastError = 'integrations 폴더(mcp_hub.py)를 못 찾았어요'; return false; }
    if (!fs.existsSync(server)) { lastError = `Blender MCP 서버 폴더가 없어요: ${server}`; return false; }
    const run = hubCommand(server, path.join(dir, 'mcp_hub.py'));
    if (!run) { lastError = 'uv도 MCP 서버의 Python(.venv)도 못 찾았어요 — Renat Table 설치 프로그램을 다시 실행하면 채워져요'; return false; }
    child = spawnImpl(run.cmd, run.args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: run.env });
    if (auth) { try { child.stdin.write(JSON.stringify({ auth: auth.load(), persist: !!auth.available() }) + '\n'); } catch { /* 허브가 바로 죽음 — exit가 알림 */ } }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let msg; try { msg = JSON.parse(line); } catch { continue; }
        if (msg && msg.hello) { hello = msg; continue; }
        if (msg && msg.store === 'td-auth') { if (auth) { try { auth.save(msg.data === null ? null : msg.data); } catch { /* 저장 실패 — 다음에 다시 허가 */ } } continue; }
        if (msg && typeof msg.notice === 'string') { notice = String(msg.text || msg.notice).slice(0, 200); continue; }
        const w = msg && waiting.get(msg.id);
        if (w) { waiting.delete(msg.id); clearTimeout(w.timer); w.resolve(msg); }
        else if (msg && gaveUp.has(msg.id)) {
          const body = gaveUp.get(msg.id); gaveUp.delete(msg.id);
          late.push({ id: msg.id, at: Date.now(), ok: !!msg.ok && !msg.isError, ...(body.opId ? { opId: body.opId } : {}), server: body.server, text: String(msg.error || msg.text || '').slice(0, 300) });
          if (late.length > LATE_KEEP) late.splice(0, late.length - LATE_KEEP);
        }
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
      const timer = setTimeout(() => {
        waiting.delete(id); gaveUp.set(id, { server: body.server, opId: body.opId });
        if (gaveUp.size > LATE_KEEP) gaveUp.delete(gaveUp.keys().next().value);
        resolve({ ok: false, unknown: true, error: `시간 안에 답이 없어요(${Math.round(timeoutMs / 1000)}초) — ${UNKNOWN_TEXT}`, id });
      }, timeoutMs);
      waiting.set(id, { resolve, timer });
      child.stdin.write(JSON.stringify({ id, ...body }) + '\n');
    });
  }
  /** TD 허가 지우기: 저장한 것을 지우고, 허브가 떠 있으면 메모리의 것도 버리고 TD 연결을 끊게 함(다음 연결 때 다시 허가) */
  function forgetTd() {
    const had = auth ? auth.forget() : false;
    if (child) { try { child.stdin.write(JSON.stringify({ auth: null, persist: !!(auth && auth.available()), drop: 'td' }) + '\n'); } catch { /* 이미 없음 */ } }
    return had;
  }
  function stop() { if (child) { try { child.stdin.end(); child.kill(); } catch { /* already gone */ } child = null; } }
  return { request, stop, forgetTd, authStatus: () => (auth ? auth.status() : { mode: 'memory', text: 'TD 허가는 메모리에만(앱을 켤 때마다 한 번 허가)' }), status: () => ({ running: !!child, ready: !!hello, lastError, notice, late: late.slice() }) };
}

/** PK-18 안전 확인: 들어 있는 짓기는 모두 앱이 만든 시험 장면(into:'own') — 사용자 작품 파일 짓기는 MCP-COPY-01 사본 길 전에는 없다. */
function ownOnly(builds = BUILDS) {
  return Object.entries(builds).filter(([, b]) => b.into !== 'own').map(([id]) => id);
}

module.exports = { BUILDS, TD_CODE_TOOL, UNKNOWN_TEXT, createHub, ownOnly, integrationsDir, blenderServerDir, findUv, hubCommand, mcpToolsDir };
