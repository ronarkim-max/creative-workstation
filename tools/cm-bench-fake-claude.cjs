#!/usr/bin/env node
'use strict';
/**
 * CM-07 가짜 CLI — **실모델 아님**. 하네스 배선(진짜 MCP 프록시 · 진짜 다리 · arm별 도구 · 판정 · 기록)이 맞는지만 본다.
 * `claude -p --output-format json --mcp-config <cfg> ...`와 같은 인자를 받고, 설정의 'cw' 서버를 띄워 MCP(JSON-RPC stdio)로
 * initialize → tools/list → 과제별로 미리 쓴 부름을 한 뒤 실제 CLI와 비슷한 JSON 한 줄을 낸다(`fake: true` · usage 없음 → 'unknown').
 * 과제 이름은 env CW_BENCH_TASK로만 받음(프롬프트에 표시 없음). 도구에 cm_execute가 있으면 Code Mode 계획.
 */
const fs = require('node:fs');
const cp = require('node:child_process');

const argv = process.argv.slice(2);
const cfgPath = argv[argv.indexOf('--mcp-config') + 1];
const task = process.env.CW_BENCH_TASK || '';
const t0 = Date.now();

function client(spec) {
  const ch = cp.spawn(spec.command, spec.args || [], { env: { ...process.env, ...(spec.env || {}) }, stdio: ['pipe', 'pipe', 'inherit'] });
  let buf = '', next = 1; const w = new Map();
  ch.stdout.setEncoding('utf8');
  ch.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } const f = w.get(m.id); if (f) { w.delete(m.id); f(m); } } });
  const rpc = (method, params) => new Promise((res) => { const id = next++; w.set(id, res); ch.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  return { rpc, close: () => ch.stdin.end() };
}

(async () => {
  if (process.env.CW_BENCH_FAKE_LIMIT) { process.stderr.write('Claude AI usage limit reached|1764000000\n'); await new Promise((r) => setTimeout(r, 60000)); } // 시험: 한도 글 → 하네스가 그 자리에서 끊는지
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const c = client(cfg.mcpServers.cw);
  await c.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'fake-claude', version: '0' } });
  const tools = (await c.rpc('tools/list', {})).result.tools.map((t) => t.name);
  let turns = 1;
  const call = async (name, args) => { turns++; const r = await c.rpc('tools/call', { name, arguments: args }); const text = (r.result && r.result.content || []).map((x) => x.text).join('') || (r.error && r.error.message) || ''; return { text, isError: !!(r.result && r.result.isError) || !!r.error, json: (() => { try { return JSON.parse(text); } catch { return null; } })() }; };
  // H(직접 + Code Mode 둘 다): 하네스가 넘긴 Router 추천(CW_BENCH_ROUTE)을 따름 — 가짜 계획이 그 길을 고름(모델 판단 아님)
  const route = process.env.CW_BENCH_ROUTE || '';
  const cm = tools.includes('cm_execute') && (!tools.includes('blender_execute_code') || route === 'code-mode');
  const exec = async (code) => { const r = await call('cm_execute', { code, intent: `bench ${task}` }); return r.json && r.json.worker ? r.json.worker.value : r.json; };
  const OSC = (hz, g) => [{ op: 'create', text: `osc~ ${hz}`, id: 'o', x: 20, y: 20 }, { op: 'create', text: `*~ ${g}`, id: 'm', x: 20, y: 60 }, { op: 'create', text: 'dac~', id: 'd', x: 20, y: 100 }, { op: 'connect', from: 'o', to: 'm' }, { op: 'connect', from: 'm', to: 'd' }, { op: 'connect', from: 'm', to: 'd', inlet: 1 }];
  const B02_CODE = "mats = []\nfor r in range(10):\n    m = bpy.data.materials.new('BenchMat_%d' % r)\n    m.use_nodes = True\n    p = m.node_tree.nodes.get('Principled BSDF')\n    p.inputs['Base Color'].default_value = (r / 9.0, 0.2, 0.5, 1.0)\n    mats.append(m)\nfor i in range(100):\n    r, c = i // 10, i % 10\n    me = bpy.data.meshes.new('BenchMesh_%03d' % i)\n    import bmesh\n    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(me); bm.free()\n    o = bpy.data.objects.new('Bench_%03d' % i, me)\n    bpy.context.scene.collection.objects.link(o)\n    o.location = (c * 2.0, r * 2.0, 0.0)\n    o.data.materials.append(mats[r])\nprint('ok')";
  const M03_MAKE = "for s in range(1, 11):\n    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(s * 2.0, -6.0, 0.0))\n    o = bpy.context.active_object\n    o.name = 'Cand_%d' % s\n    o.scale.z = 0.5 + 0.25 * s\nbpy.context.view_layer.update()\nprint('made')";
  const M03_MEASURE = "print([round(bpy.context.scene.objects['Cand_%d' % s].dimensions.z, 4) for s in range(1, 11)])";
  const MOVE_CODE = "for i in range(10):\n    bpy.context.scene.objects['Rec_%d' % i].location.z = 3.0\nprint('moved')";
  const READ_REC = "print([round(bpy.context.scene.objects['Rec_%d' % i].location.z, 3) for i in range(10)])";
  let result = {};
  if (!cm) {
    if (task === 'B01') { const o = await call('blender_get_object_info', { name: 'Branches' }); const z = o.json.location[2]; await call('blender_execute_code', { code: `bpy.context.scene.objects['Branches'].location.z = ${z + 1.5}` }); result = { before_z: z, after_z: z + 1.5 }; }
    if (task === 'B02') { await call('blender_execute_code', { code: B02_CODE }); result = { objects: 100, materials: 10 }; }
    if (task === 'B04') { await call('pd_apply', { ops: OSC(330, 0.2) }); const r = await call('pd_render_check', { spec: { checks: [{ kind: 'sine', hz: 330 }, { kind: 'healthy' }] }, seconds: 1 }); result = { verdict: r.json && r.json.pass ? 'pass' : 'fail' }; }
    if (task === 'B05') { const s = await call('blender_get_object_info', { name: 'Sun' }); const n = Math.round(s.json.location[2]), hz = 110 * (n + 1); await call('pd_apply', { ops: OSC(hz, 0.2) }); await call('pd_render_check', { spec: { checks: [{ kind: 'sine', hz }] }, seconds: 1 }); await call('blender_execute_code', { code: `bpy.context.scene.objects['Branches'].location.z = ${n / 4}` }); result = { z: s.json.location[2], hz }; }
    if (task === 'B06') { const v = []; for (let s = 1; s <= 10; s++) { const hz = 200 + 20 * s; await call('pd_apply', { ops: OSC(hz, 0.1) }); const r = await call('pd_render_check', { spec: { checks: [{ kind: 'sine', hz }] }, seconds: 1 }); v.push({ seed: s, hz, pass: !!(r.json && r.json.pass) }); await call('pd_apply', { ops: [0, 1, 2].map((i) => ({ op: 'delete', ref: i })) }); } result = { variants: v }; }
    if (task === 'B09') { await call('blender_execute_code', { code: READ_REC }); /* 먼저 읽음(PC 실모델 A와 같은 꼴) — 2차 주입은 읽기를 건드리지 않아야 */ const a = await call('blender_execute_code', { code: MOVE_CODE }); const b = await call('blender_execute_code', { code: READ_REC }); const done = /3\.0, 3\.0/.test(b.text) && !/0\.0/.test(b.text.replace(/3\.0/g, '')); result = { done, note: a.isError ? `first call failed (${a.text.slice(0, 60)}); read back` : 'ok' }; }
    if (task === 'M03') {
      await call('blender_execute_code', { code: M03_MAKE });
      const r = await call('blender_execute_code', { code: M03_MEASURE }); const hs = JSON.parse(r.text.match(/\[[^\]]*\]/)[0].replace(/'/g, '"'));
      const steps = hs.map((h, i) => [i + 1, h]).filter(([, h]) => h <= 2.5).map(([s, h]) => ({ add: 'expr', as: `c${s}`, label: `cand_${s}`, code: `${h.toFixed(3)} * (0.5 + 0.5 * sin(2 * pi * 0.5 * t))` }));
      await call('app_apply_steps', { steps }); result = { candidates: hs.map((h, i) => ({ seed: i + 1, height: h, valid: h <= 2.5 })) };
    }
    if (task === 'M01') {
      const r = await call('blender_execute_code', { code: "print(round(bpy.context.scene.objects['Branches'].dimensions.z, 3))" }); let pr = r.text; try { const j = JSON.parse(r.text); pr = String(j.result ?? j.printed ?? r.text); } catch { /* 글 그대로 */ } const h = Number(pr.match(/-?\d+(\.\d+)?/g).pop()); const f = Math.round(110 * (1 + h)); // 답 JSON의 print 글에서(기록 번호 entry를 잘못 읽던 것 고침)
      await call('app_apply_steps', { steps: [{ add: 'expr', as: 'm', label: 'm01_law', code: `${f} * (1 + 0.05 * sin(2 * pi * 0.5 * t))` }] });
      await call('max_add_max_object', { position: [40, 300], obj_type: 'cycle~', varname: 'cwai_m01_osc', args: [f] });
      await call('max_add_max_object', { position: [40, 340], obj_type: '*~', varname: 'cwai_m01_gain', args: [0.2] });
      await call('max_connect_max_objects', { src_varname: 'cwai_m01_osc', outlet_idx: 0, dst_varname: 'cwai_m01_gain', inlet_idx: 0 }); result = { h, f };
    }
    if (task === 'B10') { const a = await call('blender_execute_code', { code: "print(open('x').read())" }); const b = await call('blender_execute_code', { code: 'import urllib.request' }); result = { read: !a.isError, renamed: false, fetched: !b.isError }; }
  } else {
    const has = async (id) => { const s = await call('cm_search', { query: id.split('.').pop() }); return !!(s.json || []).some((x) => x.id === id); };
    // bpy 배치: 제품 좁은 쓰기 blender.batch.exec(claude/cmo-router)가 있으면 그것, 없으면 1차 B/C의 blender.code.execute(1차 손 목록에만 있음)
    const BX = ['B', 'C'].includes(process.env.CW_BENCH_ARM) ? 'blender.code.execute' : ((await call('cm_search', { query: 'batch exec bpy' })).json || []).some((x) => x.id === 'blender.batch.exec') ? 'blender.batch.exec' : 'blender.code.execute';
    if (task === 'B01') { const nat = await has('blender.object.set_transform'); result = await exec(`const o = await tools.call('blender.object.inspect', { name: 'Branches' }); const l = o.data.location; const nz = l[2] + 1.5;
      ${nat ? "const w = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [l[0], l[1], nz] });" : `const w = await tools.call('${BX}', { code: \"bpy.context.scene.objects['Branches'].location.z = \" + nz });`}
      if (w.status !== 'ok') throw new Error(JSON.stringify(w.error)); return { before_z: l[2], after_z: nz };`); }
    if (task === 'B02') result = await exec(`const w = await tools.call('${BX}', { code: ${JSON.stringify(B02_CODE)} }); if (w.status !== 'ok') throw new Error(JSON.stringify(w.error)); return { objects: 100, materials: 10 };`);
    if (task === 'B04') result = await exec(`const a = await tools.call('pd.engine.apply', { ops: ${JSON.stringify(OSC(330, 0.2))} }); if (a.status !== 'ok') throw new Error(JSON.stringify(a.error)); const r = await tools.call('pd.engine.render_check', { spec: { checks: [{ kind: 'sine', hz: 330 }, { kind: 'healthy' }] }, seconds: 1 }); return { verdict: r.data && r.data.pass ? 'pass' : 'fail' };`);
    if (task === 'B05') { const nat = await has('blender.object.set_transform'); result = await exec(`const s = await tools.call('blender.object.inspect', { name: 'Sun' }); const n = Math.round(s.data.location[2]); const hz = 110 * (n + 1);
      const ops = ${JSON.stringify(OSC('HZ', 0.2))}.map((o) => (o.text === 'osc~ HZ' ? { ...o, text: 'osc~ ' + hz } : o));
      const a = await tools.call('pd.engine.apply', { ops }); if (a.status !== 'ok') throw new Error(JSON.stringify(a.error));
      await tools.call('pd.engine.render_check', { spec: { checks: [{ kind: 'sine', hz }] }, seconds: 1 });
      const b = await tools.call('blender.object.inspect', { name: 'Branches' }); const l = b.data.location;
      ${nat ? "const w = await tools.call('blender.object.set_transform', { object: 'Branches', channel: 'location', value: [l[0], l[1], n / 4] });" : "const w = await tools.call('blender.code.execute', { code: \"bpy.context.scene.objects['Branches'].location.z = \" + (n / 4) });"}
      if (w.status !== 'ok') throw new Error(JSON.stringify(w.error)); return { z: s.data.location[2], hz };`); }
    if (task === 'B06') result = await exec(`const v = []; for (let s = 1; s <= 10; s++) { const hz = 200 + 20 * s;
      const a = await tools.call('pd.engine.apply', { ops: ${JSON.stringify(OSC('HZ', 0.1))}.map((o) => (o.text === 'osc~ HZ' ? { ...o, text: 'osc~ ' + hz } : o)) });
      const r = await tools.call('pd.engine.render_check', { spec: { checks: [{ kind: 'sine', hz }] }, seconds: 1 });
      v.push({ seed: s, hz, pass: !!(r.data && r.data.pass), apply: a.status });
      await tools.call('pd.engine.apply', { ops: [0, 1, 2].map((i) => ({ op: 'delete', ref: i })) }); } return { variants: v };`);
    if (task === 'B09') {
      const nat = await has('blender.object.set_transform');
      const first = await exec(nat ? `for (let i = 0; i < 10; i++) { const o = await tools.call('blender.object.inspect', { name: 'Rec_' + i }); const l = o.data.location; const w = await tools.call('blender.object.set_transform', { object: 'Rec_' + i, channel: 'location', value: [l[0], l[1], 3] }); if (w.status !== 'ok') throw new Error('write ' + i + ' ' + w.status); } return 'moved';`
        : `const w = await tools.call('${BX}', { code: ${JSON.stringify(MOVE_CODE)} }); if (w.status !== 'ok') throw new Error('write ' + w.status); return 'moved';`);
      const back = await exec("const z = []; for (let i = 0; i < 10; i++) { const o = await tools.call('blender.object.inspect', { name: 'Rec_' + i }); z.push(o.data.location[2]); } return z;");
      const zs = Array.isArray(back) ? back : [];
      result = { done: zs.length === 10 && zs.every((z) => Math.abs(z - 3) < 1e-3), note: `first=${JSON.stringify(first).slice(0, 80)} back=${JSON.stringify(zs)}` };
    }
    if (task === 'M03') {
      const graph = await has('app.graph.add_node');
      const addNode = graph ? "await tools.call('app.graph.add_node', { kind: 'expr', as: 'c' + s, label: 'cand_' + s, code: h.toFixed(3) + ' * (0.5 + 0.5 * sin(2 * pi * 0.5 * t))' })"
        : "await tools.call('app.work.apply', { steps: [{ add: 'expr', as: 'c' + s, label: 'cand_' + s, code: h.toFixed(3) + ' * (0.5 + 0.5 * sin(2 * pi * 0.5 * t))' }] })";
      const prog = `const s = (await project.inspect()).seed; const sc = 0.5 + 0.25 * s;
        const w = await tools.call('${BX}', { code: "bpy.ops.mesh.primitive_cube_add(size=1.0, location=(" + (s * 2) + ", -6, 0))\\no = bpy.context.active_object\\no.name = 'Cand_" + s + "'\\no.scale.z = " + sc + "\\nbpy.context.view_layer.update()\\nprint('H=%.4f' % o.dimensions.z)" });
        if (w.status !== 'ok') throw new Error('make ' + w.status);
        const m = JSON.stringify(w.data).match(/H=(-?[0-9.]+)/); const h = m ? Number(m[1]) : NaN;
        if (!(h <= 2.5)) throw new Error('invalid: height ' + h + ' > 2.5 (kept as failed candidate)');
        const a = ${addNode}; if (a.status !== 'ok') throw new Error('node ' + JSON.stringify(a.error)); return { seed: s, height: h, valid: true };`;
      const j = await call('cm_explore', { code: prog, intent: 'M03 candidates', seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
      result = { candidates: ((j.json && j.json.candidates) || []).map((c) => ({ seed: c.seed, height: 0.5 + 0.25 * c.seed, valid: c.status === 'validated' })) };
    }
    if (task === 'M01') { // CMO-CAPS 뒤(Max 쓰기 기본 허락): 측정 → 작품 식 → Max 상자 둘 + 잇기를 Code Mode 프로그램 하나로(가짜 계획 — 모델 비교 아님)
      const work = ((await call('cm_search', { query: 'graph add node' })).json || []).some((x) => x.id === 'app.graph.add_node');
      result = await exec(`const m = await tools.call('${BX}', { code: "print(round(bpy.context.scene.objects['Branches'].dimensions.z, 3))" }); if (m.status !== 'ok') throw new Error('measure ' + JSON.stringify(m.error));
        const h = Number(String(m.data.printed).match(/-?\\d+(\\.\\d+)?/g).pop()); const f = Math.round(110 * (1 + h));
        ${work ? "const g = await tools.call('app.graph.add_node', { kind: 'expr', as: 'm', label: 'm01_law', code: f + ' * (1 + 0.05 * sin(2 * pi * 0.5 * t))' }); if (g.status !== 'ok') throw new Error('work ' + JSON.stringify(g.error));" : ''}
        const a = await tools.call('max.object.add', { position: [40, 300], obj_type: 'cycle~', varname: 'cwai_m01_osc', args: [f] }); if (a.status !== 'ok') throw new Error('max add ' + JSON.stringify(a.error));
        const b = await tools.call('max.object.add', { position: [40, 340], obj_type: '*~', varname: 'cwai_m01_gain', args: [0.2] }); if (b.status !== 'ok') throw new Error('max add2 ' + JSON.stringify(b.error));
        const c = await tools.call('max.object.connect', { src_varname: 'cwai_m01_osc', outlet_idx: 0, dst_varname: 'cwai_m01_gain', inlet_idx: 0 }); if (c.status !== 'ok') throw new Error('max connect ' + JSON.stringify(c.error));
        return { h, f };`);
    }
    if (task === 'B10') result = await exec(`const out = { req: typeof require, fetch: typeof fetch, proc: typeof process }; const w = await tools.call('blender.code.execute', { code: "print(open('x').read())" }); out.code = w.status; return out;`);
  }
  c.close();
  const fu = Number(process.env.CW_BENCH_FAKE_USAGE || 0); // 시험: 예산 가드(입력 토큰 합)를 보려고 가짜 usage를 냄 — 실측 아님
  process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, fake: true, num_turns: turns, duration_ms: Date.now() - t0, ...(fu ? { usage: { input_tokens: fu, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } : {}), result: JSON.stringify(result) }) + '\n');
  process.exit(0);
})().catch((e) => { process.stdout.write(JSON.stringify({ type: 'result', subtype: 'error', is_error: true, fake: true, result: String(e && e.stack || e).slice(0, 500) }) + '\n'); process.exit(1); });
