// CODE-MODE-OPTIMIZATION-01 3절(CMO-3) — Adaptive Capability Context 시험. **모델 호출 0**(로컬 함수 · 가짜 CLI = MCP 프록시에 tools/list만 하는 작은 stdio 클라이언트).
// 등급: 단위(순수 함수) + 배선(진짜 ai-mcp prepare · 진짜 ai-mcp-proxy.cjs · 가짜 앱 사이드카). 실모델·실앱 아님. 토큰 = 근사(ascii/4+nonascii*1).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const cp = require('node:child_process');
const CC = require('./cm-context-contract.cjs');
const X = require('./cm-context.cjs');
const { createRegistry, BUILTIN } = require('./cm-registry.cjs');
const { withWrites } = require('./cm-write.cjs');

const reg = () => withWrites(createRegistry({ builtin: BUILTIN.filter((c) => c.app !== 'pd') }));
const fullReg = () => withWrites(createRegistry());
const B01 = 'Task: In the Blender scene, read the current location of the object named "Branches". Then raise only its Z location by exactly 1.5 (keep X and Y). Reply JSON: {"before_z": <number>, "after_z": <number>}.';
const B02 = 'Task: In the Blender scene create 100 mesh cubes named Bench_000 … Bench_099 (three digits) in a 10×10 grid on the XY plane. Create 10 materials BenchMat_0 … BenchMat_9; each uses nodes, with a Principled BSDF linked to the Material Output.';
const B09 = 'Task: Move every object named Rec_0 … Rec_9 to Z = 3.0 (keep X, Y). The connection is unreliable: a call may fail even if its change was applied. Verify by reading the scene back.';
const ARM_B = ['blender.scene.inspect', 'blender.object.inspect', 'blender.code.execute']; // tools/cm-bench-host.cjs 258줄 B arm 허락(실측 판 그대로)
const PDAV = { ok: true, tools: [...require('./ai-mcp-pd.cjs').PD_TOOLS], schemas: {} };
const pat = (pats, id) => !pats || pats.some((p) => (p.endsWith('*') ? id.startsWith(p.slice(0, -1)) : id === p));

test('계약: 모양 검사 · 근사 토큰(방법 표시) · RouteRecord는 모르는 값을 지어내지 않음', () => {
  const c = X.buildContext({ request: B01, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true } });
  assert.deepEqual(CC.contextErrors(c), []);
  assert.equal(c.tokens.method, CC.TOKEN_METHOD);
  assert.equal(c.tokens.estimate, CC.estimateTokens(c.text));
  assert.equal(CC.estimateTokens('abcd'), 1); assert.equal(CC.estimateTokens('가나'), 2);
  assert.equal(c.searchStillOpen, true); assert.equal(c.route, null, 'Router 없으면 경로를 강제하지 않음(null)');
  const rec = CC.routeRecord({ context: c, chosen: 'code-mode', usedIds: ['blender.code.execute'] });
  assert.equal(rec.recommended, null); assert.equal(rec.agree, null); assert.equal(rec.result.status, 'not-run'); assert.equal(rec.contextTokens, c.tokens.estimate);
  assert.deepEqual(CC.routeErrors({ route: 'app-code', why: ['x'], cost: { modelTurns: 1, toolCalls: 1, approxTokens: 0 }, alternatives: [], escapeHatch: true }), []);
  assert.ok(CC.routeErrors({ route: 'code-mode', why: [], cost: {}, alternatives: [], escapeHatch: false }).length >= 2);
});

test('B01-B 원인 고침: MCP 전용 길 + B arm 허락이면 set_transform 추천 0 · 이유(not-allowed) + 실제로 쓸 수 있는 대체(blender.code.execute)', () => {
  const c = X.buildContext({ request: B01, av: { blender: { ok: true } }, registry: reg(), allowed: ARM_B, routes: { mcp: true } });
  const ids = c.recommended.map((h) => h.id);
  assert.ok(!ids.includes('blender.object.set_transform'), ids.join());
  assert.ok(ids.includes('blender.code.execute') && ids.includes('blender.object.inspect'), ids.join());
  const u = c.unavailable.find((x) => x.id === 'blender.object.set_transform');
  assert.ok(u && u.code === 'not-allowed' && u.alternative && u.alternative.use === 'blender.code.execute', JSON.stringify(c.unavailable));
  assert.equal(c.mode, 'mcp-only'); assert.equal(c.task.kind, 'single-write', '따옴표 안 이름("Branches")은 실험(branch)으로 읽지 않음');
  assert.match(c.text, /Not usable here: blender\.object\.set_transform/);
  const h = c.recommended.find((x) => x.id === 'blender.code.execute');
  assert.deepEqual(h.required, ['code']); assert.equal(h.route, 'mcp'); assert.ok(h.example && h.returns && h.sideEffects.includes('snapshot'));
  // 같은 요청 · 혼합 길(C arm 꼴) → set_transform을 native로 추천(필수 인자·enum·예시 포함)
  const m = X.buildContext({ request: B01, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true, native: true } });
  const st = m.recommended.find((x) => x.id === 'blender.object.set_transform');
  assert.ok(st, m.recommended.map((x) => x.id).join());
  assert.equal(st.route, 'native'); assert.deepEqual(st.required, ['object', 'channel', 'value']); assert.match(st.args.channel, /location\|rotation_euler\|scale/);
});

test('추천 불변식(여러 요청 × 여러 길·허락): 추천은 늘 연결 ∩ 허락 ∩ 열린 길 — 허락 밖 0 · MCP 전용에서 native 전용 0', () => {
  const reqs = [B01, B02, B09, '블렌더 물체 위치를 옮겨줘', '재질 노드 바꿔', '소리 패치 만들어서 pd로 들려줘', 'Max 패처에 오실레이터 더하고 연결해', 'TD 영상 네트워크 지어', '작품 그래프에 노드 추가', 'Blender 측정값을 Pd 소리로 보내고 TD로 시각화', '10개 후보 seed로 실험', '실시간으로 매 프레임 DSP', '', 'zzzz qqqq'];
  const avs = [{ blender: { ok: true } }, { blender: { ok: true }, app: { ok: true } }, { blender: { ok: false, why: '안 붙음' }, app: { ok: true } }, { blender: { ok: true }, pd: PDAV, app: { ok: true } }];
  const cfgs = [{ routes: { mcp: true } }, { routes: { native: true } }, { routes: { mcp: true, native: true } }, { routes: { mcp: true }, allowed: ARM_B }, { routes: { mcp: true, native: true }, allowed: ['blender.*'] }, { routes: { mcp: true, native: true }, allowed: ['app.graph.read'] }];
  let n = 0;
  for (const request of reqs) for (const av of avs) for (const cfg of cfgs) {
    const r = fullReg();
    const c = X.buildContext({ request, av, registry: r, ...cfg });
    assert.deepEqual(CC.contextErrors(c), [], request);
    const conn = new Map(r.connected(av).map((x) => [x.id, x]));
    for (const h of c.recommended) {
      n++;
      const cap = conn.get(h.id);
      assert.ok(cap, `연결 안 된 것 추천: ${h.id} (${request})`);
      assert.ok(pat(cfg.allowed, h.id), `허락 밖 추천: ${h.id} (${request} · ${JSON.stringify(cfg)})`);
      assert.ok(cap.routes.includes(h.route) && cfg.routes[h.route], `열리지 않은 길 추천: ${h.id} ${h.route}`);
      if (!cfg.routes.native) assert.ok(cap.routes.some((x) => x !== 'native'), `MCP 전용에서 native 전용 추천: ${h.id}`);
    }
    for (const u of c.unavailable) if (u.alternative && u.alternative.kind === 'capability') { const a = conn.get(u.alternative.use); assert.ok(a && pat(cfg.allowed, a.id) && a.routes.some((x) => cfg.routes[x]), `못 쓰는 대체: ${u.alternative.use}`); }
  }
  assert.ok(n > 100, `추천 수 ${n}`);
});

test('작업 꼴: 단일 읽기·쓰기·한 프로그램 배치·여러 앱·조건·실험·실시간 · 개수만으로 다른 앱/Code Mode 꼴이 되지 않음', () => {
  const k = (t) => X.analyzeTask(t).kind;
  assert.equal(k('What is the location of "Cube" in Blender?'), 'single-read');
  assert.equal(k(B01), 'single-write');
  assert.equal(k(B02), 'in-app-batch'); assert.equal(X.analyzeTask(B02).bulk, 100);
  assert.equal(k('블렌더 물체 100개 만들어'), 'in-app-batch');
  assert.equal(k('Blender 측정값을 Max 소리 파라미터로 보내'), 'cross-app');
  assert.equal(k('Blender 물체 높이를 재고, 결과에 따라 색을 바꿔'), 'conditional');
  assert.equal(k('Pd에서 10개 후보를 seed로 실험'), 'experiment');
  assert.equal(k('실시간으로 매 프레임 DSP 계산'), 'realtime');
  assert.equal(k(''), 'unknown');
  assert.deepEqual(X.analyzeTask('Blender 측정값을 Max 소리 파라미터로 보내').apps.sort(), ['blender', 'max']);
  // in-app-batch는 그 앱의 코드/배치 길을 맨 앞에(5절: 반복은 프로그램 안에서)
  const c = X.buildContext({ request: B02, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true, native: true } });
  assert.ok(['blender.batch.exec', 'blender.batch.set_transform', 'blender.code.execute'].includes(c.recommended[0].id), c.recommended.map((h) => h.id).join());
  assert.ok(!(c.recommended.some((h) => h.id === 'blender.batch.exec') && c.recommended.some((h) => h.id === 'blender.code.execute')), '같은 bpy 길 둘을 겹쳐 싣지 않음');
});

test('검색: 한/영·전문용어·동의어(위치=location=transform=이동 · 재질=material · 노드=node · 소리=audio=pd) · 순위', () => {
  const av = { blender: { ok: true }, app: { ok: true } };
  const r = reg();
  const top = (q, o = {}) => X.searchCaps(av, r, q, { routes: { mcp: true, native: true }, ...o }).results.map((x) => x.id);
  for (const q of ['물체 위치 옮기기', 'move object location', 'transform', '이동', 'set_transform', '회전', 'scale']) assert.equal(top(q)[0], 'blender.object.set_transform', `${q} → ${top(q)}`);
  assert.ok(top('노드 연결').includes('app.graph.connect'), top('노드 연결').join());
  assert.ok(top('node').some((id) => id.startsWith('app.graph.')));
  assert.ok(top('graph 값 설정').includes('app.graph.set_value'));
  // 재질: 이름 붙은 capability가 없음 → 빈 결과 대신 Blender의 코드 길(bpy)이 먼저
  const mat = X.searchCaps(av, r, '블렌더 재질', { routes: { mcp: true, native: true } });
  assert.equal(mat.mode, 'none'); assert.equal(mat.results[0].id, 'blender.code.execute'); assert.equal(mat.results[0].related, true);
  // 소리=audio=pd (Pd 앱이 붙었을 때) — 한/영 둘 다
  const pr = createRegistry(); const pav = { pd: PDAV };
  for (const q of ['소리', 'audio', 'pd 패치', '퓨어데이터 패치']) assert.ok(X.searchCaps(pav, pr, q, { routes: { mcp: true, native: true } }).results.some((x) => x.app === 'pd'), q);
  // 빈 질의 = 전부(예전 표면)
  assert.equal(r.search(av, '').length, r.connected(av).length);
});

test('빈 결과·허락 밖: 실제로 쓸 수 있는 관련 기능 + 대체 경로 · registry.search(broker·Code Mode 안 capabilities.search가 쓰는 것)도 같은 개선', () => {
  const av = { blender: { ok: true } };
  const r = reg();
  const s = X.searchCaps(av, r, 'object transform location set', { routes: { mcp: true }, allowed: ARM_B });
  assert.ok(!s.results.some((x) => x.id === 'blender.object.set_transform'));
  assert.ok(s.alternatives.some((a) => a.for === 'blender.object.set_transform' && a.use === 'blender.code.execute'), JSON.stringify(s.alternatives));
  assert.ok(s.results.some((x) => x.id === 'blender.code.execute' && x.alternativeFor === 'blender.object.set_transform'));
  const g = X.searchCaps(av, r, 'qqq zzz', { routes: { mcp: true } });
  assert.equal(g.mode, 'none'); assert.ok(g.results.length > 0 && g.results.every((x) => x.related));
  // 직접 MCP 도구가 보이면 tool 대체도
  const d = X.searchCaps(av, r, 'set_transform', { routes: { mcp: true }, allowed: ['blender.scene.inspect'], directTools: ['blender_execute_code'] });
  assert.ok(d.alternatives.some((a) => a.kind === 'tool' && a.use === 'blender_execute_code'), JSON.stringify(d));
  // registry.search(배열 표면 그대로) — only(이 run 허락)가 뺀 것은 대체 capability로
  const only = new Set(ARM_B);
  const arr = r.search(av, '위치 이동', { only });
  assert.ok(Array.isArray(arr) && !arr.some((x) => x.id === 'blender.object.set_transform'));
  assert.ok(arr.some((x) => x.id === 'blender.code.execute' && x.alternativeFor === 'blender.object.set_transform'), JSON.stringify(arr));
  assert.ok(arr.every((x) => only.has(x.id)), '허락 밖은 결과에 없음');
  assert.ok(r.search(av, 'zzz', { only }).every((x) => x.related && only.has(x.id)));
});

test('토큰 예산(근사): 흔한 요청은 1,500 안 · 연결이 많아도 앞 추천 2개는 필수 정보 그대로 · 넘으면 overBudget로 정직하게', () => {
  const many = { blender: { ok: true }, app: { ok: true }, pd: PDAV };
  for (const q of [B01, B02, B09, 'Blender 측정값을 Pd 소리로 보내고 작품 그래프 노드로 연결', '소리 패치 만들어']) {
    const c = X.buildContext({ request: q, av: many, registry: fullReg(), routes: { mcp: true, native: true } });
    assert.ok(c.tokens.estimate <= 1500, `${q.slice(0, 30)}: ${c.tokens.estimate}`);
  }
  const tight = X.buildContext({ request: 'Blender 측정값을 Pd 소리로 보내고 작품 그래프 노드로 연결', av: many, registry: fullReg(), routes: { mcp: true, native: true }, budget: 120 });
  assert.equal(tight.tokens.overBudget, true, '필요 정보를 깎아 숫자만 맞추지 않음');
  for (const h of tight.recommended.slice(0, 2)) { assert.ok(!h.brief && h.example, h.id); assert.ok(tight.text.includes(`- ${h.id} [`)); }
  assert.ok(tight.recommended.slice(2).every((h) => h.brief));
});

test('Router 끼움 자리: recommend(task, ctx)가 계약 꼴이면 route에 · 틀리거나 throw면 null(경로 강제 없음)', () => {
  const good = () => ({ route: 'app-code', tool: 'blender_execute_code', why: ['한 프로그램 안 배치'], cost: { modelTurns: 2, toolCalls: 1, approxTokens: 0 }, alternatives: [{ route: 'code-mode', why: '여러 앱이면' }], escapeHatch: true });
  const a = X.buildContext({ request: B02, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true }, recommend: good });
  assert.equal(a.route.route, 'app-code'); assert.match(a.text, /Route hint: app-code \(blender_execute_code\)/);
  assert.equal(X.buildContext({ request: B02, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true }, recommend: () => ({ route: 'x' }) }).route, null);
  assert.equal(X.buildContext({ request: B02, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true }, recommend: () => { throw new Error('x'); } }).route, null);
});

test('adaptExecuteTool: cm_execute의 고정 capability 이름 목록을 빼고 작업 적응형으로', () => {
  const { WRITE_TOOLS } = require('./cm-write-facade.cjs');
  const t = WRITE_TOOLS.find((x) => x.name === 'cm_execute');
  assert.match(t.description, /blender\.object\.set_transform/);
  const c = X.buildContext({ request: B01, av: { blender: { ok: true } }, registry: reg(), allowed: ARM_B, routes: { mcp: true } });
  const a = X.adaptExecuteTool(t, c);
  assert.ok(!/\(blender\.object\.set_transform, app\.graph/.test(a.description), '고정 목록 빠짐');
  assert.ok(a.description.includes('CAPABILITY CONTEXT') && a.description.includes('Not usable here: blender.object.set_transform'));
  assert.equal(X.adaptExecuteTool({ name: 'cm_search', description: 'x' }, c).description, 'x');
  assert.ok(!X.adaptExecuteTool(t, c, { append: false }).description.includes('CAPABILITY CONTEXT\n'));
});

// ── 배선(가짜 CLI · 모델 0): 진짜 ai-mcp prepare → 진짜 ai-mcp-proxy.cjs(stdio MCP) → tools/list로 모델이 볼 cm_execute 설명 + 안내 글 ──
function proxyClient(spec) {
  const ch = cp.spawn(spec.command, spec.args || [], { env: { ...process.env, ...(spec.env || {}) }, stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = '', next = 1; const w = new Map();
  ch.stdout.setEncoding('utf8');
  ch.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } const f = w.get(m.id); if (f) { w.delete(m.id); f(m); } } });
  const rpc = (method, params) => new Promise((res) => { const id = next++; w.set(id, res); ch.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return { rpc, close: () => { ch.stdin.end(); ch.kill(); } };
}
const fakeCar = { status: () => ({ kind: 'embedded', state: 'ready', opened: 'scene.blend' }), onStatus: () => () => {}, internal: async (r) => (r.action === 'log' ? { ok: true, entries: [], hash: 'h' } : r.action === 'command' ? { ok: true, answer: { status: 'success', result: { name: 'Scene', objects: [{ name: 'Cube' }] } } } : { ok: true, listening: true }) };

for (const write of [false, true]) {
  test(`배선(가짜 CLI · 모델 0): ai-mcp prepare(request) → 안내 글에 작업 적응형 Context · 프록시 tools/list의 cm_execute 설명 — 쓰기 façade ${write ? '켜짐' : '꺼짐'}`, { timeout: 30000 }, async () => {
    const { createAiMcp } = require('./ai-mcp.cjs');
    const m = createAiMcp({ car: fakeCar, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: write });
    const p = await m.prepare({ apps: ['blender'], request: B01 });
    try {
      assert.equal(p.used, true);
      assert.ok(p.context, 'context 칸'); assert.deepEqual(CC.contextErrors(p.context), []);
      assert.match(p.note, /CAPABILITY CONTEXT \(prepared locally/);
      const ids = p.context.recommended.map((h) => h.id);
      if (write) { assert.ok(ids.includes('blender.object.set_transform'), ids.join()); assert.equal(p.context.mode, 'native-only'); assert.ok(!ids.includes('blender.code.execute'), '쓰기 façade 길(native)에 없는 mcp 전용은 추천 안 함'); }
      else { assert.ok(ids.every((id) => p.context.recommended.find((h) => h.id === id).effect === 'read'), `읽기 façade = 읽기만: ${ids}`); assert.ok(p.context.unavailable.some((u) => u.id === 'blender.code.execute' && u.alternative && u.alternative.kind === 'tool' && u.alternative.use === 'blender_execute_code'), JSON.stringify(p.context.unavailable)); }
      const cfg = JSON.parse(fs.readFileSync(p.config, 'utf8'));
      const c = proxyClient(cfg.mcpServers.cw);
      try {
        await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'fake-cli', version: '0' } });
        const tools = (await c.rpc('tools/list', {})).result.tools;
        const ex = tools.find((t) => t.name === 'cm_execute');
        assert.ok(ex, tools.map((t) => t.name).join());
        assert.ok(!/\(blender\.object\.set_transform, app\.graph/.test(ex.description), '고정 목록 없음');
        assert.ok(tools.some((t) => t.name === 'blender_execute_code') && tools.some((t) => t.name === 'cm_search'), '기존 직접 MCP·검색 도구 그대로(축소 없음)');
      } finally { c.close(); }
    } finally { await p.finish(); }
  });
}

test('배선: codeMode 꺼짐이면 안내·도구 예전 그대로(context 없음)', async () => {
  const { createAiMcp } = require('./ai-mcp.cjs');
  const m = createAiMcp({ car: fakeCar, node: () => ({ command: process.execPath }), codeMode: false });
  const p = await m.prepare({ apps: ['blender'], request: B01 });
  try { assert.equal(p.context, undefined); assert.ok(!p.note.includes('CAPABILITY CONTEXT')); assert.ok(!p.tools.some((t) => t.startsWith('cm_'))); } finally { await p.finish(); }
});

test('실측 판 과제 글 그대로(tools/cm-bench-tasks · "Renat Table" 제품 이름은 앱 고르기 아님): B arm 꼴은 set_transform 추천 0 · 작업 꼴 · 예산 안', () => {
  const T = require('../tools/cm-bench-tasks.cjs'); const tasks = T.TASKS || T;
  const want = { B01: 'single-write', B02: 'in-app-batch', B09: 'conditional' };
  for (const id of Object.keys(want)) {
    const b = X.buildContext({ request: tasks[id].prompt, av: { blender: { ok: true } }, registry: reg(), allowed: ARM_B, routes: { mcp: true }, apps: ['blender'] });
    assert.equal(b.task.kind, want[id], id);
    const ids = b.recommended.map((h) => h.id);
    assert.ok(!ids.includes('blender.object.set_transform') && ids.includes('blender.code.execute'), `${id}: ${ids}`);
    assert.ok(b.tokens.estimate <= 1500, `${id}: ${b.tokens.estimate}`);
  }
});

test('Router(claude/cmo-router recommendRoute) 끼움: route·inner(프로그램 안에서 쓸 길)가 안내 글에 · codeMode 꺼짐이면 code-mode를 권하지 않음 · batch id 추천·대체', () => {
  const { recommendRoute } = require('./cm-route.cjs');
  const T = require('../tools/cm-bench-tasks.cjs'); const tasks = T.TASKS || T;
  const on = X.buildContext({ request: tasks.B09.prompt, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true, native: true }, apps: ['blender'], recommend: recommendRoute });
  assert.deepEqual(CC.contextErrors(on), []);
  assert.ok(on.route, '추천 경로'); assert.match(on.text, /Route hint: /);
  if (on.route.route === 'code-mode') assert.match(on.text, /Inside the program use: blender: blender\.batch\.exec/);
  assert.ok(on.recommended.some((h) => /^blender\.batch\./.test(h.id)), on.recommended.map((h) => h.id).join());
  const off = X.buildContext({ request: tasks.B09.prompt, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true, native: true }, apps: ['blender'], recommend: recommendRoute, codeMode: false });
  assert.notEqual(off.route.route, 'code-mode', 'cm_execute가 없는 부름에는 Code Mode를 권하지 않음');
  const b2 = X.buildContext({ request: tasks.B02.prompt, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true }, apps: ['blender'], recommend: recommendRoute });
  assert.equal(b2.route.route, 'app-code'); assert.equal(b2.route.tool, 'blender_execute_code');
  // MCP 전용 + set_transform 허락 밖 + batch 허락 → 대체는 batch.set_transform(타입 있는 길, mcp로도 탐)
  const b1 = X.buildContext({ request: tasks.B01.prompt, av: { blender: { ok: true } }, registry: reg(), routes: { mcp: true }, apps: ['blender'], allowed: [...ARM_B, 'blender.batch.*'] });
  const u = b1.unavailable.find((x) => x.id === 'blender.object.set_transform');
  assert.equal(u.alternative.use, 'blender.batch.set_transform'); assert.ok(b1.recommended.some((h) => h.id === 'blender.batch.set_transform' && h.route === 'mcp'));
});
