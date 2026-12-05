'use strict';
/**
 * PD-MCP-PORT-01 Max 어댑터 — 공통 조작 계층(patch-control.cjs)의 연산을 **이미 있는** Max 길(설치한 maxmsp-mcp 도구 —
 * desktop/ai-mcp.cjs의 max_* · 우리 패치 creative_workstation_max_mcp.maxpat)로 바꾸기만 한다. Max 쪽 기능·규칙은 그대로(삭제·대체 없음):
 *  - 만드는 상자 varname은 cwai_로 시작(ai-mcp.cjs 규칙), 지우기·고치기는 이 거래(또는 이번 AI 부름)에서 만든 상자만.
 *  - 참조(ref)는 Max varname 글(사람 상자는 이름이 있을 때만 이을 수 있음). 숫자 차례 번호는 Max에 없어 거절.
 * 의미 차이(숨기지 않음): Max MCP에는 패치 저장 글로 되돌리기가 없어 실패 시 되돌림은 보상 연산(만든 것 지우기·이은 것 끊기)이다.
 *   DSP 켬/끔·옮기기는 maxmsp-mcp 도구에 없어서 못 함으로 알린다. Max 고유 기능은 call(도구, 인자)로 그대로 쓸 수 있다(전용 인터페이스).
 * call(tool, args) → Promise<{ ok?, error? , ...}> : ai-mcp.cjs가 Max 다리에 보내는 그 함수(시험에서는 가짜).
 */
const MAX_VARNAME = /^cwai_[A-Za-z0-9_]{1,60}$/;

function maxAdapter(call, opts = {}) {
  const graphTool = opts.graphTool ?? 'get_objects_in_patch';
  const mine = new Set(opts.made ?? []); // 이번 AI 부름에서 만든 varname(ai-mcp run.writes.max)
  let model = null; // { objects:[{varname, text, in, out, sigin, sigout}], connections:[[a,o,b,i]] } — Max 답을 공통 꼴로
  const ad = {
    engine: 'Max',
    caps: { ops: new Set(['create', 'delete', 'edit', 'connect', 'disconnect', 'send']), rebuild: false, signalRule: 'none', // Max는 신호 출구를 아무 입구에나 이을 수 있음(Pd와 다름)
      why: { dsp: 'maxmsp-mcp에 DSP 켬/끔 도구가 없음(Max 오디오 설정은 사람이)', move: 'maxmsp-mcp에 옮기기 도구가 없음' } },
    call,
    async models() { model = await readModel(); return { main: model }; },
    async canvasModel(name) { return name === 'main' ? (model = await readModel()) : null; },
    /** Max는 미리 만들어 볼 길이 없어 객체 지식(get_object_doc 답이 있으면 그것, 없으면 모름=허락하되 경고 없이 ok)으로 */
    async specOf(text) {
      const cls = text.split(/\s+/)[0];
      const doc = opts.doc ? await opts.doc(cls) : null;
      if (doc === false) return { ok: 0 };
      const sig = /~$/.test(cls);
      return { ok: 1, cls, in: doc?.in ?? 16, out: doc?.out ?? 16, sigin: doc?.sigin ?? Array(16).fill(sig ? 1 : 0), sigout: doc?.sigout ?? Array(16).fill(sig ? 1 : 0) };
    },
    async snapshot() { return JSON.stringify(await readModel()); },
    async restore(before) { // 보상: 이번 적용에서 만든 것을 지우고 끊은 것은 다시 잇는다
      for (const v of [...applied.created].reverse()) await call('remove_max_object', { varname: v });
      for (const c of applied.disconnected) await call('connect_max_objects', c);
      applied = fresh();
      return JSON.stringify(await readModel()) === before;
    },
    sameSnapshot(a, b) { return a === b; },
    async apply(plan, o = {}) {
      applied = fresh(); let done = 0;
      const vn = (j) => model.objects[j]?.varname;
      for (const p of plan) {
        if (p.op === 'create') {
          const varname = `cwai_${p.id ?? `o${Date.now().toString(36)}${done}`}`.replace(/[^A-Za-z0-9_]/g, '_');
          if (!MAX_VARNAME.test(varname)) throw new Error(`varname ${varname}`);
          const [obj_type, ...args] = p.text.split(/\s+/);
          const r = await call('add_max_object', { position: [p.x, p.y], obj_type: p.kind === 'msg' ? 'message' : p.kind === 'text' ? 'comment' : obj_type, varname, args: p.kind === 'obj' ? args : [] });
          if (r?.error) throw new Error(`Max add_max_object: ${r.error}`);
          if (p.kind === 'msg' || p.kind === 'text') await call('set_message_text', { varname, new_text: p.text });
          applied.created.push(varname); mine.add(varname); model.objects.push({ varname, text: p.text });
        } else if (p.op === 'connect' || p.op === 'disconnect') {
          const args = { src_varname: vn(p.c[0]), outlet_idx: p.c[1], dst_varname: vn(p.c[2]), inlet_idx: p.c[3] };
          if (!args.src_varname || !args.dst_varname) throw new Error('Max: 이름(varname) 없는 상자는 이을 수 없음');
          const r = await call(p.op === 'connect' ? 'connect_max_objects' : 'disconnect_max_objects', args);
          if (r?.error) throw new Error(`Max ${p.op}: ${r.error}`);
          if (p.op === 'disconnect') applied.disconnected.push(args);
        } else if (p.op === 'delete') {
          const v = vn(p.index); if (!mine.has(v)) throw new Error(`Max: 이번에 AI가 만든 상자만 지움(${v})`);
          const r = await call('remove_max_object', { varname: v }); if (r?.error) throw new Error(r.error);
          model.objects.splice(p.index, 1);
        } else if (p.op === 'edit') {
          throw new Error('Max: 상자 글 고치기는 지우고 다시 만들기로(이 어댑터는 아직 하지 않음)');
        } else if (p.op === 'send') {
          const r = await call('send_messages_to_object', { varname: p.receiver, message: p.atoms.map(String) }); if (r?.error) throw new Error(r.error);
        }
        done++; if (o.faultAfter >= 0 && done > o.faultAfter) throw new Error(`시험용 실패(faultAfter ${o.faultAfter})`);
      }
    },
  };
  const fresh = () => ({ created: [], disconnected: [] });
  let applied = fresh();
  /** Max 답(maxpat 꼴 {boxes:[{box}], lines:[{patchline:{source:[id,o], destination:[id,i]}}]} — 글(JSON)로 와도 됨) → 공통 꼴 */
  async function readModel() {
    let r = await call(graphTool, {});
    if (r && typeof r.text === 'string') { try { r = JSON.parse(r.text); } catch { r = {}; } }
    const boxes = (r?.boxes ?? r?.objects ?? []).map((b) => b.box ?? b);
    const objects = boxes.map((b) => ({ varname: b.varname, id: b.id, kind: 'obj', text: b.text ?? b.maxclass ?? '', in: b.numinlets ?? 16, out: b.numoutlets ?? 16, sigin: [], sigout: (b.outlettype ?? []).map((t) => (t === 'signal' ? 1 : 0)), ok: 1, x: b.patching_rect?.[0] ?? 0, y: b.patching_rect?.[1] ?? 0 }));
    const idx = new Map(); objects.forEach((o, j) => { if (o.varname) idx.set(o.varname, j); if (o.id) idx.set(o.id, j); });
    const connections = (r?.lines ?? []).map((l) => l.patchline ?? l).map((l) => [idx.get(l.src ?? l.source?.[0]), l.outlet ?? l.source?.[1] ?? 0, idx.get(l.dst ?? l.destination?.[0]), l.inlet ?? l.destination?.[1] ?? 0]).filter((c) => c[0] !== undefined && c[2] !== undefined);
    return { objects, connections };
  }
  return ad;
}

/** Max 참조: 공통 계층은 숫자(차례)나 id를 쓰므로, Max varname을 그 차례로 바꾸는 도우미(AI가 varname으로 말할 때) */
async function maxRefOps(ad, ops) {
  const { main } = await ad.models();
  const at = new Map(main.objects.map((o, j) => [o.varname, j]));
  const r = (v) => (typeof v === 'string' && at.has(v) ? at.get(v) : v);
  return ops.map((op) => ({ ...op, ...(op.ref !== undefined ? { ref: r(op.ref) } : {}), ...(op.from !== undefined ? { from: r(op.from), to: r(op.to) } : {}) }));
}

module.exports = { maxAdapter, maxRefOps, MAX_VARNAME };
