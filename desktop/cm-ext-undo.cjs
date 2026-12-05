'use strict';
/**
 * CMO-CAPS(사용자 11-25 18:18 결정 3) — Code Mode run이 Max·TD에 더한 것의 되돌리기·readback(ai-mcp.cjs가 그 부름마다 만들어 쓰기 고리에 넘김).
 * 지우기 = 직접 길 AI 카드 되돌리기와 **같은 함수**(ai-mcp undoOne: Max 허브 remove · TD tdUndoCode — /cw_ai 안만).
 * 확인 = 다시 읽기: Max get_objects_in_patch 답에 `"varname": "<이름>"`이 남았나(connections-mcp 짓기와 같은 판정) · TD 앱이 쓴 존재 확인 글(tdExistsCode).
 * 못 읽으면 null(→ run은 blocked — 되돌렸다고 말하지 않음).
 */
const { tdExistsCode } = require('./ai-mcp-td.cjs');
const { pdResyncIndex } = require('./ai-mcp-pd.cjs');
const { extRevision } = require('./cm-ext-revision.cjs');

const hasVar = (text, v) => new RegExp(`["']varname["']\\s*:\\s*["']${String(v).replace(/[^\w]/g, '')}["']`).test(String(text || ''));

function makeExtUndo({ hub, undoOne, run }) {
  return {
    /** FX-04: TD·Max 구조 지문(cm-ext-revision.cjs — 같은 허브 읽기 · 못 읽으면 null=모름) → cm-run-tx revisionOf */
    revision: extRevision(hub),
    async undo(u) { const out = await undoOne({ td: u.td || [], max: u.max || [], pd: null, blender: null }); return { ok: true, text: out.join(' · ') }; },
    async check(u) {
      const left = { max: [], td: [] };
      if ((u.max || []).length) {
        const r = hub ? await hub({ server: 'max', tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000).catch(() => null) : null;
        if (!r || !r.ok || r.isError) return null;
        left.max = u.max.filter((v) => hasVar(r.text, v));
      }
      if ((u.td || []).length) {
        const r = hub ? await hub({ server: 'td', tool: 'execute_code', args: { code: tdExistsCode(u.td) }, timeout: 30 }, 60000).catch(() => null) : null;
        if (!r || !r.ok || r.isError) return null;
        const m = /\{"left":\s*\[[^\]]*\]\}/.exec(String(r.text || ''));
        if (!m) return null;
        try { left.td = JSON.parse(m[0]).left.filter((p) => u.td.includes(p)); } catch { return null; }
      }
      return left;
    },
    /** 사용자 11-26 09:2x 답 4: Code Mode 채택 뒤 설치한 Pd MCP 번호 맞추기 — 그 부름이 설치 MCP 길일 때만(앱 안 Pd만 쓰면 부를 것 없음) · 같은 함수 pdResyncIndex */
    pdRoute: () => (run && run.servers && run.servers.pd && run.servers.pd.ok ? run.servers.pd.route || 'direct' : null),
    async pdResync(next) {
      const rs = await pdResyncIndex(hub, next);
      if (run) run.pdResyncFail = rs.ok ? null : `번호 맞추기 실패 — ${rs.why}`; // 직접 길 AI 카드 줄과 같은 기록(그 부름의 마지막 상태)
      return rs;
    },
    /** 지운 것은 그 부름 기록에서도 뺌(AI 카드 되돌리기가 없는 것을 또 지우지 않게 · cwai_ 이름을 다시 쓸 수 있게) */
    forget(u) {
      if (!run || !run.writes) return;
      const m = new Set(u.max || []), t = new Set(u.td || []);
      run.writes.max = run.writes.max.filter((w) => !m.has(w.varname));
      run.writes.td = run.writes.td.filter((w) => !t.has(w.path));
    },
  };
}

module.exports = { makeExtUndo, hasVar };
