'use strict';
/**
 * AI-MCP-01 — AI 부름은 항상 MCP로(사용자 2026-11-18 23:06 원문: "가능하면은 내가 항상 AI한테 요청을 할 때 항상 MCP를 사용하게 해. 항상 MCP를 사용하게 해.").
 * 23:05 원문: "블렌더 MCP로 내 앱 안에서 실행하고 있는 MCP를 조작하지 못한다고? 어차피 똑같은 블렌더인데? 똑같은 블렌더를 똑같은 클로드가 조작하는데 안 된다고?"
 *
 * 하는 일: 앱이 Claude Code(구독 CLI)를 부를 때마다 그 한 번을 위한 MCP 서버 하나('cw', desktop/ai-mcp-proxy.cjs — 표준 입출력)를 붙인다.
 * 그 서버의 도구는 이 파일의 다리를 거쳐서만 진짜 프로그램에 닿는다 — 정책(무엇을 읽고 어디에 쓸 수 있나)은 **여기서**(AI를 믿지 않음):
 *  - blender(앱 안 Blender, 사용자 결정 22:07): 읽기 get_scene_info·get_object_info, 쓰기 execute_code. 길은 **사용자가 설치한 Blender MCP**
 *    (blender-lab-server, 앱의 MCP 허브가 띄움) → 127.0.0.1:9876 → 앱 안 Blender 사이드카(blender_mcp_socket.py). 허브를 못 띄우면 같은 명령을
 *    사이드카에 바로(그렇다고 기록). 쓰는 곳 = 앱이 관리하는 장면 사본(own). 코드는 사이드카가 검사·제한된 builtins로 돌리고 실행 전 장면을 남김.
 *  - max(설치한 maxmsp-mcp, 우리 패치 creative_workstation_max_mcp.maxpat 안): 읽기 get_* 도구, 쓰기 add_max_object(varname은 cwai_로 시작)·
 *    connect_max_objects(한쪽이라도 이번에 AI가 더한 물체)·set_*·remove_max_object(이번에 더한 것만).
 *  - td(설치한 TDMCP): 읽기 get_/list_/read_/describe_/find_/search_ 도구, 쓰기는 td_build 하나(선언형 목록 → 앱이 검토한 틀 코드로 /cw_ai 안에만).
 *    AI가 쓴 코드를 TD execute_code에 그대로 넣지 않는다(기존 경계 '렌더러·AI는 코드를 못 보냄'을 TD에서 유지 — 앱 안 Blender는 사이드카가 검사).
 *  - pd(앱 안 Pure Data — PD-LITE-01, 사용자 11-19 22:13): 길은 **설치한 Pd MCP**(jfboisvenue/pd-mcp-server, 허브가 띄움) → FUDI TCP 127.0.0.1:3000
 *    → 앱의 pd-bridge(부름 동안만 엶) → 화면의 Pd 트랙(작품 문서 · 실행 취소) → 앱 안 Pd. 허브가 그 서버를 못 띄우면 같은 도구를 앱이 FUDI로 바로(그렇다고 기록).
 *    허락 도구: pd_init(project_dir 빼고)·pd_create_*(python 상자 빼고)·pd_connect·pd_disconnect·pd_set_dsp·pd_send_message·pd_clear_canvas·pd_resync_index·pd_get_state
 *    + 앱의 pd_read_canvas(앱 안 Pd를 정말로 다시 읽음). 파일을 쓰는 도구(python 상자·체크포인트(git)·프리셋·틀·내보내기)는 막음.
 *    부름 시작에 그 서버의 번호 세기를 지금 캔버스 상자 수에 맞춤(pd_resync_index) — 서버는 Pd를 다시 읽지 않고 제가 만든 수만 세기 때문.
 *    되돌리기 = 부름 시작 때 표시해 둔 Pd 트랙 패치로(화면이 작품 명령으로).
 * 끝나면 이번 부름의 기록(도구·대상·성공·되돌릴 것)을 남기고, undoLast()가 거꾸로 되돌린다(Blender = 실행 전 장면, Max = 더한 물체 지움, TD = 만든 것 지움).
 * 쓸 수 있는 MCP가 하나도 없으면 그 이유를 남기고 지금 방식(도구 없이 계획만)으로.
 */
const net = require('node:net');
const crypto = require('node:crypto');
const path = require('node:path');
const { MAX_MCP_NOTE } = require('./mcp-ai-build.cjs');
const { OFF_WHY, normalizeApps, chosen, checkApps, appsNote } = require('./ai-apps.cjs');
const { callApp, appNote } = require('./ai-mcp-app.cjs');

const PROXY = path.join(__dirname, 'ai-mcp-proxy.cjs');
const BLENDER_MCP_PORT = 9876;
const { toolList, checkCall, MAX_CALLS, MAX_WRITE } = require('./cm-policy.cjs');
const { FACADE_TOOLS, capsFrom, createFacade, codeModeOn } = require('./cm-facade.cjs'); // CM-02 façade(기본 꺼짐 — CW_CODE_MODE=hybrid-preview)
const { createSandbox } = require('./cm-sandbox.cjs');
const cmLock = require('./cm-lock.cjs'); // CM-05: 직접 길 쓰기도 Code Mode run과 같은 자원 lock(섞이지 않게)
const cmCtx = require('./cm-context.cjs'); // CMO-3 Adaptive Capability Context
const { aiMcpWriteHook } = require('./cm-write-facade.cjs'); // CM-03 쓰기 façade(기본 꺼짐 — CW_CODE_MODE=hybrid-preview + CW_CODE_MODE_WRITE=1) // CM-01: 노출·인자·권한·소유권·호출 상한 = 공통 정책(Capability Broker와 같은 함수)
const { PD_TOOLS, pdMcpArgs, pdDirectFudi, pdLegacyOps, pdResyncIndex } = require('./ai-mcp-pd.cjs');
const { appPdTx, verifyLine } = require('./pd-app-tx.cjs'); // PD-INTEG: 공통 조작 계층 거래(가이드 8절)
const { tdBuildCode, tdUndoCode } = require('./ai-mcp-td.cjs');
const { callCheckpoint } = require('./blender-checkpoint.cjs'); // 11-26 '코드로': 부름 하나 = Blender 체크포인트 하나
const { codeSha } = require('./cm-write.cjs');

/**
 * @param {object} o
 * @param {(body: object, ms: number) => Promise<any>} [o.hub]  앱 MCP 허브 요청(connections-mcp hubRequest) — 없으면 바깥 MCP 없음
 * @param {(target: 'td'|'max') => Promise<{ok: boolean, detail?: string}>} [o.ensure]  그 프로그램 안의 MCP 서버 켜기(다리가 켬)
 * @param {{ internal: (req: object) => Promise<any>, status: () => any }} [o.car]  앱 안 Blender 사이드카 관리자
 * @param {() => {command: string, env?: object} | null} o.node  프록시를 돌릴 node
 * @param {(target: 'td'|'max') => Promise<{ok: boolean, detail?: string, woke?: boolean}>} [o.wake]  AUTO-OPEN-01: 안 붙은 TD·Max를 켜고 붙기를 기다림(app-autoopen.cjs)
 * @param {{ bridge: ReturnType<typeof import('./pd-bridge.cjs').createPdBridge>, ask: (q: object) => Promise<any> }} [o.pd]  앱 안 Pd(FUDI 다리 + 화면에 묻기)
 */
function createAiMcp({ hub = null, ensure = null, car = null, pd = null, work = null, wake = null, node, fs = require('node:fs'), os = require('node:os'), now = Date.now, codeMode = codeModeOn(), codeModeWrite = process.env.CW_CODE_MODE_WRITE === '1', locks = cmLock.shared, lockWaitMs = 5000 } = {}) {
  let cmBox = null; // CM-02: 격리 worker(동시 2 — 부름 사이에 같이 씀)
  const cmw = aiMcpWriteHook({ on: codeMode && codeModeWrite, car, work, pd, sandbox: () => (cmBox = cmBox || createSandbox({ node: node() })), now, locks });
  const live = new Map(); // CM-05: 지금 도는 부름(id → run) — 동시 부름(parts)이 서로의 세션을 보지 않게
  let last = null; // 마지막 본래 부름의 기록(화면·되돌리기)
  // PC-CARD-01(PC 11-22 09:55): 동시 짓기의 프로그램별 부름(withApp:false · 앱 하나)은 자기 칸에 — 예전엔 같은 last를 덮어 늦게 끝난 Pd 부름의 기록
  // ('Blender·TD·Max는 사람이 뺌 · app 한 프로그램만')이 카드에 나왔음. 화면이 보는 기록 = 본래 부름 + 그와 겹쳐 돈 프로그램별 부름(합침).
  const parts = {}; // app → { rec, started, ended }
  let current = null; // 지금(또는 마지막) 부름 — 시험이 도구를 바로 부를 때(_run)
  const bcp = car ? callCheckpoint({ car, gen: { work: 'ai-mcp', seq: 0 } }) : null, bcalls = []; // Blender를 쓴 부름(남의 쓰기 가르기)

  async function servers(apps, withApp = true) {
    const out = {};
    // blender — 앱 안 Blender: 열린 장면이 있어야 · PICK-APPS-01: 사람이 뺀 앱은 묻지도 켜지도 않음
    if (!chosen(apps, 'blender')) out.blender = { ok: false, why: OFF_WHY, off: true };
    else if (car) {
      const st = car.status();
      if (st.kind === 'none' || st.state === 'missing') out.blender = { ok: false, why: '앱 안 Blender가 없어요' };
      else if (!st.opened) out.blender = { ok: false, why: '앱 안 Blender에 열린 3D 장면이 없어요(3D 장면을 먼저 열면 AI가 그 장면을 읽고 고쳐요)' };
      else {
        const on = await car.internal({ type: 'mcp', action: 'start', port: BLENDER_MCP_PORT, gen: { work: 'ai-mcp', seq: 0 } });
        let route = 'direct', why = '';
        if (on.ok && on.listening && hub) {
          const l = await hub({ server: 'blender', list: true }, 60000).catch((e) => ({ ok: false, error: e.message }));
          if (l && l.ok) route = 'installed-mcp'; else why = `설치한 Blender MCP를 못 띄웠어요(${String((l && l.error) || '').slice(0, 160)}) — 같은 명령을 앱이 바로 보내요`;
        } else if (!on.ok || !on.listening) why = `${(on && (on.note || on.error)) || '9876을 못 열었어요'} — 같은 명령을 앱이 바로 보내요`;
        else why = 'MCP 허브가 없어요 — 같은 명령을 앱이 바로 보내요';
        out.blender = { ok: true, route, why, scene: st.opened };
      }
    } else out.blender = { ok: false, why: '앱 안 Blender 관리자가 없어요' };
    // pd — 앱 안 Pure Data: 화면이 Pd 트랙을 정함(없으면 AI용 Pd 트랙을 하나 만듦 — 실행 취소 한 칸)
    if (!chosen(apps, 'pd')) out.pd = { ok: false, why: OFF_WHY, off: true };
    else if (pd) {
      const m = await pd.ask({ op: 'mark' }).catch((e) => ({ ok: false, error: e.message }));
      if (!m || !m.ok) out.pd = { ok: false, why: `앱 안 Pd를 못 정했어요(${String((m && m.error) || '화면 답 없음').slice(0, 120)})` };
      else {
        const b = await pd.bridge.open();
        let route = 'direct', why = '', tools = [], schemas = {};
        if (b.ok && hub) {
          const l = await hub({ server: 'pd', list: true, schema: true }, 60000).catch((e) => ({ ok: false, error: e.message }));
          if (l && l.ok) {
            route = 'installed-mcp'; tools = l.tools.filter((t) => PD_TOOLS.has(t)); schemas = l.schemas || {};
            await hub({ server: 'pd', tool: 'pd_init', args: {}, timeout: 20 }, 30000).catch(() => null);
            const rs = await pdResyncIndex(hub, m.objects);
            if (!rs.ok) { route = 'direct'; why = `설치한 Pd MCP의 번호를 못 맞췄어요(${rs.why.slice(0, 120)}) — 같은 도구를 앱이 바로 보내요`; }
          } else why = `설치한 Pd MCP를 못 띄웠어요(${String((l && l.error) || '').slice(0, 160)}) — 같은 도구를 앱이 바로 보내요`;
        } else if (!b.ok) why = `${b.detail} — 같은 도구를 앱이 바로 보내요`;
        else why = 'MCP 허브가 없어요 — 같은 도구를 앱이 바로 보내요';
        if (route === 'direct') tools = [...PD_TOOLS];
        out.pd = { ok: true, route, why, tools, schemas, track: m.track, objects: m.objects, mark: m.mark };
      }
    } else out.pd = { ok: false, why: '앱 안 Pd가 없어요' };
    // LIVE-BUILD-01: 앱 안 작품(노드·연결) — 화면이 지금 짓는 중일 때만(첫 짓기·대화) · 하나 넣을 때마다 구조 화면·결과 화면에 바로
    if (work && withApp) { // SPEED-PAR-01: 프로그램별 부름에는 앱 안 작품 도구를 안 붙임
      const r = await work.ask({ op: 'ready' }).catch((e) => ({ ok: false, error: e.message }));
      out.app = r && r.ok ? { ok: true, text: r.text } : { ok: false, why: String((r && r.error) || '앱이 지금 짓는 중이 아니에요').slice(0, 200) };
    } else out.app = withApp ? { ok: false, why: '앱 작품 다리가 없어요' } : { ok: false, why: '이 부름은 한 프로그램만', off: true }; // PC-CARD-01: 프로그램별 부름의 앱 안 작품은 본래 부름 몫(못 씀 아님)
    for (const t of ['td', 'max']) {
      if (!chosen(apps, t)) { out[t] = { ok: false, why: OFF_WHY, off: true }; continue; }
      if (!hub || !ensure) { out[t] = { ok: false, why: 'MCP 허브가 없어요' }; continue; }
      let e = await ensure(t).catch((x) => ({ ok: false, detail: x.message }));
      // AUTO-OPEN-01: 안 붙어 있으면 그 앱을 켜고 잠깐 기다린 뒤 다시(설치 안 됨·설정 꺼짐이면 이유만)
      if (!e.ok && wake) { const w = await wake(t).catch((x) => ({ ok: false, detail: x.message })); e = w.ok ? await ensure(t).catch((x) => ({ ok: false, detail: x.message })) : { ok: false, detail: w.detail || e.detail }; }
      if (!e.ok) { out[t] = { ok: false, why: e.detail || '이어져 있지 않아요' }; continue; }
      const l = await hub({ server: t, list: true, schema: true }, t === 'td' ? 900000 : 60000).catch((x) => ({ ok: false, error: x.message }));
      if (!l || !l.ok) { out[t] = { ok: false, why: String((l && l.error) || '도구 목록을 못 받았어요').slice(0, 200) }; continue; }
      out[t] = { ok: true, tools: l.tools, schemas: l.schemas || {} };
    }
    return out;
  }

  // toolList(av) = cm-policy.cjs(CM-01 — 등록 정책 ∩ 실제 연결, broker registry와 같은 함수)

  /** 한 부름 시작: 다리 서버 + MCP 설정 파일. 쓸 MCP가 없으면 { used: false, why } */
  async function prepare({ apps, withApp = true, request = '' } = {}) {
    const started = now();
    apps = normalizeApps(apps);
    const av = await servers(apps, withApp);
    let tools = toolList(av);
    if (codeMode && capsFrom(tools).length) tools.push(...FACADE_TOOLS); // CM-02 읽기 중심 façade(그 부름의 읽기 도구가 있을 때만)
    tools = cmw.tools(tools, av); // CM-03(꺼져 있으면 그대로)
    const cctx = codeMode ? cmCtx.contextFor({ request, av, tools, write: cmw.on, car, work, apps }) : null; // CMO-3: 작업 적응형 capability 안내(로컬 · 모델 호출 0)
    if (cctx) tools = tools.map((t) => cmCtx.adaptExecuteTool(t, cctx, { append: false }));
    const run = { id: `sess_${crypto.randomBytes(8).toString('hex')}`, started, servers: av, calls: [], writes: { blender: [], max: [], td: [], pd: [], app: [] }, done: false, part: !withApp && apps && apps.length === 1 ? apps[0] : null, blenderDown: null, offCar: null };
    current = run; live.set(run.id, run);
    // PK-18(짓는 도중 끊김): 앱 안 Blender 실행기가 이 부름 중에 멈추면(사람이 끔·죽음·시간 초과) 다시 켠 실행기는 작품의 사본을 다시 연다 —
    // 그 전에 MCP로 고친 것은 사라짐. 마지막으로 멈춘 때를 적어 두고 그보다 먼저 끝난 쓰기는 '지은 것'이 아니라 '사라진 것'으로 센다(finish).
    if (car && av.blender?.ok && typeof car.onStatus === 'function') run.offCar = car.onStatus((st) => { if (!run.done && st && (st.state === 'crashed' || st.state === 'failed')) run.blenderDown = { at: now(), why: String(st.detail || st.state).slice(0, 200) }; });
    const rec0 = { ...summarize(run), used: false };
    if (run.part) parts[run.part] = { rec: rec0, started, ended: null }; else last = rec0;
    if (!tools.length) {
      if (pd && !run.part) await pd.bridge.close();
      rec0.why = Object.entries(av).map(([k, v]) => `${k}: ${v.why}`).join(' · ');
      if (run.part) parts[run.part].ended = now(); run.done = true; live.delete(run.id);
      return { used: false, why: rec0.why, finish: async () => rec0 };
    }
    const n = node();
    if (!n) {
      if (car && av.blender?.ok) await car.internal({ type: 'mcp', action: 'stop', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null);
      if (pd && !run.part) await pd.bridge.close();
      rec0.why = 'MCP 프록시를 돌릴 node가 없어요'; if (run.part) parts[run.part].ended = now(); run.done = true; live.delete(run.id);
      return { used: false, why: rec0.why, finish: async () => rec0 };
    }
    if (bcp && av.blender?.ok) { run.cp = await bcp.begin(`AI 부름 ${run.id}`); run.shas = new Set(); bcalls.push(run); if (bcalls.length > 50) bcalls.shift(); } // 시작 장면 1개(못 뜨면 guard 32)
    const token = crypto.randomBytes(24).toString('hex');
    const server = net.createServer((sock) => onConn(sock, token, tools, run, av));
    await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-ai-mcp-'));
    const cfg = path.join(dir, 'mcp.json');
    fs.writeFileSync(cfg, JSON.stringify({ mcpServers: { cw: { command: n.command, args: [PROXY], env: { ...(n.env || {}), CW_AI_MCP_PORT: String(server.address().port), CW_AI_MCP_TOKEN: token } } } }), { mode: 0o600 });
    run.server = server; run.dir = dir;
    const names = tools.map((t) => `mcp__cw__${t.name}`);
    return {
      used: true, session: run.id, config: cfg, allowed: names, tools: tools.map((t) => t.name), // CM-05: session = 이 부름 id
      note: (cmw.note ? cmw.note(noteFor(av, apps), tools) : noteFor(av, apps)) + (cctx ? `\n\n${cctx.text}` : ''), // CM-06 + CMO-3
      ...(cctx ? { context: cctx } : {}),
      finish: () => finish(run),
    };
  }

  function noteFor(av, picked) {
    const l = [];
    if (av.app?.ok) l.push(appNote()); // ai-mcp-app.cjs (SPEED-SLIM-01: app_recipe 먼저)
    if (av.blender?.ok) l.push(`- Blender (the app's own Blender, scene ${av.blender.scene}): blender_get_scene_info, blender_get_object_info, blender_execute_code`);
    if (av.td?.ok) l.push('- TouchDesigner: td_* read tools, td_build (inside /cw_ai only)');
    if (av.max?.ok) l.push(MAX_MCP_NOTE); // AI-MAX-LINK-01: 월드 시계 받기(mcp-ai-build.cjs)
    if (av.pd?.ok) l.push(`- Pure Data (inside the app, a Pd track's canvas with ${av.pd.objects} object(s) now — new objects get ids from ${av.pd.objects}): call pd_init first, pd_read_canvas to see it, pd_create_object/pd_connect/pd_send_message … to build. Sound goes out through [dac~]; the sequencer sends [r cw_pitch] [r cw_vel] [r cw_gate]; values come in from Blender links as [r <name>] and from TouchDesigner as [r cw_td_<name>]; [s cw_out_<name>] is heard by the app but not yet forwarded to TD/Blender. Prefer pd_apply (many ops as ONE checked transaction — one undo step; dryRun to preview; spec to check the real sound, e.g. {checks:[{kind:"sine",hz:440}]}) or pd_run_code for big builds; read the verify result in its answer and fix if it failed`);
    // AUTO-OPEN-01(사용자 11-21 09:24 "명령하지 않아도 … 알아서 블렌더, 터치 디자이너, 맥스, 퓨어 데이터 등등을 알아서 사용해서"): 고르기는 Claude 몫 · 지금 못 쓰는 앱은 이유와 함께 정직하게
    const off = [['blender', 'Blender'], ['td', 'TouchDesigner'], ['max', 'Max'], ['pd', 'Pure Data']].filter(([k]) => av[k] && !av[k].ok && !av[k].off).map(([k, n]) => `${n} (${String(av[k].why || '').slice(0, 100)})`);
    if (picked) l.push(appsNote(picked)); else l.push('Choose the programs yourself from what the request needs — the person does not have to name them: 3D scenes/objects/geometry → Blender; realtime or generative visuals → TouchDesigner; sound, synthesis, patching → Max or Pure Data; use several together when the piece spans media.');
    if (off.length) l.push(`Not available right now (do not pretend to build there; say so in summary if the request needed it): ${off.join(' · ')}`);
    return `You have MCP tools (server "cw") that reach the user's real programs. ALWAYS use them: first read what is there, then build what the request asks in those programs, then answer with the JSON. A program the request names must get something built in it (MCP tools or its build step in graph.build) — a send step alone builds nothing.\n${l.join('\n')}\nThe person can undo everything you build there in one step.`;
  }

  function onConn(sock, token, tools, run, av) {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('data', async (d) => {
      buf += d;
      if (buf.length > 1 << 20) { sock.destroy(); return; }
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let msg; try { msg = JSON.parse(line); } catch { sock.destroy(); return; }
        if (!msg || msg.token !== token || run.done) { sock.write(JSON.stringify({ id: msg && msg.id, error: '허락되지 않은 연결' }) + '\n'); sock.destroy(); return; }
        let reply;
        try {
          if (msg.op === 'list') reply = { tools };
          else if (msg.op === 'call') reply = await call(run, av, String(msg.name), msg.args && typeof msg.args === 'object' ? msg.args : {});
          else reply = { error: 'op은 list·call' };
        } catch (e) { reply = { isError: true, text: `${e.message}` }; }
        sock.write(JSON.stringify({ id: msg.id, ...reply }) + '\n');
      }
    });
    sock.on('error', () => {});
  }

  /** 도구 하나 — 정책 검사 뒤 진짜 프로그램으로. 답: { text, isError } */
  async function call(run, av, name, args, opts = {}) {
    if (cmw.handles(name)) { // CM-03: 쓰기 façade(후보까지만 — 채택은 사람: codeModeWrite.commit)
      if (run.calls.length >= MAX_CALLS) return { isError: true, text: `이번 부름의 도구 호출 상한(${MAX_CALLS})을 넘었어요` };
      const rec = { at: now(), name, ok: false, target: 'code-mode', route: 'code-mode-write' }; run.calls.push(rec);
      const r = await cmw.call(name, args, { key: run, av: run.servers, session: () => session(run), ext: require('./cm-ext-undo.cjs').makeExtUndo({ hub, undoOne, run }) }); rec.ok = !r.isError; return { text: String(r.text).slice(0, 100000), isError: !!r.isError }; // CM-05: 이 부름의 연결 상태로(다른 부름 것 아님) // CMO-CAPS: mcp 길 = 이 부름의 같은 call · Max·TD run 되돌리기
    }
    if (codeMode && /^cm_(search|describe|execute|inspect)$/.test(name)) { // CM-02: worker 안 tools.call은 이 call()을 다시 거침(같은 정책·같은 상한·같은 기록)
      if (run.calls.length >= MAX_CALLS) return { isError: true, text: `이번 부름의 도구 호출 상한(${MAX_CALLS})을 넘었어요` };
      const rec = { at: now(), name, ok: false, target: 'code-mode', route: 'code-mode' };
      run.calls.push(rec);
      cmBox = cmBox || createSandbox({ node: node() });
      if (!run.cm) { // CM-01 broker(등록 ∩ 연결 · run 허락 · schema · 공통 정책 · journal)가 유일한 관문 — mcp route = 이 부름의 같은 call()
        const { createBroker, mcpRoute } = require('./cm-broker.cjs');
        const broker = createBroker({ registry: require('./cm-registry.cjs').createRegistry(), journal: require('./cm-journal.cjs').createJournal(), routes: { mcp: mcpRoute() }, session: () => session(run), now });
        run.cm = createFacade({ sandbox: cmBox, broker, project: () => ({ apps: Object.fromEntries(Object.entries(av).map(([k, v]) => [k, !!(v && v.ok)])) }), now });
      }
      const r = await run.cm.call(name, args);
      rec.ok = !r.isError;
      return { text: String(r.text).slice(0, 100000), isError: !!r.isError };
    }
    // CM-05: 직접 길 쓰기도 같은 자원 lock — Code Mode run(미리 보기 포함)이 잡고 있으면 기다리고, 넘으면 거절(섞지 않음). broker가 부른 것은 그 run(holder)로 재진입
    const res0 = cmLock.resourceOfDirect(checkCall(name, args, { av, calls: 0, mineMax: new Set(run.writes.max.map((w) => w.varname)) }));
    if (res0) {
      const g = await locks.guard(res0, opts.holder || run.id, () => direct(run, av, name, args), { waitMs: lockWaitMs });
      if (g.locked) { run.calls.push({ at: now(), name, ok: false, target: res0.split(':')[0], route: 'locked' }); return { isError: true, text: `${g.locked.code}: ${g.locked.detail}` }; }
      return g.value;
    }
    return direct(run, av, name, args);
  }
  async function direct(run, av, name, args) {
    const pc = checkCall(name, args, { av, calls: run.calls.length, mineMax: new Set(run.writes.max.map((w) => w.varname)) }); // CM-01 공통 정책
    if (pc.limit) return { isError: true, text: pc.detail };
    const rec = { at: now(), name, ok: false, target: pc.target || '' };
    run.calls.push(rec);
    const done = (text, isError = false) => { rec.ok = !isError; return { text: String(text).slice(0, 100000), isError }; };
    if (!pc.ok) return done(pc.detail, true);
    args = pc.args;
    if (pc.app === 'blender') {
      const kind = pc.kind, g = kind === 'execute_code' && bcp && bcp.guard(run.cp, run.bw = (run.bw || 0) + 1);
      if (g) return done(g, true);
      if (kind === 'execute_code' && run.shas) run.shas.add(codeSha(String(args.code))); // 보내기 전에(답이 사라져도 기록에서 이 부름 것을 알아봄)
      if (av.blender.route === 'installed-mcp') {
        const tool = { get_scene_info: 'get_scene_info', get_object_info: 'get_object_info', execute_code: 'execute_blender_code' }[kind];
        const r = await hub({ server: 'blender', tool, args: kind === 'get_scene_info' ? {} : kind === 'get_object_info' ? { object_name: args.name } : { code: args.code }, timeout: 120 }, 140000).catch((e) => ({ ok: false, error: e.message }));
        rec.route = 'installed-mcp';
        if (r && r.ok) { if (kind === 'execute_code') run.writes.blender.push({ via: 'installed-mcp', at: rec.at, t: now() }); return done(r.text, !!r.isError); }
        rec.route = 'direct'; rec.fallback = String((r && r.error) || '').slice(0, 200); // 설치한 MCP가 이번에 실패 → 같은 명령을 바로
      }
      const r = await car.internal({ type: 'mcp', action: 'command', command: { type: kind, params: kind === 'execute_code' ? { code: args.code } : kind === 'get_object_info' ? { name: args.name } : {} }, gen: { work: 'ai-mcp', seq: 0 } });
      rec.route = rec.route || 'direct';
      if (!r.ok) return done(r.error, true);
      const a = r.answer;
      if (kind === 'execute_code' && a.result && Number.isInteger(a.result.entry)) run.writes.blender.push({ entry: a.result.entry, at: rec.at, t: now() });
      if (kind === 'execute_code' && Number.isInteger(a.entry)) run.writes.blender.push({ entry: a.entry, at: rec.at, failed: true, t: now() });
      return a.status === 'success' ? done(JSON.stringify(a.result)) : done(a.message, true);
    }
    if (pc.app === 'app') return callApp(name, args, work, run, rec, done); // ai-mcp-app.cjs
    if (pc.app === 'max') {
      const tool = pc.tool;
      const r = await hub({ server: 'max', tool, args, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
      if (!r || !r.ok) return Object.assign(done((r && r.error) || 'Max 답 없음', true), r && r.unknown && MAX_WRITE.has(tool) ? { unknown: true } : {}); // CM-04: 보냈는데 답 없음 = 됐는지 모름(broker unknown)
      const failed = !!r.isError || /"success":\s*false/.test(r.text || '');
      if (!failed && tool === 'add_max_object') run.writes.max.push({ varname: args.varname, at: rec.at });
      if (!failed && tool === 'remove_max_object') run.writes.max = run.writes.max.filter((w) => w.varname !== args.varname);
      return done(r.text, failed);
    }
    if (pc.app === 'pd') {
      if (name === 'pd_read_canvas') { const g = await pd.ask({ op: 'graph' }).catch((e) => ({ ok: false, error: e.message })); return g && g.ok ? done(g.graph) : done((g && g.error) || 'Pd 답 없음', true); }
      if (pc.kind === 'tx') { // PD-INTEG: 공통 조작 계층 거래 — 사전 검사·전후 비교·한 번에 넣기·넣은 뒤 소리 검사
        const x = args && typeof args === 'object' ? args : {};
        const r = await appPdTx({ ask: pd.ask, inject: pd.bridge.inject, ...(name === 'pd_run_code' ? { code: x.code } : { ops: x.ops }), dryRun: !!x.dryRun, spec: x.spec, label: `Pd · AI 거래(${name === 'pd_run_code' ? '코드' : '연산'})` });
        rec.route = 'patch-control';
        if (r.committed) {
          run.writes.pd.push({ tool: name, at: rec.at });
          const why = await resyncAfter(run, av, r.objects); // 설치한 MCP의 번호 세기를 거래 뒤 상자 수로 — 실패는 삼키지 않음(사용자 11-26 09:2x 답 4)
          if (why) r.pdResync = why;
        }
        if (r.verify) (run.pdVerify = run.pdVerify || []).push(verifyLine(r.verify));
        return done(JSON.stringify(r), !r.ok);
      }
      const a = args; // pd_init의 project_dir 빼기 · { params } 풀기 · x·y 범위는 checkCall에서
      if (av.pd.route === 'installed-mcp') {
        const r = await hub({ server: 'pd', tool: name, args: pdMcpArgs(name, a), timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
        rec.route = 'installed-mcp';
        if (r && r.ok) { if (!r.isError && name !== 'pd_get_state' && name !== 'pd_init') run.writes.pd.push({ tool: name, at: rec.at }); return done(r.text, !!r.isError); }
        rec.route = 'direct'; rec.fallback = String((r && r.error) || '').slice(0, 200);
      }
      rec.route = rec.route || 'direct';
      if (name === 'pd_init') return done('앱 안 Pd: 준비됨. pd_read_canvas로 지금 캔버스를 읽고, 새 상자 번호는 지금 상자 수부터예요.');
      if (name === 'pd_get_state' || name === 'pd_resync_index') { const g = await pd.ask({ op: 'graph' }).catch((e) => ({ ok: false, error: e.message })); return g && g.ok ? done(g.graph) : done((g && g.error) || 'Pd 답 없음', true); }
      const f = pdDirectFudi(name, a);
      if (f.error) return done(f.error, true);
      const lops = pdLegacyOps(name, a);
      if (lops) { // PD-INTEG: 같은 이름·인자 → 공통 조작 계층 거래 하나(사전 검사·전후 비교·한 번에 넣기 = 실행 취소 한 칸)
        const r = await appPdTx({ ask: pd.ask, inject: pd.bridge.inject, ops: lops, verify: null, label: `Pd · AI · ${name}` });
        if (r.phase !== 'read') { // 'read' = 화면이 거래 질문(patch)을 모름(옛 화면) → 아래 옛 길(문장 그대로)
          rec.route = 'direct-tx';
          let why = null;
          if (r.committed) { run.writes.pd.push({ tool: name, at: rec.at }); why = await resyncAfter(run, av, r.objects); } // 설치 MCP가 이 부름만 실패해 앱이 바로 넣었어도 그 서버 번호는 어긋남
          return r.ok ? done(JSON.stringify({ ok: true, sent: f.fudi, objects: r.objects, engine: r.engine, ...(why ? { pdResync: why } : {}) })) : done(`Pd가 받지 않음(${r.phase}): ${(r.errors || []).join(' · ').slice(0, 400)}`, true);
        }
      }
      const n = pd.bridge.inject(f.fudi, 'ai-direct');
      if (!n) return done(`앱이 이 글을 받지 않았어요: ${pd.bridge.stats().lastReject}`, true);
      run.writes.pd.push({ tool: name, at: rec.at });
      return done(JSON.stringify({ ok: true, sent: f.fudi }));
    }
    if (pc.app === 'td') {
      if (name === 'td_build') {
        const b = tdBuildCode(args);
        if (b.error) return done(b.error, true);
        const r = await hub({ server: 'td', tool: 'execute_code', args: { code: b.code }, timeout: 60 }, 120000).catch((e) => ({ ok: false, error: e.message }));
        if (!r || !r.ok) { if (r && r.unknown) run.writes.td.push(...b.paths.map((p) => ({ path: p, unknown: true, at: rec.at }))); return Object.assign(done((r && r.error) || 'TD 답 없음', true), r && r.unknown ? { unknown: true } : {}); }
        if (!r.isError) run.writes.td.push(...b.paths.map((p) => ({ path: p, at: rec.at })));
        return done(r.text, !!r.isError);
      }
      const tool = pc.tool;
      const r = await hub({ server: 'td', tool, args, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
      return r && r.ok ? done(r.text, !!r.isError) : done((r && r.error) || 'TD 답 없음', true);
    }
    return done(`쓸 수 없는 도구: ${name}`, true);
  }

  /** 설치한 Pd MCP 길이면 거래 뒤 번호 맞추기(pdResyncIndex — 부름 시작·Code Mode 채택과 같은 함수). 실패면 이유 글(부름 기록·도구 답에) · 아니면 null */
  async function resyncAfter(run, av, objects) {
    if (!(av.pd && av.pd.route === 'installed-mcp' && hub)) return null;
    const rs = await pdResyncIndex(hub, objects);
    if (rs.ok) { run.pdResyncFail = null; return null; }
    run.pdResyncFail = `번호 맞추기 실패 — ${rs.why}`;
    return run.pdResyncFail;
  }

  function summarize(run) {
    const per = {};
    for (const [k, v] of Object.entries(run.servers)) per[k] = { ok: v.ok, why: v.why || '', route: v.route || (v.ok ? 'installed-mcp' : ''), ...(v.off ? { off: true } : {}) }; // PC-CARD-01: off(이번 부름에서 뺀 것)를 화면까지
    // PK-18: writes.blender = 지금도 장면에 있는 쓰기(실행기가 마지막으로 멈춘 뒤에 끝난 것) · lost.blender = 그 전에 끝나 멈춤과 함께 사라진 것
    const down = run.blenderDown, lostB = down ? run.writes.blender.filter((w) => (w.t ?? w.at) <= down.at).length : 0;
    if (down && per.blender) per.blender = { ...per.blender, down: `짓는 도중 앱 안 Blender 실행기가 멈췄어요(${down.why}) — 다시 켠 실행기는 작품의 사본을 다시 열어요${lostB ? ` · 그 전에 MCP로 고친 ${lostB}번은 사라짐` : ''}` };
    return { at: run.started, servers: per, calls: run.calls.length, tools: run.calls.map((c) => ({ name: c.name, ok: c.ok, route: c.route })), writes: { blender: run.writes.blender.length - lostB, max: run.writes.max.length, td: run.writes.td.length, pd: run.writes.pd.length, app: run.writes.app.length }, ...(lostB ? { lost: { blender: lostB } } : {}), ...(run.pdVerify ? { pdVerify: run.pdVerify.slice(-3) } : {}), ...(run.pdResyncFail ? { pdResync: run.pdResyncFail } : {}), undone: false };
  }

  async function finish(run) {
    if (run.done) return run.part ? parts[run.part].rec : last;
    run.done = true; live.delete(run.id);
    if (run.offCar) { const off = run.offCar; run.offCar = null; off(); } // 멈춤 듣기는 여기까지(PK-18 — 아래 log가 실행기를 다시 켜는 것은 멈춤이 아님)
    if (run.server) await new Promise((res) => run.server.close(() => res()));
    if (pd && run.servers.pd?.ok) await pd.bridge.close(); // 부름이 끝나면 3000을 닫음(SPEED-PAR-01: Pd를 쓴 부름만 — 동시에 도는 Pd 부름을 끊지 않게)
    if (run.dir) { try { fs.rmSync(run.dir, { recursive: true, force: true }); } catch { /* 임시 */ } }
    // Blender: 설치한 MCP로 쓴 것은 사이드카 기록에서 이 부름 뒤 것을 찾아 되돌릴 번호를 정함
    if (car && run.servers.blender?.ok) {
      if (run.cp && run.cp.pin) { const e = await bcp.end(run.cp); run.blenderFirst = e.undo && { ...e.undo, run: run.id }; run.cpNote = e.note; run.ended = now(); } else {
        const lg = await car.internal({ type: 'mcp', action: 'log', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null);
        const mine = lg && lg.ok ? lg.entries.filter((e) => e.at * 1000 >= run.started - 1000) : [];
        run.blenderFirst = mine.length ? mine[0].id : null;
      }
      await car.internal({ type: 'mcp', action: 'stop', gen: { work: 'ai-mcp', seq: 0 } }).catch(() => null); // 부름이 끝나면 9876을 닫음
    }
    const rec = { ...summarize(run), used: true, undo: { blender: run.blenderFirst ?? null, max: run.writes.max.map((w) => w.varname), td: run.writes.td.map((w) => w.path), pd: run.writes.pd.length && run.servers.pd?.ok ? run.servers.pd.mark : null }, ...(run.cpNote ? { blenderNote: run.cpNote } : {}) };
    if (run.part) { parts[run.part] = { rec, started: run.started, ended: now() }; return rec; }
    last = rec;
    return last;
  }

  /** 본래 부름과 겹쳐 돈 프로그램별 부름(끝나지 않았거나 본래 부름이 시작한 뒤 끝남) — 지난 짓기의 것은 섞지 않음 */
  const liveParts = () => (last ? Object.entries(parts).filter(([, p]) => p.ended == null || p.ended >= last.at) : []);
  /** 화면이 보는 기록: 본래 부름 + 프로그램별 부름(그 앱 칸은 그 부름의 결과 · 도구 수·지은 것은 더함) */
  function merged() {
    const ps = liveParts();
    if (!last || !ps.length) return last;
    const servers = { ...last.servers }, writes = { ...last.writes };
    let calls = last.calls, tools = [...last.tools], used = last.used;
    for (const [k, p] of ps) {
      if (p.rec.servers[k]) servers[k] = p.rec.servers[k];
      calls += p.rec.calls; tools = tools.concat(p.rec.tools); used = used || p.rec.used;
      for (const w of Object.keys(writes)) writes[w] += p.rec.writes[w] || 0;
    }
    return { ...last, used, servers, calls, tools, writes, parts: ps.map(([k]) => k) };
  }

  /** 마지막 짓기(본래 부름 + 겹쳐 돈 프로그램별 부름)가 바깥에 지은 것을 거꾸로(TD → Max → Pd → Blender) 되돌림
   *  UNDO-WHY-01(사용자 11-26 09:2x "코드로"): 앱마다 결과(parts)를 돌려줌 · 하나라도 거절·실패면 ok 아님(partial = 일부는 됨) ·
   *  기록에 undoResult로 남김(카드가 '되돌림'이라 쓰지 않게) · 한 번만 해 봄(강제 되돌리기·다시 덮어쓰기 없음) */
  async function undoLast() {
    const recs = [last, ...liveParts().map(([, p]) => p.rec)].filter((r) => r && r.undo && !r.undone);
    if (!last || last.undone || !recs.length) return { ok: false, partial: false, detail: '되돌릴 AI MCP 작업이 없어요', parts: [] };
    const parts = [];
    for (const r of recs) {
      parts.push(...await undoParts(r.undo));
      // 체크포인트를 끝에 남기지 못한 부름(실행기 재시작 등): Blender를 고쳤는데 되돌릴 것이 없음 — 되돌림으로 치지 않음
      if (r.undo.blender == null && r.writes && r.writes.blender > 0) parts.push({ app: 'blender', ok: false, text: `못 되돌림(${r.blenderNote || '이 부름 Blender 쓰기의 되돌릴 기록이 없어요'})` });
      r.undone = true;
    }
    const ok = parts.every((x) => x.ok), partial = !ok && parts.some((x) => x.ok);
    const detail = parts.map((x) => `${LABEL[x.app]}: ${x.text}`).join(' · ') || '되돌릴 것이 없었어요';
    last = { ...last, undone: true, undoResult: { ok, partial, text: detail } };
    return { ok, partial, detail, parts };
  }
  const LABEL = { td: 'TD', max: 'Max', pd: 'Pd', blender: 'Blender' };
  /** 기록 하나의 바깥 되돌리기 → [{ app, ok, text }] (cm-ext-undo는 아래 undoOne 글 목록을 씀) */
  async function undoParts(u) {
    const out = [];
    if (u.td.length && hub) {
      const r = await hub({ server: 'td', tool: 'execute_code', args: { code: tdUndoCode(u.td) }, timeout: 60 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      const ok = !!(r && r.ok && !r.isError);
      out.push({ app: 'td', ok, text: ok ? '지움' : `못 지움(${(r && (r.error || r.text)) || ''})`.slice(0, 200) });
    }
    if (u.max.length && hub) {
      const r = await hub({ server: 'max', remove: u.max, timeout: 30 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      out.push({ app: 'max', ok: !!(r && r.ok), text: r && r.ok ? r.text : `못 지움(${(r && r.error) || ''})`.slice(0, 200) });
    }
    if (u.pd != null && pd) {
      const r = await pd.ask({ op: 'revert', mark: u.pd }).catch((e) => ({ ok: false, error: e.message }));
      out.push({ app: 'pd', ok: !!(r && r.ok), text: r && r.ok ? '부름 전 패치로' : `못 되돌림(${(r && r.error) || ''})`.slice(0, 200) });
    }
    if (u.blender != null && typeof u.blender === 'object' && bcp) { const b = await bcp.undo(u.blender, bcp.mineOf(bcalls, u.blender.run)); out.push({ app: 'blender', ok: !!b.ok, text: b.text }); } // 체크포인트(사슬·남의 쓰기 검사 → restore · readback)
    else if (u.blender != null && car) {
      const r = await car.internal({ type: 'mcp', action: 'revert', entry: u.blender, gen: { work: 'ai-mcp', seq: 0 } }).catch((e) => ({ ok: false, error: e.message }));
      out.push({ app: 'blender', ok: !!(r && r.ok), text: r && r.ok ? '실행 전 장면으로' : `못 되돌림(${(r && r.error) || '답 없음'})` });
    }
    return out;
  }
  const undoOne = async (u) => (await undoParts(u)).map((x) => `${LABEL[x.app]}: ${x.text}`);

  /** PICK-APPS-01: 긴 부름 전 빠른 확인(고른 앱만 · 안 붙은 TD·Max는 그 앱만 깨움) */
  const check = (apps) => checkApps({ car, pd, ensure: hub ? ensure : null, wake }, apps);
  /** CM-01: Capability Broker가 붙는 지금 부름(끝났으면 null) — broker의 mcp route가 직접 길과 **같은 call**을 부름(같은 정책·호출 상한·기록·되돌리기) */
  // CM-05: session(id) = 그 부름 · session() = 지금 도는 부름이 **하나일 때만**(여럿이면 null — 마지막 준비 부름을 짐작해 남의 세션에 쓰지 않음)
  const session = (r) => {
    if (r === undefined) r = live.size === 1 ? [...live.values()][0] : null;
    else if (typeof r === 'string') r = live.get(r) || null;
    return r && !r.done ? { id: r.id, part: r.part, av: r.servers, started: r.started, calls: () => r.calls.length, mineMax: () => new Set(r.writes.max.map((w) => w.varname)), call: (n, a, o) => call(r, r.servers, n, a, o), done: () => r.done } : null;
  };
  const sessions = () => [...live.values()].filter((r) => !r.done).map((r) => ({ id: r.id, part: r.part, started: r.started, apps: Object.keys(r.servers).filter((k) => r.servers[k] && r.servers[k].ok) }));
  return { prepare, check, undoLast, last: merged, session, sessions, codeModeWrite: { commit: cmw.commit, rollback: cmw.rollback, cancel: cmw.cancel, undoExt: cmw.undoExt }, _call: call, _servers: servers, _run: () => current, _summary: summarize, cmExt: (id) => require('./cm-ext-undo.cjs').makeExtUndo({ hub, undoOne, run: (typeof id === 'string' ? live.get(id) : current) || null }) }; // CMO-CAPS: 같은 Max·TD 되돌리기(벤치 하네스·시험)
}

/** 앱 본체(main.cjs)가 실행기를 쓸 때 켜는 관리자를 늦게 잡음 — 부를 때마다 그때의 관리자(PK-18: 멈춤 듣기 onStatus 포함) */
const lazyCar = (get) => ({ internal: (r) => get().internal(r), status: () => get().status(), onStatus: (f) => get().onStatus(f) });

module.exports = { createAiMcp, lazyCar, tdBuildCode, tdUndoCode, pdDirectFudi, pdMcpArgs, PD_TOOLS, BLENDER_MCP_PORT, PROXY };
