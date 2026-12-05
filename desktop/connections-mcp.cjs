'use strict';
// MCP hub glue (background build / undo / status) and the picture-status, pick and analyze commands that go with it. Moved out of connections.cjs unchanged (STRUCT-WIRING-03); connections.cjs still exports everything.
const { isPlainObject, isFiniteNumber, exactKeys } = require('./connections-shared.cjs');
const { TD_PATH, STRUCTURE_LIMITS } = require('./connections-picture.cjs');
const { tdPicture } = require('./connections-td.cjs');
const { blenderPicture } = require('./connections-blender.cjs');
const { maxBridge } = require('./connections-live-max.cjs');

// ---- BACKGROUND-BUILD-01 (사용자 2026-11-08 19:16): 앱이 MCP로 뒤에서 짓기 — 화면을 누르지 않음 ----
const mcpHubModule = require('./mcp-hub.cjs');
let mcpHub = null, tdAuthStore = null;
const theHub = () => (mcpHub ??= mcpHubModule.createHub({ auth: tdAuthStore }));
/** TD-TOKEN-01: 데스크톱 본체가 암호화 저장소(desktop/td-auth.cjs)를 한 번 넘김 — 허브를 띄우기 전에 */
function setTdAuthStore(store) { tdAuthStore = store || null; }
/** TD-TOKEN-01 화면: {action:'status'} = 기억 상태 · {action:'forget'} = 'TD 허가 지우기'. 토큰 값은 답에 없음 */
function tdAuth(input) {
  const action = input && typeof input === 'object' ? input.action : undefined;
  if (action !== 'status' && action !== 'forget') return { status: 'rejected', detail: "action은 'status' 또는 'forget'" };
  if (action === 'forget') {
    const had = mcpHub ? mcpHub.forgetTd() : (tdAuthStore ? tdAuthStore.forget() : false);
    return { status: 'applied', detail: had ? 'TD 허가를 지웠어요 — 다음 연결 때 한 번 다시 허가해요' : '지울 TD 허가가 없었어요', ...(tdAuthStore ? tdAuthStore.status() : { mode: 'memory', text: '' }) };
  }
  return { status: 'ok', ...(tdAuthStore ? tdAuthStore.status() : { mode: 'memory', text: 'TD 허가는 메모리에만(앱을 켤 때마다 한 번 허가)' }) };
}
/** 짓기 대상: 다리(MCP 서버를 켜고 끔) · 허브의 서버 이름 · 코드 실행 도구 이름과 인자 이름. TD는 처음 한 번 TD 안 동의 창을 사람이 누른다. */
const MCP_TARGETS = Object.freeze({
  // picture: after a build, check a NEW frame arrived (PK-02) · recover: the bridge knows {picture:'reset'|'status'}
  blender: { name: 'Blender', bridge: () => blenderPicture, server: 'blender', tool: 'execute_blender_code', arg: 'code', picture: true, recover: true },
  max: { name: 'Max', bridge: () => maxBridge, server: 'max', steps: true },
  td: { name: 'TouchDesigner', bridge: () => tdPicture, server: 'td', tool: mcpHubModule.TD_CODE_TOOL.tool, arg: mcpHubModule.TD_CODE_TOOL.arg },
});
/**
 * 다리가 안 붙었을 때 사람이 할 일 한 줄(11-19 PC 실측: Max가 켜져 있고 다른 패치가 열려 있는데 "Max 켜기"라고만 나와 무엇을 열지 몰랐음).
 * Max 다리는 integrations\live-max\creative_workstation_max_mcp.maxpat(MAX-AGENT-01: 다리 + MCP 에이전트 · 앱의 'Max 켜기'가 이 패치를 엶 — 켜진 Max에도 열림).
 * 예전에 가리키던 creative_workstation_bridge.maxpat에는 에이전트가 없어 Max MCP가 붙지 못했다.
 */
function notConnected(t) {
  if (t.server !== 'max') return `${t.name} 다리 안 붙음 — ${t.name} 켜기`;
  const dir = mcpHubModule.integrationsDir();
  const patch = dir ? require('node:path').join(dir, 'live-max', 'creative_workstation_max_mcp.maxpat') : 'integrations\\live-max\\creative_workstation_max_mcp.maxpat';
  // MAX-REATTACH-01(PC 11-22): Max가 켜져 있고 패치 창도 열려 있는데 그 안의 다리 프로그램(node.script)만 멈춘 때 — 앱이 '패치 열기'를 해도
  // 이미 열린 패치라 Max가 다시 읽지 않으므로 사람이 할 일을 먼저 적는다(깨우기가 120자로 자르므로 앞쪽에)
  return `Max 다리 안 붙음 — Max가 켜져 있으면 creative_workstation_max_mcp 창의 [script start] 상자를 누르거나(편집 중이면 Ctrl+클릭) 그 창을 닫고 다시 지어요 · 꺼져 있으면 'Max 켜기' 또는 Max에서 ${patch} 열기`;
}
/** 앱에 들어 있는 짓기 파일 하나를 그 프로그램의 MCP로 실행. 렌더러는 이름만 고른다(코드를 보내지 못함). */
async function mcpBuild(input) {
  exactKeys(input, Object.hasOwn(input ?? {}, 'opId') ? ['build', 'opId'] : ['build'], 'MCP build');
  // PK-18 요청 B 승인: 거래 id(opId) — 같은 거래를 다시 보내도 허브가 다시 짓지 않음
  if (Object.hasOwn(input, 'opId') && (typeof input.opId !== 'string' || !/^[\w|#:.>\-/ ]{1,200}$/.test(input.opId))) throw new TypeError('opId must be a short id');
  const op = input.opId ? { opId: input.opId } : {};
  const b = Object.hasOwn(mcpHubModule.BUILDS, input.build) ? mcpHubModule.BUILDS[input.build] : null;
  if (!b) throw new TypeError('unknown build');
  if (b.into !== 'own') return { status: 'rejected', detail: '사용자 작품 파일에 짓는 짓기는 복사본에 짓는 길이 생긴 뒤에(MCP-COPY-01)' };
  const dir = mcpHubModule.integrationsDir();
  if (!dir) return { status: 'rejected', detail: 'integrations 폴더를 못 찾았어요' };
  const code = require('node:fs').readFileSync(require('node:path').join(dir, b.file), 'utf8');
  // MCP는 앱이 켤 때만: 그 프로그램 안의 다리가 그 프로그램의 MCP 서버를 켠다(이미 켜져 있으면 그대로)
  const t = MCP_TARGETS[b.target];
  if (!t) return { status: 'rejected', detail: `${b.target} MCP는 아직 이어지지 않았어요` };
  const on = await t.bridge().request({ v: 1, mcp: 'start' }, 8000);
  if (on.status === 'not-connected') return { status: 'rejected', detail: notConnected(t) };
  const started = Date.now();
  if (t.steps) return mcpBuildSteps(t, code, on, started, input.build, op);
  const pic = t.picture ? t.bridge() : null, before = pic ? pic.health() : null;
  if (pic) pic.notify('picture:building');
  const r = await theHub().request({ server: t.server, tool: t.tool, args: { [t.arg]: code }, timeout: 300, ...op }, t.server === 'td' ? 960000 : 320000);
  const ms = Date.now() - started;
  // PK-02: the build is not "done" for the result screen until a new frame of the built scene arrived (or we say why not)
  // 기준 장 번호는 짓기가 **끝난 뒤**에 잡는다(독립 검토 PK-02 #1: 짓기 전에 잡으면 짓는 도중 한 장으로 'ready'가 됐음 — 바로 그 결함을 놓침).
  // 짓기가 실패했으면 그림 확인은 짧게만(답을 20초 늦추지 않음), 다시 시작은 하지 않음.
  const ok = r.ok && !r.isError;
  const picture = pic ? await pictureAfterBuild(pic, pic.health(), ok ? { recover: !!t.recover, prior: before } : { recover: false, prior: before, firstMs: Math.min(1500, PICTURE_WAITS.firstMs) }) : undefined;
  const extra = picture ? { picture } : {};
  if (ok) return { status: 'applied', detail: String(r.text || '').slice(0, 4000), ms, build: input.build, ...extra };
  if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 3000), ms, build: input.build, ...extra }; // 보낸 뒤 끊김·시간 초과: 거절이 아님
  return { status: 'rejected', detail: `${String(r.error || r.text || '').slice(0, 3000)}${on.status !== 'applied' ? ` · MCP 켜기: ${on.status} ${on.detail || ''}` : ''}`, ms, build: input.build, ...extra };
}

/**
 * PK-02 / DEF-02: after a build, wait for a NEW frame (frame count of the same connection passes the one before the build).
 * None in time → ask the bridge to reset its picture paths (idempotent) and wait again → still none → ask its status and say
 * exactly why (never a plain "connected"). Returns {state:'ready'|'recovered'|'no-frames'|'disconnected', framesBefore, framesAfter, session, reason?}.
 */
/** 짓기 뒤 그림 기다리기 시간(ms) — 시험만 setPictureWaits로 줄인다 */
const PICTURE_WAITS = { firstMs: 6000, againMs: 6000, askMs: 4000 };
function setPictureWaits(w) { Object.assign(PICTURE_WAITS, w); }
/** before = 기준(짓기 끝난 뒤의 health) · prior = 짓기 전 health(짓기 전에도 그림이 왔었나 — 이유 문장용, 없으면 before) */
async function pictureAfterBuild(pic, before, { recover = false, firstMs = PICTURE_WAITS.firstMs, againMs = PICTURE_WAITS.againMs, askMs = PICTURE_WAITS.askMs, prior = before } = {}) {
  const out = (state, extra = {}) => { const h = pic.health(); return { state, framesBefore: before.frames, framesAfter: h.frames, session: h.session, sessionBefore: before.session, ...extra }; };
  if (await pic.waitForFrame(before.frames, before.session, firstMs)) { pic.notify('picture:ready'); return out('ready'); }
  const now = pic.health();
  if (now.state === 'disconnected') { const reason = describePictureStatus(null, now, prior); pic.notify(`picture:no-frames:${reason}`); return out('disconnected', { reason }); }
  if (recover) {
    pic.notify('picture:recovering');
    await pic.request({ v: 1, picture: 'reset' }, askMs);
    const h = pic.health();
    if (await pic.waitForFrame(h.frames, h.session, againMs)) { pic.notify('picture:ready'); return out('recovered'); }
  }
  const st = recover ? await pic.request({ v: 1, picture: 'status' }, askMs) : null;
  const reason = describePictureStatus(st, pic.health(), prior);
  pic.notify(`picture:no-frames:${reason}`);
  return out('no-frames', { reason, ...(st && st.data ? { bridge: st.data } : {}) });
}

/** PK-02 요청 승인(§16.1-4/7): 짓기와 상관없이 지금 Blender 그림 상태를 물어 이유 한 줄(연결 없으면 묻지 않음) */
/**
 * PK-06 (요청 승인, 총괄 2026-11-09): read-only pick on a frame of THIS Blender connection (the bridge answers from that frame's
 * own view/projection matrices and object places; nothing in Blender is changed). A frame of an earlier connection is never
 * asked: frame numbers restart per connection, so the same number would name another picture.
 */
function blenderPick(input) {
  exactKeys(input, ['frameId', 'session', 'u', 'v'], 'Blender pick');
  const { frameId, session, u, v } = input;
  if (!Number.isInteger(frameId) || frameId < 1) throw new TypeError('frameId must be a positive integer');
  if (!Number.isInteger(session) || session < 1) throw new TypeError('session must be a positive integer');
  if (!isFiniteNumber(u) || !isFiniteNumber(v) || u < 0 || u >= 1 || v < 0 || v >= 1) throw new RangeError('u and v must be in [0, 1)');
  const h = blenderPicture.health();
  if (h.state === 'disconnected') return Promise.resolve({ status: 'not-connected', detail: '' });
  if (h.session !== session) return Promise.resolve({ status: 'rejected', detail: `그 장은 앞선 Blender 연결의 것이에요(지금 연결 ${h.session}) — 새 그림에서 다시 눌러 주세요` });
  return blenderPicture.request({ v: 1, pick: { frameId, u, v } }, 1500);
}
/**
 * PK-16 (EPL-01, 요청 PK-16-source-analysis (a) 반영 — I2 2026-11-09): read the real generating structure of the file that is open
 * in THIS Blender / the network open in THIS TouchDesigner. Read-only on the program side (the bridge never cooks, pulses, writes,
 * changes the frame or runs a driver); the answer's data is checked again by app/src/loop/{blend,toe}-source.ts.
 * Only what a person already opened is read — making an analysis copy is not here (PK16-Q1·Q2 open).
 * 8 s: a large file read inside one Blender timer (measured in real-app 4). No answer in time = 'unknown' like every other request.
 */
// Names are only compared by the bridge (never run). Any printable text, so Korean and other names work; no control characters.
const ANALYZE_NAME = /^[^\u0000-\u001f\u007f]{1,128}$/u;
const ANALYZE_WAIT_MS = 8000;
// exactKeys needs every key → for optional keys check only "nothing else"
function onlyKeys(obj, keys, name) {
  if (!isPlainObject(obj)) throw new TypeError(`${name} must be an object`);
  for (const k of Object.keys(obj)) if (!keys.includes(k)) throw new TypeError(`${name} has unexpected field "${k.slice(0, 64)}"`);
}
function blenderAnalyze(input) {
  onlyKeys(input, ['only', 'samples'], 'Blender analyze');
  const only = input.only ?? null, samples = input.samples ?? null;
  if (only !== null) {
    onlyKeys(only, ['objects', 'trees'], 'Blender analyze only');
    for (const k of ['objects', 'trees']) if (only[k] !== undefined && (!Array.isArray(only[k]) || only[k].length > 64 || !only[k].every((x) => typeof x === 'string' && ANALYZE_NAME.test(x)))) throw new TypeError(`only.${k} must be up to 64 names`);
  }
  if (samples !== null && (!Number.isInteger(samples) || samples < 1 || samples > 256)) throw new RangeError('samples must be 1..256');
  if (blenderPicture.health().state === 'disconnected') return Promise.resolve({ status: 'not-connected', detail: '' });
  return blenderPicture.request({ v: 1, analyze: { ...(only ? { only } : {}), ...(samples ? { samples } : {}) } }, ANALYZE_WAIT_MS);
}
function tdAnalyze(input) {
  onlyKeys(input, ['root'], 'TD analyze');
  const root = input.root ?? null;
  if (root !== null && (typeof root !== 'string' || root.length > STRUCTURE_LIMITS.path || !TD_PATH.test(root))) throw new TypeError('root must be a TD path');
  return tdPicture.request({ v: 1, analyze: root ? { root } : {} }, ANALYZE_WAIT_MS);
}
async function blenderPictureStatus() {
  const h = blenderPicture.health();
  if (h.state === 'disconnected') return { health: h, reason: describePictureStatus(null, h, h) };
  const st = await blenderPicture.request({ v: 1, picture: 'status' }, 3000);
  const now = blenderPicture.health();
  return { health: now, reason: describePictureStatus(st, now, h), ...(st && st.data ? { bridge: st.data } : {}) };
}
/** 사람에게 보일 정확한 이유 한 줄(뭉뚱그린 '연결됨' 대신 — 실행 중/연결/그려짐/앱에 도착을 나눠서). */
function describePictureStatus(answer, health, before) {
  if (health.state === 'disconnected') return 'Blender가 앱과 연결이 끊겼어요 — Blender가 꺼졌거나 다리 스크립트가 멈췄어요(Blender에서 다시 켜면 스스로 이어져요)';
  const wasFlowing = before && before.frames > 0 ? '' : ' (짓기 전에도 그림이 오지 않았어요)';
  if (!answer || answer.status === 'not-connected') return `그림 상태를 물어보지 못했어요(연결이 없음)${wasFlowing}`;
  // 독립 검토 #8: 답이 없는 것(시간 초과)은 '옛 스크립트'로 단정하지 않음 — Blender가 무거운 일로 바쁠 수도
  if (answer.status === 'unknown') return `Blender가 그림 상태 물음에 시간 안에 답하지 않았어요 — 무거운 계산으로 바쁘거나 다리 스크립트가 옛것일 수 있어요(새 실행본의 integrations로 시작 파일을 다시 설치하면 확실)${wasFlowing}`;
  if (answer.status !== 'applied' || !answer.data) return `Blender 다리가 그림 상태 물음을 모르는 명령으로 거절했어요 — 다리 스크립트가 옛것이에요(새 실행본의 integrations로 Blender 시작 파일을 다시 설치)${wasFlowing}`;
  const d = answer.data, pic = d.picture || {}, timer = d.timer || {};
  if (pic.fails > 0) return `Blender에서 3D 화면 그리기가 실패하고 있어요: ${String(pic.error).slice(0, 160)} — ${pic.retry_in}초 뒤 다시 해 봐요${wasFlowing}`;
  if (timer.fails > 0 && /black|empty/.test(String(timer.error))) return `Blender 창이 최소화(또는 가려짐)되어 Blender가 빈 화면만 그려요 — 그동안 그림이 멈춰요. Blender 창을 다시 띄우면 돌아와요${wasFlowing}`;
  if (/minimized/.test(String(d.timerIdle || ''))) return `Blender 창이 최소화되어 3D 화면 크기가 0이에요 — 최소화된 동안은 그림이 멈춰요(창을 다시 띄우면 돌아와요)${wasFlowing}`;
  if (/no 3D view/.test(String(d.timerIdle || ''))) return `Blender 창에 3D 화면(3D Viewport)이 하나도 없어요 — 3D 뷰를 열면 그림이 와요${wasFlowing}`;
  if (timer.fails > 0) return `Blender 창이 안 보일 때 대신 그리기가 실패하고 있어요: ${String(timer.error).slice(0, 160)}${wasFlowing}`;
  if (!d.framesDrawn) return `Blender가 3D 화면을 그리지 않아요 — 3D 뷰가 열려 있는지, 창이 최소화되지 않았는지 확인해 주세요(장면 ${d.scene || '?'})${wasFlowing}`;
  if (d.framesSent && !health.frames) return `Blender는 그림 ${d.framesSent}장을 보냈는데 앱에 닿지 않았어요(연결 문제) — 다시 이어 볼게요${wasFlowing}`;
  return `원인을 특정하지 못했어요(그림 ${d.framesDrawn}장 그림 · ${d.framesSent}장 보냄 · 장면 ${d.scene || '?'})${wasFlowing}`;
}
/** MCP-UNDO-01: 그 짓기가 만든 것만 통째로 지운다(Blender·TD = 되돌리기 파일, Max = 짓기 파일의 varnames만). */
async function mcpUndo(input) {
  exactKeys(input, Object.hasOwn(input ?? {}, 'opId') ? ['build', 'opId'] : ['build'], 'MCP undo');
  // PK-18 요청 B 승인: 거래 id(opId) — 같은 거래를 다시 보내도 허브가 다시 짓지 않음
  if (Object.hasOwn(input, 'opId') && (typeof input.opId !== 'string' || !/^[\w|#:.>\-/ ]{1,200}$/.test(input.opId))) throw new TypeError('opId must be a short id');
  const op = input.opId ? { opId: input.opId } : {};
  const b = Object.hasOwn(mcpHubModule.BUILDS, input.build) ? mcpHubModule.BUILDS[input.build] : null;
  if (!b) throw new TypeError('unknown build');
  const t = MCP_TARGETS[b.target], dir = mcpHubModule.integrationsDir();
  if (!t || !dir) return { status: 'rejected', detail: '되돌릴 길이 없어요' };
  const fs = require('node:fs'), path = require('node:path');
  const on = await t.bridge().request({ v: 1, mcp: 'start' }, 8000);
  if (on.status === 'not-connected') return { status: 'rejected', detail: notConnected(t) };
  const started = Date.now();
  let r;
  if (t.steps) {
    let plan; try { plan = JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')); } catch { return { status: 'rejected', detail: '짓기 파일을 못 읽었어요' }; }
    r = await theHub().request({ server: t.server, remove: plan.varnames, timeout: 30, ...op }, 300000);
  } else {
    if (!b.undo) return { status: 'rejected', detail: '이 짓기에는 되돌리기 파일이 없어요' };
    r = await theHub().request({ server: t.server, tool: t.tool, args: { [t.arg]: fs.readFileSync(path.join(dir, b.undo), 'utf8') }, timeout: 120, ...op }, 200000);
  }
  const ms = Date.now() - started;
  if (r.ok && !r.isError) return { status: 'applied', detail: String(r.text || '').slice(0, 2000), ms, build: input.build };
  if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 2000), ms, build: input.build };
  return { status: 'rejected', detail: String(r.error || r.text || '').slice(0, 2000), ms, build: input.build };
}
/** Max 패치에 이 이름 물체가 이미 있나(get_objects_in_patch 글에서 varname) — 사람이 고친 것·지우다 남은 것을 덮지 않으려고 */
async function maxNamesThere(hub, varnames) {
  const now = await hub.request({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000);
  if (!now.ok || now.isError) return { ok: false, why: String(now.error || now.text || '').slice(0, 1500) };
  return { ok: true, there: varnames.filter((v) => new RegExp(`["']varname["']\\s*:\\s*["']${v.replace(/[^\w]/g, '')}["']`).test(String(now.text || ''))) };
}
/**
 * FX-MAX-2PATCH(사용자 '코드로' 12-04): Max가 보낸 '지었다/지웠다' 답을 그대로 믿지 않고 패치를 다시 읽어 맞춘다.
 * PC 실측: 지운 뒤 'removed 3 of 4'였는데 화면 패치에는 4개가 그대로(에이전트 패치가 둘 열려 있음) — 답과 패치가 다르면 결과 불명(기록 그대로).
 */
async function maxVerify(hub, names, want, r) {
  const now = await hub.request({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000);
  const said = String((r && (r.text || r.error)) || '').replace(/removed (\d+) of (\d+)/g, '지움 $1/$2').slice(0, 400);
  // 검토 P1: 구조(boxes 목록)를 실제로 읽었을 때만 믿음 — 빈 글·오류 글·모양이 다른 답이면 확인 안 됨(결과 불명)
  let there = null;
  if (now.ok && !now.isError) {
    try {
      const j = JSON.parse(String(now.text || ''));
      if (j && typeof j === 'object' && !Array.isArray(j) && j.error === undefined && Array.isArray(j.boxes)) {
        const vs = j.boxes.map((b) => (b && typeof b === 'object' && b.box && typeof b.box === 'object' ? b.box : b));
        if (vs.every((b) => b && typeof b === 'object')) there = new Set(vs.flatMap((b) => [b.varname, b.id]).filter((v) => typeof v === 'string')); // 검토 2차 참고: varname 또는 id
      }
    } catch { there = null; }
  }
  if (!there) return { status: 'unknown', detail: `그 뒤 Max 패치 구조를 다시 읽지 못해 확인 안 됨(${String(now.error || now.text || '').slice(0, 160)}) · 기록 그대로 · Max 답: ${said}` };
  const wrong = want === 'gone' ? names.filter((n) => there.has(n)) : names.filter((n) => !there.has(n));
  if (!wrong.length) return null;
  const what = want === 'gone' ? '아직 남은 물체' : '안 보이는 물체';
  return { status: 'unknown', detail: `Max 답과 패치가 달라요 — ${what} ${wrong.length}개(${wrong.slice(0, 6).join(', ')}${wrong.length > 6 ? ' …' : ''}) · 에이전트가 든 Max 패치가 둘 이상 열려 있으면 다른 패치로 갔을 수 있어요(하나만 남기고 다시) · 기록 그대로 · Max 답: ${said}` };
}
/** 우리 이름 물체 지우기 + 다시 읽어 맞추기 */
async function maxRemoveVerified(hub, names) {
  const r = await hub.request({ server: 'max', remove: names, timeout: 30 }, 300000);
  const bad = await maxVerify(hub, names, 'gone', r);
  if (bad) return bad;
  // 검토 P2·3: 다시 읽기는 같은 에이전트가 답한 패치뿐(다른 Max 패치는 못 봄) · Max의 'removed n of m' 글은 남기지 않음(패치로 확인했으니)
  return { status: 'applied', detail: `우리 물체 ${names.length}개가 에이전트 패치에서 없어진 것을 다시 읽어 확인함(에이전트가 답한 패치만 봄)${r.ok && !r.isError ? '' : ' · Max는 오류라 답함'}` };
}
/** Max: 짓기 파일 = 구조 도구 순서. 이미 같은 이름의 물체가 있으면 짓지 않는다(사람이 고친 것을 덮지 않음). */
async function mcpBuildSteps(t, text, on, started, build, op = {}) {
  let plan;
  try { plan = JSON.parse(text); } catch { return { status: 'rejected', detail: '짓기 파일을 못 읽었어요', build }; }
  if (!plan || !Array.isArray(plan.steps) || !Array.isArray(plan.varnames)) return { status: 'rejected', detail: '짓기 파일 모양이 달라요', build };
  if (on.status === 'applied' && !/left as it was/.test(String(on.detail || ''))) await new Promise((r) => setTimeout(r, 2500)); // node.script가 켜질 시간
  const hub = theHub();
  const now = await maxNamesThere(hub, plan.varnames);
  if (!now.ok) return { status: 'rejected', detail: `${t.name} MCP에 못 붙었어요: ${now.why} · MCP 켜기: ${on.status} ${on.detail || ''}`, ms: Date.now() - started, build };
  const there = now.there;
  if (there.length) return { status: 'rejected', detail: `이미 지은 물체가 있어요(${there.slice(0, 6).join(', ')}${there.length > 6 ? ' …' : ''}) — 덮지 않아요. 새 기본 패치에서 다시 짓거나 그 물체를 직접 지운 뒤에`, ms: Date.now() - started, build };
  const r = await hub.request({ server: t.server, steps: plan.steps, timeout: 30, ...op }, 900000);
  if (!r.ok && r.unknown) return { status: 'unknown', detail: `${r.done ?? 0}단계까지 지음 · 그다음은 됐는지 몰라요 · ${String(r.error || '').slice(0, 3000)}`, ms: Date.now() - started, build };
  const ms = Date.now() - started;
  if (r.ok) return { status: 'applied', detail: `물체·선 ${r.done}단계 지음\n${String(r.text || '').slice(0, 3000)}`, ms, build };
  return { status: 'rejected', detail: `${r.done ?? 0}단계까지 지음 · ${String(r.error || '').slice(0, 3000)}`, ms, build };
}
// ---- AI-XBUILD-01: AI 짓기의 TD·Max 부분 — 선언형 목록을 여기서 다시 검사해 고정 틀(mcp-ai-build.cjs)로 바꿔 MCP로 ----
const aiBuild = require('./mcp-ai-build.cjs');
/** {target:'td'|'max', tag, spec} — spec은 선언형 목록뿐(코드 아님). 짓는 곳은 우리 /cw_ai_<tag>·ai_<tag>_ 물체뿐 */
async function mcpBuildAI(input) {
  exactKeys(input, Object.hasOwn(input ?? {}, 'opId') ? ['target', 'tag', 'spec', 'opId'] : ['target', 'tag', 'spec'], 'MCP AI build');
  if (input.target !== 'td' && input.target !== 'max') throw new TypeError('target must be td or max');
  if (typeof input.tag !== 'string' || !aiBuild.TAG.test(input.tag)) throw new TypeError('tag');
  if (Object.hasOwn(input, 'opId') && (typeof input.opId !== 'string' || !/^[\w|#:.>\-/ ]{1,200}$/.test(input.opId))) throw new TypeError('opId must be a short id');
  const op = input.opId ? { opId: input.opId } : {}, t = MCP_TARGETS[input.target];
  // 다시 검사(렌더러를 믿지 않음) — 틀이 받는 것은 이 깨끗한 사본뿐
  const td = input.target === 'td' ? aiBuild.validTdBuild(input.spec) : null, max = input.target === 'max' ? aiBuild.maxBuildPlan(input.tag, input.spec) : null;
  const on = await t.bridge().request({ v: 1, mcp: 'start' }, 8000);
  if (on.status === 'not-connected') return { status: 'rejected', detail: notConnected(t), mcp: 'no-bridge' };
  const started = Date.now();
  if (max) {
    if (on.status === 'applied' && !/left as it was/.test(String(on.detail || ''))) await new Promise((r) => setTimeout(r, 2500));
    const now = await maxNamesThere(theHub(), max.varnames); // FC-15: 같은 이름이 남아 있으면 덮지 않음(다시 하기·지우다 남은 것)
    if (!now.ok) return { status: 'rejected', detail: `Max MCP에 못 붙었어요: ${now.why}`, ms: Date.now() - started, varnames: max.varnames };
    if (now.there.length) return { status: 'rejected', detail: `이미 같은 이름 물체가 있어요(${now.there.slice(0, 6).join(', ')}${now.there.length > 6 ? ' …' : ''}) — 덮지 않아요. Max에서 지운 뒤 다시 해 주세요`, ms: Date.now() - started, varnames: max.varnames };
    const r = await theHub().request({ server: 'max', steps: max.steps, timeout: 30, ...op }, 600000);
    const ms = Date.now() - started;
    if (r.ok && !r.isError) {
      const bad = await maxVerify(theHub(), max.varnames, 'there', r); // FX-MAX-2PATCH: 지었다는 답을 패치로 맞춤
      if (bad) return { ...bad, ms: Date.now() - started, varnames: max.varnames };
      return { status: 'applied', detail: `Max MCP로 물체 ${max.varnames.length}개·선을 지었어요(에이전트 패치를 다시 읽어 확인함)`, ms, varnames: max.varnames };
    }
    if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 2000), ms, varnames: max.varnames };
    return { status: 'rejected', detail: `Max MCP: ${String(r.error || r.text || '').slice(0, 2000)}${on.status !== 'applied' ? ` · MCP 켜기: ${on.status} ${on.detail || ''}` : ''}`, ms, varnames: max.varnames };
  }
  const r = await theHub().request({ server: 'td', tool: t.tool, args: { [t.arg]: aiBuild.tdBuildCode(input.tag, td) }, timeout: 120, ...op }, 300000);
  const ms = Date.now() - started;
  if (r.ok && !r.isError) return { status: 'applied', detail: String(r.text || '').slice(0, 2000), ms };
  if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 2000), ms };
  return { status: 'rejected', detail: `TD MCP: ${String(r.error || r.text || '').slice(0, 2000)}${on.status !== 'applied' ? ` · MCP 켜기: ${on.status} ${on.detail || ''}` : ''}`, ms };
}
/** 되돌리기: TD = 우리 /cw_ai_<tag>만 지우고 out_picture 전 입력으로 · Max = ai_<tag>_ 이름 물체만 지움 */
async function mcpUndoAI(input) {
  exactKeys(input, Object.hasOwn(input ?? {}, 'varnames') ? ['target', 'tag', 'varnames'] : ['target', 'tag'], 'MCP AI undo');
  if (input.target !== 'td' && input.target !== 'max') throw new TypeError('target must be td or max');
  if (typeof input.tag !== 'string' || !aiBuild.TAG.test(input.tag)) throw new TypeError('tag');
  const t = MCP_TARGETS[input.target];
  const on = await t.bridge().request({ v: 1, mcp: 'start' }, 8000);
  if (on.status === 'not-connected') return { status: 'rejected', detail: notConnected(t) };
  let r;
  if (input.target === 'max') {
    const names = (Array.isArray(input.varnames) ? input.varnames : []).filter((v) => typeof v === 'string' && v.startsWith(`ai_${input.tag}_`) && /^[\w]{1,64}$/.test(v)).slice(0, 60);
    if (!names.length) return { status: 'rejected', detail: '지울 우리 물체 이름이 없어요' };
    return maxRemoveVerified(theHub(), names); // FX-MAX-2PATCH
  } else {
    r = await theHub().request({ server: 'td', tool: t.tool, args: { [t.arg]: aiBuild.tdUndoCode(input.tag) }, timeout: 60 }, 120000);
  }
  if (r.ok && !r.isError) return { status: 'applied', detail: String(r.text || '').slice(0, 1000) };
  if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 1000) };
  return { status: 'rejected', detail: String(r.error || r.text || '').slice(0, 1000) };
}
/** MCP 준비 상태(정직하게): 허브 · uv · 서버 폴더 · 각 앱 다리 연결 */
function mcpReady(a) {
  if (a !== undefined) throw new TypeError('mcpReady은 받는 값이 없어요'); // CW-207 신뢰 경계: 엉뚱한 값은 모양 오류로
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const maxDir = process.env.CW_MAX_MCP_DIR || path.join(os.homedir(), 'Documents', 'Creative-Workstation', 'mcp', 'maxmsp-mcp');
  const health = (b) => { try { return b().health(); } catch { return null; } };
  const linked = (h) => (h && typeof h.state === 'string' ? h.state !== 'disconnected' : null); // null = 이 다리는 상태를 알려 주지 않음(모름)
  return {
    status: mcpHub && mcpHub.status().running ? 'ok' : 'off', // CW-207: 모든 IPC 답에 상태(허브가 안 떴으면 off)
    hub: mcpHub ? mcpHub.status() : { running: false, ready: false, lastError: '', notice: '' },
    uv: !!mcpHubModule.hubCommand(mcpHubModule.blenderServerDir(), 'mcp_hub.py'), integrations: !!mcpHubModule.integrationsDir(),
    servers: { blender: fs.existsSync(mcpHubModule.blenderServerDir()), max: fs.existsSync(maxDir), td: 'TD 안(TDMCP — TD가 이어져야 켬)' },
    apps: { td: linked(health(MCP_TARGETS.td.bridge)), max: linked(health(MCP_TARGETS.max.bridge)) },
  };
}
function mcpStatus() {
  return { status: mcpHub && mcpHub.status().running ? 'running' : 'off', hub: mcpHub ? mcpHub.status() : { running: false, ready: false, lastError: '', notice: '' },
    builds: Object.entries(mcpHubModule.BUILDS).map(([id, b]) => ({ id, target: b.target, label: b.label })) };
}
function stopMcp() {
  if (mcpHub) mcpHub.stop();
  for (const t of Object.values(MCP_TARGETS)) { try { t.bridge().command({ v: 1, mcp: 'stop' }); } catch { /* not connected */ } }
}

// AI-MCP-01: AI 부름의 MCP 다리(desktop/ai-mcp.cjs)가 같은 허브와 같은 '그 프로그램 안 MCP 켜기'를 씀 — 정책은 ai-mcp.cjs가
const hubRequest = (body, ms) => theHub().request(body, ms);
async function mcpEnsure(target) {
  const t = MCP_TARGETS[target];
  if (!t) return { ok: false, detail: `${target} MCP는 아직 이어지지 않았어요` };
  const on = await t.bridge().request({ v: 1, mcp: 'start' }, 8000);
  if (on.status === 'not-connected') return { ok: false, detail: notConnected(t) };
  // MAX-AGENT-01: 다리가 붙어도 Max MCP 에이전트(127.0.0.1:5002)가 없으면 server.py가 바로 끝남("Connection closed") —
  // 열렸는지 확인하고, 닫혀 있으면 죽은 서버를 붙이지 않고 이유를 돌려줌(agent: false → 깨우기가 에이전트 패치를 엶)
  if (target === 'max') {
    const open = await agentPortWait(10000);
    if (!open) return { ok: false, agent: false, detail: 'Max MCP 에이전트(127.0.0.1:5002)가 안 켜져 있어요 — Max에 creative_workstation_max_mcp.maxpat이 열려 있지 않음' };
  }
  // TD-MCP-WAIT-01(PC 12-05 23:25: TD는 켜져 있고 그림도 오는데 AI 짓기 시작에 "td: ConnectError" — 'mcp start'가 TDMCP를 켠 직후라 아직 13316을 안 엶):
  // TDMCP 서버가 실제로 열릴 때까지 잠깐 기다림(처음 tox를 불러오면 몇 초 걸림) · 끝내 안 열리면 이유를 돌려줌(죽은 서버를 붙이지 않음)
  if (target === 'td') {
    const url = process.env.CW_TDMCP_URL || 'http://127.0.0.1:13316/mcp';
    const port = Number((/:(\d+)(?:\/|$)/.exec(url) || [])[1] || 13316);
    if (!(await tdPortWait(port, 25000))) return { ok: false, detail: `TouchDesigner MCP(TDMCP, 127.0.0.1:${port})가 25초 안에 안 열렸어요 — TD의 /TDMCP Active를 켜 보거나 TD를 다시 켜 주세요${on.detail ? ` · ${String(on.detail).slice(0, 120)}` : ''}` };
  }
  return { ok: true };
}
let tdPortWait = (port, ms) => require('./max-agent.cjs').waitPort(port, ms);
/** 시험용 */
function setTdPortWait(f) { tdPortWait = f || ((port, ms) => require('./max-agent.cjs').waitPort(port, ms)); }
let agentPortWait = (ms) => require('./max-agent.cjs').waitPort(5002, ms);
/** 시험용: 에이전트 포트 기다리기를 바꿈 */
function setAgentPortWait(f) { agentPortWait = f || ((ms) => require('./max-agent.cjs').waitPort(5002, ms)); }
module.exports = { maxNamesThere, maxVerify, maxRemoveVerified, setAgentPortWait, setTdPortWait, hubRequest, mcpEnsure, mcpBuild, mcpUndo, mcpBuildAI, mcpUndoAI, mcpReady, mcpStatus, tdAuth, setTdAuthStore, stopMcp, pictureAfterBuild, describePictureStatus, setPictureWaits, blenderPictureStatus, blenderPick, blenderAnalyze, tdAnalyze };
