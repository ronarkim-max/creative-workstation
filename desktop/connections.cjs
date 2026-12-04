'use strict';
// CONNECT-001 provisional thin adapters (not the settled core engine). Node builtins only.
// Nothing here mutates the document: the AI only proposes typed changes, and the
// renderer's existing explicit-apply / Undo model stays in control.
// Limitation: OSC is fire-and-forget UDP, so 'sent-unconfirmed' never means a receiver got it.
const http = require('node:http');
const { LOOPBACK, isPlainObject, isFiniteNumber, targetKey, exactKeys, boundedString } = require('./connections-shared.cjs');

const { thinkingOptions } = require('./ollama-think.cjs');
const AI = Object.freeze({ port: 11434, path: '/api/chat', model: 'qwen3:4b-instruct', timeoutMs: 240000, maxBytes: 256 * 1024 });
// 2026-11-07(사용자가 더 큰 Qwen을 받음): 이 컴퓨터 Ollama에 실제로 설치된 모델 중에서 사람이 고름. 목록에 없는 이름은 거절(지어낸 모델 이름 안 씀).
let chosenModel = AI.model, chosenByPerson = false;
// AI-MODELS-02: 역할마다 쓸 모델(desktop/ai-models.cjs가 정함 — 사람이 고른 것 · 자동). 없으면 기본 모델 그대로
let roleResolver = null;
const setRoleResolver = (f) => { roleResolver = typeof f === 'function' ? f : null; };
// AI-DEFAULT-CLAUDE(사용자 11-19 18:01 "클로드가 아니라 올라마가 기본으로 뜨는데 여기 텀에는 올라마가 없어서 안되는데"): 사람이 고르지 않았으면
// Claude Code가 있으면 기본은 Claude Code(구독), 없을 때만 Ollama 기본 이름(cliAvailable은 아래 함수 선언).
const effectiveModel = () => (chosenByPerson ? chosenModel : (cliModels().some((m) => m.name === 'cli:claude') ? 'cli:claude' : chosenModel));
const defaultModel = () => ({ chosen: effectiveModel(), byPerson: chosenByPerson });
const modelFor = (role) => (roleResolver && roleResolver(role, defaultModel())) || effectiveModel();

const PROPOSAL_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', maxLength: 1000 },
    changes: {
      type: 'array', minItems: 1, maxItems: 8,
      items: {
        type: 'object',
        properties: { nodeId: { type: 'string' }, paramId: { type: 'string' }, value: { type: 'number' } },
        required: ['nodeId', 'paramId', 'value'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'changes'],
  additionalProperties: false,
};

const SYSTEM_PROMPT = [
  'You suggest numeric parameter values for a creative workstation document.',
  'You may only change the parameters listed in the user message, identified by nodeId and paramId, and every value must stay within its min..max range.',
  'You cannot run code, create or delete nodes, or change anything else; a human reviews your proposal and decides whether to apply it.',
  'Propose 1 to 8 changes that best express the instruction, each parameter at most once.',
  'Reply only with JSON matching the schema; summary is one short plain sentence describing the intent.',
].join(' ');

let aiBusy = false;


function validateAIRequest(input) {
  exactKeys(input, ['instruction', 'parameters'], 'AI request');
  const instruction = boundedString(input.instruction, 2000, 'instruction');
  const list = input.parameters;
  if (!Array.isArray(list) || list.length < 1 || list.length > 32) {
    throw new RangeError('parameters must be an array of 1 to 32 entries');
  }
  const allowed = new Map();
  const parameters = list.map((p, i) => {
    const name = `parameters[${i}]`;
    exactKeys(p, ['nodeId', 'paramId', 'label', 'base', 'min', 'max'], name);
    const clean = {
      nodeId: boundedString(p.nodeId, 128, `${name}.nodeId`),
      paramId: boundedString(p.paramId, 128, `${name}.paramId`),
      label: boundedString(p.label, 128, `${name}.label`),
      base: p.base, min: p.min, max: p.max,
    };
    if (![p.base, p.min, p.max].every(isFiniteNumber) || !(p.min <= p.base && p.base <= p.max)) {
      throw new RangeError(`${name} needs finite numbers with min <= base <= max`);
    }
    const key = targetKey(clean.nodeId, clean.paramId);
    if (allowed.has(key)) throw new TypeError(`${name} duplicates another nodeId/paramId`);
    allowed.set(key, clean);
    return clean;
  });
  return { instruction, parameters, allowed };
}

function validateProposal(content, allowed) {
  let out;
  try { out = JSON.parse(content); } catch { throw new Error('Local AI proposal is not valid JSON'); }
  exactKeys(out, ['summary', 'changes'], 'AI proposal');
  if (typeof out.summary !== 'string' || out.summary.length > 1000) {
    throw new TypeError('AI summary must be a string of at most 1000 characters');
  }
  if (!Array.isArray(out.changes) || out.changes.length < 1 || out.changes.length > 8) {
    throw new RangeError('AI must propose 1 to 8 changes');
  }
  const seen = new Set();
  const changes = out.changes.map((c, i) => {
    exactKeys(c, ['nodeId', 'paramId', 'value'], `AI change ${i}`);
    const key = typeof c.nodeId === 'string' && typeof c.paramId === 'string' ? targetKey(c.nodeId, c.paramId) : null;
    const p = key && allowed.get(key);
    if (!p) throw new Error(`AI change ${i} targets a parameter that was not offered`);
    if (seen.has(key)) throw new Error(`AI change ${i} repeats a target`);
    seen.add(key);
    if (!isFiniteNumber(c.value) || c.value < p.min || c.value > p.max) {
      throw new RangeError(`AI change ${i} value is outside ${p.min}..${p.max}`);
    }
    return { nodeId: p.nodeId, paramId: p.paramId, value: c.value };
  });
  return { summary: out.summary, changes };
}

// ---- local AI (Ollama on loopback, fixed model) ----
// ---- 구독 CLI로 Claude·GPT(2026-11-07 사용자 선택 "구독 CLI로 연결" — API 종량제 아님, 키 복사 없음) ----
// 이 컴퓨터에 깔린 Claude Code(`claude`)·Codex(`codex`)를 앱이 한 번 부른다. 프롬프트는 표준 입력으로만(명령줄 인자는 고정 — 주입 없음),
// 빈 임시 폴더에서, 도구 쓰기 없이(Claude: plan 권한 · Codex: read-only 샌드박스). 답에서 JSON 한 덩어리만 꺼내 같은 검사(validate)를 거친다.
// 한 번에 하나, 자동 재시도 없음(고치기 반복은 앱이 사람이 정한 횟수만큼만).
// bin은 시험에서만 환경 변수로 가짜 실행 파일을 가리킨다(CW_CLI_CLAUDE / CW_CLI_CODEX). 사람이 쓰는 앱은 PATH의 claude·codex.
const PROC = typeof process === 'undefined' ? { env: {}, platform: 'linux' } : process; // 시험용 vm 안에는 process가 없음
const CLI_MODELS = Object.freeze({ 'cli:claude': { label: 'Claude (구독 · Claude Code CLI)', bin: PROC.env.CW_CLI_CLAUDE || 'claude' }, 'cli:codex': { label: 'GPT (구독 · Codex CLI)', bin: PROC.env.CW_CLI_CODEX || 'codex' } });
const CLI_TIMEOUT_MS = 240000;
function cliAvailable(bin) {
  // 절대 경로(시험의 CW_CLI_*)는 파일이 있는지로 — Windows `where`는 절대 경로를 받지 않음(Windows 러너에서 찾음)
  if (require('node:path').isAbsolute(bin)) { try { return require('node:fs').statSync(bin).isFile(); } catch { return false; } }
  try { return require('node:child_process').spawnSync(PROC.platform === 'win32' ? 'where' : 'which', [bin], { timeout: 4000, windowsHide: true }).status === 0; } catch { return false; }
}
function extractJson(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI 답에 JSON이 없어요');
  const s = text.slice(a, b + 1); JSON.parse(s); return s;
}
// NO-PAID-API-01 (사용자 2026-11-08 21:13 "API는 절대 사용 안 하게 · 나중에 내가 딱히 설정하지 않으면 API는 안 쓰게"):
// 구독 CLI를 부를 때 종량제로 새는 인증·경로 환경 변수를 지운다. 사용자가 직접 CW_ALLOW_PAID_API=1을 설정했을 때만 그대로 둔다.
const PAID_API_ENV = Object.freeze(['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX',
  'CLAUDE_CODE_USE_FOUNDRY', 'AWS_BEARER_TOKEN_BEDROCK', 'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'CODEX_API_KEY', 'AZURE_OPENAI_API_KEY']);
function subscriptionOnlyEnv(env) {
  const out = { ...env };
  if (out.CW_ALLOW_PAID_API === '1') return out;
  for (const k of PAID_API_ENV) delete out[k];
  return out;
}
// AI-MCP-01(사용자 11-18 23:06 "항상 MCP를 사용하게 해"): Claude 부름마다 MCP를 붙인다 — 준비·기록·되돌리기는 ai-mcp-cli.cjs
const aiMcpCli = require('./ai-mcp-cli.cjs');
const { setAiMcp, aiMcpLast, aiMcpUndo, aiAppsCheck, noArgs } = aiMcpCli;
async function runCli(id, body, opts) {
  const mcp = await aiMcpCli.prepareFor(id, opts, body);
  try { return await runCliOnce(id, body, mcp && mcp.used ? mcp : null, opts); }
  finally { if (mcp) { try { await mcp.finish(); } catch { /* 기록만 못 남김 */ } } }
}
// AI-BUILD-STOP-01(사용자 11-18 21:58 "중간에 멈추고서 수정할 수 있게"): 지금 도는 AI 부름 하나를 사람이 끊는다 — CLI는 자식 프로세스 끝냄, Ollama는 요청 끊음
const STOPPED_TEXT = 'AI 부르기를 사람이 멈췄어요';
let stopCurrent = null;
// 부르기 한 번은 cli-run.cjs(크기 상한 — 그대로 옮김 + AI-DEEP-01·AI-ATTACH-01)
const stops = { set: (f) => { stopCurrent = f; }, clear: (f) => { if (stopCurrent === f) stopCurrent = null; } };
const runCliOnce = require('./cli-run.cjs').createCliRun({ PROC, CLI_MODELS, maxBytes: AI.maxBytes, extractJson, subscriptionOnlyEnv, STOPPED_TEXT, stops, aiMcpCli, CLI_TIMEOUT_MS });
// SPEED-PAR-01: 프로그램별 동시 부름(ai-parallel.cjs)
const parts = require('./ai-parallel.cjs').createParts({ runner: (st) => require('./cli-run.cjs').createCliRun({ PROC, CLI_MODELS, maxBytes: AI.maxBytes, extractJson, subscriptionOnlyEnv, STOPPED_TEXT, stops: st, aiMcpCli, CLI_TIMEOUT_MS }), prepare: (o) => aiMcpCli.prepareParts(o), measure: (checks) => require('./td-measure.cjs').tdMeasure((b, ms) => hubRequest(b, ms), checks), maxCheck: (checks) => require('./max-verify.cjs').maxVerifyDesign((b, ms) => hubRequest(b, ms), checks), stoppedText: STOPPED_TEXT }); // DESIGN-VERIFY-01
const askLocalAIPart = (i) => parts.ask(i);
function cancelLocalAI(a) { noArgs('cancelLocalAI', a); const n = parts.stopAll(), f = stopCurrent; if (f) f(); return f || n ? { status: 'stopped', stopped: true } : { status: 'off', stopped: false }; } // status: CW-207 신뢰 경계 시험(모든 IPC 답에 상태)
function postLocalAI(body, opts) {
  const asked = typeof body.model === 'string' ? body.model : effectiveModel();
  if (Object.hasOwn(CLI_MODELS, asked)) return runCli(asked, body, opts);
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    let req;
    const stop = () => finish(new Error(STOPPED_TEXT));
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (stopCurrent === stop) stopCurrent = null;
      if (req) req.destroy();
      if (err) reject(err); else resolve(value);
    };
    req = http.request({
      host: LOOPBACK, port: AI.port, path: AI.path, method: 'POST',
      agent: new http.Agent({ keepAlive: false }), // private agent: never an env-configured proxy
      headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length },
    }, (res) => {
      // Any non-200, including 3xx, is an error: redirects are never followed.
      if (res.statusCode !== 200) return finish(new Error(`Local AI responded with HTTP ${res.statusCode}`));
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > AI.maxBytes) finish(new Error('Local AI response exceeded 256 KiB'));
        else chunks.push(chunk);
      });
      res.on('end', () => {
        let parsed;
        try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return finish(new Error('Local AI response is not valid JSON')); }
        finish(null, parsed);
      });
      res.on('error', finish);
    });
    timer = setTimeout(() => finish(new Error(`Local AI timed out after ${AI.timeoutMs / 1000} s`)), AI.timeoutMs);
    stopCurrent = stop;
    req.on('error', (err) => finish(new Error(`Local AI unavailable: ${err.message}`)));
    req.end(payload);
  });
}

let cliSeen = null; // { at, list } — 기본 모델을 고를 때마다 where/which를 부르지 않게 30초 기억(CLI를 새로 깔면 30초 안에 보임)
const cliModels = () => {
  const now = Date.now();
  if (!cliSeen || now - cliSeen.at > 30000 || PROC.env.CW_CLI_NOCACHE) cliSeen = { at: now, list: Object.entries(CLI_MODELS).filter(([, m]) => cliAvailable(m.bin)).map(([name, m]) => ({ name, size: null, family: m.label })) };
  return cliSeen.list.map((m) => ({ ...m }));
};
/** 쓸 수 있는 모델: 구독 CLI(깔려 있으면) + Ollama에 설치된 모델(/api/tags, 같은 컴퓨터만). Ollama가 꺼져 있어도 CLI는 보임 */
function localModels() {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: LOOPBACK, port: AI.port, path: '/api/tags', method: 'GET', agent: new http.Agent({ keepAlive: false }) }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`Local AI responded with HTTP ${res.statusCode}`)); }
      const chunks = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > AI.maxBytes) req.destroy(new Error('model list too large')); else chunks.push(c); });
      res.on('end', () => {
        try {
          const j = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const models = (Array.isArray(j.models) ? j.models : []).filter((m) => isPlainObject(m) && typeof m.name === 'string' && m.name.length <= 100)
            .map((m) => ({ name: m.name, size: isFiniteNumber(m.size) ? m.size : null, family: isPlainObject(m.details) && typeof m.details.parameter_size === 'string' ? m.details.parameter_size.slice(0, 20) : null }));
          resolve({ models: [...cliModels(), ...models], chosen: effectiveModel() });
        } catch { reject(new Error('Local AI model list is not valid JSON')); }
      });
    });
    req.setTimeout(5000, () => req.destroy(new Error('Local AI model list timed out')));
    req.on('error', (e) => resolve({ status: 'off', models: cliModels(), chosen: effectiveModel(), note: `Ollama 꺼짐: ${e.message}` })); // CLI는 Ollama 없이도 고를 수 있음
    req.end();
  });
}
/** 쓸 모델 고르기: 지금 설치된 목록에 있는 이름만 */
async function setLocalModel(input) {
  exactKeys(input, ['model'], 'local model choice');
  if (typeof input.model !== 'string' || input.model.length > 100) throw new TypeError('model must be a model name');
  const { models } = await localModels();
  if (!models.some((m) => m.name === input.model)) throw new RangeError(`${input.model} is not installed on this computer (Ollama model or claude/codex CLI)`);
  chosenModel = input.model; chosenByPerson = true;
  return { chosen: chosenModel };
}

async function askLocalAI(input) {
  if (aiBusy) throw new Error('A local AI request is already running');
  aiBusy = true;
  try {
    const { instruction, parameters, allowed } = validateAIRequest(input);
    const model = modelFor('plan');
    const reply = await postLocalAI({
      model, stream: false, format: PROPOSAL_SCHEMA, keep_alive: '2m',
      ...thinkingOptions(model, 1024),
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ instruction, parameters }) },
      ],
    });
    const content = isPlainObject(reply) && isPlainObject(reply.message) ? reply.message.content : undefined;
    if (typeof content !== 'string') throw new Error('Local AI reply has no message content');
    return { model, ...validateProposal(content, allowed) };
  } finally {
    aiBusy = false;
  }
}

// ---- CW-702: local AI proposes a STRUCTURE (add catalog nodes / connect / set / disconnect). The model answers in steps;
// the renderer (app/src/loop/ai-plan.ts) checks every id, port, kind and value and makes the real ids — nothing here is trusted.
// Here we only bound the request and return the raw JSON text. A person reviews structural proposals (or they run in an experiment).
const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', maxLength: 1000 },
    steps: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } },
  },
  required: ['summary', 'steps'],
};
// AI-CHAT-01(사용자 11-21 08:53 "클로드랑 채팅하고 대화하면서 작품 만드는 거"): 대화 한 번 = 답 글(reply) + 바꿀 것(steps, 없으면 빈 목록)
const CHAT_SCHEMA = { type: 'object', properties: { reply: { type: 'string', maxLength: 4000 }, summary: { type: 'string', maxLength: 1000 }, steps: { type: 'array', minItems: 0, maxItems: 64, items: { type: 'object' } } }, required: ['reply', 'summary', 'steps'] };
// LIVE-BUILD-01: 첫 짓기(deep)는 MCP app_apply_steps로 이미 넣은 뒤라 남은 단계가 없을 수 있음 → 빈 목록도 됨(화면이 '실시간으로 넣은 것이 있을 때만' 받음)
const DEEP_SCHEMA = { ...PLAN_SCHEMA, properties: { ...PLAN_SCHEMA.properties, steps: { ...PLAN_SCHEMA.properties.steps, minItems: 0 } } };
const { PLAN_SYSTEM_PROMPT } = require('./plan-prompt.cjs'); // 구조 계획 지시문(파일 크기 상한 — 내용 그대로 옮김)
/**
 * CW-701 비용·권한 경계(사용자 11-16 "깃허브에 설계된대로" — 마스터 플랜 CW-701 수용 조건 "비용/권한 경계를 제시"):
 * 이 답을 만든 길을 사실대로 — 구독 CLI(읽기 전용·계획 모드, 종량제 인증 변수 지움) / 로컬 Ollama(127.0.0.1). 종량제는 사용자가 CW_ALLOW_PAID_API=1을 직접 켰을 때만 'allowed-by-user'.
 * 앱은 이 값을 보여 줄 뿐이다(값을 바꾸는 길 없음 — Opus·API 설정은 사용자 몫, NO-PAID-API-01).
 */
function aiBoundary(model) {
  const cli = Object.prototype.hasOwnProperty.call(CLI_MODELS, model);
  return Object.freeze({
    route: cli ? 'subscription-cli' : 'local-ollama',
    paidApi: PROC.env.CW_ALLOW_PAID_API === '1' ? 'allowed-by-user' : 'blocked',
    network: cli ? 'cli-own-service' : 'localhost-only',
    tools: cli ? (model === 'cli:claude' ? 'plan-mode-no-tools' : 'read-only-sandbox') : 'none',
    writes: 'none-until-human-applies',
  });
}
let planBusy = false, attachStore = null;
const setAttachStore = (a) => { attachStore = a; };
async function askLocalAIPlan(input) {
  if (planBusy || aiBusy) throw new Error('A local AI request is already running');
  // CW-707: 사람이 한 번 고른 구독 CLI로만 다시 시도(자동 아님 · 고른 모델은 그대로)
  const { retryWith, deep, deepMs, attachments, chat, apps: picked, parallel, ...rest } = isPlainObject(input) ? input : {};
  if (chat !== undefined && chat !== true) throw new TypeError('chat must be true or absent');
  if (retryWith !== undefined && retryWith !== 'cli:claude' && retryWith !== 'cli:codex') throw new RangeError('retryWith must be cli:claude or cli:codex');
  if (deep !== undefined && deep !== true) throw new TypeError('deep must be true or absent');
  if (deepMs !== undefined && (!deep || !Number.isInteger(deepMs) || deepMs < 60000 || deepMs > 2700000)) throw new RangeError('deepMs: deep와 함께 60000..2700000'); // AI-TIME-5MIN-01
  if (parallel !== undefined && (parallel !== true || !deep)) throw new TypeError('parallel: deep와 함께 true만'); // SPEED-PAR-01
  exactKeys(rest, ['instruction', 'graph', 'feedback'], 'AI plan request');
  // AI-DEEP-01: 첫 짓기(deep)는 긴 지시·긴 되묻기(이전 답 포함)를 받음 · AI-ATTACH-01: 첨부는 앱 관리 폴더의 이름만
  const instruction = boundedString(input.instruction, deep || chat ? 8000 : 2000, 'instruction');
  const feedback = input.feedback === null ? null : boundedString(input.feedback, deep ? 40000 : 4000, 'feedback');
  if (attachments !== undefined && !attachStore) throw new Error('이 실행본은 첨부를 못 받아요');
  const attach = attachments === undefined ? null : attachStore.forCall(attachments);
  const apps = require('./ai-apps.cjs').normalizeApps(picked); // PICK-APPS-01
  const graph = JSON.stringify(input.graph);
  if (graph.length > 60000) throw new RangeError('graph description is too large');
  planBusy = true;
  try {
    const model = retryWith ?? modelFor('plan');
    const reply = await postLocalAI({
      model, stream: false, format: chat ? CHAT_SCHEMA : deep ? DEEP_SCHEMA : PLAN_SCHEMA, keep_alive: '2m',
      ...thinkingOptions(model, 2048),
      messages: [
        { role: 'system', content: PLAN_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ instruction, graph: input.graph, ...(feedback ? { problemsWithYourLastAnswer: feedback } : {}) }) },
      ],
    }, deep || attach || apps ? { deep: !!deep, attach, ...(deepMs ? { deepMs } : {}), ...(apps ? { apps } : {}), ...(parallel ? { parallel } : {}) } : undefined);
    const content = isPlainObject(reply) && isPlainObject(reply.message) ? reply.message.content : undefined;
    if (typeof content !== 'string') throw new Error('Local AI reply has no message content');
    return { model, content, boundary: aiBoundary(model) };
  } finally { planBusy = false; }
}

// ---- COMBINE-01: local AI proposes TD -> Blender routes (a human reviews and applies) ----
// The model sees numbered lists of real TD channels and real Blender values and answers with numbers only, so it
// can never invent a path or name. Every answer is checked here; nothing is clamped.
const ROUTE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', maxLength: 1000 },
    routes: {
      type: 'array', minItems: 1, maxItems: 4,
      items: {
        type: 'object',
        properties: {
          channel: { type: 'integer' }, target: { type: 'integer' },
          inMin: { type: 'number' }, inMax: { type: 'number' }, outMin: { type: 'number' }, outMax: { type: 'number' },
        },
        required: ['channel', 'target', 'inMin', 'inMax', 'outMin', 'outMax'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'routes'],
  additionalProperties: false,
};
const ROUTE_SYSTEM_PROMPT = [
  'You connect live values between two creative programs: a TouchDesigner channel (a number that changes over time) drives a Blender value.',
  'You may only use the numbered channels and numbered targets in the user message; refer to them by their number.',
  'For each connection give inMin..inMax (the channel range that matters) and outMin..outMax (what the Blender value should become at those ends); a reversed range is allowed, inMin must differ from inMax.',
  'Each target has its current value as a hint for a sensible output range. You cannot run code or change anything else; a human reviews your proposal.',
  'Propose 1 to 4 connections that best express the instruction, each channel/target pair at most once.',
  'Reply only with JSON matching the schema; summary is one short plain sentence describing the intent.',
].join(' ');
const ROUTE_PATH = /^\/[\w./-]*$/;

function validateRouteRequest(input) {
  exactKeys(input, ['instruction', 'channels', 'targets'], 'AI route request');
  const instruction = boundedString(input.instruction, 2000, 'instruction');
  if (!Array.isArray(input.channels) || input.channels.length < 1 || input.channels.length > 32) throw new RangeError('channels must be 1 to 32 entries');
  if (!Array.isArray(input.targets) || input.targets.length < 1 || input.targets.length > 64) throw new RangeError('targets must be 1 to 64 entries');
  const channels = input.channels.map((c, i) => {
    exactKeys(c, ['path', 'chan', 'label'], `channels[${i}]`);
    if (typeof c.path !== 'string' || !ROUTE_PATH.test(c.path) || c.path.length > 256) throw new TypeError(`channels[${i}].path must be a TD path`);
    return { path: c.path, chan: boundedString(c.chan, 64, `channels[${i}].chan`), label: boundedString(c.label, 128, `channels[${i}].label`) };
  });
  const targets = input.targets.map((t, i) => {
    exactKeys(t, ['path', 'par', 'label', 'value'], `targets[${i}]`);
    if (typeof t.path !== 'string' || !ROUTE_PATH.test(t.path) || t.path.length > 256) throw new TypeError(`targets[${i}].path must be a structure path`);
    if (typeof t.par !== 'string' || !/^\w{1,64}$/.test(t.par)) throw new TypeError(`targets[${i}].par must be a property name`);
    if (!isFiniteNumber(t.value)) throw new TypeError(`targets[${i}].value must be a finite number`);
    return { path: t.path, par: t.par, label: boundedString(t.label, 128, `targets[${i}].label`), value: t.value };
  });
  return { instruction, channels, targets };
}

function validateRouteProposal(content, channels, targets) {
  let out;
  try { out = JSON.parse(content); } catch { throw new Error('Local AI proposal is not valid JSON'); }
  exactKeys(out, ['summary', 'routes'], 'AI route proposal');
  if (typeof out.summary !== 'string' || out.summary.length > 1000) throw new TypeError('AI summary must be a string of at most 1000 characters');
  if (!Array.isArray(out.routes) || out.routes.length < 1 || out.routes.length > 4) throw new RangeError('AI must propose 1 to 4 connections');
  const seen = new Set();
  const routes = out.routes.map((r, i) => {
    exactKeys(r, ['channel', 'target', 'inMin', 'inMax', 'outMin', 'outMax'], `AI connection ${i}`);
    const c = Number.isInteger(r.channel) ? channels[r.channel] : undefined, t = Number.isInteger(r.target) ? targets[r.target] : undefined;
    if (!c || !t) throw new Error(`AI connection ${i} uses a channel or target that was not offered`);
    const key = `${r.channel}/${r.target}`;
    if (seen.has(key)) throw new Error(`AI connection ${i} repeats a channel/target pair`);
    seen.add(key);
    if (![r.inMin, r.inMax, r.outMin, r.outMax].every(isFiniteNumber)) throw new TypeError(`AI connection ${i} ranges must be finite numbers`);
    if (r.inMin === r.inMax) throw new RangeError(`AI connection ${i} channel range is empty`);
    return { from: { path: c.path, chan: c.chan, label: c.label }, to: { path: t.path, par: t.par, label: t.label, value: t.value }, inMin: r.inMin, inMax: r.inMax, outMin: r.outMin, outMax: r.outMax };
  });
  return { summary: out.summary, routes };
}

async function askLocalAIRoutes(input) {
  if (aiBusy) throw new Error('A local AI request is already running');
  aiBusy = true;
  try {
    const { instruction, channels, targets } = validateRouteRequest(input);
    const model = modelFor('plan');
    const reply = await postLocalAI({
      model, stream: false, format: ROUTE_SCHEMA, keep_alive: '2m',
      ...thinkingOptions(model, 1024),
      messages: [
        { role: 'system', content: ROUTE_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ instruction, channels: channels.map((c, i) => ({ number: i, td: `${c.label}.${c.chan}` })), targets: targets.map((t, i) => ({ number: i, blender: t.label, current: t.value })) }) },
      ],
    });
    const content = isPlainObject(reply) && isPlainObject(reply.message) ? reply.message.content : undefined;
    if (typeof content !== 'string') throw new Error('Local AI reply has no message content');
    return { model, ...validateRouteProposal(content, channels, targets) };
  } finally {
    aiBusy = false;
  }
}

// ---- moved out unchanged (STRUCT-WIRING-03): each section lives in its own sibling module; this file still exports every name ----
const { encodeOsc, sendOsc, streamMotion, streamSignals, closeMotionStream, blenderRequest, decodeOscFloat, startTdLink, stopTdLink, startMaxLink, stopMaxLink, decodeJsonUnitValue, startBlenderLink, stopBlenderLink } = require('./connections-osc.cjs');
const { PICTURE, validateTdStructure, FrameParser, setLinkToken, checkHello, makePictureServer } = require('./connections-picture.cjs');
const { startTdPicture, stopTdPicture, tdWatch, tdView, tdPick, tdQuality, tdSet, tdPlug, tdUnplug, tdBranch, tdUnbranch } = require('./connections-td.cjs');
const { startBlenderPicture, stopBlenderPicture, appToTd, blenderSet, blenderPlug, blenderUnplug, blenderBranch, blenderUnbranch, blenderToTd, forwardBlenderToTd } = require('./connections-blender.cjs');
const { startAbleton, stopAbleton, abletonSet, abletonLiveWrites, abletonClip, abletonReadClip, abletonWatch, abletonNote, saveRender, abletonAudioClip, abletonArrangementClip, startMaxBridge, stopMaxBridge, maxBridgeSet, maxBridgeWrites, maxNewPatch, setMaxOpener, maxRulePatch, ABLETON_PORT, MAX_BRIDGE_PORT } = require('./connections-live-max.cjs');
const { layaClassify, layaHealth } = require('./connections-laya.cjs');
const { hubRequest, mcpEnsure, mcpBuild, mcpUndo, mcpBuildAI, mcpUndoAI, mcpReady, mcpStatus, tdAuth, setTdAuthStore, stopMcp, pictureAfterBuild, describePictureStatus, setPictureWaits, blenderPictureStatus, blenderPick, blenderAnalyze, tdAnalyze } = require('./connections-mcp.cjs');

module.exports = {
  thinkingOptions,
  subscriptionOnlyEnv, PAID_API_ENV, aiBoundary, layaClassify, layaHealth, postLocalAI, setRoleResolver, modelFor, defaultModel,
  hubRequest, mcpEnsure, mcpBuild, mcpUndo, mcpBuildAI, mcpUndoAI, mcpReady, mcpStatus, tdAuth, setTdAuthStore, stopMcp, pictureAfterBuild, describePictureStatus, setPictureWaits, blenderPictureStatus, blenderPick, blenderAnalyze, tdAnalyze, maxBridgeWrites,
  localModels, cliModels, setLocalModel, extractJson, CLI_MODELS,
  startAbleton, stopAbleton, abletonSet, abletonLiveWrites, abletonClip, abletonReadClip, abletonWatch, abletonNote, saveRender, abletonAudioClip, abletonArrangementClip, startMaxBridge, stopMaxBridge, maxBridgeSet, maxNewPatch, setMaxOpener, maxRulePatch, ABLETON_PORT, MAX_BRIDGE_PORT,
  askLocalAI, askLocalAIRoutes, askLocalAIPlan, askLocalAIPart, setAttachStore, cancelLocalAI, STOPPED_TEXT, setAiMcp, aiMcpLast, aiMcpUndo, aiAppsCheck, sendOsc, streamMotion, streamSignals, closeMotionStream, startTdLink, stopTdLink, startMaxLink, stopMaxLink, blenderRequest,
  startBlenderLink, stopBlenderLink, encodeOsc, decodeOscFloat, decodeJsonUnitValue,
  startTdPicture, stopTdPicture, tdWatch, tdView, tdPick, tdQuality, tdSet, tdPlug, tdUnplug, tdBranch, tdUnbranch, startBlenderPicture, stopBlenderPicture, appToTd, blenderSet, blenderPlug, blenderUnplug, blenderBranch, blenderUnbranch, blenderToTd, forwardBlenderToTd, FrameParser, PICTURE, validateTdStructure,
  setLinkToken, checkHello, makePictureServer,
};
Object.assign(module.exports, require('./connections-seq.cjs')); // SEQ-OUT-01: 시퀀서 출력(streamSeq)

if (require.main === module) {
  // Self-check: node desktop/connections.cjs
  const assert = require('node:assert');
  assert.strictEqual(encodeOsc('/cw/amount', 0.5).toString('hex'), '2f63772f616d6f756e7400002c6600003f000000');
  assert.throws(() => encodeOsc('/cw/other', 0.5));
  assert.throws(() => encodeOsc('/cw/amount', 1.5));
  assert.strictEqual(encodeOsc('/cw/motion', 1.5).toString('hex'), '2f63772f6d6f74696f6e00002c6600003fc00000');
  assert.throws(() => encodeOsc('/cw/motion', 17));
  console.log('connections.cjs self-check ok');
}
