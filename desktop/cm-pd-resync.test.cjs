// CMO-CAND 후속 — 사용자 2026-11-26 09:2x 답 4 "코드로 (권장)": 채택 뒤 설치한 Pd MCP 번호 맞추기(pd_resync_index)를 run 채택에 넣음 · 사람 조작 변화 없음.
// 등급: **제품 길 그대로**(createAiMcp → 쓰기 고리 → 진짜 broker·QuickJS worker → cm-write 후보 길 → 진짜 appPdTx·**진짜 pd-serve** · 화면 쪽 진짜 TS
//       cm-work(채택 = 작품 명령 한 칸)·cm-adopt(카드 글)) · 설치한 Pd MCP 허브는 **상태 있는 가짜**(번호 세기만 흉내 — 실 jfboisvenue 서버 아님) ·
//       화면 Pd 질문 'patch'는 작품 문서를 읽는 대역(앱 안 Pd wasm은 Node에서 못 실음).
// 번호가 '실제 패치와 맞음' = 작품 Pd 트랙 글을 진짜 pd-serve에 돌려 센 상자 수(시험이 따로 셈) = 허브가 받은 next_index.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createAiMcp } = require('./ai-mcp.cjs');
const { PD_TOOLS } = require('./ai-mcp-pd.cjs');
const { DEFAULT_BIN } = require('./patch-control-pd.cjs');
const { serveEngine } = require('./pd-app-tx.cjs');

const SERVE = fs.existsSync(process.env.PD_SERVE || DEFAULT_BIN);

async function count(patch) { const e = serveEngine(); try { return (await e.probe(patch)).objects.length; } finally { e.close(); } }

async function harness(t, { installed = true, resyncFails = () => false } = {}) {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 };
  globalThis.window = globalThis;
  const { createDocumentStore } = await import('../app/src/model/history.ts');
  const { createSeedProject } = await import('../app/src/model/seed.ts');
  const cmw = await import('../app/src/app/cm-work.ts');
  const { addPdTrack } = await import('../app/src/app/cm-candidates.ts');
  const { transaction } = await import('../app/src/app/editing.ts');
  const sets = [];
  const store = createDocumentStore(createSeedProject());
  cmw.setCmStore(store);
  const doc = () => store.getCommittedState().document;
  const pdTrack = () => (doc().music ? doc().music.tracks.find((x) => x.pd) : null) || null;
  const pd = {
    ask: async (q) => {
      if (q.op === 'mark') { const tr = pdTrack(); return { ok: true, mark: 1, track: tr ? tr.id : null, objects: tr ? await count(tr.pd.patch) : 0 }; }
      if (q.op === 'patch') { const tr = pdTrack(); return { ok: true, track: tr ? tr.id : null, patch: tr ? tr.pd.patch : '' }; }
      if (q.op === 'set') { // 직접 길만 부름(화면 answerAsk 'set'과 같은 규칙: expect CAS → Pd 트랙에 한 칸) — Code Mode 후보는 안 부름
        sets.push(q);
        const tr = pdTrack();
        if ((tr ? tr.pd.patch : '') !== q.expect) return { ok: false, error: 'stale' };
        const m = doc().music;
        const next = tr ? { ...m, tracks: m.tracks.map((x) => (x.id === tr.id ? { ...x, pd: { patch: q.patch } } : x)) } : addPdTrack(m, q.patch).music;
        const res = store.dispatch(transaction([{ type: 'music.set', args: { music: next } }], 'Pd · AI 거래'));
        return res.ok ? { ok: true, track: pdTrack().id } : { ok: false, error: res.error.message };
      }
      return { ok: false, error: `대역에 없는 질문 ${q.op}` };
    },
    bridge: { open: async () => ({ ok: true }), close: async () => {}, inject: () => 0, stats: () => ({}) },
  };
  // 설치한 Pd MCP(가짜 허브): 번호 세기(next)만 — 실서버처럼 Pd를 다시 읽지 않음
  const hubState = { next: null, resyncs: [] };
  const hub = installed ? async (b) => {
    if (b.list) return b.server === 'pd' ? { ok: true, tools: [...PD_TOOLS], schemas: {} } : { ok: false, error: 'no' };
    if (b.tool === 'pd_resync_index') {
      hubState.resyncs.push(b.args);
      if (resyncFails(hubState.resyncs.length)) return { ok: true, isError: true, text: 'Pd MCP: resync 거절(시험)' };
      hubState.next = b.args.params.next_index; return { ok: true, isError: false, text: `next ${hubState.next}` };
    }
    return { ok: true, isError: false, text: `ok ${b.tool}` };
  } : null;
  const ai = createAiMcp({ hub, ensure: async () => ({ ok: false, detail: 'off' }), pd, work: { ask: (q) => cmw.answerCm(q) }, node: () => ({ command: process.execPath }), codeMode: true, codeModeWrite: true });
  const p = await ai.prepare({ apps: ['pd'] });
  t.after(() => p.finish());
  const run = ai._run();
  const exec = async (code) => { const r = await ai._call(run, run.servers, 'cm_execute', { code }); return JSON.parse(r.text); };
  return { ai, run, exec, hubState, pdTrack, store, sets };
}

const PROG = `
  const a = await tools.call('pd.patch.apply', { ops: [{ op: 'create', id: 'o', text: 'osc~ 220' }, { op: 'create', id: 'g', text: '*~ 0.1' }, { op: 'create', id: 'd', text: 'dac~' }, { op: 'connect', from: 'o', outlet: 0, to: 'g', inlet: 0 }, { op: 'connect', from: 'g', outlet: 0, to: 'd', inlet: 0 }] });
  const b = await tools.call('pd.mcp.create_object', { type: 'noise~', x: 200, y: 20 });
  return [a.status, b.status];`;

test('설치한 Pd MCP 길: Code Mode 채택 끝에 번호 맞추기 한 번 — next_index = 작품 Pd 트랙 실제 상자 수(진짜 pd-serve로 셈)', { skip: !SERVE && 'pd-serve 없음' }, async (t) => {
  const h = await harness(t);
  assert.equal(h.run.servers.pd.route, 'installed-mcp');
  assert.equal(h.hubState.resyncs.length, 1, '부름 시작의 번호 맞추기(전부터)'); assert.equal(h.hubState.next, 0);
  const r = await h.exec(PROG);
  assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 2000));
  assert.deepEqual(r.worker.value, ['ok', 'ok']);
  assert.equal(h.hubState.resyncs.length, 1, '후보 동안에는 번호를 안 바꿈(작품 Pd는 그대로)');
  const c = await h.ai.codeModeWrite.commit(r.runId, {});
  assert.equal(c.state, 'committed', JSON.stringify(c));
  const tr = h.pdTrack(); assert.ok(tr, 'Pd 트랙이 작품에');
  const real = await count(tr.pd.patch);
  assert.equal(real, 4, '작품 Pd 트랙 = osc~·*~·dac~·noise~');
  assert.equal(h.hubState.resyncs.length, 2, '채택 끝에 한 번');
  assert.deepEqual(h.hubState.resyncs[1], { params: { next_index: real } }, '번호가 실제 패치와 맞음');
  assert.equal(c.pdResync.status, 'resynced', JSON.stringify(c.pdResync));
  assert.equal(c.pdResync.next, real);
  // 화면 카드 글(진짜 TS): 성공이면 덧붙이는 말 없음(사람 조작·카드 변화 없음)
  const { cmAdopt } = await import('../app/src/app/cm-adopt.ts');
  cmAdopt.push({ kind: 'run', run: { runId: r.runId, state: 'committed' }, result: c });
  const e = cmAdopt.get().runs.find((x) => x.run.runId === r.runId);
  assert.match(e.note, /작품에 넣었어요/); assert.doesNotMatch(e.note, /번호 맞추기/);
});

test('번호 맞추기 실패: 채택은 그대로(되돌리지 않음 — 작품은 이미 맞게 바뀜) · 카드에 "번호 맞추기 실패 — 이유"', { skip: !SERVE && 'pd-serve 없음' }, async (t) => {
  const h = await harness(t, { resyncFails: (n) => n >= 2 });
  const r = await h.exec(PROG);
  assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 2000));
  const c = await h.ai.codeModeWrite.commit(r.runId, {});
  assert.equal(c.state, 'committed', '채택은 그대로');
  const tr = h.pdTrack(); assert.ok(tr && /osc~ 220/.test(tr.pd.patch) && /noise~/.test(tr.pd.patch), '작품 Pd 트랙은 바뀐 그대로(되돌리지 않음)');
  assert.equal(c.pdResync.status, 'failed');
  assert.match(c.pdResync.detail, /^번호 맞추기 실패 — .*resync 거절\(시험\)/);
  assert.ok(c.notes.some((n) => /^번호 맞추기 실패 — /.test(n)), JSON.stringify(c.notes));
  const { cmAdopt } = await import('../app/src/app/cm-adopt.ts');
  cmAdopt.push({ kind: 'run', run: { runId: r.runId, state: 'committed' }, result: c });
  const e = cmAdopt.get().runs.find((x) => x.run.runId === r.runId);
  assert.match(e.note, /작품에 넣었어요.*번호 맞추기 실패 — .*resync 거절/);
});

test('앱 안 Pd만 쓰는 경우(설치한 Pd MCP 없음): 번호 맞추기를 안 부름 · 카드 글 그대로', { skip: !SERVE && 'pd-serve 없음' }, async (t) => {
  const h = await harness(t, { installed: false });
  assert.equal(h.run.servers.pd.route, 'direct');
  const r = await h.exec(PROG);
  const c = await h.ai.codeModeWrite.commit(r.runId, {});
  assert.equal(c.state, 'committed', JSON.stringify(c));
  assert.equal(c.pdResync.status, 'not-needed');
  assert.ok(!c.notes.some((n) => /번호 맞추기/.test(n)));
});

test('Pd 후보가 없는 채택(또는 작품 몫을 안 채택) → 번호 맞추기 안 부름', async (t) => {
  const h = await harness(t);
  const r = await h.exec(`const m = await tools.call('app.music.apply', { ops: [{ op: 'track', preset: 'hat', as: 'h' }] }); return m.status;`);
  assert.equal(r.state, 'preview', JSON.stringify(r).slice(0, 1500));
  const c = await h.ai.codeModeWrite.commit(r.runId, {});
  assert.equal(c.state, 'committed');
  assert.equal(h.hubState.resyncs.length, 1, '시작 때 한 번뿐');
  assert.equal(c.pdResync, undefined);
});

test('Pd 후보가 있어도 작품 몫을 안 채택하면(parts에 app 없음) 번호 맞추기 안 부름 · Pd 트랙 그대로', { skip: !SERVE && 'pd-serve 없음' }, async (t) => {
  const h = await harness(t);
  const r = await h.exec(PROG);
  assert.equal(r.state, 'preview');
  const c = await h.ai.codeModeWrite.commit(r.runId, { parts: ['blender'] });
  assert.equal(c.state, 'committed', JSON.stringify(c));
  assert.ok(!h.pdTrack(), 'Pd 후보는 버림');
  assert.equal(h.hubState.resyncs.length, 1); assert.equal(c.pdResync, undefined);
});

test('직접 길: 거래 뒤 번호 맞추기 실패를 삼키지 않음 — 부름 기록(AI 카드 줄)에 "번호 맞추기 실패 — 이유" · 작품은 그대로 바뀜', { skip: !SERVE && 'pd-serve 없음' }, async (t) => {
  const h = await harness(t, { resyncFails: (n) => n >= 2 });
  const r = await h.ai._call(h.run, h.run.servers, 'pd_apply', { ops: [{ op: 'create', id: 'o', text: 'osc~ 330' }, { op: 'create', id: 'd', text: 'dac~' }, { op: 'connect', from: 'o', outlet: 0, to: 'd', inlet: 0 }] });
  const a = JSON.parse(r.text);
  assert.equal(a.committed, true, r.text.slice(0, 800));
  assert.equal(h.sets.length, 1, '직접 길은 바로 넣음(전부터)');
  assert.equal(h.hubState.resyncs.length, 2, '거래 뒤 한 번(전부터)');
  assert.deepEqual(h.hubState.resyncs[1], { params: { next_index: await count(h.pdTrack().pd.patch) } }, '번호 = 실제 패치 상자 수');
  assert.match(a.pdResync || '', /^번호 맞추기 실패 — .*resync 거절/, '도구 답에도 이유(AI가 알게)');
  const rep = h.ai._summary(h.run); // 부름 기록(끝날 때 화면 카드 줄이 읽는 것과 같은 함수)
  assert.match(rep.pdResync || '', /^번호 맞추기 실패 — /);
  // 화면 카드 줄(mcpLineText)이 이 글을 붙이는지는 app/src/app/ai-mcp-report.test.ts(.tsx를 Node가 못 실어 vitest에서)
  assert.equal(h.pdTrack().pd.patch.includes('osc~ 330'), true, '작품은 바뀐 그대로(되돌리지 않음)');
});

test('직접 길 번호 맞추기 성공이면 기록에 아무 말 없음(전과 같음)', { skip: !SERVE && 'pd-serve 없음' }, async (t) => {
  const h = await harness(t);
  const r = await h.ai._call(h.run, h.run.servers, 'pd_apply', { ops: [{ op: 'create', id: 'o', text: 'osc~ 330' }] });
  assert.equal(JSON.parse(r.text).committed, true);
  assert.deepEqual(h.hubState.resyncs[1], { params: { next_index: 1 } });
  assert.equal(JSON.parse(r.text).pdResync, undefined);
  assert.equal(h.ai._summary(h.run).pdResync, undefined);
});
