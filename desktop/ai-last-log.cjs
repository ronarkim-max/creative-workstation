'use strict';
/**
 * AI-LAST-LOG-01 (11-20 PC 실측 9판 "Max ✓ · 도구 0번 · Max 없음"의 원인을 다음에는 기록으로 바로 보게): AI 구조 계획 부름(askLocalAIPlan)마다
 * 요청 요약 · 날 답 · 데스크톱 쪽 모양 검사 · 그 부름의 MCP 기록을 문서\Creative-Workstation\logs\ai-last.json에 남긴다(최근 5개만 — 오래된 것부터 버림).
 * - 앱(화면)의 검사 결과는 다음 고쳐 묻기 부름의 feedback으로 실린다(그 부름의 기록에 있음). 마지막 답의 앱 검사는 화면 카드에.
 * - 비밀은 남기지 않는다: 열쇠 이름(token·secret·password·api key·authorization)의 값, sk- 열쇠, Bearer, 긴 16진 글(이 부름의 MCP 비밀 등)은 가린다.
 *   그래프 전문은 남기지 않고 크기·앱 상태만. 기록을 못 남겨도 AI 부름은 그대로(던지지 않음).
 */
const pathm = require('node:path');

const KEEP = 5;
const RAW_MAX = 20000;
const SECRET_KEY = /((?:token|secret|password|passwd|api[_-]?key|authorization|auth)["']?\s*[:=]\s*["']?)([^\s"',}]{4,})/gi;
const SECRET_TEXT = [/\bsk-[A-Za-z0-9_-]{12,}/g, /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, /\b[a-f0-9]{32,}\b/gi, /\bgh[pousr]_[A-Za-z0-9]{20,}/g];
function scrub(text) {
  let s = String(text).replace(SECRET_KEY, '$1[가림]');
  for (const re of SECRET_TEXT) s = s.replace(re, '[가림]');
  return s;
}

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const STEP_KINDS = ['add', 'connect', 'set', 'code', 'disconnect', 'read', 'send', 'blender', 'td', 'max', 'pd', 'unable', 'capability'];

/** 데스크톱 쪽 모양 검사(앱 검사와 따로 — 원인 찾기용): JSON인가 · 단계 종류 수 · 보내기 대상 · required 앱 단계가 빠졌나 */
function shapeCheck(content, graph) {
  const required = isObj(graph) && isObj(graph.build) && Array.isArray(graph.build.required) ? graph.build.required.filter((x) => typeof x === 'string') : [];
  let a;
  try { a = JSON.parse(content); } catch { return { json: false, required, missing: required }; }
  const steps = isObj(a) && Array.isArray(a.steps) ? a.steps : [];
  const kinds = {}, sendsTo = {};
  for (const st of steps) {
    const k = isObj(st) ? STEP_KINDS.find((x) => x in st) ?? 'other' : 'other';
    kinds[k] = (kinds[k] || 0) + 1;
    if (k === 'send' && isObj(st.send) && typeof st.send.app === 'string') sendsTo[st.send.app] = (sendsTo[st.send.app] || 0) + 1;
  }
  return { json: true, steps: steps.length, kinds, sendsTo, intent: isObj(a) && Array.isArray(a.intent) ? a.intent.length : 0, required, missing: required.filter((x) => !kinds[x]) };
}

function graphSummary(graph, bytes) {
  if (!isObj(graph)) return { bytes };
  const world = isObj(graph.world) && Array.isArray(graph.world.apps) ? graph.world.apps.filter(isObj).map((x) => ({ app: x.app, connected: !!x.connected, sendTargets: Array.isArray(x.sendTargets) ? x.sendTargets.length : 0 })) : null;
  const build = isObj(graph.build) ? { apps: Array.isArray(graph.build.apps) ? graph.build.apps.filter(isObj).map((x) => ({ app: x.app, ready: !!x.ready })) : [], required: Array.isArray(graph.build.required) ? graph.build.required : [] } : null;
  return { bytes, nodes: Array.isArray(graph.nodes) ? graph.nodes.length : null, kinds: Array.isArray(graph.kinds) ? graph.kinds.length : null, world, build };
}

function mcpSummary(r) {
  if (!isObj(r)) return null;
  const servers = isObj(r.servers) ? Object.fromEntries(Object.entries(r.servers).map(([k, v]) => [k, isObj(v) ? { ok: !!v.ok, why: String(v.why || '').slice(0, 200), route: v.route || '' } : null])) : null;
  return { used: !!r.used, why: r.used ? undefined : String(r.why || '').slice(0, 300), servers, calls: r.calls ?? 0, tools: Array.isArray(r.tools) ? r.tools.slice(0, 60).map((t) => (isObj(t) ? { name: t.name, ok: t.ok } : t)) : [], writes: r.writes ?? null };
}

/**
 * dir(): 기록 폴더(문서\Creative-Workstation\logs). mcpLast(): 이 부름의 MCP 기록(ai-mcp-cli aiMcpLast).
 * wrap(input, call): call()을 그대로 돌려주고(오류도 그대로) 그사이 기록만 남김.
 */
function createAiLastLog({ dir, mcpLast = () => null, fs = require('node:fs'), now = Date.now, keep = KEEP } = {}) {
  const file = () => pathm.join(dir(), 'ai-last.json');
  function write(entry) {
    try {
      const d = dir(); fs.mkdirSync(d, { recursive: true });
      let list = [];
      try { const old = JSON.parse(fs.readFileSync(file(), 'utf8')); if (Array.isArray(old.calls)) list = old.calls; } catch { /* 처음이거나 깨짐 — 새로 */ }
      list.push(entry);
      const body = scrub(JSON.stringify({ note: '최근 AI 계획 부름(오래된 것부터 버림 · 비밀은 가림) — 앱 검사 결과는 다음 부름의 feedback에', keep, calls: list.slice(-keep) }, null, 1));
      const tmp = `${file()}.tmp`; fs.writeFileSync(tmp, body, 'utf8'); fs.renameSync(tmp, file());
      return true;
    } catch { return false; }
  }
  async function wrap(input, call) {
    const at = now(), inp = isObj(input) ? input : {};
    let graphText = ''; try { graphText = JSON.stringify(inp.graph) ?? ''; } catch { /* 모양이 틀린 요청 — 부름이 거절함 */ }
    const request = { instruction: typeof inp.instruction === 'string' ? inp.instruction.slice(0, 2000) : null, feedback: typeof inp.feedback === 'string' ? inp.feedback.slice(0, 4000) : null, ...(typeof inp.retryWith === 'string' ? { retryWith: inp.retryWith } : {}), graph: graphSummary(inp.graph, graphText.length) };
    const mcp = () => { try { return mcpSummary(mcpLast()); } catch { return null; } };
    try {
      const r = await call();
      const content = isObj(r) && typeof r.content === 'string' ? r.content : '';
      write({ at, ms: now() - at, model: isObj(r) ? r.model ?? null : null, request, raw: content.slice(0, RAW_MAX), rawCut: content.length > RAW_MAX, check: shapeCheck(content, inp.graph), mcp: mcp() });
      return r;
    } catch (e) {
      write({ at, ms: now() - at, request, error: String((e && e.message) || e).slice(0, 1000), mcp: mcp() });
      throw e;
    }
  }
  return { wrap, file, write };
}

module.exports = { createAiLastLog, scrub, shapeCheck, KEEP };
