'use strict';
/** ai-mcp.cjs에서 나눔(파일 크기 상한 — 책임별): Pd MCP 도구 이름·인자 검사와 설치한 Pd MCP 없을 때의 FUDI 직접 길. 동작은 그대로. */
const PD_TOOLS = new Set(['pd_init', 'pd_create_object', 'pd_create_message', 'pd_create_comment', 'pd_create_floatatom', 'pd_create_bang', 'pd_create_toggle', 'pd_create_number_box', 'pd_create_slider', 'pd_connect', 'pd_disconnect', 'pd_set_dsp', 'pd_send_message', 'pd_clear_canvas', 'pd_resync_index', 'pd_get_state']);
const PD_ATOM = /^[A-Za-z0-9_.~+*\/<>=!&|%^#@:,-]{1,200}$|^\$\d$/; // 상자 이름·인자 낱말(빈칸·;·\ 없음)
const pdAtoms = (a) => Array.isArray(a) && a.length <= 64 && a.every((x) => typeof x === 'string' && PD_ATOM.test(x));
const pdXY = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 10000 ? v : d);

/**
 * 설치한 Pd MCP(jfboisvenue/pd-mcp-server)의 도구는 인자를 `params` 하나로 받는다(pydantic 모델 · PC 12판: pd_resync_index 'params Field required').
 * 앱과 AI는 납작한 인자를 쓰고(직접 길과 같은 모양), 보낼 때만 감싼다. 이미 { params: {...} }면 그대로. 상자 인수는 글 목록(List[str]).
 */
function pdMcpArgs(tool, a) {
  if (a && typeof a === 'object' && Object.keys(a).length === 1 && a.params && typeof a.params === 'object') return a;
  if (tool === 'pd_init') return {};
  const p = { ...(a || {}) };
  if (Array.isArray(p.args)) p.args = p.args.map(String);
  if (Array.isArray(p.atoms)) p.atoms = p.atoms.map(String);
  return { params: p };
}

/** 직접 길(설치한 Pd MCP 없음): 같은 이름·같은 인자의 도구를 앱이 FUDI 글로 바꿈. 안 되면 { error } */
function pdDirectFudi(tool, a) {
  const xy = `${pdXY(a.x, 50)} ${pdXY(a.y, 50)}`;
  switch (tool) {
    case 'pd_create_object': if (typeof a.type !== 'string' || !PD_ATOM.test(a.type) || (a.args !== undefined && !pdAtoms(a.args))) return { error: 'type(상자 이름)과 args(낱말 목록)' }; return { fudi: `obj ${xy} ${[a.type, ...(a.args ?? [])].join(' ')};`, creates: 1 };
    case 'pd_create_message': if (!pdAtoms(a.atoms)) return { error: 'atoms(낱말 목록)' }; return { fudi: `msg ${xy} ${a.atoms.join(' ')};`, creates: 1 };
    case 'pd_create_floatatom': return { fudi: `floatatom ${xy} 5 0 0 0 - - - 0;`, creates: 1 };
    case 'pd_create_bang': return { fudi: `obj ${xy} bng;`, creates: 1 };
    case 'pd_create_toggle': return { fudi: `obj ${xy} tgl;`, creates: 1 };
    case 'pd_create_number_box': return { fudi: `obj ${xy} nbx;`, creates: 1 };
    case 'pd_create_slider': return { fudi: `obj ${xy} hsl;`, creates: 1 };
    case 'pd_create_comment': if (!pdAtoms(a.atoms ?? (typeof a.text === 'string' ? a.text.split(/\s+/) : null))) return { error: 'text(낱말들)' }; return { fudi: `text ${xy} ${(a.atoms ?? a.text.split(/\s+/)).join(' ')};`, creates: 1 };
    case 'pd_connect': case 'pd_disconnect': {
      const n = [a.source_id, a.source_outlet ?? 0, a.target_id, a.target_inlet ?? 0];
      if (!n.every((v) => Number.isInteger(v) && v >= 0 && v <= 99999)) return { error: 'source_id·source_outlet·target_id·target_inlet' };
      return { fudi: `${tool === 'pd_connect' ? 'connect' : 'disconnect'} ${n.join(' ')};` };
    }
    case 'pd_set_dsp': return { fudi: `__dsp ${a.on ? 1 : 0};` };
    case 'pd_send_message': if (typeof a.receiver !== 'string' || !/^[A-Za-z0-9_.~-]{1,64}$/.test(a.receiver) || !pdAtoms(a.atoms)) return { error: 'receiver·atoms' }; return { fudi: `__send ${a.receiver} ${a.atoms.join(' ')};` };
    case 'pd_clear_canvas': return { fudi: 'clear;', clears: true };
    case 'pd_init': case 'pd_resync_index': case 'pd_get_state': return { fudi: '' };
    default: return { error: `모르는 Pd 도구: ${tool}` };
  }
}

/**
 * PD-INTEG: 직접 길의 만들기·잇기·끊기 도구를 공통 조작 계층(patch-control) 연산 하나로 — 이름·인자는 그대로(pdDirectFudi가 먼저 검사).
 * 다른 점(pd-mcp-server.cjs 호환 이름과 같음): 없는 상자·없는 입출구·신호→제어는 작품에 닿기 전에 이유와 함께 거절. 해당 없는 도구는 null.
 */
function pdLegacyOps(tool, a) {
  const xy = { x: pdXY(a.x, 50), y: pdXY(a.y, 50) };
  const fixed = { pd_create_bang: 'bng', pd_create_toggle: 'tgl', pd_create_number_box: 'nbx', pd_create_slider: 'hsl' };
  switch (tool) {
    case 'pd_create_object': return [{ op: 'create', text: [a.type, ...(a.args ?? [])].join(' '), ...xy }];
    case 'pd_create_message': return [{ op: 'create', kind: 'msg', text: a.atoms.join(' '), ...xy }];
    case 'pd_create_floatatom': return [{ op: 'create', kind: 'floatatom', ...xy }];
    case 'pd_create_comment': return [{ op: 'create', kind: 'text', text: (a.atoms ?? a.text.split(/\s+/)).join(' '), ...xy }];
    case 'pd_connect': case 'pd_disconnect': return [{ op: tool === 'pd_connect' ? 'connect' : 'disconnect', from: a.source_id, outlet: a.source_outlet ?? 0, to: a.target_id, inlet: a.target_inlet ?? 0 }];
    default: return fixed[tool] ? [{ op: 'create', text: fixed[tool], ...xy }] : null;
  }
}

/**
 * 설치한 Pd MCP의 번호 세기를 지금 상자 수에 맞춤(pd_resync_index) — 그 서버는 Pd를 다시 읽지 않고 제가 만든 수만 셈.
 * 부름 시작·직접 길 거래 뒤·Code Mode 채택 뒤가 모두 이 함수(사용자 11-26 09:2x 답 4 "코드로"). 실패도 이유와 함께 돌려줌(삼키지 않음).
 * @returns {Promise<{ok: true, next: number} | {ok: false, why: string}>}
 */
async function pdResyncIndex(hub, next) {
  if (!hub) return { ok: false, why: 'MCP 허브가 없어요' };
  if (!Number.isInteger(next) || next < 0) return { ok: false, why: `상자 수를 몰라요(${next})` };
  const r = await hub({ server: 'pd', tool: 'pd_resync_index', args: pdMcpArgs('pd_resync_index', { next_index: next }), timeout: 20 }, 30000).catch((e) => ({ ok: false, error: e.message }));
  if (!r || !r.ok || r.isError) return { ok: false, why: String((r && (r.error || r.text)) || '답 없음').slice(0, 160) };
  return { ok: true, next };
}

module.exports = { PD_TOOLS, PD_ATOM, pdAtoms, pdXY, pdMcpArgs, pdDirectFudi, pdLegacyOps, pdResyncIndex };
