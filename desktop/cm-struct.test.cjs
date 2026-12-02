// W2-AI(마스터 플랜 3절 B · 사용자 12-02 "구조 탐색은 읽기+후보까지"): SEMPORT-07·08 구조 탐색·개입이 앱 안 Code Mode capability로.
//  - pd.struct.explore·pd.struct.intervene = 읽기(오프라인 그리기 — 작품·앱 Pd 트랙 그대로) · pd.struct.stage = 후보 판(CMO-CAND · 채택 = 실행 취소 한 칸).
//  - 바로 넣는 길 없음(routes native·copy-only) · 등록부 그대로(WRITE_CAPS·CAND_CAPS에 동사만 · 새 API 층 없음).
// 등급: 제품 길(createAiMcp → 진짜 broker·QuickJS worker → 공통 정책 checkCall → cm-write native → tools/pd-struct-cli.ts(진짜 pd-serve) · 후보 = 진짜 appPdTx) ·
//       화면 쪽 진짜 TS(cm-work·DocumentStore·runGrouped·makeUnifiedUndo) · 화면 Pd 질문만 대역(cm-candidates.test.cjs와 같은 바탕).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createAiMcp } = require('./ai-mcp.cjs');
const { WRITE_CAPS } = require('./cm-write.cjs');
const { CAND_CAPS } = require('./cm-candidates.cjs');
const { DEFAULT_BIN } = require('./patch-control-pd.cjs');
const SERVE = fs.existsSync(process.env.PD_SERVE || DEFAULT_BIN);

test('등록: 읽기 둘 + 후보 하나 · 바로 넣는 길 없음 · 기본 허락 · 공통 정책을 지남', () => {
  const { checkCall } = require('./cm-policy.cjs');
  const by = (id) => WRITE_CAPS.find((c) => c.id === id);
  for (const id of ['pd.struct.explore', 'pd.struct.intervene']) { const c = by(id); assert.ok(c, id); assert.equal(c.effect, 'read'); assert.equal(c.rollback, 'none'); assert.deepEqual(c.routes, ['native']); }
  const st = by('pd.struct.stage');
  assert.ok(st && CAND_CAPS.includes(st), '후보 층(CMO-CAND)의 동사'); assert.equal(st.effect, 'write-owned'); assert.equal(st.rollback, 'copy-only'); assert.deepEqual(st.routes, ['native']); assert.match(st.ownership, /candidate$/);
  const av = { app: { ok: true }, pd: { ok: true, tools: [] } };
  assert.equal(checkCall('pd_struct_explore', { op: 'explore', budget: 8 }, { av }).ok, true);
  assert.equal(checkCall('pd_struct_explore', {}, { av: {} }).ok, false, '앱 안 Pd가 없으면 안 됨');
  const ops = st.lower({ patch: '#N canvas 0 50 900 700 12;\n#X obj 20 20 osc~ 110;\n#X obj 20 50 dac~;\n#X connect 0 0 1 0;\n' }).ops;
  assert.deepEqual(ops.map((o) => o.op), ['create', 'create', 'connect']);
  assert.throws(() => st.lower({ patch: '#X obj 1 1 osc~;\n#X restore 1 1 pd x;' }), /못 옮기는 줄/);
  assert.equal(checkCall(st.tool, ops.length ? { ops } : {}, { av }).ok, true, '같은 공통 정책(pd_apply)');
});

test('제품 길: 탐색(읽기 · 작품 그대로) → 개입·원리(읽기) → 고른 후보를 후보 글에 → 채택 = 한 칸 → Ctrl+Z 원래', { skip: !SERVE && 'pd-serve 없음' }, async (t) => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  globalThis.window = globalThis;
  const { createDocumentStore } = await import('../app/src/model/history.ts');
  const { createSeedProject } = await import('../app/src/model/seed.ts');
  const ee = await import('../app/src/app/external-edits.ts');
  const cmw = await import('../app/src/app/cm-work.ts');
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  const u = ee.makeUnifiedUndo(() => {}, () => {});
  const idle = async () => { await new Promise((r) => setTimeout(r, 0)); while (u.busy()) await new Promise((r) => setTimeout(r, 10)); };
  const doc = () => store.getCommittedState().document;
  const pdTrack = () => (doc().music ? doc().music.tracks.find((x) => x.pd) : null) || null;
  const sets = [];
  const pd = {
    ask: async (q) => {
      if (q.op === 'mark') { const tr = pdTrack(); return { ok: true, mark: 1, track: tr ? tr.id : null, objects: 0 }; }
      if (q.op === 'patch') { const tr = pdTrack(); return { ok: true, track: tr ? tr.id : null, patch: tr ? tr.pd.patch : '' }; }
      if (q.op === 'set') { sets.push(q); return { ok: false, error: '바로 넣지 않아야 함' }; }
      return { ok: false, error: `대역에 없는 질문 ${q.op}` };
    },
    bridge: { open: async () => ({ ok: false, detail: '시험' }), close: async () => {}, inject: () => 0, stats: () => ({}) },
  };
  const ai = createAiMcp({ pd, work: { ask: (q) => cmw.answerCm(q) }, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
  const p = await ai.prepare({ apps: ['pd'] });
  t.after(() => p.finish());
  const run = ai._run();
  const exec = async (code) => { const r = await ai._call(run, run.servers, 'cm_execute', { code }); return JSON.parse(r.text); };
  const before = JSON.stringify(doc());

  const FB = JSON.stringify('#N canvas 0 50 900 700 12;\n#X obj 20 20 osc~ 110;\n#X obj 20 50 +~;\n#X obj 20 80 delwrite~ \\$0-fb0 1000;\n#X obj 200 110 delread~ \\$0-fb0 30;\n#X obj 200 140 *~ 0.5;\n#X obj 20 170 *~ 0.3;\n#X obj 20 200 dac~;\n#X connect 0 0 1 0;\n#X connect 1 0 2 0;\n#X connect 3 0 4 0;\n#X connect 4 0 1 1;\n#X connect 1 0 5 0;\n#X connect 5 0 6 0;\n')
  const r = await exec(`const FB = ${FB};
    const a = await tools.call('pd.struct.explore', { budget: 16, seed: 2 });
    if (a.status !== 'ok') throw new Error('explore ' + JSON.stringify(a.error));
    const again = await tools.call('pd.struct.explore', { budget: 16, seed: 2 });
    const pick = a.data.cells.find((c) => c.genome.stages.length >= 2) || a.data.cells[0];
    const iv = await tools.call('pd.struct.intervene', { genome: pick.genome, bases: [220] });
    if (iv.status !== 'ok') throw new Error('intervene ' + JSON.stringify(iv.error));
    const st = await tools.call('pd.struct.stage', { patch: pick.patch });
    const fb = await tools.call('pd.struct.stage', { patch: FB, dx: 900 }); // 이름 붙은 지연선($0) 단 — 글 그대로 옮겨지나
    if (fb.status !== 'ok') throw new Error('fb ' + JSON.stringify(fb.error));
    return { filled: a.data.summary.filled, same: JSON.stringify(a.data.cells) === JSON.stringify(again.data.cells), engine: a.data.basis.engine, score: a.data.basis.score,
      principle: pick.principle, effects: iv.data.effects.length, repro: iv.data.repro.same, claim: iv.data.basis.claim, minimal: iv.data.principle.genome.stages.length <= pick.genome.stages.length,
      transplant: (iv.data.transplant || []).length, stage: st.status + ':' + JSON.stringify(st.error || (st.data && st.data.staged)), n: pick.genome.stages.length, patch: pick.patch };`);
  assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 2500));
  const v = r.worker.value;
  assert.ok(v.filled >= 2, `채운 칸 ${v.filled}`); assert.equal(v.same, true, '같은 시드 = 같은 보관소'); assert.match(v.engine, /pd-serve/); assert.match(v.score, /미학 점수 없음/);
  assert.ok(v.effects >= 1); assert.equal(v.repro, true, '같은 그리기 두 번 = PCM 지문 같음'); assert.match(v.claim, /필요충분 원인이라 하지 않음/); assert.equal(v.minimal, true); assert.equal(v.transplant, 1);
  assert.match(v.stage, /^ok:true/, v.stage);
  assert.equal(JSON.stringify(doc()), before, '채택 전: 작품(Pd 트랙 포함) 그대로'); assert.equal(sets.length, 0);
  const c = await ai.codeModeWrite.commit(r.runId, { label: '구조 탐색 후보' });
  assert.equal(c.state, 'committed', JSON.stringify(c));
  const tr = pdTrack(); assert.ok(tr, 'Pd 트랙이 작품에');
  for (const line of v.patch.split('\n').filter((l) => l.startsWith('#X obj'))) { const text = line.replace(/^#X obj \d+ \d+ /, '').replace(/;$/, ''); assert.ok(tr.pd.patch.includes(text.split(' ')[0]), `채택한 글에 ${text}`); }
  assert.deepEqual(ee.externalHistory.entries().map((e) => e.kind), ['group'], '실행 취소 한 칸');
  assert.match(tr.pd.patch, /delwrite~ \\?\$0-fb0 1000/); assert.match(tr.pd.patch, /delread~ \\?\$0-fb0 30/);
  u.undo(store); await idle();
  assert.equal(JSON.stringify(doc().music ?? null), JSON.stringify(JSON.parse(before).music ?? null), 'Ctrl+Z 한 번에 원래');
});
