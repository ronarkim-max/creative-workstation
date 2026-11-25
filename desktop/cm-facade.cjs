'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-02 — MCP façade: Claude 구독 CLI의 'cw' MCP 서버에 **작은 도구 네 개**만 더한다(모든 외부 스키마를 한꺼번에 내보내지 않음).
 *   cm_search(query, app?, limit?) · cm_describe(ids) · cm_execute(code, intent?) · cm_inspect(runId)
 * cm_execute: 서버(이 파일)가 runId·허락 목록·한도를 만든다 — AI는 runId·한도·권한을 정하지 못함. 코드는 격리 worker(cm-sandbox.cjs)에서.
 * 읽기 중심(CM-02): worker 안 tools.call은 effect 'read' capability만. 쓰기는 CM-03(broker·journal·Undo 붙은 뒤).
 * tools.call은 기존 ai-mcp.cjs의 call()을 그대로 거친다 → 같은 정책 검사·같은 부름 상한(MAX_CALLS)·같은 기록.
 * 큰 답(>4KiB)은 이 run에만 쓸 수 있는 handle로 두고 artifacts.read(handle, {offset, limit})로 나눠 읽는다(요약이 원본을 대신하지 않음).
 * 기록은 runId별(전역 last 하나로 덮지 않음). 디스크에 쓰지 않음.
 * ASSUMPTION CM02-REG: CM-01 registry(desktop/cm/ 계약)가 오기 전 임시 — 그 부름의 read 도구 목록에서 capability를 만든다(아래 capsFrom). 계약이 오면 바꿈.
 */
const crypto = require('node:crypto');

const INLINE_MAX = 4096;
const FACADE_TOOLS = [
  { name: 'cm_search', description: 'Code Mode: find capabilities (read-only in this version) by words. Returns short {id, app, effect, description}. Use before cm_execute.', inputSchema: { type: 'object', properties: { query: { type: 'string' }, app: { type: 'string' }, limit: { type: 'number' } } } },
  { name: 'cm_describe', description: 'Code Mode: full input schema, effect, limits and an example for capability ids from cm_search.', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] } },
  { name: 'cm_execute', description: 'Code Mode: run a short async JavaScript program in an isolated sandbox (no require/import/fs/net/process). Inside: await capabilities.search(q) · capabilities.describe(ids) · tools.call(id, args) → {status, callId, data | artifactId, bytes} · artifacts.read(handle, {offset, limit}) · project.inspect() · console.log. `return` a JSON value (≤64KiB). Limits: 2s CPU, 64MiB, 2 runs at once. The server picks runId and limits.', inputSchema: { type: 'object', properties: { code: { type: 'string' }, intent: { type: 'string' } }, required: ['code'] } },
  { name: 'cm_inspect', description: 'Code Mode: status, calls and result summary of a run started by cm_execute in this session.', inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] } },
];
const NAMES = new Set(FACADE_TOOLS.map((t) => t.name));

/** 그 부름의 MCP 도구 목록 → 읽기 capability(ASSUMPTION CM02-REG). 쓰기·코드 실행 도구는 넣지 않음 */
const READ = /^(blender_get_|pd_read_canvas$|pd_get_state$|td_(get|list|read|describe|find|search|inspect)_|max_(get|list|read|describe|find|search|inspect)_|app_(read|get|list)_?)/;
function capsFrom(tools) {
  return tools.filter((t) => READ.test(t.name) && !NAMES.has(t.name)).map((t) => {
    const app = t.name.split('_')[0];
    return { id: `${app}.${t.name.slice(app.length + 1)}`, version: '1', app, effect: 'read', routes: ['mcp'], tool: t.name, description: String(t.description || '').slice(0, 300), inputSchema: t.inputSchema || { type: 'object' }, limits: { timeoutMs: 120000, maxBytes: 1 << 19 } };
  });
}

/**
 * @param {object} o
 * @param {ReturnType<import('./cm-sandbox.cjs').createSandbox>} o.sandbox
 * @param {() => any[]} o.capabilities  지금 쓸 수 있는 capability(정책이 고른 것만)
 * @param {(tool: string, args: object) => Promise<{text: string, isError?: boolean}>} o.callTool  기존 정책·기록을 거치는 도구 부름
 * @param {() => object} [o.project]  project.inspect 읽기 요약
 */
function createFacade({ sandbox, capabilities, callTool, project = () => ({}), now = Date.now, maxRuns = 50 }) {
  const runs = new Map(); // runId → 기록(이 façade가 만든 것만 — 위조 runId는 없음)

  function search(q = {}) {
    const words = String((q && q.query) || '').toLowerCase().split(/\s+/).filter(Boolean);
    const app = q && typeof q.app === 'string' ? q.app : null;
    const limit = Math.max(1, Math.min(50, Number(q && q.limit) || 10));
    return capabilities().filter((c) => (!app || c.app === app) && words.every((w) => `${c.id} ${c.description}`.toLowerCase().includes(w))).slice(0, limit).map((c) => ({ id: c.id, app: c.app, effect: c.effect, description: c.description.slice(0, 160) }));
  }
  function describe(ids) {
    if (!Array.isArray(ids)) throw Object.assign(new Error('ids는 목록'), { code: 'bad-args' });
    const all = new Map(capabilities().map((c) => [c.id, c]));
    return ids.slice(0, 20).map((id) => { const c = all.get(String(id)); return c ? { id: c.id, version: c.version, app: c.app, effect: c.effect, routes: c.routes, inputSchema: c.inputSchema, limits: c.limits, description: c.description, example: `await tools.call(${JSON.stringify(c.id)}, {})` } : { id: String(id), error: 'unknown capability' }; });
  }

  async function execute({ code, intent } = {}) {
    if (typeof code !== 'string') return { isError: true, text: 'code(글)가 필요해요' };
    const runId = `cm-${crypto.randomBytes(9).toString('hex')}`;
    const allowed = new Map(capabilities().filter((c) => c.effect === 'read').map((c) => [c.id, c])); // 실행 시작 때 고정
    const rec = { runId, intent: String(intent || '').slice(0, 300), started: now(), ended: null, status: 'running', allowed: [...allowed.keys()], calls: [], artifacts: new Map(), result: null, error: null, stats: null };
    runs.set(runId, rec);
    while (runs.size > maxRuns) runs.delete(runs.keys().next().value);
    const handle = async (method, p, ctx) => {
      if (ctx.runId !== runId) throw Object.assign(new Error('다른 실행의 부름'), { code: 'cross-run' });
      if (method === 'capabilities.search') return search(p || {}).filter((c) => allowed.has(c.id));
      if (method === 'capabilities.describe') return describe(p && p.ids).filter((c) => !c.id || allowed.has(c.id) || c.error);
      if (method === 'project.inspect') return { runId, ...project(), capabilities: allowed.size };
      if (method === 'artifacts.read') {
        const a = rec.artifacts.get(String(p && p.handle));
        if (!a) throw Object.assign(new Error('이 실행의 handle이 아니에요'), { code: 'bad-handle' });
        const off = Math.max(0, Number(p.range && p.range.offset) || 0), lim = Math.max(1, Math.min(32768, Number(p.range && p.range.limit) || 16384));
        return { handle: p.handle, offset: off, total: a.length, text: a.slice(off, off + lim) };
      }
      if (method === 'tools.call') {
        const id = String(p && p.id), cap = allowed.get(id);
        const callId = `${runId}.${rec.calls.length + 1}`;
        if (!cap) { rec.calls.push({ callId, id, ok: false, why: 'not-allowed' }); throw Object.assign(new Error(`허락되지 않은 capability: ${id.slice(0, 80)}`), { code: 'not-allowed' }); }
        const args = p.args && typeof p.args === 'object' && !Array.isArray(p.args) ? p.args : {};
        const r = await callTool(cap.tool, args);
        const text = String((r && r.text) ?? '');
        const c = { callId, id, ok: !(r && r.isError), bytes: text.length };
        rec.calls.push(c);
        let data = text; try { data = JSON.parse(text); } catch { /* 글 그대로 */ }
        if (text.length <= INLINE_MAX) return { status: c.ok ? 'ok' : 'failed', callId, route: 'mcp', data };
        const h = `art-${runId.slice(3)}-${rec.artifacts.size + 1}`;
        rec.artifacts.set(h, text);
        return { status: c.ok ? 'ok' : 'failed', callId, route: 'mcp', artifactId: h, bytes: text.length, preview: text.slice(0, 400) };
      }
      throw Object.assign(new Error('모르는 SDK'), { code: 'unknown-method' });
    };
    const r = await sandbox.run({ runId, code, handle });
    rec.ended = now(); rec.status = r.status; rec.result = r.value ?? null; rec.error = r.error || null; rec.stats = r.stats || null; rec.logs = r.logs || [];
    rec.artifacts = new Map([...rec.artifacts].slice(-20)); // 끝난 실행: inspect용으로 조금만
    return { isError: r.status !== 'ok', text: JSON.stringify(view(rec, true)).slice(0, 100000) };
  }
  function view(rec, withValue) { return { runId: rec.runId, status: rec.status, intent: rec.intent, ...(withValue ? { value: rec.result } : {}), error: rec.error, stats: rec.stats, calls: rec.calls, logs: rec.logs, artifacts: [...rec.artifacts.keys()] }; }
  function inspect({ runId } = {}) {
    const rec = runs.get(String(runId));
    if (!rec) return { isError: true, text: '이 세션의 cm_execute가 만든 runId가 아니에요' };
    return { isError: false, text: JSON.stringify(view(rec, true)).slice(0, 100000) };
  }
  /** façade 도구 하나 — 답: { text, isError } */
  async function call(name, args) {
    try {
      if (name === 'cm_search') return { text: JSON.stringify(search(args)) };
      if (name === 'cm_describe') return { text: JSON.stringify(describe(args && args.ids)) };
      if (name === 'cm_execute') return await execute(args);
      if (name === 'cm_inspect') return inspect(args);
    } catch (e) { return { isError: true, text: `${(e && e.code) || 'error'}: ${String((e && e.message) || e).slice(0, 300)}` }; }
    return { isError: true, text: `모르는 façade 도구: ${name}` };
  }
  return { call, search, describe, execute, inspect, runs };
}

/** Code Mode 켜짐(hybrid-preview) — 기본 꺼짐: 기존 경로 그대로(설계 11절 feature flag) */
const codeModeOn = (env = process.env) => env.CW_CODE_MODE === 'hybrid-preview';

module.exports = { FACADE_TOOLS, capsFrom, createFacade, codeModeOn };
