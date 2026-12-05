'use strict';
/**
 * APP-RUN-01 — 외부 앱(TouchDesigner·Blender·Max)을 뒤에서 켜 두고 연결을 지키는 관리자.
 * 사용자 원문(2026-11-16 07:41): "Max·TouchDesigner·Blender 탭 — 앱은 백그라운드에서 실행·연결을 유지해. 평소에는 결과만 보여주고,
 * 해당 요소에서 '세부 수정'을 눌렀을 때만 관련 편집 탭을 열어. 탭을 닫아도 실행과 연결은 유지해."
 *
 * 하는 일(순수 상태 기계 — 실행·검사·시계는 밖에서 넣음, 시험은 가짜):
 *  - start(app): 사람이 고른 앱을 **최소화 창**으로 켬(아래 BACKGROUND — 세 앱 모두 창 없는 실행이 없거나 쓰면 그림 다리가 못 그림).
 *    파일 인자는 없음(TD·Blender는 ZERO-TOUCH-CONNECT 시작 파일·자동 시작 스크립트로 스스로 붙음 — 원본 작품 파일을 열지 않음, PK-16과 같은 경계).
 *    Max만 저장소의 다리 패치(integrations/live-max/creative_workstation_bridge.maxpat)를 엶.
 *  - tick(): 주기적으로 연결 검사(probe) → 'launching' → 'connected' ↔ 'reconnecting'(끊기면 우리 쪽 서버를 다시 듣게 reconnect 부름) →
 *    오래 끊기면 다시 켜기(relaunch, 최대 MAX_RELAUNCH번, 늘어나는 간격) → 그래도 안 되면 'failed'(사람에게 이유).
 *  - stop(app): **사람이 "앱 끄기"를 눌렀을 때만.** 우리가 켠 앱이라도 끄지 않음(창을 닫으라고 알려 줌 — 저장 안 된 작업을 지우지 않게).
 *    편집 탭 열기·닫기는 이 관리자를 부르지 않는다(화면 쪽 app/src/loop/edit-tabs.ts — 시험으로 확인).
 *  - 앱이 원래 켜져 있으면(검사가 바로 됨) 켜지 않고 'connected'로 이어 씀(attach).
 */
const path = require('node:path');

const APPS = Object.freeze({
  touchdesigner: Object.freeze({
    label: 'TouchDesigner', exeEnv: 'CW_TD_EXE',
    defaults: ['C:\\Program Files\\Derivative\\TouchDesigner\\bin\\TouchDesigner.exe'],
    args: () => [],
    background: '최소화 창으로 켬. TD 일반판에는 창 없는 실행이 없음(TouchPlayer·무인 실행은 상용판 기능 — 조사 기록, 실기기 미확인). 최소화해도 TD는 계속 쿡(cook)하고 다리가 그림을 보냄(실기기 확인 대기)',
  }),
  blender: Object.freeze({
    label: 'Blender', exeEnv: 'CW_BLENDER_EXE',
    defaults: ['C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe'],
    args: () => [],
    background: "최소화 창으로 켬. '-b'(창 없는 실행)는 3D 화면이 없어 그림 다리가 그리지 못해 쓰지 않음. 최소화된 동안 다리의 '대신 그리기'(창 밖 그리기)에 기댐 — 안 되면 describePictureStatus가 '최소화되어 그림이 멈춰요'라고 알림",
  }),
  max: Object.freeze({
    label: 'Max', exeEnv: 'CW_MAX_EXE',
    defaults: ["C:\\Program Files\\Cycling '74\\Max 9\\Max.exe"],
    // MAX-AGENT-01: 다리 + Max MCP 에이전트 패치(creative_workstation_max_mcp.maxpat — 다리만 있는 패치로는 Max MCP가 붙지 못했음)
    args: (integrations) => [path.join(integrations, 'live-max', 'creative_workstation_max_mcp.maxpat')],
    background: '최소화 창으로 켬. Max는 창 없는 실행이 없음. 앱의 다리 + MCP 에이전트 패치만 엶(사람 작품 패치는 열지 않음)',
  }),
});

const TICK_MS = 2000, NUDGE_MS = 6000, LAUNCH_GRACE_MS = 45_000, RECONNECT_GRACE_MS = 10_000, MAX_RELAUNCH = 3;

/**
 * @param {object} io
 *  - launch(app, exe, args) → void (밖에서: Windows `cmd /c start "" /min`)  · 던지면 'failed'
 *  - probe(app) → Promise<boolean> (그 앱이 우리에게 붙어 있나)
 *  - reconnect(app) → void (우리 쪽 서버를 다시 듣게 — 앱 다리는 스스로 다시 붙음)
 *  - exists(file) → boolean · env · now() · integrations(폴더)
 *  - running(app, exe) → boolean (선택 · AUTO-OPEN-01: 그 프로그램이 이미 켜져 있나 — 켜져 있으면 두 번째 창을 켜지 않음)
 */
function createAppRunner(io) {
  const now = io.now || Date.now;
  const env = io.env || {};
  /** app → { state, since, tries, lastOk, detail, ownLaunch, wanted } */
  const st = new Map();
  const listeners = new Set();
  const emit = () => { const s = status(); for (const f of listeners) { try { f(s); } catch { /* 듣는 쪽 잘못은 무시 */ } } };
  const set = (app, patch) => { const cur = st.get(app); const next = { ...cur, ...patch }; if (patch.state && patch.state !== cur.state && patch.since === undefined) next.since = now(); st.set(app, next); };

  function exePath(app) {
    const a = APPS[app];
    const fromEnv = env[a.exeEnv];
    for (const c of [fromEnv, ...a.defaults]) if (c && io.exists(c)) return c;
    return null;
  }

  function status() {
    return Object.keys(APPS).map((app) => {
      const s = st.get(app);
      return s ? { app, label: APPS[app].label, state: s.state, since: s.since, tries: s.tries, lastOk: s.lastOk, detail: s.detail, ownLaunch: s.ownLaunch, background: APPS[app].background }
        : { app, label: APPS[app].label, state: 'off', since: null, tries: 0, lastOk: null, detail: '', ownLaunch: false, background: APPS[app].background };
    });
  }

  const known = (app) => typeof app === 'string' && Object.hasOwn(APPS, app);
  const REJECT = { status: 'rejected', detail: '모르는 앱이에요(touchdesigner·blender·max만)' };

  async function start(input) {
    const app = input && input.app; if (!known(app)) return REJECT;
    const cur = st.get(app);
    if (cur && cur.wanted && cur.state !== 'failed') return { status: 'already', state: cur.state };
    st.set(app, { state: 'checking', since: now(), tries: 0, lastOk: null, detail: '', ownLaunch: false, wanted: true });
    // 이미 켜져서 붙어 있으면 새로 켜지 않음(attach)
    let up = false;
    try { up = await io.probe(app); } catch { up = false; }
    if (up) { set(app, { state: 'connected', lastOk: now(), detail: '이미 켜져 있던 앱에 이어 붙음' }); emit(); return { status: 'attached', state: 'connected' }; }
    const r = launch(app);
    emit();
    return r;
  }

  function launch(app) {
    const exe = exePath(app);
    const s = st.get(app);
    if (!exe) { set(app, { state: 'failed', detail: `${APPS[app].label} 실행 파일을 못 찾았어요(설치하지 않음 — ${APPS[app].exeEnv}로 경로를 줄 수 있어요)` }); return { status: 'not-installed', state: 'failed' }; }
    // AUTO-OPEN-01: 그 앱이 이미 켜져 있으면(사람이 연 창 · 다리가 아직 안 붙음) 두 번째 창을 켜지 않는다 — 다리가 붙기를 기다리기만
    let already = false;
    try { already = !!(io.running && io.running(app, exe)); } catch { already = false; }
    if (already) { set(app, { state: 'launching', since: now(), tries: (s.tries || 0) + 1, ownLaunch: false, nudged: false, detail: `${APPS[app].label}가 이미 켜져 있어요 — 새로 켜지 않고 다리가 붙기를 기다려요` }); return { status: 'running', state: 'launching' }; }
    if (app === 'max') prepareAgent(); // MAX-AGENT-01: 에이전트 js·socket.io를 패치 옆에(없을 때만)
    try { io.launch(app, exe, APPS[app].args(io.integrations || '')); } catch (e) { set(app, { state: 'failed', detail: `켜지 못했어요: ${String(e && e.message || e).slice(0, 200)}` }); return { status: 'failed', state: 'failed' }; }
    set(app, { state: 'launching', since: now(), tries: (s.tries || 0) + 1, ownLaunch: true, detail: `뒤에서 켜는 중(${(s.tries || 0) + 1}번째)` });
    return { status: 'launching', state: 'launching' };
  }

  function prepareAgent() {
    if (io.prepareMax === false || !io.integrations) return null;
    const f = io.prepareMax || ((liveMax) => require('./max-agent.cjs').prepareMaxAgent({ liveMax, src: require('./max-agent.cjs').maxmspDir(env) }));
    try { return f(path.join(io.integrations, 'live-max')); } catch { return null; }
  }
  /**
   * MAX-AGENT-01: 이미 켜진 Max(사람이 켰거나 다리만 연 판)에 앱의 다리 + 에이전트 패치를 연다 — Max는 같은 창(프로그램)에서 그 패치만 새로 엶.
   * 사람 작품 패치는 건드리지 않음. 돌려줌: { ok, detail }
   */
  /**
   * MAX-REOPEN-01(PC 2026-11-24 07:13): Max에 같은 이름의 패치가 이미 열려 있으면 Max는 그 창을 앞으로 가져오기만 하고 다시 읽지 않는다 →
   * 그 패치의 다리 프로그램(node.script cw_max_net.js)이 죽어 있으면 loadbang이 다시 안 돌아 영영 안 붙었다(실측: 7424 LISTENING만 · Max 쪽 node 없음 ·
   * 사람이 script start를 누르자 바로 붙음). fresh면 같은 폴더(js 찾는 자리)에 새 이름 사본을 만들어 연다(io.freshCopy — 없거나 실패면 원래 파일).
   */
  function openAgentPatch(fresh = false) {
    const exe = exePath('max');
    if (!exe) return { ok: false, detail: 'Max 실행 파일을 못 찾았어요' };
    const prep = prepareAgent();
    if (prep && !prep.ok) return { ok: false, detail: prep.why };
    let args = APPS.max.args(io.integrations || ''), copied = false;
    if (fresh && io.freshCopy) { try { const c = io.freshCopy(args[0]); if (c) { args = [c, ...args.slice(1)]; copied = true; } } catch { /* 원래 파일로 */ } }
    try { io.launch('max', exe, args); } catch (e) { return { ok: false, detail: `패치를 열지 못했어요: ${String(e && e.message || e).slice(0, 200)}` }; }
    return { ok: true, copied, detail: copied ? 'Max에 다리 + MCP 에이전트 패치를 새 사본으로 열었어요(열려 있던 다리가 멈춰 있어도 새로 켜지게)' : 'Max에 다리 + MCP 에이전트 패치를 열었어요' };
  }

  function nudge(app) {
    try {
      if (app === 'touchdesigner' && io.restore) { io.restore(app, exePath(app)); set(app, { detail: 'TouchDesigner 창이 최소화돼 멈춰 있을 수 있어 되살렸어요 — 다리가 붙기를 기다려요' }); }
      if (app === 'max') { const o = openAgentPatch(true); set(app, { detail: o.ok ? `켜져 있던 Max에 다리 + MCP 에이전트 패치를 ${o.copied ? '새 사본으로 ' : ''}열었어요` : o.detail }); }
    } catch { /* 다음 지키기 때 */ }
  }

  let ticking = false;
  async function tick() {
    if (ticking) return; ticking = true;
    try {
      for (const app of Object.keys(APPS)) {
        const s = st.get(app);
        if (!s || !s.wanted || s.state === 'failed' || s.state === 'checking') continue;
        let up = false;
        try { up = await io.probe(app); } catch { up = false; }
        const t = now(), age = t - s.since;
        if (up) { if (s.state !== 'connected') set(app, { state: 'connected', detail: s.state === 'reconnecting' ? '다시 이어짐' : '연결됨' }); set(app, { lastOk: t }); continue; }
        if (s.state === 'connected') { set(app, { state: 'reconnecting', detail: '연결이 끊겨 다시 잇는 중' }); try { io.reconnect(app); } catch { /* 다음 틱에 다시 */ } continue; }
        // NUDGE-01(PC 11-21 15:40): 이미 켜져 있는데 다리가 안 붙는 앱 — TD는 최소화돼 멈췄을 수 있어 창을 되살리고, Max는 다리 + 에이전트 패치를 한 번 열어 줌
        if (s.state === 'launching' && !s.ownLaunch && !s.nudged && age >= NUDGE_MS) { set(app, { nudged: true }); nudge(app); }
        if (s.state === 'launching' && age < LAUNCH_GRACE_MS) continue;
        if (s.state === 'reconnecting' && age < RECONNECT_GRACE_MS) { try { io.reconnect(app); } catch { /* 다음 틱 */ } continue; }
        // 켜기를 기다렸는데 안 붙음 / 다시 잇기가 안 됨 → 다시 켜기(앱이 꺼졌을 수 있음)
        if ((s.tries || 0) >= MAX_RELAUNCH) { set(app, { state: 'failed', detail: `${MAX_RELAUNCH}번 켜 봤지만 연결되지 않았어요 — 앱 안의 다리(시작 파일·자동 시작 스크립트) 설치를 확인해 주세요` }); continue; }
        launch(app);
      }
    } finally { ticking = false; emit(); }
  }

  function stop(input) {
    const app = input && input.app; if (!known(app)) return REJECT;
    const s = st.get(app);
    if (!s) return { status: 'off' };
    st.delete(app);
    emit();
    // 앱 프로세스는 끄지 않음 — 사람 작업(저장 안 된 것)을 지우지 않게. 지키기만 멈춤.
    return { status: 'stopped-watching', detail: s.ownLaunch ? `${APPS[app].label}는 그대로 켜져 있어요 — 끄려면 그 창을 닫아 주세요(앱은 이제 다시 켜거나 잇지 않아요)` : '지키기를 멈췄어요' };
  }

  let timer = null;
  /** 지키기 시계(앱이 켜져 있는 동안). unref — 이 시계만으로 앱이 안 꺼지는 일 없게 */
  function run(setIntervalFn = setInterval) { if (!timer) { timer = setIntervalFn(() => { tick(); }, TICK_MS); if (timer && typeof timer.unref === 'function') timer.unref(); } return timer; }
  function dispose(clearIntervalFn = clearInterval) { if (timer) clearIntervalFn(timer); timer = null; listeners.clear(); }
  function onStatus(f) { listeners.add(f); return () => listeners.delete(f); }

  return { start, stop, tick, status, run, dispose, onStatus, exePath, openAgentPatch, nudge };
}

/** Windows: 최소화 창으로 켜기(`start /min`). 다른 운영체제에서는 켜지 않음(이 세 앱의 다리는 Windows에서만 확인). */
function windowsMinimizedLaunch(spawn, platform) {
  return (app, exe, args) => {
    if (platform !== 'win32') throw new Error('이 운영체제에서는 외부 앱을 켜지 않아요(Windows에서만)');
    // PC 11-21 14:58: 'spawn cmd.exe ENOENT'가 잡히지 않은 오류로 앱 오류 창을 띄웠음 — cmd.exe는 전체 경로로(ComSpec → SystemRoot), 실패는 오류 창 대신 조용히(다음 지키기 때 다시)
    const env = (typeof process !== 'undefined' && process.env) || {};
    const cmd = env.ComSpec || `${env.SystemRoot || env.windir || 'C:\\Windows'}\\System32\\cmd.exe`;
    // TD-NO-MIN-01(PC 11-21 15:40): TouchDesigner는 최소화되면 돌지 않아(프레임이 멈춤) 다리가 영영 안 붙음 → TD는 보통 창으로, 나머지는 최소화
    const min = app === 'touchdesigner' ? [] : ['/min'];
    const child = spawn(cmd, ['/d', '/c', 'start', '""', ...min, exe, ...args], { windowsHide: true, detached: true, stdio: 'ignore', shell: false });
    if (child && typeof child.on === 'function') child.on('error', () => { /* 못 켬 — 상태 칸이 '안 이어짐'으로 보임 */ });
    if (child && typeof child.unref === 'function') child.unref();
  };
}

/** Windows: 최소화된 그 프로그램 창을 되살림(초점은 뺏지 않음 — SW_SHOWNOACTIVATE). TD가 최소화되면 다리가 멈추기 때문(TD-NO-MIN-01) */
function windowsRestore(spawn, platform) {
  return (_app, exe) => {
    if (platform !== 'win32') return false;
    const name = path.win32.basename(exe).replace(/\.exe$/i, '').replace(/[^A-Za-z0-9_. -]/g, '');
    const ps = `$t=Add-Type -PassThru -Name W -Namespace CW -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr h,int c); [DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr h);'; Get-Process -Name '${name}' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $t::IsIconic($_.MainWindowHandle) } | ForEach-Object { [void]$t::ShowWindowAsync($_.MainWindowHandle, 4) }`;
    const env = (typeof process !== 'undefined' && process.env) || {};
    const child = spawn(`${env.SystemRoot || env.windir || 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`, ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, detached: true, stdio: 'ignore', shell: false });
    if (child && typeof child.on === 'function') child.on('error', () => { /* 못 되살림 — 상태 칸에 그대로 */ });
    if (child && typeof child.unref === 'function') child.unref();
    return true;
  };
}

module.exports = { createAppRunner, windowsMinimizedLaunch, windowsRestore, APPS, TICK_MS, LAUNCH_GRACE_MS, RECONNECT_GRACE_MS, MAX_RELAUNCH };
