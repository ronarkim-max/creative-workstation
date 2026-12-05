'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-03 — 좁은 write capability(Blender + Renat 작품 그래프)와 그 route.
 * 정본 설계: docs/working/CODE_MODE_HYBRID_ARCHITECTURE_20261125.md 5절(Blender·Renat) · 7절(상태·Undo) · 9절 CM-03.
 *
 * 새 위험 경로를 만들지 않는다:
 *  - blender.object.set_transform: 형식 있는 인자(물체 이름·location|rotation_euler|scale·숫자 셋)를 **앱이 쓴 짧은 bpy 글**로 낮춰(lower)
 *    기존 길 그대로 보낸다 = 공통 정책 checkCall('blender_execute_code') → 사이드카 'mcp command execute_code'(check_code·제한 builtins·
 *    실행 전 장면 사본 journal·작업 줄 하나). AI가 쓴 bpy 글은 이 capability로 못 보낸다(이름은 JSON 글자로만 들어감).
 *    rollback = snapshot(사이드카가 실행 전 장면을 떠 둠 → 'mcp revert <entry>').
 *  - app.graph.add_node · set_value · connect: 같은 단계 말({add}·{set}·{connect})로 낮춰 공통 정책 checkCall('app_apply_steps')을 거친 뒤
 *    작품에 **바로 넣지 않고** 이 run의 후보(staged)에만 둔다 — 화면이 같은 검사(planFromAI)로 미리 보기만 한다. 후보는 문서 밖이라
 *    rollback = copy-only(버리면 끝). 채택(commit) 때 화면이 작품 명령 한 칸 + Blender 걸음을 실행 취소 한 칸(runGrouped)으로 묶는다.
 *  - 읽기(blender.scene.inspect·object.inspect·app.graph.read)도 같은 사이드카 명령·같은 화면 질문.
 * 등록: 기존 registry를 감싼다(withWrites) — cm-registry.cjs는 바꾸지 않음(CM-04 브랜치와 겹치지 않게). 연결 = 그 앱이 지금 붙음(av[app].ok).
 * 디스크에 쓰지 않음(Blender 사본 journal은 사이드카의 기존 임시 폴더).
 */
const crypto = require('node:crypto');
const C = require('./cm-contract.cjs');
const CAND = require('./cm-candidates.cjs');
const STRUCT = require('./cm-struct.cjs'); // W2-AI: 구조 탐색·개입 읽기(pd.struct.*) // CMO-CAND(사용자 11-26 06:0x "코드로"): recipe·music·앱 안 Pd 쓰기 후보 판
/** 사이드카 기록의 code_sha와 같은 꼴(sha256 앞 16자) — 이 run이 보낸 쓰기만 골라 되돌리려고 */
const codeSha = (code) => crypto.createHash('sha256').update(String(code), 'utf8').digest('hex').slice(0, 16);

const GEN = Object.freeze({ work: 'cm-write', seq: 0 });
const NUM = { type: 'number', minimum: -1e6, maximum: 1e6 };
const L = (timeoutMs, maxBytes = 140000) => ({ timeoutMs, maxBytes });
const base = (o) => Object.freeze({ version: '1.0.0', outputSchema: { type: ['object', 'array', 'string', 'number', 'null'] }, thread: 'app-main', provenance: 'app:cm-03', ...o });

const OBJ_NAME = /^[^\0\n\r]{1,63}$/; // Blender 이름 한도 63자 · 줄바꿈 없음 — 글자 그대로 JSON 글로만 들어감
const CHANNELS = Object.freeze(['location', 'rotation_euler', 'scale']);
/** blender.object.set_transform 인자 → 앱이 쓴 bpy 글(사이드카 check_code를 그대로 지남). 틀리면 throw */
function blenderTransformCode(a) {
  if (!a || typeof a.object !== 'string' || !OBJ_NAME.test(a.object) || a.object.startsWith('__')) throw new Error('object: 1~63자 물체 이름');
  if (!CHANNELS.includes(a.channel)) throw new Error(`channel: ${CHANNELS.join('|')}`);
  if (!Array.isArray(a.value) || a.value.length !== 3 || !a.value.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e6)) throw new Error('value: 유한한 숫자 셋');
  const name = JSON.stringify(a.object); // JSON 글 = 올바른 Python 글(따옴표·역슬래시·\u 이스케이프)
  return [
    '_o = bpy.context.scene.objects.get(' + name + ')',
    'if _o is None:',
    '    raise KeyError(' + JSON.stringify(`물체가 없어요: ${a.object}`) + ')',
    `_b = tuple(round(float(v), 6) for v in _o.${a.channel})`,
    `_o.${a.channel} = (${a.value.map((v) => Number(v).toString()).join(', ')})`,
    `print(repr({'object': _o.name, 'channel': '${a.channel}', 'before': _b, 'after': tuple(round(float(v), 6) for v in _o.${a.channel})}))`,
  ].join('\n');
}

/**
 * CODE-MODE-OPTIMIZATION-01 5절 — 물체 여럿의 transform을 **앱이 쓴 bpy 글 하나**로(반복은 Blender 안). 모두 먼저 찾고(없으면 아무것도 안 바꾸고 KeyError)
 * 그다음 한꺼번에 — 한 기록(작업 줄 하나·실행 전 장면 사본 하나) = 되돌리기 한 번. 답은 개수만(큰 중간 결과를 모델·worker로 안 보냄).
 */
const MAX_BATCH = 1000;
const MAX_CODE_BYTES = 60000; // 사이드카 check_code MAX_CODE(64KB) 안쪽
function blenderBatchTransformCode(a) {
  if (!a || !Array.isArray(a.items) || !a.items.length || a.items.length > MAX_BATCH) throw new Error(`items: 1~${MAX_BATCH}개`);
  const rows = a.items.map((it, i) => {
    try { blenderTransformCode(it); } catch (e) { throw new Error(`items[${i}]: ${e.message}`); }
    return `(${JSON.stringify(it.object)}, ${JSON.stringify(it.channel)}, (${it.value.map((v) => Number(v).toString()).join(', ')}))`;
  });
  const code = [
    '_rows = [', ...rows.map((r) => `    ${r},`), ']',
    '_objs = bpy.context.scene.objects',
    '_miss = [n for (n, _c, _v) in _rows if _objs.get(n) is None]',
    'if _miss:',
    '    raise KeyError("물체가 없어요(아무것도 안 바꿈): " + ", ".join(_miss[:10]))',
    '_n = 0',
    'for (_name, _ch, _val) in _rows:',
    '    _o = _objs.get(_name)',
    "    _cur = _o.location if _ch == 'location' else _o.rotation_euler if _ch == 'rotation_euler' else _o.scale",
    '    if tuple(round(float(v), 6) for v in _cur) != tuple(round(float(v), 6) for v in _val):',
    '        _n += 1',
    "    if _ch == 'location':",
    '        _o.location = _val',
    "    elif _ch == 'rotation_euler':",
    '        _o.rotation_euler = _val',
    '    else:',
    '        _o.scale = _val',
    "print(repr({'count': len(_rows), 'changed': _n}))",
  ].join('\n');
  if (Buffer.byteLength(code) > MAX_CODE_BYTES) throw new Error(`bpy 글이 사이드카 한도(${MAX_CODE_BYTES}바이트)를 넘어요 — items를 나눠 여러 번(각각 기록 하나)`);
  return code;
}

const STEP = {
  'app.graph.add_node': (a) => ({ add: a.kind, as: a.as, ...(a.label ? { label: a.label } : {}), ...(a.code ? { code: a.code } : {}) }), // code = 식 노드(expr)의 계산 법칙(CM-06 — 같은 단계 말 · planFromAI가 해석 검사)
  'app.graph.set_value': (a) => ({ set: { node: a.node, param: a.param, value: a.value } }),
  'app.graph.connect': (a) => ({ connect: { from: a.from, to: a.to } }),
};

/** CM-03 capability — lower(args) = 공통 정책(checkCall)이 보는 기존 도구 인자 */
const WRITE_CAPS = Object.freeze([
  base({ id: 'blender.object.set_transform', tool: 'blender_execute_code', app: 'blender', effect: 'write-owned', ownership: 'blender:own-scene-copy', rollback: 'snapshot', routes: ['native'], limits: L(140000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['object', 'channel', 'value'], properties: { object: { type: 'string', minLength: 1, maxLength: 63 }, channel: { type: 'string', enum: [...CHANNELS] }, value: { type: 'array', minItems: 3, maxItems: 3, items: NUM } } },
    lower: (a) => ({ code: blenderTransformCode(a) }),
    example: 'await tools.call("blender.object.set_transform", { object: "Cube", channel: "location", value: [0, 0, 1.5] })',
    description: '앱 안 Blender(앱 관리 사본) 물체 하나의 location·rotation_euler·scale을 숫자 셋으로(앱이 쓴 bpy · 사이드카 코드 검사 · 실행 전 장면 사본 → 되돌리기 = snapshot)' }),
  // CODE-MODE-OPTIMIZATION-01 5절: Code Mode 안에서 그 프로그램의 배치 실행을 부름 — 새 위험 경로 없음(아래 둘 다 기존 blender_execute_code와 같은 차례:
  // lower → 공통 정책 checkCall('blender_execute_code') → 사이드카 check_code·제한 builtins·실행 전 장면 사본·작업 줄 하나). 보낸 글의 code_sha를 run이 알아
  // run rollback(사이드카 기록)에 들어감. routes: native(사이드카 바로) 먼저, 없으면 mcp(직접 길과 같은 call — 같은 사이드카 기록).
  base({ id: 'blender.batch.set_transform', tool: 'blender_execute_code', app: 'blender', effect: 'write-owned', ownership: 'blender:own-scene-copy', rollback: 'snapshot', routes: ['native', 'mcp'], limits: L(140000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', minItems: 1, maxItems: MAX_BATCH, items: { type: 'object', additionalProperties: false, required: ['object', 'channel', 'value'], properties: { object: { type: 'string', minLength: 1, maxLength: 63 }, channel: { type: 'string', enum: [...CHANNELS] }, value: { type: 'array', minItems: 3, maxItems: 3, items: NUM } } } } } },
    lower: (a) => ({ code: blenderBatchTransformCode(a) }),
    example: 'await tools.call("blender.batch.set_transform", { items: names.map((n, i) => ({ object: n, channel: "location", value: [i, 0, 3] })) })  // 100개 = 부름 1번',
    description: '앱 안 Blender 물체 여럿(최대 1000 · bpy 글 60KB 안)의 location·rotation_euler·scale을 앱이 쓴 bpy 글 하나로 한꺼번에(반복은 Blender 안 · 없는 물체가 있으면 아무것도 안 바꿈 · 기록 하나 = 되돌리기 한 번) — 답은 개수만' }),
  base({ id: 'blender.batch.exec', tool: 'blender_execute_code', app: 'blender', effect: 'write-owned', ownership: 'blender:own-scene-copy', rollback: 'snapshot', routes: ['native', 'mcp'], limits: L(140000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['code'], properties: { code: { type: 'string', minLength: 1, maxLength: 200000 } } },
    lower: (a) => ({ code: a.code }),
    example: 'await tools.call("blender.batch.exec", { code: "for i in range(100):\\n    o = bpy.context.scene.objects.get(f\'Rec_{i}\')\\n    if o: o.location.z = 3\\nprint(\'ok\')" })',
    description: '앱 안 Blender에서 bpy 글 하나 실행(반복·측정·조건을 Blender 안에서 — 직접 MCP blender_execute_code와 같은 검사: 사이드카 코드 검사·제한 builtins·실행 전 장면 사본) · Code Mode run 후보(사람 채택 전 작품 반영 아님) · run rollback에 포함 · print()가 답' }),
  base({ id: 'app.graph.add_node', tool: 'app_apply_steps', app: 'app', effect: 'write-owned', ownership: 'app:work-candidate', rollback: 'copy-only', routes: ['native'], limits: L(30000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['kind', 'as'], properties: { kind: { type: 'string', minLength: 1, maxLength: 64 }, as: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,32}$' }, label: { type: 'string', maxLength: 60 }, code: { type: 'string', minLength: 1, maxLength: 2000 } } },
    lower: (a) => ({ steps: [STEP['app.graph.add_node'](a)] }),
    example: 'await tools.call("app.graph.add_node", { kind: "expr", as: "law", code: "0.5 + 0.5 * sin(2 * pi * 0.5 * t)" })  // t = 공통 타임라인 초 · 뒤 call에서 "$law"로',
    description: 'Renat 작품 그래프에 노드 하나(후보 — 채택 전에는 작품 밖 · 같은 검사 planFromAI로 미리 보기)' }),
  base({ id: 'app.graph.set_value', tool: 'app_apply_steps', app: 'app', effect: 'write-owned', ownership: 'app:work-candidate', rollback: 'copy-only', routes: ['native'], limits: L(30000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['node', 'param', 'value'], properties: { node: { type: 'string', minLength: 1, maxLength: 120 }, param: { type: 'string', minLength: 1, maxLength: 64 }, value: NUM } },
    lower: (a) => ({ steps: [STEP['app.graph.set_value'](a)] }),
    example: 'await tools.call("app.graph.set_value", { node: "node-sensor-noise", param: "rate", value: 0.8 })',
    description: 'Renat 작품 노드 값 하나(후보 — 채택하면 작품 명령 한 칸)' }),
  base({ id: 'app.graph.connect', tool: 'app_apply_steps', app: 'app', effect: 'write-owned', ownership: 'app:work-candidate', rollback: 'copy-only', routes: ['native'], limits: L(30000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: { type: 'string', minLength: 3, maxLength: 160 }, to: { type: 'string', minLength: 3, maxLength: 160 } } },
    lower: (a) => ({ steps: [STEP['app.graph.connect'](a)] }),
    example: 'await tools.call("app.graph.connect", { from: "$law.out", to: "node-x.in" })',
    description: 'Renat 작품 연결 하나("노드.포트" → "노드.포트", 후보)' }),
  // CMO-CAPS(사용자 11-25 18:18 결정 3 — 기존 허용 기능 중 Code Mode에 빠진 것): 작품 단계 묶음을 **후보로**(직접 길 app_apply_steps와 같은 단계 말·같은 공통 정책 ·
  // 바로 넣지 않고 run 후보 — 채택 때 작품 명령 한 칸). 등록부의 app.work.apply(mcp — 바로 넣음)를 Code Mode 안에서는 이것으로 바꿔 씀(withWrites).
  base({ id: 'app.work.apply', tool: 'app_apply_steps', app: 'app', effect: 'write-owned', ownership: 'app:work-candidate', rollback: 'copy-only', routes: ['native'], limits: L(30000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['steps'], properties: { steps: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } } } },
    lower: (a) => ({ steps: a.steps }),
    example: 'await tools.call("app.work.apply", { steps: [{ add: "expr", as: "law", code: "0.5 + 0.5 * sin(t)" }, { connect: { from: "$law.out", to: "node-x.in" } }] })',
    description: 'Renat 작품에 단계 묶음({add}·{set}·{connect} — 직접 app_apply_steps와 같은 말)을 후보로(채택 전에는 작품 밖 · 같은 검사 planFromAI로 미리 보기 · 채택 = 작품 명령 한 칸)' }),
  base({ id: 'app.graph.read', tool: 'app_read_work', app: 'app', effect: 'read', ownership: 'app:work', rollback: 'none', routes: ['native'], limits: L(15000, 150000),
    inputSchema: require('./ai-mcp-app.cjs').READ_SCHEMA,
    description: 'Renat 작품 그래프(노드·포트·연결·값)·시퀀서 지금 그대로 + 이 run의 후보 단계 — 크면 온전한 JSON에 partial·omitted(뺀 것은 지어내지 않음) · focus(노드·트랙 id)+hops(0..6) = 그 둘레 전문' }),
  // CMO-CAND: 시작 조각·시퀀서·앱 안 Pd 쓰기도 후보로(같은 도구·같은 공통 정책 · 채택 = 작품 명령 한 칸) — cm-candidates.cjs
  ...CAND.CAND_CAPS,
  ...STRUCT.STRUCT_CAPS,
]);
/** 읽기 BUILTIN도 이 run에서는 사이드카 길(native)로 — 세션(mcp)이 없을 때 */
const NATIVE_TOO = new Set(['blender.scene.inspect', 'blender.object.inspect']);
/**
 * CMO-CAPS(사용자 11-25 18:18 결정 1·3): Code Mode run **기본 허락**에 더하는 기존 직접 길 쓰기 — 권한을 넓히지 않음(직접 MCP 길이 이미 허락한 같은 도구 ·
 * 같은 공통 정책 checkCall · 같은 소유권: Max = 이번 부름에 AI가 더한 cwai_ 물체만 · TD = /cw_ai 안만). Code Mode에서는 mcp 길(그 AI 부름의 같은 call)로만 가고,
 * run이 더한 Max 물체·TD 연산자를 기록해 실패·취소·버림 때 지우고 다시 읽어 확인(cm-run-tx ext) · 채택하면 Ctrl+Z 한 칸에 들어감(cm-ext 걸음).
 *  - blender.code.execute: AI가 쓴 bpy(blender.batch.exec와 같은 도구·같은 검사 — 사이드카 check_code·제한 builtins · run 체크포인트)
 * 넣지 않은 것과 이유: docs/working/CODE_MODE_OPT_CAPS_AUDIT_20261125.md
 */
const DEFAULT_EXTRA = Object.freeze(['blender.code.execute', 'max.object.add', 'max.object.connect', 'max.object.set_number', 'max.object.set_message_text', 'max.object.set_attribute', 'max.object.remove', 'td.network.build']);
const SIDE_KIND = Object.freeze({ 'blender.scene.inspect': 'get_scene_info', 'blender.object.inspect': 'get_object_info', 'blender.object.set_transform': 'execute_code', 'blender.batch.set_transform': 'execute_code', 'blender.batch.exec': 'execute_code' });

for (const c of WRITE_CAPS) { const e = C.capabilityErrors(c); if (e.length) throw new Error(`CM-03 ${c.id}: ${e.join(' · ')}`); }

/**
 * 기존 registry(cm-registry createRegistry)를 감싸 CM-03 capability를 더함 — 같은 표면(get·connected·search·describe).
 * 연결: write cap은 그 앱이 지금 붙어 있을 때(av[app].ok)만.
 */
function withWrites(reg) {
  const extra = new Map(WRITE_CAPS.map((c) => [c.id, c]));
  const widen = (c) => (c && NATIVE_TOO.has(c.id) ? Object.freeze({ ...c, routes: [...new Set([...c.routes, 'native'])] }) : c);
  const get = (id) => extra.get(id) || widen(reg.get(id));
  const on = (c, av) => (CAND.IDS.has(c.id) ? CAND.candConnected(c, av) : !!(av[c.app] && av[c.app].ok));
  const connected = (av = {}) => [...reg.connected(av).filter((c) => !extra.has(c.id)).map(widen), ...WRITE_CAPS.filter((c) => on(c, av))]; // 같은 id면 Code Mode 판(후보)이 이김
  /** CMO-3: 한/영·동의어·순위·빈 결과 관련 기능·허락 밖 대체(cm-context searchList) — 표면·범위 그대로(등록 ∩ 연결 ∩ only) */
  const search = (av, query = '', opts = {}) => require('./cm-context.cjs').searchList(connected(av), query, opts);
  function describe(av, ids = [], only) {
    const now = new Map(connected(av).map((c) => [c.id, c]));
    return (Array.isArray(ids) ? ids : [ids]).slice(0, 50).map((id) => now.get(id)).filter((c) => c && (!only || only.has(c.id)))
      .map(({ lower: _l, ...c }) => ({ ...c, contractVersion: C.VERSION }));
  }
  return { ...reg, get, connected, search, describe, forTool: reg.forTool, register: reg.register, ids: () => [...reg.ids(), ...extra.keys()] };
}

/**
 * native route(사이드카 + 화면 후보). tx = cm-run-tx의 run 상태 칸(blenderEntries·staged). 이 route는 기록만 하고 판정은 broker가 이미 끝냄.
 * car = 사이드카 관리자({ internal }) · app = { ask(q) } (app-work-main의 ask와 같은 꼴, cm- 질문)
 */
function writeRoute({ car, app, pd = null, txOf, pdTx = null, pdVerify }) {
  /** 지금까지의 작품 후보 전체(단계·시퀀서·Pd 글) — 화면 cm-preview·cm-commit이 한꺼번에 같은 검사로 */
  const stagedFor = (tx) => (o = {}) => ({ steps: tx.staged, music: tx.music || [], pd: tx.pd && tx.pd.patch !== tx.pd.base ? { patch: tx.pd.patch, expect: tx.pd.base, track: tx.pd.track } : null, ...o });
  return {
    available: (cap) => {
      if (SIDE_KIND[cap.id]) return car ? true : '앱 안 Blender 관리자가 없어요';
      if (STRUCT.READ_IDS.has(cap.id)) return STRUCT.available();
      if (CAND.PD_IDS.has(cap.id)) return app && pd ? true : '화면(작품)·앱 안 Pd가 없어요';
      if (cap.app === 'app' && (STEP[cap.id] || CAND.IDS.has(cap.id) || cap.id === 'app.work.apply') || cap.id === 'app.graph.read') return app ? true : '화면(작품)이 없어요';
      return 'CM-03 길이 아닌 capability';
    },
    exec: async (cap, args, env) => {
      const tx = txOf(env.run.runId);
      if (!tx) return C.rejected(null, 'native', C.CODES.RUN_UNKNOWN, '이 run의 쓰기 기록이 없어요');
      if (SIDE_KIND[cap.id]) {
        const kind = SIDE_KIND[cap.id];
        const params = kind === 'execute_code' ? { code: env.lowered.code } : kind === 'get_object_info' ? { name: args.name } : {};
        if (kind === 'execute_code') tx.sentShas.add(codeSha(params.code)); // 보내기 전에(답이 사라져도 기록에서 우리 것을 알아봄)
        const r = await car.internal({ type: 'mcp', action: 'command', command: { type: kind, params }, gen: GEN });
        if (!r || !r.ok) {
          if (kind === 'execute_code') return C.unknown(null, 'native', `사이드카 답 없음(됐는지 몰라요 — 되돌리기는 장면 다시 읽기로 확인): ${r && r.error}`);
          return C.failed(null, 'native', C.CODES.TOOL_ERROR, (r && r.error) || '사이드카 답 없음', true);
        }
        const a = r.answer || {};
        const entry = Number.isInteger(a.entry) ? a.entry : a.result && Number.isInteger(a.result.entry) ? a.result.entry : null;
        if (kind === 'execute_code' && entry !== null) tx.blenderEntries.push({ entry, at: Date.now(), cap: cap.id, ok: a.status === 'success' });
        if (a.status !== 'success') return C.failed(null, 'native', C.CODES.TOOL_ERROR, a.message || 'Blender가 거절', false, entry !== null ? { data: { entry } } : {});
        return C.ok(null, 'native', kind === 'execute_code' ? { entry, changed: !!a.result.changed, printed: String(a.result.result || '').slice(0, 2000) } : a.result);
      }
      if (STRUCT.READ_IDS.has(cap.id)) return STRUCT.exec(cap, env.lowered);
      if (CAND.PD_IDS.has(cap.id)) {
        const r = await CAND.pdCandidate({ cap, lowered: env.lowered, tx, pd, app, pdTx: pdTx || require('./pd-app-tx.cjs').appPdTx, verify: pdVerify === undefined ? require('./pd-app-tx.cjs').verifyPatch : pdVerify, stagedFor: stagedFor(tx) });
        return r;
      }
      if (cap.id === 'app.music.apply') {
        const more = env.lowered.ops;
        if (tx.music.length + more.length > CAND.MAX_MUSIC) return C.rejected(null, 'native', C.CODES.CALL_LIMIT, `한 run의 시퀀서 후보는 ${CAND.MAX_MUSIC}연산까지(지금 ${tx.music.length})`);
        const r = await app.ask({ op: 'cm-preview', ...stagedFor(tx)({ music: [...tx.music, ...more] }) });
        if (!r || !r.ok) return C.failed(null, 'native', C.CODES.TOOL_ERROR, `후보에 안 넣었어요(작품 그대로): ${(r && r.error) || '화면 답 없음'}`);
        tx.music.push(...more);
        return C.ok(null, 'native', { stagedMusic: tx.music.length, preview: safeJson(r.text) });
      }
      if (cap.id === 'app.graph.read') {
        const r = await app.ask({ op: 'cm-read', ...stagedFor(tx)({ steps: tx.staged.slice() }), ...(args && args.focus !== undefined ? { focus: args.focus } : {}), ...(args && args.hops !== undefined ? { hops: args.hops } : {}) }); // 검토 ④: 고치지 않고 넘김 — 틀린 모양은 app-work-main이 거절
        if (!r || !r.ok) return C.failed(null, 'native', C.CODES.TOOL_ERROR, (r && r.error) || '화면 답 없음', true);
        return C.ok(null, 'native', safeJson(r.text));
      }
      // 작품 후보: 같은 검사(화면 planFromAI)를 지금까지의 후보 + 이 단계로 미리 봄 — 통과해야 후보에 둠(작품은 그대로)
      const more = cap.id === 'app.work.apply' ? env.lowered.steps
        : cap.id === 'app.recipe.apply' ? [{ recipe: { name: args.name, params: { ...(args.law ? { law: args.law } : {}), ...(args.voice ? { voice: args.voice } : {}), ...(args.picture ? { picture: args.picture } : {}) }, ...(args.as ? { as: args.as } : {}) } }]
          : [STEP[cap.id](args)];
      if (tx.staged.length + more.length > 64) return C.rejected(null, 'native', C.CODES.CALL_LIMIT, `한 run의 작품 후보는 64단계까지(지금 ${tx.staged.length})`);
      const r = await app.ask({ op: 'cm-preview', ...stagedFor(tx)({ steps: [...tx.staged, ...more] }) });
      if (!r || !r.ok) return C.failed(null, 'native', C.CODES.TOOL_ERROR, `후보에 안 넣었어요(작품 그대로): ${(r && r.error) || '화면 답 없음'}`);
      tx.staged.push(...more);
      return C.ok(null, 'native', { staged: tx.staged.length, preview: safeJson(r.text) });
    },
  };
}
const safeJson = (t) => { try { return JSON.parse(String(t)); } catch { return String(t ?? '').slice(0, 4000); } };

module.exports = { DEFAULT_EXTRA, WRITE_CAPS, CHANNELS, blenderTransformCode, blenderBatchTransformCode, MAX_BATCH, withWrites, writeRoute, GEN, codeSha };
