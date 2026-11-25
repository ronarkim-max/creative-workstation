'use strict';
// CODE-MODE-OPTIMIZATION-01 5절 측정 — 같은 일(물체 100개 위치 바꾸기 · Pd 상자 100개)을 Code Mode 안 개별 부름 vs 그 프로그램 배치 한 번으로.
// 등급: 진짜 bpy(Blender 모듈 · 진짜 사이드카 integrations/blender_sidecar.py) · 진짜 격리 worker(QuickJS) · 진짜 broker/journal/run 상태 기계 ·
//       진짜 Pd 엔진(pd-serve). 모델 호출 0(프로그램은 이 스크립트가 쓴 JS — 모델 왕복·토큰은 여기서 안 잼).
// 쓰기: 임시 폴더만(시험 장면 사본) · 원본 시험 장면 sha256 앞뒤 비교. 실행: node tools/cm-opt-measure.cjs [reps=3]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const D = (f) => path.join(__dirname, '..', 'desktop', f);
const ROOT = path.join(__dirname, '..');
const PY = process.env.CW_BPY_PYTHON || 'python3';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const G = { work: 'cm-opt', seq: 1 };
const N = 100;
const p50 = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };

const PROGRAMS = {
  individual: `const out = []; for (let i = 0; i < ${N}; i++) { const r = await tools.call('blender.object.set_transform', { object: 'Opt_' + i, channel: 'location', value: [i, 5, 3] }); out.push(r.status); if (r.status !== 'ok') break; } return out.filter((s) => s === 'ok').length;`,
  batchTyped: `const items = []; for (let i = 0; i < ${N}; i++) items.push({ object: 'Opt_' + i, channel: 'location', value: [i, 5, 3] }); const r = await tools.call('blender.batch.set_transform', { items }); if (r.status !== 'ok') throw new Error(JSON.stringify(r.error)); return r.data.printed;`,
  batchExec: `const r = await tools.call('blender.batch.exec', { code: "n = 0\\nfor i in range(${N}):\\n    o = bpy.context.scene.objects.get('Opt_%d' % i)\\n    o.location = (i, 5, 3)\\n    n += 1\\nprint(n)" }); if (r.status !== 'ok') throw new Error(JSON.stringify(r.error)); return r.data.printed;`,
};

async function blender(reps) {
  const { createBlenderSidecar } = require(D('blender-sidecar.cjs'));
  const { createRegistry } = require(D('cm-registry.cjs'));
  const { createJournal } = require(D('cm-journal.cjs'));
  const { createSandbox } = require(D('cm-sandbox.cjs'));
  const { createWriteFacade } = require(D('cm-write-facade.cjs'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-opt-'));
  const src = path.join(ROOT, 'app', 'e2e', 'assets', 'blend', 'gn-a.blend'); const shaSrc = sha(src);
  const managed = path.join(dir, 'managed-copy.blend'); fs.copyFileSync(src, managed);
  const car = createBlenderSidecar({ env: { ...process.env, CW_BLENDER_SIDECAR: spawnSync('which', [PY]).stdout.toString().trim() || PY }, integrations: path.join(ROOT, 'integrations'), exists: fs.existsSync, spawn, makeProfile: () => fs.mkdtempSync(path.join(dir, 'p-')) });
  let rid = 1;
  const rows = [];
  try {
    const open = async () => { const o = await car.request({ id: ++rid, gen: G, type: 'open', path: managed }); if (!o.ok) throw new Error(o.error); };
    const setup = async () => { // 물체 100개(이 스크립트가 만듦 — 시작 상태)
      await open();
      const r = await car.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code: `for i in range(${N}):\n    m = bpy.data.meshes.new('OptM_%d' % i)\n    o = bpy.data.objects.new('Opt_%d' % i, m)\n    bpy.context.scene.collection.objects.link(o)\n    o.location = (i, 0, 0)\nprint('ok')` } }, gen: G });
      if (!r.ok || r.answer.status !== 'success') throw new Error(JSON.stringify(r));
    };
    const count = { all: 0, execute_code: 0, other: 0 };
    const carH = { internal: async (req) => { count.all++; if (req.action === 'command' && req.command.type === 'execute_code') count.execute_code++; else count.other++; return car.internal(req); } };
    const hash = async () => (await car.request({ id: ++rid, gen: G, type: 'mcp', action: 'log' })).hash;
    for (let rep = 0; rep < reps; rep++) {
      for (const [name, code] of Object.entries(PROGRAMS)) {
        await setup();
        const base = await hash();
        const f = createWriteFacade({ sandbox: createSandbox(), registry: createRegistry(), journal: createJournal(), car: carH, app: null, av: () => ({ blender: { ok: true }, app: { ok: false } }) });
        count.all = 0; count.execute_code = 0; count.other = 0;
        const t0 = performance.now();
        const r = await f.execute({ code, intent: `opt ${name}`, apps: ['blender'] });
        const ms = performance.now() - t0;
        const ipc = { ...count };
        const jr = f.inspect(r.runId);
        const capCalls = jr ? jr.journal.calls.length : null;
        const t1 = performance.now();
        const rb = await f.rollback(r.runId);
        const rbMs = performance.now() - t1;
        const back = await hash();
        const rec = jr && jr.journal.notes.find((x) => x.kind === 'route-record');
        rows.push({ app: 'blender', name, rep, state: r.state, worker: r.worker && r.worker.status, value: r.worker && r.worker.value, ms: Math.round(ms), capCalls, ipc, rollback: { state: rb.state, ms: Math.round(rbMs), readbackEqualsBaseline: back === base, detail: rb.blender && rb.blender.detail }, recommended: rec && rec.recommended });
      }
      // 직접 길(Code Mode 없이 — CM-07 A 비교군처럼): 사이드카 execute_code 한 번
      await setup();
      count.all = 0; count.execute_code = 0; count.other = 0;
      const t0 = performance.now();
      const d = await carH.internal({ type: 'mcp', action: 'command', command: { type: 'execute_code', params: { code: `for i in range(${N}):\n    bpy.context.scene.objects.get('Opt_%d' % i).location = (i, 5, 3)\nprint('ok')` } }, gen: G });
      rows.push({ app: 'blender', name: 'direct-no-codemode', rep, state: d.ok && d.answer.status, ms: Math.round(performance.now() - t0), capCalls: 1, ipc: { ...count } });
    }
  } finally { car.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
  return { rows, originalUnchanged: sha(src) === shaSrc };
}

async function pd(reps) {
  const { PdServe, DEFAULT_BIN } = require(D('patch-control-pd.cjs'));
  if (!fs.existsSync(DEFAULT_BIN)) return { rows: [], skipped: `pd-serve 없음(${DEFAULT_BIN})` };
  const { createServer } = require(D('pd-mcp-server.cjs'));
  const { createPdEngineBroker } = require(D('cm-adapters.cjs'));
  const { createRunner } = require(D('cm-reconcile.cjs'));
  const { createSandbox } = require(D('cm-sandbox.cjs'));
  const rows = [];
  const PROG = {
    individual: `let ok = 0; for (let i = 0; i < ${N}; i++) { const r = await tools.call('pd.engine.apply', { ops: [{ op: 'create', text: 'osc~ ' + (100 + i), x: 10 + i, y: 10 }] }); if (r.status !== 'ok') break; ok++; } return ok;`,
    batch: `const ops = []; for (let i = 0; i < ${N}; i++) ops.push({ op: 'create', text: 'osc~ ' + (100 + i), x: 10 + i, y: 10 }); const r = await tools.call('pd.engine.apply', { ops }); if (r.status !== 'ok') throw new Error(JSON.stringify(r.error)); return ops.length;`,
  };
  for (let rep = 0; rep < reps; rep++) for (const [name, code] of Object.entries(PROG)) {
    const srv = createServer({ pd: new PdServe() });
    try {
      await srv.pd.ready;
      let calls = 0; const call0 = srv.callTool.bind(srv); srv.callTool = (n, a) => { calls++; return call0(n, a); };
      const b = createPdEngineBroker({ server: srv, revision: true });
      const runner = createRunner({ broker: b, sandbox: createSandbox(), compensate: b.compensate });
      const before = JSON.parse((await call0('pd_save_patch', {})).text).text;
      calls = 0;
      const t0 = performance.now();
      const r = await runner.run({ code, apps: ['pd'] });
      const ms = performance.now() - t0;
      const ipc = calls;
      const after = JSON.parse((await call0('pd_save_patch', {})).text).text;
      const boxes = after.split('\n').filter((l) => l.startsWith('#X obj ')).length - before.split('\n').filter((l) => l.startsWith('#X obj ')).length;
      const rec = b.inspect(r.runId).notes.find((x) => x.kind === 'route-record');
      // 엔진 실행 취소: 개별 = 칸 100개 · 배치 = 칸 1개
      let undos = 0; for (let k = 0; k < N + 2; k++) { const u = JSON.parse((await call0('pd_undo', {})).text || '{}'); if (!u || u.ok !== true) break; undos++; const t = JSON.parse((await call0('pd_save_patch', {})).text).text; if (t === before) break; }
      const back = JSON.parse((await call0('pd_save_patch', {})).text).text;
      rows.push({ app: 'pd', name, rep, state: r.state, value: r.worker && r.worker.value, ms: Math.round(ms), ipc, boxes, recommended: rec && rec.recommended, undoStepsToStart: undos, backToStart: back === before });
    } finally { await srv.pd.close().catch(() => {}); }
  }
  return { rows };
}

async function main() {
  const reps = Math.max(1, Number(process.argv[2]) || 3);
  const out = { at: new Date().toISOString(), node: process.version, platform: `${process.platform} ${os.release()}`, reps, n: N };
  out.blender = await blender(reps);
  out.pd = await pd(reps);
  const all = [...out.blender.rows, ...out.pd.rows];
  const names = [...new Set(all.map((r) => `${r.app}:${r.name}`))];
  out.table = names.map((k) => { const rs = all.filter((r) => `${r.app}:${r.name}` === k); return { case: k, reps: rs.length, msP50: p50(rs.map((r) => r.ms)), msAll: rs.map((r) => r.ms), capCalls: rs[0].capCalls ?? null, ipc: rs[0].ipc, states: [...new Set(rs.map((r) => r.state))], rollback: [...new Set(rs.map((r) => r.rollback && `${r.rollback.state}:${r.rollback.readbackEqualsBaseline}`).filter(Boolean))], rollbackMsP50: rs[0].rollback ? p50(rs.map((r) => r.rollback.ms)) : null, recommended: rs[0].recommended ?? null, undo: rs[0].undoStepsToStart ?? null }; });
  process.stdout.write(JSON.stringify(out, null, 1) + '\n');
}
main().catch((e) => { console.error(e); process.exit(1); });
