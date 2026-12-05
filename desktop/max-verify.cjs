'use strict';
/**
 * DESIGN-VERIFY-02(사용자 2026-12-04 21:08 "남은거 해" — DESIGN-VERIFY-01의 남은 것: Max는 결과를 재지 않았음):
 * Max MCP는 소리를 들려주지 않음(get_objects_in_patch = 상자·연결만) — 그래서 Max 담당 AI의 설계는 **구조로** 확인한다:
 * 설계 부분마다 신호가 지나갈 상자 사슬(varname 차례)을 약속으로 받고, 앱이 실제 패치를 다시 읽어 그 상자들이 있고 차례대로 정말 이어졌는지 본다.
 * 소리가 실제로 나는지는 모름(정직하게 '구조로 확인')· 읽기만(패치를 바꾸지 않음).
 */
const { maxRead } = require('./cm-ext-revision.cjs');
const VAR = /^[A-Za-z][A-Za-z0-9_.~-]{0,60}$/;

function readMaxChecks(v) {
  if (!Array.isArray(v) || !v.length || v.length > 8) return { error: 'checks: 1~8개' };
  const out = [];
  for (const c of v) {
    if (!c || typeof c !== 'object' || typeof c.part !== 'string' || !c.part.trim() || c.part.length > 160) return { error: 'part: 요청의 그 부분 글(1~160자)' };
    if (!Array.isArray(c.path) || c.path.length < 2 || c.path.length > 16 || !c.path.every((x) => typeof x === 'string' && VAR.test(x))) return { error: 'path: 신호가 지나갈 상자 varname 2~16개(차례대로)' };
    out.push({ part: c.part.trim(), path: c.path.slice() });
  }
  return { checks: out };
}

/** 답 글 → { names: Map(varname → id), next: Map(id → Set(id)) } 또는 { why } */
function graphOf(text) {
  const r = maxRead(text);
  if (!r.fp) return { why: r.why || 'Max 구조를 못 읽음' };
  const j = JSON.parse(text);
  const boxes = j.boxes.map((b) => (b && b.box ? b.box : b));
  const names = new Map(), next = new Map();
  for (const b of boxes) { const id = String(b.id || b.varname); if (b.varname) names.set(String(b.varname), id); names.set(id, id); }
  for (const raw of j.lines) {
    const l = raw.patchline || raw;
    const [s, d] = Array.isArray(l.source) ? [l.source[0], l.destination[0]] : [l.src, l.dst];
    const from = names.get(String(s)) || String(s), to = names.get(String(d)) || String(d);
    if (!next.has(from)) next.set(from, new Set());
    next.get(from).add(to);
  }
  return { names, next };
}

function judgePath(g, c) {
  const missing = c.path.filter((n) => !g.names.has(n));
  if (missing.length) return { part: c.part, ok: false, text: `패치에 없는 상자: ${missing.join(', ')}` };
  for (let i = 0; i + 1 < c.path.length; i++) {
    const a = g.names.get(c.path[i]), b = g.names.get(c.path[i + 1]);
    if (!(g.next.get(a) && g.next.get(a).has(b))) return { part: c.part, ok: false, text: `${c.path[i]} → ${c.path[i + 1]} 연결이 없어요(사슬 ${c.path.join(' → ')})` };
  }
  return { part: c.part, ok: true, text: `구조로 확인: ${c.path.join(' → ')} 이어짐(소리는 못 잼)` };
}

/** hub(body, ms) → { ok, results, why?, kind:'structure' } */
async function maxVerifyDesign(hub, rawChecks) {
  const rc = readMaxChecks(rawChecks);
  if (rc.error) return { ok: false, why: rc.error, results: [], kind: 'structure' };
  const r = await hub({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000).catch((e) => ({ ok: false, error: e.message }));
  if (!r || !r.ok || r.isError) return { ok: false, why: `Max 패치를 못 읽음: ${String((r && (r.error || r.text)) || '답 없음').slice(0, 160)}`, results: [], kind: 'structure' };
  const g = graphOf(r.text);
  if (g.why) return { ok: false, why: `${g.why} · 설계 판정 안 함`, results: [], kind: 'structure' };
  const results = rc.checks.map((c) => judgePath(g, c));
  return { ok: results.every((x) => x.ok), results, kind: 'structure' };
}

module.exports = { readMaxChecks, graphOf, judgePath, maxVerifyDesign };
