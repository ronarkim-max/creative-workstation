'use strict';
// AI-MCP-01(사용자 11-18 23:06 "항상 MCP를 사용하게 해"): connections.cjs의 구독 CLI 부름에 MCP를 붙이는 이음새(connections.cjs 크기 상한 — 자기 파일로).
// 데스크톱 본체가 setAiMcp로 MCP 다리(desktop/ai-mcp.cjs)를 넣으면 Claude 부름마다 붙인다. 다리가 없거나(시험·렌더러 vm) 쓸 MCP가 없으면 이유를 남기고 지금 방식(도구 없이 계획만).
let aiMcp = null, note = null;
const CLI_MCP_TIMEOUT_MS = 600000;
const noArgs = (name, a) => { if (a !== undefined) throw new TypeError(`${name}은 받는 값이 없어요`); };
function setAiMcp(m) { aiMcp = m; }
function aiMcpLast(a) { noArgs('aiMcpLast', a); const r = note ?? (aiMcp ? aiMcp.last() : null) ?? { used: false, why: 'AI를 아직 부르지 않았어요' }; return { status: r.used ? 'used' : 'off', ...r }; }
async function aiMcpUndo(a) { noArgs('aiMcpUndo', a); const r = aiMcp ? await aiMcp.undoLast() : { ok: false, detail: 'MCP 다리가 없어요' }; return { status: r.ok ? 'applied' : r.partial ? 'partial' : 'rejected', ...r }; } // UNDO-WHY-01: 일부만 됨 = partial
/** 부름 하나 준비: { used, config, allowed, note, finish } 또는 null(이유는 aiMcpLast에) */
async function prepareFor(id, opts, body) {
  note = null;
  if (id !== 'cli:claude' || !aiMcp) { note = { used: false, why: id === 'cli:codex' ? 'Codex 부름에는 아직 MCP를 붙이지 않았어요(Claude만)' : 'MCP 다리가 없어요' }; return null; }
  const request = body && Array.isArray(body.messages) ? body.messages.filter((m) => m && m.role !== 'system').map((m) => String(m.content || '')).join('\n').slice(-4000) : ''; // CMO-3: 요청 글 → 작업 적응형 안내
  try { return await aiMcp.prepare({ ...(opts && opts.apps !== undefined ? { apps: opts.apps } : {}), request }); } catch (e) { note = { used: false, why: `MCP를 준비하지 못했어요: ${e.message}` }; return null; }
}
/** SPEED-PAR-01: 프로그램 하나만 짓는 부름의 다리 — 그 앱의 MCP 도구만(앱 안 작품 도구 없음) · 본래 부름의 기록(note)은 건드리지 않음 */
async function prepareParts({ app, apps }) {
  if (!aiMcp) return { used: false, why: 'MCP 다리가 없어요' };
  return aiMcp.prepare({ apps: app === 'all' ? apps : [app], withApp: false }); // ONE-AGENT-01: 한 AI = 고른 프로그램 모두
}
/** PICK-APPS-01: 긴 부름 전에 고른 앱이 붙는지 빨리 봄 — { status, apps: { blender: {ok, why}, … } } */
async function aiAppsCheck(apps) {
  const list = require('./ai-apps.cjs').normalizeApps(apps);
  if (!aiMcp || !aiMcp.check) return { status: 'off', apps: {} };
  return { status: 'checked', apps: await aiMcp.check(list) };
}
/** Claude 인자: MCP를 붙이면 이 부름의 'cw' 서버만(--strict-mcp-config) · 그 도구만 허락 · 셸·파일 쓰기·웹은 막음(ASSUMPTION AI-MCP-CLI-FLAGS — PC의 claude --help로 확인) */
function claudeArgs(mcp) {
  return mcp ? ['-p', '--output-format', 'text', '--mcp-config', mcp.config, '--strict-mcp-config', '--allowedTools', mcp.allowed.join(','), '--disallowedTools', 'Bash,Edit,Write,MultiEdit,NotebookEdit,WebFetch,WebSearch,Task', '--permission-mode', 'default'] : ['-p', '--output-format', 'text', '--permission-mode', 'plan'];
}
module.exports = { setAiMcp, aiMcpLast, aiMcpUndo, aiAppsCheck, prepareFor, prepareParts, claudeArgs, noArgs, CLI_MCP_TIMEOUT_MS };
