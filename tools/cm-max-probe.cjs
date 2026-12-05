'use strict';
/**
 * CMO-MAX(사용자 11-25 18:18 결정 4) — 모델 0 실 Max 확인: 읽기 → cwai_ 물체 더하기 → 읽기(있음) → 지우기(직접 길 AI 카드 되돌리기와 같은 허브 remove)
 * → 읽기(없음) → 같은 이름 다시 더하기 가능. 벤치 묶음 안에서: node tools/cm-max-probe.cjs → JSON 한 줄(logs\max-probe.json).
 * 우리 물체(cwai_cmo_probe_<시각>)만 만들고 지움 — 사람 물체는 건드리지 않음.
 */
const fs = require('node:fs');
const path = require('node:path');
const { openMax } = require('./cm-bench-app.cjs');
const { hasVar } = require('../desktop/cm-ext-undo.cjs');

(async () => {
  const out = { at: new Date().toISOString(), steps: [] };
  const step = (name, ok, extra = {}) => { out.steps.push({ name, ok, ...extra }); };
  const max = await openMax();
  if (!max.ok) { out.blocked = max.why; return finish(); }
  const v = `cwai_cmo_probe_${Date.now().toString(36)}`;
  const read = async () => { const r = await max.hub({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message })); return { ok: !!(r && r.ok && !r.isError), text: String((r && (r.text || r.error)) || '') }; };
  try {
    const r0 = await read(); step('read-before', r0.ok && !hasVar(r0.text, v), { bytes: r0.text.length });
    const a = await max.hub({ server: 'max', tool: 'add_max_object', args: { position: [40, 520], obj_type: 'cycle~', varname: v, args: [333] }, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
    step('add', !!(a && a.ok && !a.isError), { text: String((a && (a.text || a.error)) || '').slice(0, 300) });
    const r1 = await read(); step('read-present', r1.ok && hasVar(r1.text, v));
    const at = await max.hub({ server: 'max', tool: 'get_object_attributes', args: { varname: v }, timeout: 30 }, 60000).catch((e) => ({ ok: false, error: e.message }));
    step('attr-frequency-333', !!(at && at.ok && /"frequency":\s*333\b/.test(String(at.text))), { text: String((at && (at.text || at.error)) || '').slice(0, 300) });
    const rm = await max.hub({ server: 'max', remove: [v], timeout: 30 }, 120000).catch((e) => ({ ok: false, error: e.message }));
    step('remove(hub — AI 카드 되돌리기와 같은 길)', !!(rm && rm.ok), { text: String((rm && (rm.text || rm.error)) || '').slice(0, 300) });
    const r2 = await read(); step('read-absent', r2.ok && !hasVar(r2.text, v));
  } finally { max.close(); }
  finish();
  function finish() {
    out.pass = !out.blocked && out.steps.length === 6 && out.steps.every((s) => s.ok);
    const f = path.join(__dirname, '..', 'logs', 'max-probe.json');
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(out, null, 1)); } catch { /* 출력만 */ }
    console.log(JSON.stringify(out));
    process.exit(out.pass ? 0 : 1);
  }
})();
