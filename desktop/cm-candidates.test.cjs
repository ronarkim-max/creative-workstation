// CMO-CAND — 사용자 2026-11-26 06:0x "코드로 (권장)": 앱 안 Pd 쓰기·recipe·music을 Code Mode 후보로(기존 app.work.apply 후보 구조를 넓힘 · 권한·검사 그대로).
// 등급: **제품 길 그대로**(createAiMcp → 쓰기 고리 → 진짜 broker·journal·QuickJS worker → 공통 정책 checkCall → cm-write native 후보 길 → 진짜 거래 함수
//       pd-app-tx appPdTx(진짜 pd-serve 사전 검사·전후 비교) · 화면 쪽 진짜 TS(cm-work·cm-candidates·planFromAI·applyMusicOps·DocumentStore·runGrouped·makeUnifiedUndo))
//       · 화면 Pd 질문(pd.ask 'patch')만 작품 문서를 읽는 작은 대역(앱 안 Pd wasm은 Node에서 못 실음 — 화면 쪽은 e2e code-mode-candidates.spec.ts) · 실모델·Electron 아님.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createAiMcp } = require('./ai-mcp.cjs');
const { WRITE_CAPS, DEFAULT_EXTRA } = require('./cm-write.cjs');
const { CAND_CAPS } = require('./cm-candidates.cjs');
const { DEFAULT_BIN } = require('./patch-control-pd.cjs');

const SERVE = fs.existsSync(process.env.PD_SERVE || DEFAULT_BIN);

test('후보 판 = 직접 길이 이미 주는 도구만(새 도구·새 이름 없음) · 모두 후보(native·copy-only) · 소리가 바로 나가는 것은 넣지 않음', () => {
  const { toolList, checkCall } = require('./cm-policy.cjs');
  const { PD_TOOLS } = require('./ai-mcp-pd.cjs');
  const av = { app: { ok: true }, pd: { ok: true, tools: [...PD_TOOLS], schemas: {} } };
  const direct = new Set(toolList(av).map((t) => t.name));
  for (const c of CAND_CAPS) {
    assert.ok(direct.has(c.tool), `${c.id} → ${c.tool}는 직접 길 도구`);
    assert.deepEqual(c.routes, ['native'], `${c.id}: Code Mode 안에서는 후보 길만(바로 넣는 mcp 길 없음)`);
    assert.equal(c.rollback, 'copy-only'); assert.match(c.ownership, /candidate$/);
    assert.ok(WRITE_CAPS.includes(c), `${c.id} 기본 허락(읽기 + WRITE_CAPS)`);
  }
  assert.ok(!CAND_CAPS.some((c) => /send_message|set_dsp/.test(c.tool)), 'pd_send_message·pd_set_dsp는 넣지 않음(external-side-effect)');
  assert.ok(!DEFAULT_EXTRA.some((id) => id.startsWith('pd.')), 'DEFAULT_EXTRA(바로 쓰는 앱)에는 Pd 없음 — Pd는 후보 판으로만');
  // 같은 정책: 직접 길이 거절하는 인자는 후보 판의 lower도 같은 함수에 거절됨
  const rec = CAND_CAPS.find((c) => c.id === 'app.recipe.apply');
  assert.equal(checkCall(rec.tool, rec.lower({ name: 'nope' }), { av }).ok, false);
  const mk = CAND_CAPS.find((c) => c.id === 'pd.mcp.create_object');
  assert.equal(checkCall(mk.tool, { type: 'osc~', x: 20000, y: 0 }, { av }).ok, false, '직접 길과 같은 x·y 범위 검사');
});

test('제품 길: recipe·music·앱 안 Pd → 후보(작품 그대로) → 사람 채택 = 작품 명령 한 칸 → Ctrl+Z 한 번에 모두 원래', async (t) => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  globalThis.window = globalThis;
  const { createDocumentStore } = await import('../app/src/model/history.ts');
  const { createSeedProject } = await import('../app/src/model/seed.ts');
  const ee = await import('../app/src/app/external-edits.ts');
  const cmw = await import('../app/src/app/cm-work.ts');
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  const notes = [], errors = [];
  const u = ee.makeUnifiedUndo((m) => errors.push(m), (m) => notes.push(m));
  const idle = async () => { await new Promise((r) => setTimeout(r, 0)); while (u.busy()) await new Promise((r) => setTimeout(r, 10)); };
  const doc = () => store.getCommittedState().document;
  const pdTrack = () => (doc().music ? doc().music.tracks.find((x) => x.pd) : null) || null;
  const sets = [];
  // 화면 Pd 질문 대역: 'patch' = 작품 문서의 Pd 트랙 글(화면 answerAsk와 같은 규칙: Pd가 있는 첫 트랙) · 'set'(바로 넣기)은 Code Mode에서 불리면 안 됨
  const pd = {
    ask: async (q) => {
      if (q.op === 'mark') { const tr = pdTrack(); return { ok: true, mark: 1, track: tr ? tr.id : null, objects: 0 }; }
      if (q.op === 'patch') { const tr = pdTrack(); return { ok: true, track: tr ? tr.id : null, patch: tr ? tr.pd.patch : '' }; }
      if (q.op === 'set') { sets.push(q); return { ok: false, error: 'Code Mode는 바로 넣지 않아야 함' }; }
      return { ok: false, error: `대역에 없는 질문 ${q.op}` };
    },
    bridge: { open: async () => ({ ok: false, detail: '시험' }), close: async () => {}, inject: () => 0, stats: () => ({}) },
  };
  const ai = createAiMcp({ pd, work: { ask: (q) => cmw.answerCm(q) }, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
  const p = await ai.prepare({ apps: ['pd'] });
  t.after(() => p.finish());
  const run = ai._run();
  assert.ok(run.servers.pd && run.servers.pd.ok, JSON.stringify(run.servers.pd));
  const exec = async (code) => { const r = await ai._call(run, run.servers, 'cm_execute', { code }); return JSON.parse(r.text); };
  const start = { rev: String(store.getCommittedState().revision), nodes: doc().composition.nodeOrder.length, music: JSON.stringify(doc().music ?? null) };

  const PROG = `
    const free = await tools.call('app.work.apply', { steps: [{ disconnect: 'edge-particle-result' }, { disconnect: 'edge-audio-result' }] });
    if (free.status !== 'ok') throw new Error('free ' + JSON.stringify(free.error));
    const r = await tools.call('app.recipe.apply', { name: 'form-breath', law: '0.5 + 0.5 * sin(2 * pi * 0.5 * t)', as: 'a' });
    const s = await tools.call('app.work.apply', { steps: [{ code: { node: '$a-law', source: '0.5 + 0.5 * sin(2 * pi * 0.25 * t)' } }] });
    const m = await tools.call('app.music.apply', { ops: [{ op: 'track', preset: 'kick', as: 'k' }, { op: 'pattern', track: '$k', steps: 'x...x...x...x...' }] });
    const m2 = await tools.call('app.music.apply', { ops: [{ op: 'clip', track: '$k', start: 0, length: 8 }] });
    __PD__
    __TAIL__
    return { r: r.status + ':' + JSON.stringify(r.error || r.data && r.data.preview && r.data.preview.aliases), s: s.status + ':' + JSON.stringify(s.error || ''), m: m.status + ':' + JSON.stringify(m.error || ''), m2: m2.status + ':' + JSON.stringify(m2.error || ''), pd: typeof pdr === 'undefined' ? null : pdr };`;
  const PD = `
    const a = await tools.call('pd.patch.apply', { ops: [{ op: 'create', id: 'o', text: 'osc~ 220' }, { op: 'create', id: 'g', text: '*~ 0.1' }, { op: 'create', id: 'd', text: 'dac~' }, { op: 'connect', from: 'o', outlet: 0, to: 'g', inlet: 0 }, { op: 'connect', from: 'g', outlet: 0, to: 'd', inlet: 0 }] });
    const b = await tools.call('pd.mcp.create_object', { type: 'noise~', x: 200, y: 20 });
    const c = await tools.call('pd.mcp.connect', { source_id: 3, source_outlet: 0, target_id: 1, target_inlet: 0 });
    const bad = await tools.call('pd.patch.apply', { ops: [{ op: 'connect', from: 99, outlet: 0, to: 0, inlet: 0 }] });
    const pdr = [a.status + ':' + JSON.stringify(a.error || (a.data && a.data.staged)), b.status + ':' + JSON.stringify(b.error || (b.data && b.data.objects)), c.status + ':' + JSON.stringify(c.error || ''), bad.status, JSON.stringify(a.data && a.data.verify)];`;
  start.comp = JSON.stringify(doc().composition);
  const same = (rev = true) => { if (rev) assert.equal(String(store.getCommittedState().revision), start.rev, '작품 revision 그대로'); assert.equal(doc().composition.nodeOrder.length, start.nodes); assert.equal(JSON.stringify(doc().composition), start.comp, '작품 그래프 그대로'); assert.equal(JSON.stringify(doc().music ?? null), start.music, '시퀀서·Pd 트랙 그대로'); };

  await t.test('중간 실패 → 후보 모두 버림(작품 그대로 · Pd 바로 넣기 0)', async () => {
    const r = await exec(PROG.replace('__PD__', SERVE ? PD : '').replace('__TAIL__', "throw new Error('일부러 실패');"));
    assert.equal(r.state, 'rolled-back', JSON.stringify(r).slice(0, 2000));
    assert.match(r.app.detail, /후보 버림\(작품은 그대로\): 단계 4 · 시퀀서 연산 3/);
    same(); assert.equal(sets.length, 0);
  });

  await t.test('미리 보기(작품 그대로) → 채택 = 한 칸 → Ctrl+Z 한 번에 노드·시퀀서·Pd 트랙 모두 원래', async () => {
    const r = await exec(PROG.replace('__PD__', SERVE ? PD : '').replace('__TAIL__', ''));
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 3000));
    const v = r.worker.value;
    assert.match(v.r, /^ok:.*\$a-law.*\$a-voice/, '별명 앞말 as → 답에 별명'); assert.match(v.s, /^ok:/, v.s); assert.match(v.m, /^ok:/, v.m); assert.match(v.m2, /^ok:/, v.m2);
    if (SERVE) {
      assert.match(v.pd[0], /^ok:true/, v.pd[0]); assert.match(v.pd[1], /^ok:4/, v.pd[1]); assert.match(v.pd[2], /^ok:/, v.pd[2]);
      assert.notEqual(v.pd[3], 'ok', '없는 상자 잇기는 같은 사전 검사로 거절(후보 글 그대로)');
      assert.match(v.pd[4], /"pass":true|"skipped"/, `후보 글에도 직접 길과 같은 소리 검사(dsptest — 렌더해서 수치로): ${v.pd[4]}`);
    }
    same(); assert.equal(sets.length, 0, 'Code Mode는 Pd 트랙에 바로 넣지 않음');
    const pa = r.preview.app;
    assert.ok(pa.ok, JSON.stringify(pa)); assert.equal(pa.music, 3); if (SERVE) assert.ok(pa.pd && pa.pd.calls === 3, JSON.stringify(pa.pd));
    assert.match(pa.preview.summary, /시퀀서:/); if (SERVE) assert.match(pa.preview.summary, /앱 안 Pd 패치/);

    const c = await ai.codeModeWrite.commit(r.runId, { label: 'Code Mode 후보 시험' });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.ok(doc().composition.nodeOrder.length > start.nodes, '시작 조각 노드가 작품에');
    const old = new Set((JSON.parse(start.music) || { tracks: [] }).tracks.map((x) => x.id));
    const added = doc().music.tracks.filter((x) => !old.has(x.id) && !x.pd);
    assert.equal(added.length, 1, '시퀀서 트랙 하나가 작품에'); assert.equal((added[0].arr || []).length, 1, '클립 하나');
    if (SERVE) { const tr = pdTrack(); assert.ok(tr, 'Pd 트랙이 작품에'); assert.match(tr.pd.patch, /osc~ 220/); assert.match(tr.pd.patch, /noise~/); assert.doesNotMatch(tr.pd.patch, /99/); }
    assert.deepEqual(ee.externalHistory.entries().map((e) => e.kind), ['group'], '실행 취소 한 칸');
    u.undo(store); await idle();
    same(false); assert.ok(!pdTrack(), `Ctrl+Z 한 번에 모두 원래 · ${errors.concat(notes).join(' | ')}`);
    assert.equal(sets.length, 0);
  });

  await t.test('stale: 미리 보기 뒤 사람이 작품을 고치면 채택 거절(덮지 않음 · 사람 것 그대로)', async () => {
    const r = await exec(PROG.replace('__PD__', '').replace('__TAIL__', ''));
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 1500));
    const id = doc().composition.nodeOrder.find((n) => doc().composition.nodes[n].params.length);
    const par = doc().composition.nodes[id].params[0];
    const want = par.min + (par.max - par.min) * 0.37;
    assert.ok(store.dispatch({ id: 'human-1', label: '사람 편집', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: id, paramId: par.id, base: want } }] }).ok);
    const before = JSON.stringify(doc());
    const c = await ai.codeModeWrite.commit(r.runId, {});
    assert.notEqual(c.state, 'committed', JSON.stringify(c)); assert.match(JSON.stringify(c.error), /stale/);
    assert.equal(JSON.stringify(doc()), before, '사람 편집 그대로 · 후보 안 들어감');
  });

  await t.test('run 도중 사람이 작품을 고치면 그 뒤 Pd 후보 쓰기 = stale 거절(작품 revision으로 검사 — 앱 안 Pd 트랙은 작품 문서 안)', { skip: !SERVE && 'pd-serve 없음' }, async () => {
    let edited = false;
    const ask0 = pd.ask;
    pd.ask = async (q) => { // 첫 Pd 글 읽기 때 사람이 작품 값을 고침(같은 때 사람이 편집)
      if (q.op === 'patch' && !edited) { edited = true; const id = doc().composition.nodeOrder.find((n) => doc().composition.nodes[n].params.length); const par = doc().composition.nodes[id].params[0]; store.dispatch({ id: 'human-2', label: '사람 편집', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: id, paramId: par.id, base: par.min } }] }); }
      return ask0(q);
    };
    t.after(() => { pd.ask = ask0; });
    const before = JSON.stringify(doc().music ?? null);
    const r = await exec(`
      const a = await tools.call('pd.patch.apply', { ops: [{ op: 'create', id: 'o', text: 'osc~ 330' }] });
      const b = await tools.call('pd.mcp.create_object', { type: 'dac~', x: 20, y: 80 });
      return [a.status, b.status + ':' + (b.error && b.error.code)];`);
    pd.ask = ask0;
    assert.equal(r.worker.value[1], 'rejected:stale-revision', JSON.stringify(r.worker.value));
    if (r.state === 'preview') { const c = await ai.codeModeWrite.commit(r.runId, {}); assert.notEqual(c.state, 'committed', '채택도 stale로 거절'); assert.match(JSON.stringify(c.error), /stale/); }
    assert.equal(JSON.stringify(doc().music ?? null), before, 'Pd 트랙 그대로'); assert.equal(sets.length, 0);
  });

  await t.test('시퀀서만 후보인 run도 카드의 채택 몫에 작품(app)이 있음 → 채택 → Ctrl+Z', async () => {
    const r = await exec(`const m = await tools.call('app.music.apply', { ops: [{ op: 'track', preset: 'hat', as: 'h' }] }); return m.status;`);
    assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 1500));
    const v = require('./cm-create.cjs').runView(r, { get: () => ({ calls: [] }) });
    assert.deepEqual(v.parts, ['app']); assert.match(v.diff.appSummary, /시퀀서/);
    const before = JSON.stringify(doc().music ?? null);
    const c = await ai.codeModeWrite.commit(r.runId, { parts: v.parts });
    assert.equal(c.state, 'committed', JSON.stringify(c));
    assert.notEqual(JSON.stringify(doc().music ?? null), before);
    u.undo(store); await idle();
    assert.equal(JSON.stringify(doc().music ?? null), before, 'Ctrl+Z 한 번');
  });

  await t.test('소리가 바로 나가는 Pd 도구(send_message·set_dsp)는 기본 허락 밖 그대로', async () => {
    const r = await exec(`const s = await tools.call('pd.mcp.send_message', { receiver: 'cw_pitch', atoms: ['60'] }); return s.status + ':' + (s.error && s.error.code);`);
    assert.match(r.worker.value, /rejected:cap-not-allowed|rejected:capability-not-allowed|rejected:/, r.worker.value);
    assert.doesNotMatch(r.worker.value, /^ok/);
  });
});
