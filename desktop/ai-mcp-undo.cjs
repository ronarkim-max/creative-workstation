'use strict';
// ai-mcp.cjs에서 옮겨 옴(파일 크기 상한 STRUCT-WIRING-01) — 직접 MCP AI 부름 기록 하나의 바깥 되돌리기. 동작은 같다.
// UNDO-WHY-01(사용자 11-26 09:2x "코드로"): 앱마다 { app, ok, text } — 거절·실패를 '되돌림'으로 치지 않게.
const { tdUndoCode } = require('./ai-mcp-td.cjs');
const LABEL = { td: 'TD', max: 'Max', pd: 'Pd', blender: 'Blender' };

function makeUndoParts({ hub, pd, car, bcp, bcalls }) {
  /** 기록 하나의 바깥 되돌리기 → [{ app, ok, text }] (cm-ext-undo는 아래 undoOne 글 목록을 씀) */
  async function undoParts(u) {
    const out = [];
    if (u.td.length && hub) {
      const r = await hub({ server: 'td', tool: 'execute_code', args: { code: tdUndoCode(u.td) }, timeout: 60 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      const ok = !!(r && r.ok && !r.isError);
      out.push({ app: 'td', ok, text: ok ? '지움' : `못 지움(${(r && (r.error || r.text)) || ''})`.slice(0, 200) });
    }
    if (u.max.length && hub) {
      const r = await hub({ server: 'max', remove: u.max, timeout: 30 }, 120000).catch((e) => ({ ok: false, error: e.message }));
      out.push({ app: 'max', ok: !!(r && r.ok), text: r && r.ok ? r.text : `못 지움(${(r && r.error) || ''})`.slice(0, 200) });
    }
    if (u.pd != null && pd) {
      const r = await pd.ask({ op: 'revert', mark: u.pd }).catch((e) => ({ ok: false, error: e.message }));
      out.push({ app: 'pd', ok: !!(r && r.ok), text: r && r.ok ? '부름 전 패치로' : `못 되돌림(${(r && r.error) || ''})`.slice(0, 200) });
    }
    if (u.blender != null && typeof u.blender === 'object' && bcp) { const b = await bcp.undo(u.blender, bcp.mineOf(bcalls, u.blender.run)); out.push({ app: 'blender', ok: !!b.ok, text: b.text }); } // 체크포인트(사슬·남의 쓰기 검사 → restore · readback)
    else if (u.blender != null && car) {
      const r = await car.internal({ type: 'mcp', action: 'revert', entry: u.blender, gen: { work: 'ai-mcp', seq: 0 } }).catch((e) => ({ ok: false, error: e.message }));
      out.push({ app: 'blender', ok: !!(r && r.ok), text: r && r.ok ? '실행 전 장면으로' : `못 되돌림(${(r && r.error) || '답 없음'})` });
    }
    return out;
  }
  return { LABEL, undoParts };
}

module.exports = { makeUndoParts, LABEL };
