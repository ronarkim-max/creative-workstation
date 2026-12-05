'use strict';
/**
 * BLEND-EMBED-01(#112) 갈래 A — 내장 Blender 실행기(사이드카) 관리자.
 * 사용자 원문(2026-11-17 08:52): "르네트테이블 Windows 배포본에 Blender 실행기를 포함해서, 사용자가 Blender를 따로 설치하거나 창을 열지 않아도
 * 우리 앱 안에서 3D 장면을 열고 편집할 수 있게 해줘. … 3D 계산이 늦어져도 오디오가 계속 도는지 확인".
 *
 * 하는 일(실행·시계·파일 검사는 밖에서 넣음 — 시험은 가짜 프로세스):
 *  - find(): 배포본 안 resources/blender/blender.exe → 환경 변수 CW_BLENDER_SIDECAR(bpy가 깔린 Python 실행 파일) → 없으면 정직하게 '내장 Blender 없음'.
 *    사람이 설치한 Blender(Program Files)는 일부러 찾지 않는다 — 그건 APP-RUN-01(app-runner.cjs) 길이고, 사이드카는 사람 설정·애드온과 섞이면 안 됨.
 *  - 켜기: blender --background --factory-startup --disable-autoexec --python integrations/blender_sidecar.py -- --stdio
 *    (창 없음 · 공장 설정 · 파일 안 Python 자동 실행 끔). 사람 Blender 설정을 읽지 않게 BLENDER_USER_* 를 우리 임시 폴더로.
 *    GPL 경계: 앱은 Blender·bpy를 불러들이지 않고 **다른 프로그램**과 줄 JSON으로만 이야기한다(docs/working/BLENDER_EMBED_LICENSE_20261117.md).
 *  - 요청은 한 줄씩 차례로(Blender는 한 번에 하나) — 3D 계산은 다른 프로세스라 앱(오디오) 스레드를 막지 않는다. 종류마다 시간 한도.
 *  - 시간 초과·죽음: 기다리던 요청은 blender-error로 돌려주고, 다음 요청 때 다시 켜고 **마지막으로 연 사본을 다시 엶**(저장 안 한 편집은
 *    사라짐 — onStatus로 'restarted'를 알려 화면이 편집 기록을 다시 보내게). 짧은 시간에 MAX_RESTART번 넘게 죽으면 'failed'(사람에게 이유).
 *  - 경로 지킴(화면은 믿되 파일은 지킴): open/save는 절대 경로 .blend, render는 .png. save는 **지금 연 사본** 또는 없는 파일에만(원본 덮어쓰기 막음),
 *    render는 없는 파일 또는 이 관리자가 전에 쓴 그림에만.
 */
const path = require('node:path');

const TYPES = Object.freeze(['open', 'close', 'read', 'edit', 'evaluate', 'render', 'save', 'ping', 'trace', 'state', 'invert', 'mcp', 'frame', 'tracks', 'bake', 'mesh', 'bus']); // bus = CW-BUS-01(앱 값 버스 ↔ 장면 cw_bus_*/cw_out_* 사용자 속성) // mesh = D8-B·C(물체 하나의 실제 기본 메시 읽기 · 위상 연산 미리 시험 — 장면은 안 바뀜) // tracks·bake = RT-VIEW-01(실시간 화면 — 애니메이션 표본 · 절차 질감 굽기, docs/working/RT_VIEW_CONTRACT_20261122.md) // frame = WORLD-TIME-01(월드 타임라인 → 장면 프레임 · 보는 자리) // close = AI-FIRST-SCENE-01(앱이 연 사본을 닫음 — 다시 켜져도 다시 열지 않음) · mcp = AI-MCP-01(Blender MCP 소켓·기록·되돌리기 — 켜기·끄기·명령은 앱 본체만, 화면은 status·log·revert만) // invert = BLEND-ALL-01(구조 편집의 되돌리기를 지금 장면에서 — 장면은 안 바뀜) · trace = TRACE-01(읽기 · 꺼 보기는 한 요청 안에서 되돌림) · state = MOMENT-01(장면 상태 전체 — path가 있으면 그 파일을 읽기만)
const TIMEOUT_MS = Object.freeze({ mcp: 150_000, boot: 60_000, open: 60_000, read: 30_000, edit: 15_000, evaluate: 60_000, render: 600_000, save: 60_000, ping: 10_000, trace: 60_000, frame: 15_000, tracks: 180_000, bake: 900_000, bus: 600_000 }); // bus: 시간 초과 = Blender를 끊음 → AI MCP 명령 뒤에 줄 서도 끊지 않게 길게(검토 반영)
const MAX_RESTART = 3, RESTART_WINDOW_MS = 120_000, MAX_QUEUE = 64;
const SCRIPT = 'blender_sidecar.py';

/** 사이드카를 어떻게 켤지. 없으면 { kind: 'none', detail } */
function findSidecar({ env = {}, platform = process.platform, resources = '', integrations = '', exists }) {
  const script = integrations ? path.join(integrations, SCRIPT) : '';
  if (!script || !exists(script)) return { kind: 'none', detail: `사이드카 스크립트가 없어요(${SCRIPT})` };
  const exe = resources ? path.join(resources, 'blender', platform === 'win32' ? 'blender.exe' : 'blender') : '';
  if (exe && exists(exe)) return { kind: 'embedded', command: exe, args: ['--background', '--factory-startup', '--disable-autoexec', '--python', script, '--', '--stdio'], script };
  const py = env.CW_BLENDER_SIDECAR;
  if (py && exists(py)) return { kind: 'bpy-python', command: py, args: ['-s', script, '--stdio'], script };
  return { kind: 'none', detail: '내장 Blender 없음 — 배포본에 resources/blender가 없어요(tools/package-windows.sh --blender로 묶음). 개발 중이면 CW_BLENDER_SIDECAR에 bpy가 깔린 Python 경로' };
}

/** 사람 Blender 설정·애드온·스크립트를 읽지 않게 하는 환경 */
function sidecarEnv(base, profileDir) {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'SystemDrive', 'windir', 'COMSPEC', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'LANG', 'LC_ALL']) if (base && base[k] !== undefined) env[k] = base[k];
  for (const k of ['CONFIG', 'SCRIPTS', 'DATAFILES', 'EXTENSIONS', 'RESOURCES']) env[`BLENDER_USER_${k}`] = path.join(profileDir, k.toLowerCase());
  env.PYTHONNOUSERSITE = '1'; env.PYTHONDONTWRITEBYTECODE = '1'; env.PYTHONIOENCODING = 'utf-8';
  return env;
}

function fail(id, gen, code, error) { return { id, gen: gen ?? null, ok: false, code, error }; }

/** 화면이 보낸 요청을 검사해 고친 사본으로. 안 되면 { error } */
/** AI-MCP-01: 화면이 보낼 수 있는 mcp 동작 · 앱 본체(internal)만 보낼 수 있는 것 */
// CMO-BTX: 화면은 채택한 run 체크포인트만 되돌림(restore — only_kept를 관리자가 강제) · pin·keep·unpin(run 시작·채택·정리)은 앱 본체만
const MCP_SCREEN = Object.freeze(['status', 'log', 'revert', 'restore']), MCP_INTERNAL = Object.freeze(['start', 'stop', 'command', 'pin', 'keep', 'unpin']);
function vetRequest(req, { lastOpen, written }, exists, { internal = false } = {}) {
  if (!req || typeof req !== 'object') return { error: '요청이 객체가 아님' };
  if (!TYPES.includes(req.type)) return { error: `모르는 요청: ${String(req.type)}` };
  const gen = req.gen;
  if (!gen || typeof gen.work !== 'string' || !Number.isInteger(gen.seq)) return { error: 'gen {work, seq} 없음' };
  const abs = (p, ext) => typeof p === 'string' && path.isAbsolute(p) && !p.includes('\0') && p.toLowerCase().endsWith(ext);
  if (req.type === 'open' && !abs(req.path, '.blend')) return { error: 'open: 절대 경로 .blend가 필요해요' };
  if (req.type === 'save') {
    if (!abs(req.path, '.blend')) return { error: 'save: 절대 경로 .blend가 필요해요' };
    if (path.resolve(req.path) !== lastOpen && exists(req.path)) return { error: 'save: 지금 연 사본이 아닌 기존 파일은 덮어쓰지 않아요(원본 보호)' };
  }
  if (req.type === 'render') {
    if (!abs(req.out, '.png')) return { error: 'render: 절대 경로 .png가 필요해요' };
    if (exists(req.out) && !written.has(path.resolve(req.out))) return { error: 'render: 이미 있는 다른 파일은 덮어쓰지 않아요' };
    if (!Number.isInteger(req.width) || !Number.isInteger(req.height)) return { error: 'render: width·height(정수)' };
    if (req.engine !== undefined && !['WORKBENCH', 'EEVEE', 'CYCLES'].includes(req.engine)) return { error: 'render: engine은 WORKBENCH·EEVEE·CYCLES' }; // BLEND-QUALITY-01
    if (req.frame !== undefined && !Number.isInteger(req.frame)) return { error: 'render: frame은 정수(애니메이션 렌더 — TIDE-ANIM-01)' };
  }
  if ((req.type === 'edit' || req.type === 'invert') && !Array.isArray(req.edits)) return { error: `${req.type}: edits 목록이 필요해요` };
  if (req.type === 'frame' && !(typeof req.seconds === 'number' && Number.isFinite(req.seconds) && req.seconds >= 0) && !Number.isInteger(req.frame)) return { error: 'frame: seconds(0 이상) 또는 frame(정수)' };
  if (req.type === 'trace' && !['object', 'pick', 'ablate'].includes(req.what)) return { error: 'trace: what은 object·pick·ablate' };
  if (req.type === 'tracks' && req.frames !== undefined && !(Array.isArray(req.frames) && req.frames.length === 2 && req.frames.every(Number.isInteger) && req.frames[0] <= req.frames[1])) return { error: 'tracks: frames [a, b](정수)' };
  if (req.type === 'bake' && !(typeof req.dir === 'string' && path.isAbsolute(req.dir) && !req.dir.includes('\0'))) return { error: 'bake: dir(절대 경로 — 앱 관리 폴더)' };
  if (req.type === 'mesh' && !(typeof req.object === 'string' && req.object.length > 0 && req.object.length <= 200)) return { error: 'mesh: object(물체 이름)' };
  if (req.type === 'bus' && !(req.set && typeof req.set === 'object' && !Array.isArray(req.set) && Object.keys(req.set).length <= 64 && Object.entries(req.set).every(([k, v]) => /^[a-z][a-z0-9_]{0,31}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e6))) return { error: 'bus: set {이름: 수}(64개까지)' };
  if (req.type === 'state' && req.path !== undefined && !abs(req.path, '.blend')) return { error: 'state: path는 절대 경로 .blend(읽기만)' };
  if (req.type === 'mcp') {
    if (!MCP_SCREEN.includes(req.action) && !MCP_INTERNAL.includes(req.action)) return { error: 'mcp: action은 status·log·revert·restore(·앱 본체만 start·stop·command·pin·keep·unpin)' };
    if (MCP_INTERNAL.includes(req.action) && !internal) return { error: `mcp ${req.action}은 앱 본체만 해요(화면은 코드·포트를 보내지 못함)` };
    if (['restore', 'keep', 'unpin'].includes(req.action) && !(Number.isInteger(req.pin) && req.pin > 0)) return { error: `mcp ${req.action}: pin(번호)이 필요해요` };
    if (req.action === 'restore' && !internal) return { req: { ...JSON.parse(JSON.stringify(req)), only_kept: true } }; // 화면 = 채택한 run 되돌리기(Ctrl+Z)만
  }
  return { req: JSON.parse(JSON.stringify(req)) };
}

/**
 * @param {object} o
 * @param {(cmd: string, args: string[], opts: object) => import('node:child_process').ChildProcess} o.spawn
 * @param {() => string} o.makeProfile 임시 설정 폴더를 만들어 경로를 돌려줌
 */
function createBlenderSidecar({ env = {}, platform = process.platform, resources = '', integrations = '', exists, spawn, makeProfile, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, timeouts = TIMEOUT_MS }) {
  let proc = null, ready = null, buffer = '', current = null, nextId = 1, state = 'off', detail = '', blenderVersion = '';
  let lastOpen = null, restarts = [], needReopen = false;
  const queue = [], listeners = new Set(), written = new Set();
  const found = () => findSidecar({ env, platform, resources, integrations, exists });
  const emit = (extra = {}) => { const s = { ...status(), ...extra }; for (const fn of listeners) { try { fn(s); } catch { /* 화면 쪽 오류는 무시 */ } } };
  const setState = (s, d = '', extra) => { state = s; detail = d; emit(extra); };

  function status() {
    const f = found();
    return { pending: queue.length + (current ? 1 : 0), state: f.kind === 'none' && state === 'off' ? 'missing' : state, kind: f.kind, detail: f.kind === 'none' ? f.detail : detail, blenderVersion, opened: lastOpen ? path.basename(lastOpen) : null, restarts: restarts.length, queued: queue.length + (current ? 1 : 0) };
  }

  function boot() {
    const f = found();
    if (f.kind === 'none') return Promise.reject(Object.assign(new Error(f.detail), { code: 'not-found' }));
    if (ready) return ready;
    setState('starting', f.kind);
    const child = spawn(f.command, f.args, { cwd: path.dirname(f.script), env: sidecarEnv(env, makeProfile()), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    proc = child; buffer = '';
    ready = new Promise((resolve, reject) => {
      const t = setTimer(() => { kill(child, 'Blender 실행기가 켜지지 않아요(시간 초과)'); reject(Object.assign(new Error('시간 초과'), { code: 'blender-error' })); }, timeouts.boot);
      child.__boot = { resolve: (v) => { clearTimer(t); resolve(v); }, reject: (e) => { clearTimer(t); reject(e); } };
    });
    child.stdout.setEncoding?.('utf8');
    child.stdout.on('data', (chunk) => onData(child, String(chunk)));
    child.stderr?.on('data', () => { /* Blender 잡음 — 저장하지 않음(경로·개인 정보가 섞일 수 있음) */ });
    child.on('error', (e) => onExit(child, `실행 실패: ${e.message}`));
    child.on('exit', (code, signal) => onExit(child, `멈춤(code ${code ?? '-'}${signal ? `, ${signal}` : ''})`));
    ready.catch(() => {});
    return ready;
  }

  function onData(child, chunk) {
    if (child !== proc) return; // 죽인 옛 프로세스의 늦은 줄은 버림
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).replace(/\r$/, ''); buffer = buffer.slice(i + 1);
      if (!line.startsWith('CWJ ')) continue;
      let msg; try { msg = JSON.parse(line.slice(4)); } catch { continue; }
      if (msg.id === 0 && child.__boot) {
        blenderVersion = String(msg.note || '').split(' ').pop(); const b = child.__boot; child.__boot = null;
        setState('ready', ''); b.resolve(msg); continue;
      }
      if (!current || msg.id !== current.wire) continue; // 기다리지 않는 답(시간 초과 뒤 늦게 온 것)은 버림
      const job = current; current = null; clearTimer(job.timer);
      if (job.req.type === 'open' && msg.ok) { lastOpen = path.resolve(job.req.path); needReopen = false; }
      if (job.req.type === 'close' && msg.ok) { lastOpen = null; needReopen = false; }
      if (job.req.type === 'render' && msg.ok) written.add(path.resolve(job.req.out));
      job.resolve({ ...msg, id: job.id });
      pump();
    }
  }

  function kill(child, why) {
    try { child.kill(); } catch { /* 이미 죽음 */ }
    onExit(child, why);
  }

  function onExit(child, why) {
    if (child !== proc) return;
    proc = null; ready = null;
    if (child.__boot) { const b = child.__boot; child.__boot = null; b.reject(Object.assign(new Error(why), { code: 'blender-error' })); }
    const t = now(); restarts = restarts.filter((x) => t - x < RESTART_WINDOW_MS); restarts.push(t);
    if (current) { const job = current; current = null; clearTimer(job.timer); job.resolve(fail(job.id, job.req.gen, 'blender-error', `Blender 실행기 ${why}`)); }
    needReopen = Boolean(lastOpen);
    if (restarts.length > MAX_RESTART) {
      setState('failed', `짧은 시간에 ${restarts.length}번 멈췄어요 — 마지막: ${why}`);
      while (queue.length) { const j = queue.shift(); j.resolve(fail(j.id, j.req.gen, 'blender-error', '실행기가 계속 멈춰 멈춤 상태예요')); }
      return;
    }
    setState('crashed', why);
    pump();
  }

  async function send(job) {
    try { await boot(); } catch (e) { current = null; job.resolve(fail(job.id, job.req.gen, e.code || 'blender-error', e.message)); return pump(); }
    if (needReopen && job.req.type !== 'open' && job.req.type !== 'close' && lastOpen) {
      needReopen = false;
      const re = await runOne({ id: -1, req: { type: 'open', gen: job.req.gen, path: lastOpen } });
      if (!re.ok) { current = null; job.resolve(fail(job.id, job.req.gen, 'blender-error', `다시 켠 뒤 사본을 못 열었어요: ${re.error}`)); return pump(); }
      emit({ state: 'restarted', reopened: path.basename(lastOpen) }); // 저장 안 한 편집은 사라짐 → 화면이 편집 기록을 다시 보냄
    }
    const reply = await runOne(job);
    current = null; job.resolve(reply); pump();
  }

  function runOne(job) {
    return new Promise((resolve) => {
      const wire = nextId++, child = proc;
      if (!child) return resolve(fail(job.id, job.req.gen, 'blender-error', '실행기가 꺼짐'));
      current = { ...job, wire, resolve, timer: setTimer(() => kill(child, `시간 초과(${job.req.type})`), timeouts[job.req.type] ?? 60_000) };
      try { child.stdin.write(JSON.stringify({ ...job.req, id: wire }) + '\n'); } catch (e) { kill(child, `보내기 실패: ${e.message}`); }
    });
  }

  let busy = false;
  /**
   * SIDECAR-LANE-01(PC P59 실측 — 조수정 재생 중 잇기 왕복 가운데 4.3~5.0 s, 기준 < 4 s): 실행기는 하나라 실시간 화면(blend-rt-run.ts)의
   * tracks 조각(≈0.67 s)·지오메트리 프레임(≈0.17 s)이 잇기 edit·evaluate 앞에 줄을 섰다. 그 요청은 gen.work가 '<노드>:rt'인 **읽기**(장면·맞춤 프레임을 바꾸지 않음 —
   * blend-rt-run.ts 머리말)라, 기다리는 다른 요청이 있으면 그것부터 보낸다. 같은 줄 안은 온 차례 · 도는 요청은 끊지 않음 · 다른 요청끼리의 차례는 그대로.
   * 맨 뒤 줄: 저절로 그리는 그림(render · out 'view-…' = blend-client의 keep:false — 멈출 때 Solid·EEVEE · FX-13 TD용 한 장, PC에서 9~16 s)은
   * 기다리는 :rt 읽기보다도 뒤(사람이 누른 최종 렌더·애니메이션 렌더는 그대로 앞 줄). 도는 그림은 끊지 못함 — 그동안 끌기는 기다림(남은 한계).
   * ASSUMPTION(SIDECAR-LANE-01): 앞에 선 :rt 읽기가 뒤에 온 편집 뒤에 돌면 그 답은 조금 더 새 장면 값으로 계산된다(열쇠는 보낼 때 것) — 재생 중엔 열쇠가 바퀴마다 바뀌어 다시 쓰이지 않음.
   */
  const laneOf = (req) => {
    if (req && req.type === 'render' && path.basename(String(req.out || '')).startsWith('view-')) return 2;
    if (req && req.type === 'bus') return 2; // CW-BUS-01: 값 버스는 맨 뒤(재생 :rt 읽기·편집을 앞지르지 않음)
    return req && req.gen && typeof req.gen.work === 'string' && req.gen.work.endsWith(':rt') ? 1 : 0;
  };
  function nextJob() {
    let best = 0, lane = 3;
    for (let i = 0; i < queue.length && lane > 0; i++) { const l = laneOf(queue[i].req); if (l < lane) { lane = l; best = i; } }
    return best;
  }
  function pump() {
    if (busy || current || !queue.length || state === 'failed') return;
    busy = true; const job = queue.splice(nextJob(), 1)[0];
    current = { ...job, wire: -2, timer: null }; // 켜는 중 자리 잡기
    send(job).finally(() => { busy = false; pump(); });
  }

  function request(raw, opts) {
    const id = raw && Number.isInteger(raw.id) ? raw.id : 0;
    const vet = vetRequest(raw, { lastOpen, written }, exists, opts);
    if (vet.error) return Promise.resolve(fail(id, raw && raw.gen, 'bad-request', vet.error));
    if (state === 'failed') return Promise.resolve(fail(id, raw.gen, 'blender-error', detail));
    if (found().kind === 'none') return Promise.resolve(fail(id, raw.gen, 'not-found', found().detail));
    if (queue.length >= MAX_QUEUE) return Promise.resolve(fail(id, raw.gen, 'blender-error', '요청이 너무 많이 밀렸어요'));
    return new Promise((resolve) => { queue.push({ id, req: vet.req, resolve }); pump(); });
  }

  /** 'failed'에서 사람이 "다시 시도"를 눌렀을 때 */
  function reset() { restarts = []; if (state === 'failed') setState('off', ''); return status(); }

  function dispose() {
    const child = proc; proc = null; ready = null;
    while (queue.length) { const j = queue.shift(); j.resolve(fail(j.id, j.req.gen, 'blender-error', '앱이 닫혀요')); }
    if (current && current.resolve) { clearTimer(current.timer); current.resolve(fail(current.id, current.req.gen, 'blender-error', '앱이 닫혀요')); current = null; }
    if (child) { try { child.stdin.write('{"type":"quit"}\n'); child.stdin.end(); } catch { /* */ } setTimer(() => { try { child.kill(); } catch { /* */ } }, 2000).unref?.(); }
    state = 'off';
  }

  /** AI-MCP-01: 앱 본체(desktop/ai-mcp.cjs)만 — mcp start·stop·command를 보낼 수 있음 */
  const internal = (raw) => request(raw, { internal: true });
  return { status, request, internal, reset, dispose, onStatus: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
}

module.exports = { createBlenderSidecar, findSidecar, sidecarEnv, vetRequest, TYPES, MCP_SCREEN, MCP_INTERNAL, TIMEOUT_MS, MAX_RESTART };
