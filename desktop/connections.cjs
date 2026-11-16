'use strict';
// CONNECT-001 provisional thin adapters (not the settled core engine). Node builtins only.
// Nothing here mutates the document: the AI only proposes typed changes, and the
// renderer's existing explicit-apply / Undo model stays in control.
// Limitation: OSC is fire-and-forget UDP, so 'sent-unconfirmed' never means a receiver got it.
const http = require('node:http');
const { LOOPBACK, isPlainObject, isFiniteNumber, targetKey, exactKeys, boundedString } = require('./connections-shared.cjs');

// 생각하는 모델(gpt-oss · deepseek-r1 · qwen3 생각판)은 Ollama가 먼저 "생각"을 내는데, 그것도 num_predict 예산을 써서
// 답(JSON)이 비는 일이 실제로 있었음(11-16 사용자 PC gpt-oss:20b — not-json 연속). 생각 정도를 낮추고(gpt-oss는 low,
// 나머지는 끔) 생각할 몫을 더 줌. 생각 글은 쓰지 않고 버림(답만 검사). 다른 모델은 그대로.
function thinkingOptions(model, numPredict) {
  const m = String(model || '').toLowerCase();
  if (/gpt-oss/.test(m)) return { think: 'low', options: { temperature: 0, num_predict: numPredict * 4 } };
  if (/deepseek-r1|qwen3(?!.*instruct)/.test(m)) return { think: false, options: { temperature: 0, num_predict: numPredict } };
  return { options: { temperature: 0, num_predict: numPredict } };
}
const AI = Object.freeze({ port: 11434, path: '/api/chat', model: 'qwen3:4b-instruct', timeoutMs: 240000, maxBytes: 256 * 1024 });
// 2026-11-07(사용자가 더 큰 Qwen을 받음): 이 컴퓨터 Ollama에 실제로 설치된 모델 중에서 사람이 고름. 목록에 없는 이름은 거절(지어낸 모델 이름 안 씀).
let chosenModel = AI.model, chosenByPerson = false;
// AI-MODELS-02: 역할마다 쓸 모델(desktop/ai-models.cjs가 정함 — 사람이 고른 것 · 자동). 없으면 기본 모델 그대로
let roleResolver = null;
const setRoleResolver = (f) => { roleResolver = typeof f === 'function' ? f : null; };
const defaultModel = () => ({ chosen: chosenModel, byPerson: chosenByPerson });
const modelFor = (role) => (roleResolver && roleResolver(role, { chosen: chosenModel, byPerson: chosenByPerson })) || chosenModel;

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
function runCli(id, body) {
  const { spawn } = require('node:child_process'), os = require('node:os'), fsx = require('node:fs'), pathx = require('node:path');
  const dir = fsx.mkdtempSync(pathx.join(os.tmpdir(), 'cw-ai-'));
  const sys = body.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const user = body.messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n\n');
  const prompt = `${sys}\n\nAnswer with ONLY one JSON object (no prose, no code fence) that matches this JSON Schema:\n${JSON.stringify(body.format)}\n\nRequest:\n${user}\n`;
  const out = pathx.join(dir, 'last.txt');
  const args = id === 'cli:claude' ? ['-p', '--output-format', 'text', '--permission-mode', 'plan'] : ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--output-last-message', out, '-'];
  return new Promise((resolve, reject) => {
    // Windows는 .cmd(npm이 까는 claude·codex)를 셸로만 실행 — 셸은 인자를 따옴표로 묶지 않으므로 빈칸 있는 경로(사용자 이름에 빈칸)는 묶는다
    const win = PROC.platform === 'win32', q = (a) => (win && /[\s&()^|<>"]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a);
    const child = spawn(win ? q(CLI_MODELS[id].bin) : CLI_MODELS[id].bin, win ? args.map(q) : args, { cwd: dir, shell: win, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: subscriptionOnlyEnv(PROC.env) });
    let stdout = '', stderr = '', done = false;
    const finish = (err, v) => { if (done) return; done = true; clearTimeout(timer); try { fsx.rmSync(dir, { recursive: true, force: true }); } catch { /* 임시 폴더 */ } if (err) reject(err); else resolve(v); };
    const timer = setTimeout(() => { child.kill(); finish(new Error(`${CLI_MODELS[id].label}가 ${CLI_TIMEOUT_MS / 1000}초 안에 답하지 않았어요`)); }, CLI_TIMEOUT_MS);
    child.stdout.on('data', (d) => { stdout += d; if (stdout.length > AI.maxBytes * 4) { child.kill(); finish(new Error('AI 답이 너무 커요')); } });
    child.stderr.on('data', (d) => { stderr += d; if (stderr.length > 65536) stderr = stderr.slice(-65536); });
    child.on('error', (e) => finish(new Error(`${CLI_MODELS[id].label}를 실행할 수 없어요: ${e.message}`)));
    child.on('close', (code) => {
      let text = stdout;
      if (id === 'cli:codex') { try { text = fsx.readFileSync(out, 'utf8'); } catch { /* 표준 출력으로 */ } }
      if (code !== 0 && !text.trim()) return finish(new Error(`${CLI_MODELS[id].label} 실패(끝 코드 ${code}): ${stderr.trim().slice(-300)}`));
      try { finish(null, { message: { content: extractJson(text) } }); } catch (e) { finish(new Error(`${e.message} — 답 앞부분: ${text.trim().slice(0, 200)}`)); }
    });
    child.stdin.end(prompt);
  });
}

function postLocalAI(body) {
  const asked = typeof body.model === 'string' ? body.model : chosenModel;
  if (Object.hasOwn(CLI_MODELS, asked)) return runCli(asked, body);
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    let req;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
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
    req.on('error', (err) => finish(new Error(`Local AI unavailable: ${err.message}`)));
    req.end(payload);
  });
}

const cliModels = () => Object.entries(CLI_MODELS).filter(([, m]) => cliAvailable(m.bin)).map(([name, m]) => ({ name, size: null, family: m.label }));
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
          resolve({ models: [...cliModels(), ...models], chosen: chosenModel });
        } catch { reject(new Error('Local AI model list is not valid JSON')); }
      });
    });
    req.setTimeout(5000, () => req.destroy(new Error('Local AI model list timed out')));
    req.on('error', (e) => resolve({ status: 'off', models: cliModels(), chosen: chosenModel, note: `Ollama 꺼짐: ${e.message}` })); // CLI는 Ollama 없이도 고를 수 있음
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
    steps: { type: 'array', minItems: 1, maxItems: 24, items: { type: 'object' } },
  },
  required: ['summary', 'steps'],
};
const PLAN_SYSTEM_PROMPT = [
  'You edit the node graph of a creative workstation by answering with steps.',
  'Step kinds: {"add": "<kind from kinds>", "as": "<alias>", "label"?: "<short name>"}, {"connect": {"from": "<node>.<port>", "to": "<node>.<port>"}}, {"set": {"node": "<node>", "param": "<param id>", "value": <number>}}, {"disconnect": "<edge id>"}, {"code": {"node": "<expr node>", "source": "<expression>"}}.',
  'When no listed kind does what is asked, invent a new computing law: add an "expr" node with "code" (e.g. {"add": "expr", "as": "law", "code": "..."}) in the expression language described in graph.exprLanguage (variables x, t, pi, prev, px, dt; prev/px/dt and `name = expr;` state lines make it stateful), then connect it so the result really changes. To invent a new sound itself, add an "expr-voice" node: its code is computed for every audio sample (dt = 1/sample rate) and becomes the real waveform; connect it to the Result audio input.',
  'Example of the exact shape (ids here are placeholders — use real ids from graph): {"summary":"a stateful law drives the sound","steps":[{"add":"expr","as":"law","label":"<short name>","code":"<your own expression using x, t, prev, px>"},{"connect":{"from":"<existing node id>.<out port>","to":"$law.in"}},{"connect":{"from":"$law.out","to":"<existing node id>.<in port>","replace":true}}]}. Always write "$" before an alias. Write your own law for the request — do not copy the placeholder. Connect every needed input of a new law (an unconnected x is 0).',
  'graph.world lists the outside programs (TouchDesigner, Blender, Max, Ableton Live) with whether each is really connected and the real values it sent (path, par, value, range). To use a Live value as an input add {"read": {"app": "live", "path": "<path>", "par": "<par>", "as": "<alias>"}} (its output port is "value"). To suggest driving a TD/Blender/Max value add {"send": {"from": "<node>.<port>", "app": "td|blender|max", "path": "<path>", "par": "<par>", "why": "<short>"}} — a human approves it, it does not run. Only use listed paths; if a program is not connected, build it with in-app nodes (expr, expr-voice, music, 3D, particles) or answer {"unable": "<why>"}. No medium has to come first; sound, picture and 3D are equal. The work must reach the Result audio or picture input.',
  'If the user message has problemsWithYourLastAnswer, the app tried or ran your last answer and these are real problems (e.g. a node that reaches nothing, numbers that blew up, nothing changed): fix exactly those.',
  '<node> is an existing node id from the user message or "$alias" of a node you added. Use only listed ids, ports, params and kinds; never invent ids.',
  'An output port connects to an input port of the same domain. Values must stay within min..max.',
  'Reply only with JSON {"summary": one short sentence, "steps": [...]}. A human reviews the result.',
].join(' ');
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
let planBusy = false;
async function askLocalAIPlan(input) {
  if (planBusy || aiBusy) throw new Error('A local AI request is already running');
  exactKeys(input, ['instruction', 'graph', 'feedback'], 'AI plan request');
  const instruction = boundedString(input.instruction, 2000, 'instruction');
  const feedback = input.feedback === null ? null : boundedString(input.feedback, 4000, 'feedback');
  const graph = JSON.stringify(input.graph);
  if (graph.length > 60000) throw new RangeError('graph description is too large');
  planBusy = true;
  try {
    const model = modelFor('plan');
    const reply = await postLocalAI({
      model, stream: false, format: PLAN_SCHEMA, keep_alive: '2m',
      ...thinkingOptions(model, 2048),
      messages: [
        { role: 'system', content: PLAN_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ instruction, graph: input.graph, ...(feedback ? { problemsWithYourLastAnswer: feedback } : {}) }) },
      ],
    });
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
const { mcpBuild, mcpUndo, mcpStatus, stopMcp, pictureAfterBuild, describePictureStatus, setPictureWaits, blenderPictureStatus, blenderPick, blenderAnalyze, tdAnalyze } = require('./connections-mcp.cjs');

module.exports = {
  thinkingOptions,
  subscriptionOnlyEnv, PAID_API_ENV, aiBoundary, layaClassify, layaHealth, postLocalAI, setRoleResolver, modelFor, defaultModel,
  mcpBuild, mcpUndo, mcpStatus, stopMcp, pictureAfterBuild, describePictureStatus, setPictureWaits, blenderPictureStatus, blenderPick, blenderAnalyze, tdAnalyze, maxBridgeWrites,
  localModels, setLocalModel, extractJson, CLI_MODELS,
  startAbleton, stopAbleton, abletonSet, abletonLiveWrites, abletonClip, abletonReadClip, abletonWatch, abletonNote, saveRender, abletonAudioClip, abletonArrangementClip, startMaxBridge, stopMaxBridge, maxBridgeSet, maxNewPatch, setMaxOpener, maxRulePatch, ABLETON_PORT, MAX_BRIDGE_PORT,
  askLocalAI, askLocalAIRoutes, askLocalAIPlan, sendOsc, streamMotion, streamSignals, closeMotionStream, startTdLink, stopTdLink, startMaxLink, stopMaxLink, blenderRequest,
  startBlenderLink, stopBlenderLink, encodeOsc, decodeOscFloat, decodeJsonUnitValue,
  startTdPicture, stopTdPicture, tdWatch, tdView, tdPick, tdQuality, tdSet, tdPlug, tdUnplug, tdBranch, tdUnbranch, startBlenderPicture, stopBlenderPicture, appToTd, blenderSet, blenderPlug, blenderUnplug, blenderBranch, blenderUnbranch, blenderToTd, forwardBlenderToTd, FrameParser, PICTURE, validateTdStructure,
  setLinkToken, checkHello, makePictureServer,
};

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
