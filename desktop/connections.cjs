'use strict';
// CONNECT-001 provisional thin adapters (not the settled core engine). Node builtins only.
// Nothing here mutates the document: the AI only proposes typed changes, and the
// renderer's existing explicit-apply / Undo model stays in control.
// Limitation: OSC is fire-and-forget UDP, so 'sent-unconfirmed' never means a receiver got it.
const http = require('node:http');
const dgram = require('node:dgram');
const crypto = require('node:crypto');

const LOOPBACK = '127.0.0.1';
const AI = Object.freeze({ port: 11434, path: '/api/chat', model: 'qwen3:4b-instruct', timeoutMs: 240000, maxBytes: 256 * 1024 });
// 2026-11-07(사용자가 더 큰 Qwen을 받음): 이 컴퓨터 Ollama에 실제로 설치된 모델 중에서 사람이 고름. 목록에 없는 이름은 거절(지어낸 모델 이름 안 씀).
let chosenModel = AI.model;
const currentModel = () => chosenModel;
const OSC_ADDRESS = '/cw/amount';
// Live motion stream (2026-11-03): the speed factor of the 3D shape that a captured motion is plugged into.
// 1 = the shape's own speed, 0 = stopped; bounded so a broken value can never flood a receiver.
const OSC_MOTION_ADDRESS = '/cw/motion';
const MOTION_MAX = 16;
// 3단계(2026-11-04): 우리 결과의 여러 신호를 TD로. 채널마다 주소·범위가 정해져 있고 그 밖은 거절한다.
const SIGNAL_CHANNELS = Object.freeze({
  motion: ['/cw/motion', MOTION_MAX],   // 3D 물체에 꽂은 움직임의 속도 배율
  wind: ['/cw/wind', 2],                // 바람 신호(MOCK 센서) 0..2, 1 = 보통 바람
  particles: ['/cw/particles', MOTION_MAX], // 입자에 꽂은 움직임의 빠르기 배율
  fm: ['/cw/fm', MOTION_MAX],           // 소리 FM 세기에 꽂은 움직임의 배율
  hesitate: ['/cw/hesitate', 1],        // 멈칫(바람이 잠깐 거의 멈춘 동안 1, 아니면 0)
  sound: ['/cw/sound', 20],             // 실제 소리 엔진이 쓰는 변조 지수(결과에 이어진 첫 FM 소리), 0..20
  swarm: ['/cw/swarm', 1],              // FOUR-01: 결과에 이어진 첫 실제 입자 시뮬레이션의 정렬도 0..1
  surface: ['/cw/surface', 4],          // FOUR-01: 결과에 이어진 첫 3D 형태의 표면 출렁임 0..4
});
const OSC_PORTS = Object.freeze({ max: 7400, touchdesigner: 7401 });
// Live two-way link with TouchDesigner (2026-11-03): a value the user turns in our app (node-mapper
// Amount) streams out to TD's 'amount' display; a value the user turns in TD (a separate 'from_td'
// control, not an echo of what we sent) streams back in and drives our own Mapper Amount / MOCK visual.
// We listen on our OWN port so this never collides with the outgoing port TD listens on (7401).
const TD_LINK_PORT = 7411;
const TD_LINK_ADDRESS = '/cw/amount';
const TD_LINK_MAX_BYTES = 256;
const OSC_TIMEOUT_MS = 2000;
const BLENDER = Object.freeze({ port: 7402, timeoutMs: 1500, maxBytes: 8192, object: 'CW_Probe' });
// Live two-way link with Blender (2026-11-03): same idea as the TD link above, but the wire format is
// the bridge's own JSON (not OSC) since Blender already speaks JSON for cw:blender. The bridge pushes
// {value} here whenever CW_Probe's amount changes for any reason it did not itself just apply (a manual
// edit in Blender's own UI), so it never echoes back a value we just sent it.
const BLENDER_LINK_PORT = 7412;
const BLENDER_LINK_MAX_BYTES = 256;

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

// ---- validation helpers: reject bad input/output, never clamp ----
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const targetKey = (nodeId, paramId) => JSON.stringify([nodeId, paramId]);

function exactKeys(obj, keys, name) {
  if (!isPlainObject(obj)) throw new TypeError(`${name} must be an object`);
  for (const k of Object.keys(obj)) {
    if (!keys.includes(k)) throw new TypeError(`${name} has unexpected field "${k.slice(0, 64)}"`);
  }
  for (const k of keys) if (!Object.hasOwn(obj, k)) throw new TypeError(`${name} is missing "${k}"`);
}

function boundedString(v, max, name) {
  if (typeof v !== 'string' || v.trim() === '' || v.length > max) {
    throw new TypeError(`${name} must be a non-empty string of at most ${max} characters`);
  }
  return v;
}

function unitValue(v, name) {
  if (!isFiniteNumber(v) || v < 0 || v > 1) throw new RangeError(`${name} must be a finite number in [0, 1]`);
  return v;
}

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
  if (Object.hasOwn(CLI_MODELS, chosenModel)) return runCli(chosenModel, body);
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
  chosenModel = input.model;
  return { chosen: chosenModel };
}

async function askLocalAI(input) {
  if (aiBusy) throw new Error('A local AI request is already running');
  aiBusy = true;
  try {
    const { instruction, parameters, allowed } = validateAIRequest(input);
    const reply = await postLocalAI({
      model: currentModel(), stream: false, format: PROPOSAL_SCHEMA, keep_alive: '2m',
      options: { temperature: 0, num_predict: 1024 },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ instruction, parameters }) },
      ],
    });
    const content = isPlainObject(reply) && isPlainObject(reply.message) ? reply.message.content : undefined;
    if (typeof content !== 'string') throw new Error('Local AI reply has no message content');
    return { model: currentModel(), ...validateProposal(content, allowed) };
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
  'If the user message has problemsWithYourLastAnswer, the app tried or ran your last answer and these are real problems (e.g. a node that reaches nothing, numbers that blew up, nothing changed): fix exactly those.',
  '<node> is an existing node id from the user message or "$alias" of a node you added. Use only listed ids, ports, params and kinds; never invent ids.',
  'An output port connects to an input port of the same domain. Values must stay within min..max.',
  'Reply only with JSON {"summary": one short sentence, "steps": [...]}. A human reviews the result.',
].join(' ');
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
    const reply = await postLocalAI({
      model: currentModel(), stream: false, format: PLAN_SCHEMA, keep_alive: '2m',
      options: { temperature: 0, num_predict: 2048 },
      messages: [
        { role: 'system', content: PLAN_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ instruction, graph: input.graph, ...(feedback ? { problemsWithYourLastAnswer: feedback } : {}) }) },
      ],
    });
    const content = isPlainObject(reply) && isPlainObject(reply.message) ? reply.message.content : undefined;
    if (typeof content !== 'string') throw new Error('Local AI reply has no message content');
    return { model: currentModel(), content };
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
    const reply = await postLocalAI({
      model: currentModel(), stream: false, format: ROUTE_SCHEMA, keep_alive: '2m',
      options: { temperature: 0, num_predict: 1024 },
      messages: [
        { role: 'system', content: ROUTE_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ instruction, channels: channels.map((c, i) => ({ number: i, td: `${c.label}.${c.chan}` })), targets: targets.map((t, i) => ({ number: i, blender: t.label, current: t.value })) }) },
      ],
    });
    const content = isPlainObject(reply) && isPlainObject(reply.message) ? reply.message.content : undefined;
    if (typeof content !== 'string') throw new Error('Local AI reply has no message content');
    return { model: currentModel(), ...validateRouteProposal(content, channels, targets) };
  } finally {
    aiBusy = false;
  }
}

// ---- UDP: one short-lived socket per call, closed on every path ----
function udpExchange(timeoutMs, timeoutMessage, run) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.close(); } catch { /* already closed */ }
      if (err) reject(err); else resolve(value);
    };
    const timer = setTimeout(() => finish(new Error(timeoutMessage)), timeoutMs);
    socket.on('error', finish);
    try { run(socket, finish); } catch (err) { finish(err); }
  });
}

function oscString(text) {
  const bytes = Buffer.from(`${text}\0`, 'ascii');
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
}

function encodeOsc(address, value) {
  const signal = Object.values(SIGNAL_CHANNELS).find(([a]) => a === address);
  if (signal) {
    if (!isFiniteNumber(value) || value < 0 || value > signal[1]) throw new RangeError(`OSC ${address} value must be a finite number in [0, ${signal[1]}]`);
  } else if (address === OSC_ADDRESS) {
    unitValue(value, 'OSC value');
  } else {
    throw new TypeError(`Only the OSC addresses ${OSC_ADDRESS} and ${OSC_MOTION_ADDRESS} are allowed`);
  }
  const arg = Buffer.alloc(4);
  arg.writeFloatBE(value, 0);
  return Buffer.concat([oscString(address), oscString(',f'), arg]);
}

async function sendOsc(input) {
  exactKeys(input, ['target', 'value'], 'OSC request');
  const { target, value } = input;
  if (typeof target !== 'string' || !Object.hasOwn(OSC_PORTS, target)) {
    throw new TypeError('target must be "max" or "touchdesigner"');
  }
  const packet = encodeOsc(OSC_ADDRESS, value);
  return udpExchange(OSC_TIMEOUT_MS, `OSC send to ${target} timed out`, (socket, finish) => {
    // The callback only means the OS accepted the datagram, not that anyone is listening.
    socket.send(packet, OSC_PORTS[target], LOOPBACK, (err) => finish(err, { status: 'sent-unconfirmed', target, value }));
  });
}

// Live motion stream: called many times per second, so one reusable loopback socket instead of one per call.
// Still fire-and-forget UDP: 'streamed-unconfirmed' never means TouchDesigner received it.
let motionSocket = null;
function getMotionSocket() {
  if (motionSocket) return motionSocket;
  const socket = dgram.createSocket('udp4');
  socket.on('error', () => { try { socket.close(); } catch { /* already closed */ } if (motionSocket === socket) motionSocket = null; });
  socket.unref();
  motionSocket = socket;
  return socket;
}

async function streamMotion(input) {
  exactKeys(input, ['target', 'value'], 'Motion stream request');
  const { target, value } = input;
  if (target !== 'touchdesigner') throw new TypeError('motion stream target must be "touchdesigner"');
  const packet = encodeOsc(OSC_MOTION_ADDRESS, value);
  const socket = getMotionSocket();
  return new Promise((resolve, reject) => {
    socket.send(packet, OSC_PORTS[target], LOOPBACK, (err) => (err ? reject(err) : resolve({ status: 'streamed-unconfirmed', target, value })));
  });
}

/** 여러 신호를 한 번에: {target:'touchdesigner', values:{채널: 값}} — 채널마다 자기 주소로 한 통씩(보내고 끝, 받았는지는 모름). */
async function streamSignals(input) {
  exactKeys(input, ['target', 'values'], 'Signal stream request');
  const { target, values } = input;
  if (target !== 'touchdesigner') throw new TypeError('signal stream target must be "touchdesigner"');
  if (!isPlainObject(values)) throw new TypeError('values must be an object');
  const names = Object.keys(values);
  if (names.length === 0 || names.length > Object.keys(SIGNAL_CHANNELS).length) throw new RangeError(`values must name 1..${Object.keys(SIGNAL_CHANNELS).length} channels`);
  const packets = names.map((name) => {
    if (!Object.hasOwn(SIGNAL_CHANNELS, name)) throw new TypeError(`unknown signal channel "${String(name).slice(0, 32)}"`);
    return encodeOsc(SIGNAL_CHANNELS[name][0], values[name]);
  });
  const socket = getMotionSocket();
  await Promise.all(packets.map((packet) => new Promise((resolve, reject) => {
    socket.send(packet, OSC_PORTS[target], LOOPBACK, (err) => (err ? reject(err) : resolve()));
  })));
  return { status: 'streamed-unconfirmed', target, count: packets.length };
}

function closeMotionStream() {
  if (!motionSocket) return;
  try { motionSocket.close(); } catch { /* already closed */ }
  motionSocket = null;
}

async function blenderRequest(input) {
  const action = isPlainObject(input) ? input.action : undefined;
  if (action !== 'inspect' && action !== 'set') throw new TypeError('action must be "inspect" or "set"');
  exactKeys(input, action === 'set' ? ['action', 'value'] : ['action'], 'Blender request');
  const requestId = crypto.randomUUID();
  const message = action === 'set' ? { requestId, action, value: unitValue(input.value, 'value') } : { requestId, action };
  const packet = Buffer.from(JSON.stringify(message), 'utf8');
  return udpExchange(BLENDER.timeoutMs, 'Blender bridge did not reply within 1500 ms', (socket, finish) => {
    socket.on('message', (buf, from) => {
      // Ignore anything that is not our bridge answering this exact request.
      if (from.address !== LOOPBACK || from.port !== BLENDER.port || buf.length > BLENDER.maxBytes) return;
      let reply;
      try { reply = JSON.parse(buf.toString('utf8')); } catch { return; }
      if (!isPlainObject(reply) || reply.requestId !== requestId) return;
      try {
        if (reply.ok !== true) {
          const reason = typeof reply.error === 'string' ? reply.error.slice(0, 200) : 'unknown error';
          throw new Error(`Blender bridge refused: ${reason}`);
        }
        exactKeys(reply, ['requestId', 'ok', 'object', 'value'], 'Blender reply');
        if (reply.object !== BLENDER.object) throw new Error('Blender reply names an unexpected object');
        unitValue(reply.value, 'Blender reply value');
        if (action === 'set' && reply.value !== message.value) throw new Error('Blender reported a different value than requested');
        finish(null, { status: 'confirmed', object: reply.object, value: reply.value });
      } catch (err) {
        finish(err);
      }
    });
    socket.bind(0, LOOPBACK, () => {
      try { socket.send(packet, BLENDER.port, LOOPBACK, (err) => { if (err) finish(err); }); } catch (err) { finish(err); }
    });
  });
}

// ---- TD / Max -> us: long-lived listening sockets, opened/closed by explicit start/stop (never implicit) ----
function decodeOscFloat(buf, expectedAddress) {
  // Minimal, address-pinned OSC decode: exactly one float arg at the expected address, nothing else accepted.
  const readPadded = (offset) => {
    let end = buf.indexOf(0, offset);
    if (end < 0) return null;
    const str = buf.toString('ascii', offset, end);
    const next = offset + Math.ceil((end - offset + 1) / 4) * 4;
    return next <= buf.length ? { str, next } : null;
  };
  const a = readPadded(0);
  if (!a || a.str !== expectedAddress) return null;
  const t = readPadded(a.next);
  if (!t || t.str !== ',f') return null;
  if (t.next + 4 !== buf.length) return null;
  const value = shortestFloat32(buf.readFloatBE(t.next));
  return isFiniteNumber(value) && value >= 0 && value <= 1 ? value : null;
}
/**
 * OSC-F32-NOISE (real-app 2026-11-07: TD's 0.73 arrived as 0.7300000190734863 and was stored and shown like that).
 * An OSC ",f" value is a 32-bit float; give back the shortest decimal that is the SAME 32-bit float (0.73), so
 * nothing is lost or invented — only the float64 widening noise is dropped.
 */
function shortestFloat32(v) {
  if (!Number.isFinite(v)) return v;
  for (let p = 1; p <= 9; p++) { const n = Number(v.toPrecision(p)); if (Math.fround(n) === v) return n; }
  return v;
}

/**
 * One OSC "value comes back to us" listener on our own loopback port. onValue(number) fires for every
 * valid, in-range packet; anything else (wrong address/sender/size/NaN/out-of-range) is silently
 * dropped, matching the Blender/Max adapters' "ignore anything not exactly ours" rule.
 */
function makeOscLink(port, label) {
  let socket = null;
  const start = (onValue) => {
    if (socket) return Promise.resolve({ status: 'already-listening', port });
    const s = dgram.createSocket('udp4');
    s.on('message', (buf, from) => {
      if (from.address !== LOOPBACK || buf.length > TD_LINK_MAX_BYTES) return;
      const value = decodeOscFloat(buf, TD_LINK_ADDRESS);
      if (value !== null) onValue(value);
    });
    // A runtime error after a successful bind (rare) just ends the stream quietly; the renderer finds out
    // the next time it tries to use the link, same passive handling as the outgoing motion socket.
    s.on('error', () => { try { s.close(); } catch { /* already closed */ } if (socket === s) socket = null; });
    // Wait for the actual OS-level bind before reporting 'listening': a packet sent before bind completes
    // is silently lost (nothing is listening on the port yet), not queued.
    return new Promise((resolve, reject) => {
      s.once('error', (err) => reject(new Error(`${label} 받기(포트 ${port})를 열 수 없습니다: ${err.message}`)));
      s.bind(port, LOOPBACK, () => { socket = s; resolve({ status: 'listening', port }); });
    });
  };
  const stop = () => {
    if (!socket) return { status: 'not-listening' };
    try { socket.close(); } catch { /* already closed */ }
    socket = null;
    return { status: 'stopped' };
  };
  return { start, stop };
}

const tdLink = makeOscLink(TD_LINK_PORT, 'TouchDesigner');
// Max -> us (2026-11-04): same shape; Max sends from a separate 'from_max' number box so what we send
// it (shown in its receive box) is never sent back.
const MAX_LINK_PORT = 7413;
const maxLink = makeOscLink(MAX_LINK_PORT, 'Max');
const startTdLink = tdLink.start, stopTdLink = tdLink.stop;
const startMaxLink = maxLink.start, stopMaxLink = maxLink.stop;

// ---- Blender -> us: same long-lived-socket shape as the TD link, JSON instead of OSC ----
let blenderLinkSocket = null;

function decodeJsonUnitValue(buf) {
  // Minimal, shape-pinned JSON decode: exactly one field, "value", a finite number in [0, 1].
  let msg;
  try { msg = JSON.parse(buf.toString('utf8')); } catch { return null; }
  if (!isPlainObject(msg) || Object.keys(msg).length !== 1 || !Object.hasOwn(msg, 'value')) return null;
  const { value } = msg;
  return isFiniteNumber(value) && value >= 0 && value <= 1 ? value : null;
}

/** Same contract as startTdLink, for the Blender bridge's own push port. */
function startBlenderLink(onValue) {
  if (blenderLinkSocket) return Promise.resolve({ status: 'already-listening', port: BLENDER_LINK_PORT });
  const socket = dgram.createSocket('udp4');
  socket.on('message', (buf, from) => {
    if (from.address !== LOOPBACK || buf.length > BLENDER_LINK_MAX_BYTES) return;
    const value = decodeJsonUnitValue(buf);
    if (value !== null) onValue(value);
  });
  socket.on('error', () => { try { socket.close(); } catch { /* already closed */ } if (blenderLinkSocket === socket) blenderLinkSocket = null; });
  return new Promise((resolve, reject) => {
    socket.once('error', (err) => reject(new Error(`Blender 받기(포트 ${BLENDER_LINK_PORT})를 열 수 없습니다: ${err.message}`)));
    socket.bind(BLENDER_LINK_PORT, LOOPBACK, () => { blenderLinkSocket = socket; resolve({ status: 'listening', port: BLENDER_LINK_PORT }); });
  });
}

function stopBlenderLink() {
  if (!blenderLinkSocket) return { status: 'not-listening' };
  try { blenderLinkSocket.close(); } catch { /* already closed */ }
  blenderLinkSocket = null;
  return { status: 'stopped' };
}

// ---- TD -> us: the real picture TouchDesigner renders (VISUAL-01, 2026-11-04) ----
// TD connects as a TCP client to our loopback server and sends frames: 'CWF1' + uint32 BE length + JPEG.
// TCP (not UDP) because a JPEG frame can exceed one datagram and a half frame is useless.
// Only the newest complete frame matters: the caller is handed every valid frame, and decides how often
// to forward (main.cjs keeps only the latest). Anything malformed closes that connection.
const net = require('node:net');
const PICTURE = Object.freeze({
  port: 7421, magic: Buffer.from('CWF1', 'ascii'), maxFrameBytes: 4 * 1024 * 1024,
  // Same connection, second message type: a JSON snapshot of TD's real generating structure
  // (the operators upstream of out_picture), sent only when it changes. Read-only on our side.
  structureMagic: Buffer.from('CWS1', 'ascii'), maxStructureBytes: 2 * 1024 * 1024,
  // Third type: a small JPEG of one TOP in that structure (uint16 BE path length + path + JPEG), so each
  // step of the real chain can be seen. Read-only like the rest.
  thumbMagic: Buffer.from('CWT1', 'ascii'), maxThumbBytes: 512 * 1024,
  // Fourth type (Blender, 2026-11-04): an uncompressed frame, uint16 BE width + uint16 BE height + RGBA rows
  // bottom-up (GPU order). Blender's Python has no JPEG encoder and we never write temp files per frame.
  rawMagic: Buffer.from('CWR1', 'ascii'), rawMin: 16, rawMax: 1280,
  // Our side -> the program (same connection): a small JSON command. Only 'view' exists so far.
  commandMagic: Buffer.from('CWC1', 'ascii'), commandMax: 262144,
  // COMBINE-01: our side -> TD, Blender's picture for TD's own from_blender Script TOP (same layout as CWR1).
  blenderToTdMagic: Buffer.from('CWB1', 'ascii'),
  // FOUR-01: our side -> TD, the app's own real 3D/particle picture for TD's from_app Script TOP (same layout).
  appToTdMagic: Buffer.from('CWA1', 'ascii'),
  // COMBINE-01: TD -> our side, current values of the CHOP channels the app asked to watch.
  valuesMagic: Buffer.from('CWV1', 'ascii'), // the program refuses bigger ones too
  // EXT-ACK-01 (2026-11-05): the program -> our side, the answer to one command that asked for it:
  // {"v":1,"ack":id,"status":"applied"|"rejected","detail":text}. Without it a command is never counted as done.
  ackMagic: Buffer.from('CWK1', 'ascii'), ackWaitMs: 3000, ackMaxBytes: 256 * 1024, // 답에 읽은 내용(Live 클립 노트 ≤2048개)이 실릴 수 있음
});
const isJpeg = (b) => b.length >= 5 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
const TD_PATH = /^\/[\w./-]*$/;
const STRUCTURE_LIMITS = Object.freeze({ ops: 400, inputs: 32, refs: 32, pars: 80, path: 256, name: 128, type: 64, parName: 64, label: 128, value: 256, expr: 512 });
// TD families, plus 'MOD' for Blender modifiers (the Blender snapshot uses OBJ / MOD / COMP for the scene).
// + Ableton (SONG / TRACK / DEVICE) and Max (BOX) snapshots in the same shape (2026-11-07, 사용자 "TD·Blender 연결하듯이").
// + 'ANIM' (TEAR-SEPARATE-01, 2026-11-12): a Blender object's keyframed motion as its own read-only step; only its pars may carry `keys`.
const TD_FAMILIES = new Set(['TOP', 'CHOP', 'SOP', 'DAT', 'COMP', 'MAT', 'POP', 'OBJ', 'MOD', 'SONG', 'TRACK', 'DEVICE', 'CLIP', 'BOX', 'ANIM', 'LIGHT']);
const MOTION_KEYS_MAX = 32;
const PAR_MODES = new Set(['constant', 'expression', 'export', 'bind']);

/** Strict check of a TD structure snapshot: exact keys, bounded strings/arrays, finite numbers. Throws on anything else. */
function validateTdStructure(input) {
  const str = (v, max, name, pattern) => {
    if (typeof v !== 'string' || v.length < 1 || v.length > max || (pattern && !pattern.test(v))) throw new TypeError(`${name} is not a valid string`);
    return v;
  };
  const list = (v, max, name) => { if (!Array.isArray(v) || v.length > max) throw new RangeError(`${name} must be an array of at most ${max}`); return v; };
  const path = (v, name) => str(v, STRUCTURE_LIMITS.path, name, TD_PATH);
  exactKeys(input, ['v', 'root', 'ops'], 'TD structure');
  if (input.v !== 1) throw new TypeError('TD structure version must be 1');
  const root = path(input.root, 'root');
  const ops = list(input.ops, STRUCTURE_LIMITS.ops, 'ops').map((o, i) => {
    const opKeys = ['path', 'name', 'type', 'family', 'x', 'y', 'inputs', 'refs', 'pars'];
    exactKeys(o, Object.hasOwn(o ?? {}, 'chans') ? [...opKeys, 'chans'] : opKeys, `op ${i}`);
    if (!TD_FAMILIES.has(o.family)) throw new TypeError(`op ${i} has an unknown family`);
    if (!isFiniteNumber(o.x) || !isFiniteNumber(o.y)) throw new TypeError(`op ${i} position must be finite`);
    return {
      path: path(o.path, `op ${i} path`), name: str(o.name, STRUCTURE_LIMITS.name, `op ${i} name`),
      type: str(o.type, STRUCTURE_LIMITS.type, `op ${i} type`, /^\w+$/), family: o.family, x: o.x, y: o.y,
      inputs: list(o.inputs, STRUCTURE_LIMITS.inputs, `op ${i} inputs`).map((p) => path(p, `op ${i} input`)),
      refs: list(o.refs, STRUCTURE_LIMITS.refs, `op ${i} refs`).map((p) => path(p, `op ${i} ref`)),
      pars: list(o.pars, STRUCTURE_LIMITS.pars, `op ${i} pars`).map((p, j) => {
        const keys = ['name', 'label', 'value', 'mode', ...(Object.hasOwn(p ?? {}, 'expr') ? ['expr'] : []), ...(Object.hasOwn(p ?? {}, 'range') ? ['range'] : []), ...(Object.hasOwn(p ?? {}, 'keys') ? ['keys'] : [])];
        exactKeys(p, keys, `op ${i} par ${j}`);
        const v = p.value;
        if (!(typeof v === 'boolean' || isFiniteNumber(v) || (typeof v === 'string' && v.length <= STRUCTURE_LIMITS.value))) throw new TypeError(`op ${i} par ${j} value is not allowed`);
        if (!PAR_MODES.has(p.mode)) throw new TypeError(`op ${i} par ${j} mode is unknown`);
        const out = { name: str(p.name, STRUCTURE_LIMITS.parName, `op ${i} par ${j} name`, /^\w+$/), label: str(p.label, STRUCTURE_LIMITS.label, `op ${i} par ${j} label`), value: v, mode: p.mode };
        // MAP-02: 그 프로그램이 선언한 조절 범위 [최소, 최대] — 유한한 두 수, 최소 < 최대
        if (keys.includes('range')) {
          const g = p.range;
          if (!Array.isArray(g) || g.length !== 2 || !isFiniteNumber(g[0]) || !isFiniteNumber(g[1]) || !(g[0] < g[1])) throw new TypeError(`op ${i} par ${j} range is not allowed`);
          out.range = [g[0], g[1]];
        }
        // TEAR-SEPARATE-01: sampled keyframe curve [[frame, value], …] — ANIM steps only, 2..MOTION_KEYS_MAX finite pairs, frames strictly ascending
        if (keys.includes('keys')) {
          const k = p.keys;
          if (o.family !== 'ANIM' || !Array.isArray(k) || k.length < 2 || k.length > MOTION_KEYS_MAX
            || !k.every((q, n) => Array.isArray(q) && q.length === 2 && isFiniteNumber(q[0]) && isFiniteNumber(q[1]) && (n === 0 || q[0] > k[n - 1][0]))) throw new TypeError(`op ${i} par ${j} keys are not allowed`);
          out.keys = k.map((q) => [q[0], q[1]]);
        }
        if (keys.includes('expr')) out.expr = typeof p.expr === 'string' && p.expr.length <= STRUCTURE_LIMITS.expr ? p.expr : (() => { throw new TypeError(`op ${i} par ${j} expr is not allowed`); })();
        return out;
      }),
    };
  });
  // COMBINE-01: CHOP channel names (optional, CHOP only, at most 32 names of 1-64 printable characters)
  input.ops.forEach((o, i) => {
    if (!Object.hasOwn(o, 'chans')) return;
    if (o.family !== 'CHOP') throw new TypeError(`op ${i} has channels but is not a CHOP`);
    ops[i].chans = list(o.chans, 32, `op ${i} chans`).map((c) => str(c, 64, `op ${i} channel`, /^[^\u0000-\u001f]+$/));
  });
  if (new Set(ops.map((o) => o.path)).size !== ops.length) throw new TypeError('TD structure repeats an op path');
  return { v: 1, root, ops };
}

class FrameParser {
  /** onRaw is only set for a source that may send raw frames (Blender); otherwise CWR1 is malformed. */
  constructor(onFrame, onStructure = () => {}, onThumb = () => {}, onRaw = null, onValues = null, onAck = null) {
    this.onFrame = onFrame; this.onStructure = onStructure; this.onThumb = onThumb; this.onRaw = onRaw; this.onValues = onValues; this.onAck = onAck;
    this.buf = Buffer.alloc(0);
    this.waiting = []; this.waitingBytes = 0; this.need = 0; // chunks held until a whole message is in
  }
  /** Feed bytes; returns false when the stream is malformed (caller must drop the connection). */
  push(chunk) {
    // Large messages arrive in many TCP chunks: hold them and join once (not on every chunk, which is quadratic).
    if (this.need && this.buf.length + this.waitingBytes + chunk.length < this.need) {
      this.waiting.push(chunk); this.waitingBytes += chunk.length; return true;
    }
    this.buf = Buffer.concat([this.buf, ...this.waiting, chunk]);
    this.waiting = []; this.waitingBytes = 0; this.need = 0;
    for (;;) {
      if (this.buf.length < 8) return true;
      const magic = this.buf.subarray(0, 4);
      const isFrame = magic.equals(PICTURE.magic), isStructure = magic.equals(PICTURE.structureMagic), isThumb = magic.equals(PICTURE.thumbMagic);
      const isRaw = this.onRaw !== null && magic.equals(PICTURE.rawMagic);
      const isValues = this.onValues !== null && magic.equals(PICTURE.valuesMagic);
      const isAck = this.onAck !== null && magic.equals(PICTURE.ackMagic);
      if (magic.equals(HELLO)) { // PORT-TOKEN 인사: 여기까지 왔으면 이미 확인됐거나(비밀 값 있음) 확인하지 않는 실행 — 걷어 냄
        const hl = this.buf.readUInt32BE(4);
        if (hl > 256) return false;
        if (this.buf.length < 8 + hl) return true;
        this.buf = this.buf.subarray(8 + hl); continue;
      }
      if (!isFrame && !isStructure && !isThumb && !isRaw && !isValues && !isAck) { this.lastError = `unknown message ${JSON.stringify(magic.toString('latin1'))}`; return false; }
      const len = this.buf.readUInt32BE(4);
      const max = isFrame ? PICTURE.maxFrameBytes : isThumb ? PICTURE.maxThumbBytes : isRaw ? 4 + PICTURE.rawMax * PICTURE.rawMax * 4 : isValues ? 4096 : isAck ? PICTURE.ackMaxBytes : PICTURE.maxStructureBytes;
      if (len < 4 || len > max) { this.lastError = `size ${len}`; return false; }
      if (isRaw) {
        // Check the declared size as soon as the header is in, before buffering megabytes.
        const w = this.buf.length >= 12 ? this.buf.readUInt16BE(8) : null, h = this.buf.length >= 12 ? this.buf.readUInt16BE(10) : null;
        if (w !== null && (w < PICTURE.rawMin || h < PICTURE.rawMin || w > PICTURE.rawMax || h > PICTURE.rawMax || len !== 4 + w * h * 4)) return false;
      }
      if (this.buf.length < 8 + len) { this.need = 8 + len; return true; }
      const body = this.buf.subarray(8, 8 + len);
      if (isAck) {
        let a;
        try { a = JSON.parse(body.toString('utf8')); } catch { return false; }
        // 'data'(선택): 읽기 명령의 답(예: PD-08A Live 클립 노트) — 모양은 그 명령을 부른 쪽이 다시 검사한다
        const keys = Object.keys(a).sort().join();
        if (!isPlainObject(a) || (keys !== 'ack,detail,status,v' && keys !== 'ack,data,detail,status,v') || (a.data !== undefined && !isPlainObject(a.data)) || a.v !== 1 || typeof a.ack !== 'string' || !/^[\w-]{1,64}$/.test(a.ack)
          || (a.status !== 'applied' && a.status !== 'rejected') || typeof a.detail !== 'string' || a.detail.length > 400) { this.lastError = 'ack shape'; return false; }
        this.onAck({ ack: a.ack, status: a.status, detail: a.detail, ...(a.data !== undefined ? { data: a.data } : {}) });
      } else if (isValues) {
        let v;
        try { v = JSON.parse(body.toString('utf8')); } catch { return false; }
        // 'watch'(선택, PD-08A A3): 앱이 고른 값들(≤8) — 순서는 앱이 보낸 목록 순서
        const wk = Object.keys(v || {}).sort().join();
        if (!v || typeof v !== 'object' || v.v !== 1 || (wk !== 'v,values' && wk !== 'v,values,watch,watchRev') || !Array.isArray(v.values) || v.values.length > 8
          || !v.values.every((x) => x === null || isFiniteNumber(x)) || (v.watch !== undefined && (!Array.isArray(v.watch) || v.watch.length > 8 || !v.watch.every((x) => x === null || isFiniteNumber(x)) || !Number.isInteger(v.watchRev)))) { this.lastError = `values shape ${body.toString('utf8').slice(0, 80)}`; return false; }
        this.onValues(v.values, v.watch === undefined ? undefined : { rev: v.watchRev, values: v.watch });
      } else if (isRaw) {
        this.onRaw({ width: body.readUInt16BE(0), height: body.readUInt16BE(2), rgba: Buffer.from(body.subarray(4)) });
      } else if (isFrame) {
        // JPEG start (FF D8 FF) and end (FF D9) markers: cheap sanity check, the renderer does the real decode.
        if (!isJpeg(body)) return false;
        this.onFrame(Buffer.from(body)); // copy: the backing buffer is reused below
      } else if (isThumb) {
        const pathLen = body.readUInt16BE(0);
        if (pathLen < 1 || pathLen > 256 || 2 + pathLen >= len) return false;
        const path = body.toString('utf8', 2, 2 + pathLen), jpeg = body.subarray(2 + pathLen);
        if (!TD_PATH.test(path) || !isJpeg(jpeg)) return false;
        this.onThumb({ path, jpeg: Buffer.from(jpeg) });
      } else {
        let structure;
        try { structure = validateTdStructure(JSON.parse(body.toString('utf8'))); } catch (e) { this.lastError = `structure: ${String(e?.message ?? e).slice(0, 120)}`; return false; }
        this.onStructure(structure);
      }
      this.buf = this.buf.subarray(8 + len);
    }
  }
}

/**
 * One "external program picture" server: listens on a loopback port for one connection at a time (the newest
 * wins, e.g. the program restarted). handlers: onFrame(jpeg), onState('connected'|'waiting'), onStructure,
 * onThumb, onRaw ({width,height,rgba}) — onRaw only for sources allowed to send raw frames.
 */
/**
 * PORT-TOKEN-Q (사용자 승인 2026-11-07): 켤 때마다 만든 비밀 값. 정해져 있으면 TD·Blender는 연결하자마자 'CWH1'+길이+{"v":1,"token"} 인사를
 * 먼저 보내야 하고, 값이 맞을 때만 그 연결이 지금 연결을 대신한다. 인사가 없거나(옛 스크립트) 틀리거나 3초 안에 안 오면 그 새 연결만 닫는다
 * — **이미 붙어 있는 연결은 끊지 않는다**(가로채기 막기). 값이 없으면(시험·옛 실행) 예전처럼 받는다.
 */
let linkToken = null;
const HELLO = Buffer.from('CWH1', 'ascii'), HELLO_WAIT_MS = 3000;
function setLinkToken(token) {
  if (token !== null && (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token))) throw new TypeError('link token must be 64 hex chars or null');
  linkToken = token;
}
/** 인사 확인: 'ok' | 'wait'(더 받아야 함) | 'old-script'(인사 없이 다른 메시지) | 'bad-token' | 'malformed' */
function checkHello(buf) {
  if (buf.length < 4) return { result: 'wait' };
  if (!buf.subarray(0, 4).equals(HELLO)) return { result: 'old-script' };
  if (buf.length < 8) return { result: 'wait' };
  const len = buf.readUInt32BE(4);
  if (len < 2 || len > 256) return { result: 'malformed' };
  if (buf.length < 8 + len) return { result: 'wait' };
  let hello;
  try { hello = JSON.parse(buf.subarray(8, 8 + len).toString('utf8')); } catch { return { result: 'malformed' }; }
  if (!isPlainObject(hello) || hello.v !== 1 || typeof hello.token !== 'string') return { result: 'malformed' };
  const a = Buffer.from(hello.token, 'utf8'), b = Buffer.from(linkToken, 'utf8');
  const same = a.length === b.length && crypto.timingSafeEqual(a, b);
  return same ? { result: 'ok', rest: buf.subarray(8 + len), role: typeof hello.role === 'string' ? hello.role : null } : { result: 'bad-token' };
}

/** role(선택, 2026-11-07 실앱): 인사에 이 역할('live'|'max')을 밝힌 연결만 받음 — Live가 지운 장치를 되돌리기용으로 살려 둔 옛 장치가 Max 포트로 붙어 Max 패치와 번갈아 서로 끊던 것(ping-pong)을 막음 */
function makePictureServer(port, label, role = null) {
  let server = null, client = null, ackSeq = 0, rejected = { count: 0, last: null }, lastData = 0;
  // PK-02: frames counted per connection (session) so a build can see "a NEW frame arrived after it" (before/after),
  // and so "connected but no frames" is not shown as plain "connected".
  let session = 0, frames = 0, lastFrameAt = 0, connectedAt = 0;
  const countFrame = () => { frames += 1; lastFrameAt = Date.now(); };
  /** 'disconnected' | 'connected-but-no-frames' | 'stale' (frames stopped > staleMs) | 'ready' */
  const health = (staleMs = 2000) => {
    const now = Date.now(), connected = !!(client && !client.destroyed);
    const state = !connected ? 'disconnected' : frames === 0 ? 'connected-but-no-frames' : now - lastFrameAt > staleMs ? 'stale' : 'ready';
    return { state, session, frames, lastFrameAgeMs: lastFrameAt ? now - lastFrameAt : null, connectedMs: connected ? now - connectedAt : null };
  };
  /** Commands waiting for the program's answer: ack id -> settle(result). Settled once (answer, timeout or lost connection). */
  const waiting = new Map();
  const settleAll = (detail) => { for (const [id, settle] of [...waiting]) { waiting.delete(id); settle({ status: 'unknown', detail }); } };
  /** Send one command to the connected program ('CWC1' + uint32 length + JSON). Returns false when nobody is connected. */
  const command = (obj) => {
    if (!client || client.destroyed) return false;
    const body = Buffer.from(JSON.stringify(obj), 'utf8');
    if (body.length > PICTURE.commandMax) throw new RangeError('command is too large');
    const head = Buffer.alloc(8); PICTURE.commandMagic.copy(head, 0); head.writeUInt32BE(body.length, 4);
    client.write(Buffer.concat([head, body]));
    return true;
  };
  /**
   * EXT-ACK-01: send one command and wait for the program to say it really applied it. Resolves
   * {status:'applied'|'rejected'|'unknown'|'not-connected', detail}. 'unknown' = no answer in time or the
   * connection closed first (it may or may not have happened; never counted as done).
   */
  const request = (obj, waitMs = PICTURE.ackWaitMs) => {
    if (!client || client.destroyed) return Promise.resolve({ status: 'not-connected', detail: '' });
    const id = `a${(++ackSeq).toString(36)}${Date.now().toString(36)}`;
    command({ ...obj, ack: id }); // throws right here for a too-large command (the answer can only arrive later)
    return new Promise((resolve) => {
      const timer = setTimeout(() => { if (waiting.delete(id)) resolve({ status: 'unknown', detail: `${label}가 ${waitMs / 1000}초 안에 답하지 않았어요(설치 스크립트가 옛것이거나 처리 중 멈춤)` }); }, waitMs);
      timer.unref?.();
      waiting.set(id, (r) => { clearTimeout(timer); resolve(r); });
    });
  };
  const onAck = ({ ack, status, detail, data }) => { const settle = waiting.get(ack); if (settle) { waiting.delete(ack); settle(data !== undefined ? { status, detail, data } : { status, detail }); } };
  /**
   * Send one large binary message (magic + uint32 length + body) only when the program keeps up: if earlier data
   * is still waiting in the socket, this one is dropped (latest-only, no growing delay). Returns sent/busy/not-connected.
   */
  const sendLatest = (magic, body) => {
    if (!client || client.destroyed) return 'not-connected';
    if (client.writableLength > 0) return 'busy';
    const head = Buffer.alloc(8); magic.copy(head, 0); head.writeUInt32BE(body.length, 4);
    client.write(Buffer.concat([head, body]));
    return 'sent';
  };
  // RELOAD-REPLAY (real-app 2026-11-07): when the window reloads it calls start again while we still listen. The
  // program stays connected and sends its structure only when it changes (Blender), so the new page never got it.
  // Now a second start swaps in the new page's callbacks and replays the newest structure and connection state.
  let h = null, lastStructure = null;
  const start = ({ onFrame = () => {}, onState = () => {}, onStructure = () => {}, onThumb = () => {}, onRaw = null, onValues = null, onReject = null } = {}) => {
    const kinds = { raw: onRaw !== null, values: onValues !== null };
    if (server) {
      if (h && h.kinds.raw === kinds.raw && h.kinds.values === kinds.values) {
        h = { onFrame, onState, onStructure, onThumb, onRaw, onValues, onReject, kinds };
        onState(client && !client.destroyed ? 'connected' : 'waiting');
        if (lastStructure !== null) onStructure(lastStructure);
      }
      return Promise.resolve({ status: 'already-listening', port });
    }
    h = { onFrame, onState, onStructure, onThumb, onRaw, onValues, onReject, kinds };
    const srv = net.createServer((socket) => {
      if (socket.remoteAddress !== LOOPBACK && socket.remoteAddress !== `::ffff:${LOOPBACK}`) { socket.destroy(); return; }
      socket.setNoDelay(true);
      socket.on('error', () => socket.destroy());
      const adopt = (first) => {
        // FOUR-01 real-app 2026-11-08(Max·Live 다리만, role 있는 것): Max가 패치를 다시 열면 옛 Node for Max 프로세스가 남아 2초마다 다시 붙고
        // (아무것도 보내지 않음) "새 연결이 이김" 규칙으로 살아 있는 다리를 밀어냈다 → 앱에 Max 구조가 안 옴. 지금 연결이 2.5초 안에 무엇이든
        // 보냈으면(구조·값) 새로 온 것은 받지 않는다. 지금 것이 조용하면 예전처럼 새 것이 이김(다시 켠 프로그램).
        if (role && client && !client.destroyed && Date.now() - lastData < 2500) { rejected = { count: rejected.count + 1, last: 'busy' }; socket.destroy(); return; }
        if (client) client.destroy();
        settleAll(`${label} 연결이 바뀌어 답을 받지 못했어요`);
        client = socket;
        session += 1; frames = 0; lastFrameAt = 0; connectedAt = Date.now();
        lastStructure = null; // a (re)connecting program sends its structure again
        h.onState('connected');
        const parser = new FrameParser((x) => { countFrame(); h.onFrame(x); }, (x) => { lastStructure = x; h.onStructure(x); }, (x) => h.onThumb(x),
          kinds.raw ? (x) => { countFrame(); h.onRaw({ ...x, seq: frames, session }); /* PK-06 (a): CWR1 순서 = 다리 장 번호 */ } : null, kinds.values ? (x, w) => h.onValues(x, w) : null, onAck);
        // 실앱 2026-11-07(Max가 2초마다 다시 붙음): 모양이 틀린 메시지로 끊을 때 무엇이 틀렸는지 알림(조용히 끊지 않음)
        lastData = 0;
        socket.on('data', (chunk) => { if (client === socket) lastData = Date.now(); if (!parser.push(chunk)) { h.onReject?.(`malformed:${parser.lastError ?? 'unknown'}`); socket.destroy(); } });
        socket.on('close', () => { if (client === socket) { client = null; settleAll(`${label} 연결이 끊겨 답을 받지 못했어요`); h.onState('waiting'); } });
        if (first && first.length) { lastData = Date.now(); if (!parser.push(first)) socket.destroy(); }
      };
      // 비밀 값이 없는 실행(시험·파일을 못 쓴 경우): 예전처럼 바로 받는다. 새 스크립트가 보내는 인사(CWH1)는 FrameParser가 걷어 냄
      // (Windows 러너에서 찾음: 앞 실행이 남긴 link-token을 읽은 스크립트의 인사를 "모르는 메시지"로 끊었음)
      if (linkToken === null) { adopt(null); return; }
      // PORT-TOKEN: 인사를 기다리는 동안 이 새 연결은 지금 연결에 손대지 않는다
      let buf = Buffer.alloc(0), done = false;
      const refuse = (why) => { if (done) return; done = true; rejected = { count: rejected.count + 1, last: why }; h.onReject?.(why); socket.destroy(); };
      const timer = setTimeout(() => refuse('no-hello'), HELLO_WAIT_MS); timer.unref?.();
      const onData = (chunk) => {
        if (done) return;
        buf = Buffer.concat([buf, chunk]);
        const r = checkHello(buf);
        if (r.result === 'wait') { if (buf.length > 512) refuse('malformed'); return; }
        clearTimeout(timer); socket.removeListener('data', onData);
        if (r.result !== 'ok') { refuse(r.result); return; }
        if (role && r.role !== role) { refuse(`wrong-program:${r.role ?? 'none'}`); return; }
        done = true; adopt(r.rest);
      };
      socket.on('data', onData);
      socket.on('close', () => clearTimeout(timer));
    });
    srv.maxConnections = 4; // the active one, a reconnecting program, and (PORT-TOKEN) up to two waiting to say hello (closed after 3 s)
    return new Promise((resolve, reject) => {
      srv.once('error', (err) => reject(new Error(`${label} 화면 받기(포트 ${port})를 열 수 없습니다: ${err.message}`)));
      srv.listen(port, LOOPBACK, () => { server = srv; resolve({ status: 'listening', port }); });
    });
  };
  const stop = () => {
    if (!server) return { status: 'not-listening' };
    if (client) { client.destroy(); client = null; }
    settleAll(`${label} 화면 받기를 멈춰 답을 받지 못했어요`);
    server.close();
    server = null;
    lastStructure = null;
    return { status: 'stopped' };
  };
  /** PK-02: resolves true as soon as the frame count of THIS session passes `after` (a new frame), false after waitMs. */
  const waitForFrame = (after, sameSession, waitMs) => new Promise((resolve) => {
    const t0 = Date.now();
    const look = () => {
      if (frames > after && session === sameSession) return resolve(true);
      if (session !== sameSession && frames > 0) return resolve(true); // reconnected (new session) and already sending
      if (Date.now() - t0 >= waitMs) return resolve(false);
      const t = setTimeout(look, 100); t.unref?.();
    };
    look();
  });
  const notify = (state) => { try { h?.onState(state); } catch { /* page gone */ } };
  return { start, stop, command, request, sendLatest, rejected: () => ({ ...rejected }), health, waitForFrame, notify };
}

const tdPicture = makePictureServer(PICTURE.port, 'TouchDesigner');
/**
 * Ask TD to show one stage of its chain in the result screen (VISUAL-01, 2026-11-04). Only changes our own
 * /cw_probe/view_src Select TOP; TD itself accepts only a TOP path from its own latest snapshot. null = back
 * to out_picture.
 */
/**
 * PK-07 (요청 승인, 총괄 2026-11-09): "what made this point of the TD picture?" Read-only in TD (TOP.sample + our own Render Pick
 * DAT inside /cw_probe). u, v = place in the shown picture (0..1, v from the top), ageMs = how old the clicked picture was,
 * view = the stage the app asked TD to show (null = out_picture). The answer's data is checked again by app/src/loop/td-pick.ts.
 */
function tdPick(input) {
  exactKeys(input, ['frameId', 'u', 'v', 'ageMs', 'view'], 'TD pick');
  const { frameId, u, v, ageMs, view } = input;
  if (!Number.isInteger(frameId) || frameId < 0) throw new TypeError('frameId must be a whole number >= 0');
  for (const [name, x] of [['u', u], ['v', v]]) if (!isFiniteNumber(x) || x < 0 || x >= 1) throw new RangeError(`${name} must be in [0, 1)`);
  if (!isFiniteNumber(ageMs) || ageMs < 0 || ageMs > 600000) throw new RangeError('ageMs must be 0..600000');
  if (view !== null && (typeof view !== 'string' || view.length > STRUCTURE_LIMITS.path || !TD_PATH.test(view))) throw new TypeError('view must be a TD path or null');
  return tdPicture.request({ v: 1, pick: { frameId, u, v, ageMs: Math.round(ageMs), view } });
}
function tdView(input) {
  exactKeys(input, ['path'], 'TD view request');
  const { path } = input;
  if (path !== null && (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path))) throw new TypeError('path must be a TD path or null');
  return { status: tdPicture.command({ v: 1, view: path }) ? 'sent' : 'not-connected', path };
}
/**
 * Change one plain value of an operator in TD (TD-WRITE, approved 2026-11-04). We only check the shape here;
 * TD itself accepts it only for an operator from its latest snapshot, an existing constant-mode parameter and a
 * matching type (expressions are never overwritten). The renderer keeps the previous value for undo.
 */
function tdSet(input) {
  // confirm: true = a person's one-off edit, wait for the program's answer (EXT-ACK-01). Without it = the live
  // stream of a link (60/s fast path): just sent, never recorded as an edit.
  // expect (Q-01): the value the app last saw; the program refuses when it changed meanwhile. Only with confirm.
  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value'];
  exactKeys(input, keys, 'TD value edit');
  const { path, par, value } = input;
  if (Object.hasOwn(input, 'confirm') && input.confirm !== true) throw new TypeError('confirm must be true when given');
  if (Object.hasOwn(input, 'expect') && !(typeof input.expect === 'boolean' || isFiniteNumber(input.expect))) throw new TypeError('expect must be a finite number or true/false');
  const expect = Object.hasOwn(input, 'expect') ? { expect: input.expect } : {};
  if (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path)) throw new TypeError('path must be a TD path');
  if (typeof par !== 'string' || !/^\w{1,64}$/.test(par)) throw new TypeError('par must be a parameter name');
  if (!(typeof value === 'boolean' || isFiniteNumber(value))) throw new TypeError('value must be a finite number or true/false');
  if (input.confirm) return tdPicture.request({ v: 1, set: { path, par, value, ...expect } }).then((r) => ({ ...r, path, par, value }));
  return { status: tdPicture.command({ v: 1, set: { path, par, value } }) ? 'sent' : 'not-connected', path, par, value };
}
/**
 * Plug a torn-out fragment back into TD (VISUAL-01-Q A4, TD-WRITE approved 2026-11-04 with safeguards). TD rebuilds
 * the fragment only inside its own /cw_plugged/p_<id> COMP, reaches outside inputs through Select OPs (original
 * operators are never touched) and switches only our /cw_probe/out_picture to it, keeping the previous input for
 * undo. Here: same strict shape as a structure snapshot, plus plug rules (TOP/CHOP/SOP only, TOP result, unique
 * names, at most 120 steps).
 */
const PLUG_ID = /^[\w-]{1,64}$/;
// Q-18: 꽂는 조각·기록한 순간의 식은 TD에서 실행되는 Python 식이다. 라이브러리·작품 파일은 이 컴퓨터 저장소에서 읽은 것이라
// 바뀌었을 수 있다. 근본 검사는 TD 쪽 안전 목록(ast, touchdesigner_setup.py _safe_expr)이고, 여기는 한 겹 더:
// 실행·파일·프로세스·모듈에 닿는 모양은 TD로 **보내지도 않는다** — 꽂기는 그때 값으로 바꿔 보내고(사용자 선택 2026-11-06
// "값으로 넣고 알리기"), 다시 시작은 그 식을 기록에서 빼서(복사본은 원래 OP의 지금 식 그대로) 보낸다. 무엇을 바꿨는지 돌려준다.
const RISKY_EXPR = /(__|\bimport\b|\bexec\b|\beval\b|\bopen\s*\(|\bcompile\b|\bglobals\b|\blocals\b|\bgetattr\b|\bsetattr\b|\bos\s*\.|\bsys\s*\.|\bsubprocess\b|\bsocket\b|\.run\s*\(|\bmod\s*\(|\bmod\s*\.|\bui\s*\.|\bproject\s*\.|\bshutil\b|\bpathlib\b)/;
/** 위험한 모양의 식을 'value'(꽂기: 그때 값) 또는 'drop'(다시 시작: 기록에서 뺌)으로 바꾼 새 단계들과 바꾼 이름 */
function withoutRiskyExpressions(ops, how) {
  const changed = [];
  const out = ops.map((o) => ({ ...o, pars: o.pars.flatMap((p) => {
    if (p.mode !== 'expression' || typeof p.expr !== 'string' || !RISKY_EXPR.test(p.expr)) return [p];
    changed.push(`${o.name}.${p.name}`);
    if (how === 'drop') return [];
    const { expr: _expr, ...rest } = p; // eslint-disable-line no-unused-vars
    return [{ ...rest, mode: 'constant' }];
  }) }));
  return { ops: out, changed };
}
const PLUG_FAMILIES = new Set(['TOP', 'CHOP', 'SOP']);
/** BIND-EDIT-01: "<step path>|<input index>" → "result" | "none" | operator path (not our own output chain). */
function validPlugBind(bind) {
  if (bind === undefined) return undefined;
  if (!isPlainObject(bind) || Object.keys(bind).length > 240) throw new TypeError('bind must be a small object');
  const out = {};
  for (const [k, v] of Object.entries(bind)) {
    if (!/^\/[\w./-]{1,255}\|\d{1,2}$/.test(k)) throw new TypeError('bind key must be "<step path>|<input index>"');
    if (v !== 'result' && v !== 'none' && (typeof v !== 'string' || !/^\/[\w./-]{1,255}$/.test(v) || v === '/cw_probe/out_picture' || v.startsWith('/cw_probe/plug_') || v.startsWith('/cw_plugged'))) throw new TypeError('bind source must be "result", "none" or an operator path outside our output chain');
    out[k] = v;
  }
  return out;
}
function tdPlug(input) {
  const { bind: rawBind, ...rest } = isPlainObject(input) ? input : {};
  exactKeys(isPlainObject(input) ? rest : input, ['id', 'root', 'ops'], 'TD plug');
  const bind = validPlugBind(rawBind);
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  if (!Array.isArray(input.ops) || input.ops.length < 1 || input.ops.length > 120) throw new RangeError('a fragment has 1 to 120 steps');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  for (const o of s.ops) {
    if (!PLUG_FAMILIES.has(o.family) || !o.type.endsWith(o.family)) throw new TypeError(`${o.name}: only TOP, CHOP and SOP steps can be plugged`);
  }
  if (new Set(s.ops.map((o) => o.name)).size !== s.ops.length) throw new TypeError('step names must be unique in a fragment');
  const root = s.ops.find((o) => o.path === s.root);
  if (!root || root.family !== 'TOP') throw new TypeError('the fragment result must be a TOP (a picture)');
  const safe = withoutRiskyExpressions(s.ops, 'value');
  return tdPicture.request({ v: 1, plug: { id: input.id, root: s.root, ops: safe.ops, ...(bind ? { bind } : {}) } }).then((r) => ({ ...r, id: input.id, frozen: safe.changed }));
}
/** Remove a plugged fragment: TD restores out_picture's previous input and deletes only our COMP (if it is the newest plug). */
function tdUnplug(input) {
  exactKeys(input, ['id'], 'TD unplug');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return tdPicture.request({ v: 1, unplug: input.id }).then((r) => ({ ...r, id: input.id }));
}
/**
 * Start again from a recorded moment (VISUAL-01-Q A5, TD-WRITE approved 2026-11-04). TD copies the operators of
 * its latest snapshot into our own /cw_versions/v_<id> (device/network operators are read through Select instead
 * of copied), applies this moment's values to the copies only and lets the app view the copy. Originals untouched.
 */
function tdBranch(input) {
  exactKeys(input, ['id', 'root', 'ops'], 'TD branch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  if (s.ops.length < 1) throw new RangeError('a moment needs at least one step');
  const safe = withoutRiskyExpressions(s.ops, 'drop');
  return tdPicture.request({ v: 1, branch: { id: input.id, root: s.root, ops: safe.ops } }).then((r) => ({ ...r, id: input.id, frozen: safe.changed }));
}
/** Delete one of our version copies (app undo of a branch). */
function tdUnbranch(input) {
  exactKeys(input, ['id'], 'TD unbranch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return tdPicture.request({ v: 1, unbranch: input.id }).then((r) => ({ ...r, id: input.id }));
}
/** TD picture quality (our sender + our out_small only): low 320x180@15, mid 640x360@30, high 1280x720@30. */
const TD_QUALITY = new Set(['low', 'mid', 'high']);
function tdQuality(input) {
  exactKeys(input, ['level'], 'TD quality request');
  if (!TD_QUALITY.has(input.level)) throw new TypeError('level must be low, mid or high');
  return { status: tdPicture.command({ v: 1, quality: input.level }) ? 'sent' : 'not-connected', level: input.level };
}
/** Listen on 127.0.0.1:7421 for TD. onFrame(Buffer jpeg), onState('connected'|'waiting'), onStructure(snapshot), onThumb({path,jpeg}). */
function startTdPicture(onFrame, onState = () => {}, onStructure = () => {}, onThumb = () => {}, onValues = () => {}) {
  return tdPicture.start({ onFrame, onState, onStructure, onThumb, onValues, onReject: (why) => onState(`refused:${why}`) });
}
/** COMBINE-01: ask TD to send the current values of up to 8 CHOP channels (paths from its latest snapshot) every frame. */
function tdWatch(input) {
  exactKeys(input, ['channels'], 'TD watch');
  if (!Array.isArray(input.channels) || input.channels.length > 8) throw new RangeError('at most 8 channels');
  const channels = input.channels.map((c, i) => {
    exactKeys(c, ['path', 'chan'], `channel ${i}`);
    if (typeof c.path !== 'string' || c.path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(c.path)) throw new TypeError('path must be a TD path');
    if (typeof c.chan !== 'string' || c.chan.length < 1 || c.chan.length > 64 || /[\u0000-\u001f]/.test(c.chan)) throw new TypeError('chan must be a channel name');
    return { path: c.path, chan: c.chan };
  });
  return { status: tdPicture.command({ v: 1, watch: channels }) ? 'sent' : 'not-connected', count: channels.length };
}
const stopTdPicture = () => tdPicture.stop();

// Blender's real viewport picture (VISUAL-01, 2026-11-04): its own port, raw RGBA frames allowed.
const BLENDER_PICTURE_PORT = 7422;
const blenderPicture = makePictureServer(BLENDER_PICTURE_PORT, 'Blender');
/**
 * COMBINE-01 (2026-11-04, user: "TD·Blender가 실제로 이어진 하나의 결합 작업물"): while on, every Blender picture
 * that arrives is also handed to TD, where our own from_blender Script TOP shows it inside TD's network. Only
 * when TD keeps up (latest only). Counts are kept for the app's status line.
 */
const blenderToTdState = { on: true, sent: 0, dropped: 0 };
function blenderToTd(input) {
  exactKeys(input, ['on'], 'Blender to TD');
  if (typeof input.on !== 'boolean') throw new TypeError('on must be true or false');
  blenderToTdState.on = input.on;
  return { on: blenderToTdState.on, sent: blenderToTdState.sent, dropped: blenderToTdState.dropped };
}
function forwardBlenderToTd(raw) {
  if (!blenderToTdState.on) return 'off';
  const body = Buffer.alloc(4 + raw.rgba.length);
  body.writeUInt16BE(raw.width, 0); body.writeUInt16BE(raw.height, 2); raw.rgba.copy ? raw.rgba.copy(body, 4) : body.set(raw.rgba, 4);
  const r = tdPicture.sendLatest(PICTURE.blenderToTdMagic, body);
  if (r === 'sent') blenderToTdState.sent++; else if (r === 'busy') blenderToTdState.dropped++;
  return r;
}
/**
 * FOUR-01 (2026-11-08, 사용자 "네 프로그램을 다 활용해서 하나의 작품"): the app's own picture (what its result screen
 * computes: real 3D surface + particles) goes into TD's from_app Script TOP, so TD's out_picture is one picture made by
 * TD + Blender + the app. Same layout as Blender's (uint16 width, height + RGBA rows bottom-up), latest only.
 */
const appToTdState = { sent: 0, dropped: 0 };
function appToTd(input) {
  exactKeys(input, ['width', 'height', 'rgba'], 'app picture to TD');
  const { width, height, rgba } = input;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < PICTURE.rawMin || height < PICTURE.rawMin || width > PICTURE.rawMax || height > PICTURE.rawMax) throw new RangeError('picture size must be 16..1280');
  if (!(rgba instanceof Uint8Array) || rgba.length !== width * height * 4) throw new TypeError('rgba must be width*height*4 bytes');
  const body = Buffer.alloc(4 + rgba.length);
  body.writeUInt16BE(width, 0); body.writeUInt16BE(height, 2); body.set(rgba, 4);
  const r = tdPicture.sendLatest(PICTURE.appToTdMagic, body);
  if (r === 'sent') appToTdState.sent++; else if (r === 'busy') appToTdState.dropped++;
  return { status: r, sent: appToTdState.sent, dropped: appToTdState.dropped };
}
function startBlenderPicture(onRaw, onState = () => {}, onStructure = () => {}) {
  return blenderPicture.start({ onRaw: (raw) => { forwardBlenderToTd(raw); onRaw(raw); }, onState, onStructure, onFrame: () => {}, onReject: (why) => onState(`refused:${why}`) });
}
const stopBlenderPicture = () => blenderPicture.stop();
/**
 * Plug a Blender fragment (A4 for Blender): Blender makes a NEW object in our own 'CW_Plugged' collection that
 * shares the target object's data, and rebuilds the fragment's modifier stack only on it. Originals untouched.
 */
function blenderPlug(input) {
  exactKeys(input, ['id', 'target', 'root', 'ops'], 'Blender plug');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  if (typeof input.target !== 'string' || input.target.length < 1 || input.target.length > 128) throw new TypeError('target must be an object name');
  if (!Array.isArray(input.ops) || input.ops.length < 1 || input.ops.length > 120) throw new RangeError('a fragment has 1 to 120 steps');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  // TEAR-SEPARATE-01(사용자 2026-11-12 2안): 움직임 단계(ANIM)는 혼자서도 꽂을 수 있다 — 표본 곡선이 하나는 있어야 한다
  if (s.ops.some((o) => o.family !== 'OBJ' && o.family !== 'MOD' && o.family !== 'ANIM' && o.family !== 'LIGHT')) throw new TypeError('a Blender fragment has only objects, modifiers, motion and lights');
  if (!s.ops.some((o) => o.family === 'MOD' || o.family === 'LIGHT' || (o.family === 'ANIM' && o.pars.some((p) => Array.isArray(p.keys))))) throw new TypeError('a Blender fragment needs at least one modifier, one keyframed motion or one light');
  if (s.ops.some((o) => o.family === 'MOD') && s.ops.some((o) => o.family === 'LIGHT')) throw new TypeError('a light and modifiers cannot be rebuilt on one new object');
  return blenderPicture.request({ v: 1, plug: { id: input.id, target: input.target, root: s.root, ops: s.ops } }).then((r) => ({ ...r, id: input.id }));
}
/** Remove our plugged object again (app undo). */
function blenderUnplug(input) {
  exactKeys(input, ['id'], 'Blender unplug');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return blenderPicture.request({ v: 1, unplug: input.id }).then((r) => ({ ...r, id: input.id }));
}
/** Start again from a recorded Blender moment (A5 for Blender): copies beside the originals in our CW_Versions. */
function blenderBranch(input) {
  exactKeys(input, ['id', 'root', 'ops'], 'Blender branch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  const s = validateTdStructure({ v: 1, root: input.root, ops: input.ops });
  if (!s.ops.some((o) => o.family === 'OBJ')) throw new TypeError('a Blender moment needs objects');
  return blenderPicture.request({ v: 1, branch: { id: input.id, root: s.root, ops: s.ops } }).then((r) => ({ ...r, id: input.id }));
}
function blenderUnbranch(input) {
  exactKeys(input, ['id'], 'Blender unbranch');
  if (typeof input.id !== 'string' || !PLUG_ID.test(input.id)) throw new TypeError('id must be a short id');
  return blenderPicture.request({ v: 1, unbranch: input.id }).then((r) => ({ ...r, id: input.id }));
}
/**
 * Change one plain value in Blender (TD-WRITE approval applied to Blender, 2026-11-04): same shape as tdSet.
 * Blender itself accepts only a path from its latest snapshot, an object's own number/true-false custom property
 * or a modifier's number/true-false property, never one driven by a driver and never outside its hard range.
 */
function blenderSet(input) {
  // confirm: true = a person's one-off edit, wait for the program's answer (EXT-ACK-01). Without it = the live
  // stream of a link (60/s fast path): just sent, never recorded as an edit.
  // expect (Q-01): the value the app last saw; the program refuses when it changed meanwhile. Only with confirm.
  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value'];
  exactKeys(input, keys, 'Blender value edit');
  const { path, par, value } = input;
  if (Object.hasOwn(input, 'confirm') && input.confirm !== true) throw new TypeError('confirm must be true when given');
  if (Object.hasOwn(input, 'expect') && !(typeof input.expect === 'boolean' || isFiniteNumber(input.expect))) throw new TypeError('expect must be a finite number or true/false');
  const expect = Object.hasOwn(input, 'expect') ? { expect: input.expect } : {};
  if (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path)) throw new TypeError('path must be a structure path');
  if (typeof par !== 'string' || !/^\w{1,64}$/.test(par)) throw new TypeError('par must be a property name');
  if (!(typeof value === 'boolean' || isFiniteNumber(value))) throw new TypeError('value must be a finite number or true/false');
  if (input.confirm) return blenderPicture.request({ v: 1, set: { path, par, value, ...expect } }).then((r) => ({ ...r, path, par, value }));
  return { status: blenderPicture.command({ v: 1, set: { path, par, value } }) ? 'sent' : 'not-connected', path, par, value };
}

// ---- Ableton Live · Max 9 (2026-11-07): the same connection shape as Blender ----
// The program connects as a TCP client (Ableton: the Max for Live device integrations/live-max/CW Bridge.amxd,
// Max 9: integrations/live-max/creative_workstation_bridge.maxpat — both [node.script cw_max_net.js] + a [js]) and sends its real structure (CWS1, only when it
// changes), live values (CWV1: Ableton tempo·beat·playing·meters / Max level·UI values) and answers (CWK1). We send
// only 'set' for one plain value; the program itself checks the path, range and 'expect' (changed since we saw it).
const ABLETON_PORT = 7423, MAX_BRIDGE_PORT = 7424;
const abletonBridge = makePictureServer(ABLETON_PORT, 'Ableton', 'live');
const maxBridge = makePictureServer(MAX_BRIDGE_PORT, 'Max', 'max');
function startBridge(server, onState, onStructure, onValues) {
  return server.start({ onState, onStructure, onValues, onFrame: () => {}, onReject: (why) => onState(`refused:${why}`) });
}
const startAbleton = (onState = () => {}, onStructure = () => {}, onValues = () => {}) => startBridge(abletonBridge, onState, onStructure, onValues);
const startMaxBridge = (onState = () => {}, onStructure = () => {}, onValues = () => {}) => startBridge(maxBridge, onState, onStructure, onValues);
const stopAbleton = () => abletonBridge.stop();
const stopMaxBridge = () => maxBridge.stop();
/** Same edit shape and rules as blenderSet (confirm = a person's edit, waits for the answer; expect = Q-01). */
function bridgeSet(server, label, input) {
  // PK-03 요청 승인: 그물의 실시간 쓰기에 trace id(앱 meshTrace m1·m2… ↔ 다리 trace) — 답을 기다리는 쓰기에는 없음
  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value', ...(Object.hasOwn(input ?? {}, 'id') ? ['id'] : [])];
  exactKeys(input, keys, `${label} value edit`);
  const { path, par, value } = input;
  if (Object.hasOwn(input, 'confirm') && input.confirm !== true) throw new TypeError('confirm must be true when given');
  if (Object.hasOwn(input, 'expect') && !(typeof input.expect === 'boolean' || isFiniteNumber(input.expect))) throw new TypeError('expect must be a finite number or true/false');
  if (typeof path !== 'string' || path.length > STRUCTURE_LIMITS.path || !TD_PATH.test(path)) throw new TypeError('path must be a structure path');
  if (typeof par !== 'string' || !/^\w{1,64}$/.test(par)) throw new TypeError('par must be a value name');
  if (!(typeof value === 'boolean' || isFiniteNumber(value))) throw new TypeError('value must be a finite number or true/false');
  if (Object.hasOwn(input, 'id') && (typeof input.id !== 'string' || !/^m[0-9a-z]{1,12}$/.test(input.id))) throw new TypeError('id must be a mesh trace id');
  const expect = Object.hasOwn(input, 'expect') ? { expect: input.expect } : {};
  if (input.confirm) return server.request({ v: 1, set: { path, par, value, ...expect } }).then((r) => ({ ...r, path, par, value }));
  const id = Object.hasOwn(input, 'id') ? { id: input.id } : {};
  return { status: server.command({ v: 1, set: { path, par, value, ...id } }) ? 'sent' : 'not-connected', path, par, value };
}
const abletonSet = (input) => bridgeSet(abletonBridge, 'Ableton', input);
/**
 * PD-08A A2: a NEW MIDI clip with our notes in an EMPTY session slot of a MIDI track (Live refuses an occupied slot —
 * never overwrites). Waits for Live's answer. notes in beats: pitch 0..127, velocity 1..127, start >= 0, duration > 0.
 */
function abletonClip(input) {
  exactKeys(input, ['path', 'length', 'name', 'notes'], 'Ableton clip');
  if (typeof input.path !== 'string' || !/^\/live\/t\d{1,3}\/c\d{1,3}$/.test(input.path)) throw new TypeError('path must be /live/t<track>/c<slot>');
  if (!isFiniteNumber(input.length) || input.length <= 0 || input.length > 1024) throw new RangeError('length must be 0..1024 beats');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  if (!Array.isArray(input.notes) || input.notes.length > 2048) throw new RangeError('at most 2048 notes');
  const notes = clipNotes(input.notes, input.length);
  return abletonBridge.request({ v: 1, clip: { path: input.path, length: input.length, name: input.name, notes } }, 5000).then((r) => ({ ...r, path: input.path }));
}
function clipNotes(list, length) {
  if (!Array.isArray(list) || list.length > 2048) throw new RangeError('at most 2048 notes');
  return list.map((n, i) => {
    exactKeys(n, ['pitch', 'start', 'duration', 'velocity'], `note ${i}`);
    if (!Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127 || !Number.isInteger(n.velocity) || n.velocity < 1 || n.velocity > 127) throw new RangeError(`note ${i} pitch/velocity out of range`);
    if (!isFiniteNumber(n.start) || n.start < 0 || n.start >= length || !isFiniteNumber(n.duration) || n.duration <= 0 || n.duration > length) throw new RangeError(`note ${i} timing out of the clip`);
    return { pitch: n.pitch, start: n.start, duration: n.duration, velocity: n.velocity };
  });
}
/** PD-08A A2: Arrangement(곡 줄)에 새 MIDI 클립 — 그 자리에 클립이 없을 때만(Live가 덮어쓰지 않게 앞에서 확인) */
function abletonArrangementClip(input) {
  exactKeys(input, ['track', 'start', 'length', 'name', 'notes'], 'Ableton arrangement clip');
  if (typeof input.track !== 'string' || !/^\/live\/t\d{1,3}$/.test(input.track)) throw new TypeError('track must be /live/t<track>');
  if (!isFiniteNumber(input.start) || input.start < 0 || input.start > 100000) throw new RangeError('start must be 0..100000 beats');
  if (!isFiniteNumber(input.length) || input.length <= 0 || input.length > 1024) throw new RangeError('length must be 0..1024 beats');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  const notes = clipNotes(input.notes, input.length);
  return abletonBridge.request({ v: 1, arrangementClip: { track: input.track, start: input.start, length: input.length, name: input.name, notes } }, 5000).then((r) => ({ ...r, track: input.track }));
}
/**
 * PD-08A S1: 이미 있는 Live MIDI 클립의 노트를 **읽기만**(원본은 그대로). 답은 Live가 준 원래 값 — 시작·길이(박)·세기·확률·뮤트.
 * 믿지 않는 입력이라 여기서 모양·범위를 다시 검사하고, 맞지 않는 노트는 버리지 않고 거절한다(조용히 고치지 않음).
 */
function abletonReadClip(input) {
  exactKeys(input, ['path'], 'Ableton clip read');
  if (typeof input.path !== 'string' || !/^\/live\/t\d{1,3}\/c\d{1,3}$/.test(input.path)) throw new TypeError('path must be /live/t<track>/c<slot>');
  return abletonBridge.request({ v: 1, readClip: { path: input.path } }, 5000).then((r) => {
    if (r.status !== 'applied') return { status: r.status, detail: r.detail, path: input.path };
    const d = r.data && r.data.clip;
    const bad = (why) => ({ status: 'rejected', detail: `Live가 보낸 클립 모양이 이상해요: ${why}`, path: input.path });
    if (!isPlainObject(d)) return bad('clip 없음');
    if (!isFiniteNumber(d.length) || d.length <= 0 || d.length > 4096) return bad('length');
    if (!isFiniteNumber(d.tempo) || d.tempo < 20 || d.tempo > 999) return bad('tempo');
    if (!Array.isArray(d.notes) || d.notes.length > 2048) return bad('notes');
    const notes = [];
    for (const [i, n] of d.notes.entries()) {
      if (!isPlainObject(n) || !Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127 || !isFiniteNumber(n.start) || n.start < -1e-6 || n.start > d.length + 1e-6
        || !isFiniteNumber(n.duration) || n.duration <= 0 || n.duration > 4096 || !isFiniteNumber(n.velocity) || n.velocity < 0 || n.velocity > 127) return bad(`note ${i}`);
      const probability = isFiniteNumber(n.probability) ? Math.min(1, Math.max(0, n.probability)) : 1;
      notes.push({ pitch: n.pitch, start: n.start, duration: n.duration, velocity: n.velocity, probability, mute: n.mute === true || n.mute === 1 });
    }
    notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    const name = typeof d.name === 'string' ? d.name.slice(0, 64) : '';
    return { status: 'applied', path: input.path, clip: { name, length: d.length, tempo: d.tempo, notes } };
  });
}
/**
 * PD-08A A3: Live 값 몇 개(≤8)를 작품 입력으로 — Live가 10번/초 values와 함께 보냄(읽기만). rev = 앱이 붙인 목록 판(받은 값의 순서 맞추기).
 * 답: 각 값의 범위 [최소, 최대, 켬/끔] 또는 null(그 값을 못 찾음).
 */
/** PK-03 요청 승인: Max 다리의 쓰기 기록 — 'stats' | 'restore'(우리가 넣은 값 그대로인 곳만 원래 값으로). restore는 사람이 고를 때만(자동 아님 — PK-18 전) */
function maxBridgeWrites(input) {
  exactKeys(input, ['action'], 'Max writes');
  if (input.action !== 'stats' && input.action !== 'restore') throw new TypeError('action must be stats or restore');
  return maxBridge.request({ v: 1, maxWrites: input.action });
}
/** PK-03: Live 다리의 쓰기 기록 — 'stats'(쓰기·합침·구조 읽기 횟수·가장 긴 틱 ms) | 'restore'(우리가 넣은 값 그대로인 곳만 원래 값으로) */
function abletonLiveWrites(input) {
  exactKeys(input, ['action'], 'Ableton live writes');
  if (input.action !== 'stats' && input.action !== 'restore') throw new TypeError('action must be stats or restore');
  return abletonBridge.request({ v: 1, liveWrites: input.action });
}
function abletonWatch(input) {
  exactKeys(input, ['targets', 'rev'], 'Ableton watch');
  if (!Array.isArray(input.targets) || input.targets.length > 8) throw new RangeError('watch needs 0..8 targets');
  if (!Number.isInteger(input.rev) || input.rev < 0 || input.rev > 1e9) throw new RangeError('rev must be a small integer');
  const targets = input.targets.map((t, i) => {
    exactKeys(t, ['path', 'par'], `watch target ${i}`);
    if (typeof t.path !== 'string' || !/^\/live(\/(t|r)\d{1,3}(\/d\d{1,3})?|\/master)?$/.test(t.path)) throw new TypeError(`watch target ${i} path`);
    if (typeof t.par !== 'string' || !/^\w{1,64}$/.test(t.par)) throw new TypeError(`watch target ${i} par`);
    return { path: t.path, par: t.par };
  });
  return abletonBridge.request({ v: 1, watch: { targets, rev: input.rev } }, 5000).then((r) => {
    if (r.status !== 'applied') return { status: r.status, detail: r.detail };
    const ranges = r.data && Array.isArray(r.data.ranges) && r.data.ranges.length === targets.length ? r.data.ranges : null;
    if (!ranges || !ranges.every((x) => x === null || (Array.isArray(x) && x.length === 3 && x.every((y) => y === null || isFiniteNumber(y))))) return { status: 'rejected', detail: 'Live가 보낸 범위 모양이 이상해요' };
    return { status: 'applied', detail: r.detail, rev: input.rev, ranges: ranges.map((x) => (x ? { lo: x[0], hi: x[1], onOff: x[2] === 1 } : null)) };
  });
}
/**
 * PD-08A A2: 앱이 그린 소리(WAV)를 이 컴퓨터의 정해진 폴더(문서/Creative-Workstation/renders)에만 새 파일로 남김(덮어쓰지 않음).
 * 렌더러는 이름과 바이트만 넘기고 경로는 정하지 못한다. 돌려주는 id(파일 이름)로만 Live에 넣을 수 있음.
 */
const RENDER_MAX_BYTES = 44 + 60 * 48000 * 2;
const rendersDir = () => require('node:path').join(require('node:os').homedir(), 'Documents', 'Creative-Workstation', 'renders');
function saveRender(input) {
  exactKeys(input, ['name', 'wav'], 'render');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  const wav = input.wav;
  if (!(wav instanceof Uint8Array) || wav.length < 44 || wav.length > RENDER_MAX_BYTES) throw new RangeError('wav must be 44 bytes .. 60 s of 48 kHz 16-bit mono');
  const b = Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE' || b.toString('ascii', 36, 40) !== 'data') throw new TypeError('not a plain PCM WAV');
  const fs = require('node:fs'), path = require('node:path'), dir = rendersDir();
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
  const safe = input.name.replace(/[^\w가-힣-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'render';
  const id = `${stamp}-${safe}-${Math.random().toString(36).slice(2, 6)}.wav`;
  fs.writeFileSync(path.join(dir, id), b, { flag: 'wx' }); // 있는 파일은 덮지 않음
  return { status: 'saved', id, path: path.join(dir, id), bytes: b.length };
}
/** PD-08A A2: 그 WAV로 Live 오디오 트랙의 빈 칸에 새 오디오 클립(있는 클립은 덮지 않음). render = saveRender가 준 id만 */
function abletonAudioClip(input) {
  exactKeys(input, ['path', 'render', 'name'], 'Ableton audio clip');
  if (typeof input.path !== 'string' || !/^\/live\/t\d{1,3}\/c\d{1,3}$/.test(input.path)) throw new TypeError('path must be /live/t<track>/c<slot>');
  if (typeof input.render !== 'string' || !/^[\w가-힣-]{1,80}\.wav$/.test(input.render)) throw new TypeError('render must be an id from saveRender');
  if (typeof input.name !== 'string' || input.name.length > 64) throw new TypeError('name must be a short text');
  const file = require('node:path').join(rendersDir(), input.render);
  if (!require('node:fs').existsSync(file)) return Promise.resolve({ status: 'rejected', detail: '그 소리 파일이 없어요(지워졌거나 다른 컴퓨터)', path: input.path });
  return abletonBridge.request({ v: 1, audioClip: { path: input.path, file, name: input.name } }, 8000).then((r) => ({ ...r, path: input.path }));
}
/** PD-08A A2: play one note now through the CW Bridge device's MIDI out (to the instrument after it). Fast path, no answer. */
function abletonNote(input) {
  exactKeys(input, ['pitch', 'velocity', 'duration'], 'Ableton note');
  if (!Number.isInteger(input.pitch) || input.pitch < 0 || input.pitch > 127 || !Number.isInteger(input.velocity) || input.velocity < 1 || input.velocity > 127) throw new RangeError('pitch/velocity out of range');
  if (!isFiniteNumber(input.duration) || input.duration <= 0 || input.duration > 10000) throw new RangeError('duration must be 0..10000 ms');
  return { status: abletonBridge.command({ v: 1, note: { pitch: input.pitch, velocity: input.velocity, duration: input.duration } }) ? 'sent' : 'not-connected' };
}
const maxBridgeSet = (input) => bridgeSet(maxBridge, 'Max', input);
/** PD-08A S4: our rule (already Max expr text) → a NEW unsaved Max patcher window (the user's patch is not touched). */
/**
 * PD-08A S4 우리 식 → 새 Max 패치. real Max 9.0(2026-11-08): [js]의 new Patcher는 창을 띄우지 못함(visible이 false로 남음),
 * [v8]도 창이 생기지 않음 → 앱이 **새 .maxpat 파일**(flonum → expr → flonum)을 정해진 폴더에만 새로 쓰고(덮지 않음)
 * 그 파일을 운영체제로 열게 한다(.maxpat는 켜져 있는 Max가 엶). 사용자 패치는 건드리지 않음. 파일이 남으니 저장도 된 셈.
 * 답: 'opened'(열기를 요청함 — 창을 띄우는 건 Max) · 'saved'(열 수단 없음, 파일만).
 */
const maxRulesDir = () => require('node:path').join(require('node:os').homedir(), 'Documents', 'Creative-Workstation', 'max-rules');
let maxOpener = null;
/** main이 Electron shell.openPath를 넣는다(시험은 가짜) */
function setMaxOpener(fn) { maxOpener = typeof fn === 'function' ? fn : null; }
function maxRulePatch(expr, name) {
  const box = (id, maxclass, rect, extra = {}) => ({ box: { id, maxclass, numinlets: 1, numoutlets: 1, outlettype: [''], patching_rect: rect, ...extra } });
  return { patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0, architecture: 'x64', modernui: 1 }, classnamespace: 'box', rect: [80, 80, 560, 300],
    boxes: [
      box('cw-c', 'comment', [20, 10, 440, 20], { text: `Creative Workstation에서 옮긴 식 — ${name}`, numinlets: 1, numoutlets: 0, outlettype: undefined }),
      box('cw-in', 'flonum', [20, 40, 60, 22], { numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0 }),
      box('cw-expr', 'newobj', [20, 80, Math.min(440, 40 + 7 * expr.length), 22], { text: `expr ${expr}` }),
      box('cw-out', 'flonum', [20, 120, 60, 22], { numoutlets: 2, outlettype: ['', 'bang'], parameter_enable: 0 }),
    ],
    lines: [{ patchline: { source: ['cw-in', 0], destination: ['cw-expr', 0] } }, { patchline: { source: ['cw-expr', 0], destination: ['cw-out', 0] } }] } };
}
async function maxNewPatch(input) {
  exactKeys(input, ['expr', 'name'], 'Max new patch');
  if (typeof input.expr !== 'string' || !/^[\w\s$.+\-*/%<>=!&|(),]{1,480}$/.test(input.expr)) throw new TypeError('expr must be plain Max expr text');
  if (typeof input.name !== 'string' || input.name.length > 60) throw new TypeError('name must be a short text');
  const fs = require('node:fs'), path = require('node:path'), dir = maxRulesDir();
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
  const safe = input.name.replace(/[^\w가-힣-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'rule';
  const file = path.join(dir, `${stamp}-${safe}-${Math.random().toString(36).slice(2, 6)}.maxpat`);
  fs.writeFileSync(file, JSON.stringify(maxRulePatch(input.expr, input.name), null, 1), { flag: 'wx' }); // 있는 파일은 덮지 않음
  if (!maxOpener) return { status: 'saved', detail: '파일만 만들었어요(열 수단 없음)', path: file };
  const err = await maxOpener(file);
  return err ? { status: 'rejected', detail: `파일은 만들었지만 열지 못했어요: ${String(err).slice(0, 200)}`, path: file } : { status: 'opened', detail: 'Max로 열기를 요청했어요', path: file };
}

// ---- BACKGROUND-BUILD-01 (사용자 2026-11-08 19:16): 앱이 MCP로 뒤에서 짓기 — 화면을 누르지 않음 ----
const mcpHubModule = require('./mcp-hub.cjs');
let mcpHub = null;
const theHub = () => (mcpHub ??= mcpHubModule.createHub());
/** 짓기 대상: 다리(MCP 서버를 켜고 끔) · 허브의 서버 이름 · 코드 실행 도구 이름과 인자 이름. TD는 처음 한 번 TD 안 동의 창을 사람이 누른다. */
const MCP_TARGETS = Object.freeze({
  // picture: after a build, check a NEW frame arrived (PK-02) · recover: the bridge knows {picture:'reset'|'status'}
  blender: { name: 'Blender', bridge: () => blenderPicture, server: 'blender', tool: 'execute_blender_code', arg: 'code', picture: true, recover: true },
  max: { name: 'Max', bridge: () => maxBridge, server: 'max', steps: true },
  td: { name: 'TouchDesigner', bridge: () => tdPicture, server: 'td', tool: mcpHubModule.TD_CODE_TOOL.tool, arg: mcpHubModule.TD_CODE_TOOL.arg },
});
/** 앱에 들어 있는 짓기 파일 하나를 그 프로그램의 MCP로 실행. 렌더러는 이름만 고른다(코드를 보내지 못함). */
async function mcpBuild(input) {
  exactKeys(input, Object.hasOwn(input ?? {}, 'opId') ? ['build', 'opId'] : ['build'], 'MCP build');
  // PK-18 요청 B 승인: 거래 id(opId) — 같은 거래를 다시 보내도 허브가 다시 짓지 않음
  if (Object.hasOwn(input, 'opId') && (typeof input.opId !== 'string' || !/^[\w|#:.>\-/ ]{1,200}$/.test(input.opId))) throw new TypeError('opId must be a short id');
  const op = input.opId ? { opId: input.opId } : {};
  const b = Object.hasOwn(mcpHubModule.BUILDS, input.build) ? mcpHubModule.BUILDS[input.build] : null;
  if (!b) throw new TypeError('unknown build');
  if (b.into !== 'own') return { status: 'rejected', detail: '사용자 작품 파일에 짓는 짓기는 복사본에 짓는 길이 생긴 뒤에(MCP-COPY-01)' };
  const dir = mcpHubModule.integrationsDir();
  if (!dir) return { status: 'rejected', detail: 'integrations 폴더를 못 찾았어요' };
  const code = require('node:fs').readFileSync(require('node:path').join(dir, b.file), 'utf8');
  // MCP는 앱이 켤 때만: 그 프로그램 안의 다리가 그 프로그램의 MCP 서버를 켠다(이미 켜져 있으면 그대로)
  const t = MCP_TARGETS[b.target];
  if (!t) return { status: 'rejected', detail: `${b.target} MCP는 아직 이어지지 않았어요` };
  const on = await t.bridge().request({ v: 1, mcp: 'start' }, 8000);
  if (on.status === 'not-connected') return { status: 'rejected', detail: `${t.name}가 앱에 이어져 있지 않아요(${t.name} 켜기)` };
  const started = Date.now();
  if (t.steps) return mcpBuildSteps(t, code, on, started, input.build, op);
  const pic = t.picture ? t.bridge() : null, before = pic ? pic.health() : null;
  if (pic) pic.notify('picture:building');
  const r = await theHub().request({ server: t.server, tool: t.tool, args: { [t.arg]: code }, timeout: 300, ...op }, t.server === 'td' ? 960000 : 320000);
  const ms = Date.now() - started;
  // PK-02: the build is not "done" for the result screen until a new frame of the built scene arrived (or we say why not)
  // 기준 장 번호는 짓기가 **끝난 뒤**에 잡는다(독립 검토 PK-02 #1: 짓기 전에 잡으면 짓는 도중 한 장으로 'ready'가 됐음 — 바로 그 결함을 놓침).
  // 짓기가 실패했으면 그림 확인은 짧게만(답을 20초 늦추지 않음), 다시 시작은 하지 않음.
  const ok = r.ok && !r.isError;
  const picture = pic ? await pictureAfterBuild(pic, pic.health(), ok ? { recover: !!t.recover, prior: before } : { recover: false, prior: before, firstMs: Math.min(1500, PICTURE_WAITS.firstMs) }) : undefined;
  const extra = picture ? { picture } : {};
  if (ok) return { status: 'applied', detail: String(r.text || '').slice(0, 4000), ms, build: input.build, ...extra };
  if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 3000), ms, build: input.build, ...extra }; // 보낸 뒤 끊김·시간 초과: 거절이 아님
  return { status: 'rejected', detail: `${String(r.error || r.text || '').slice(0, 3000)}${on.status !== 'applied' ? ` · MCP 켜기: ${on.status} ${on.detail || ''}` : ''}`, ms, build: input.build, ...extra };
}

/**
 * PK-02 / DEF-02: after a build, wait for a NEW frame (frame count of the same connection passes the one before the build).
 * None in time → ask the bridge to reset its picture paths (idempotent) and wait again → still none → ask its status and say
 * exactly why (never a plain "connected"). Returns {state:'ready'|'recovered'|'no-frames'|'disconnected', framesBefore, framesAfter, session, reason?}.
 */
/** 짓기 뒤 그림 기다리기 시간(ms) — 시험만 setPictureWaits로 줄인다 */
const PICTURE_WAITS = { firstMs: 6000, againMs: 6000, askMs: 4000 };
function setPictureWaits(w) { Object.assign(PICTURE_WAITS, w); }
/** before = 기준(짓기 끝난 뒤의 health) · prior = 짓기 전 health(짓기 전에도 그림이 왔었나 — 이유 문장용, 없으면 before) */
async function pictureAfterBuild(pic, before, { recover = false, firstMs = PICTURE_WAITS.firstMs, againMs = PICTURE_WAITS.againMs, askMs = PICTURE_WAITS.askMs, prior = before } = {}) {
  const out = (state, extra = {}) => { const h = pic.health(); return { state, framesBefore: before.frames, framesAfter: h.frames, session: h.session, sessionBefore: before.session, ...extra }; };
  if (await pic.waitForFrame(before.frames, before.session, firstMs)) { pic.notify('picture:ready'); return out('ready'); }
  const now = pic.health();
  if (now.state === 'disconnected') { const reason = describePictureStatus(null, now, prior); pic.notify(`picture:no-frames:${reason}`); return out('disconnected', { reason }); }
  if (recover) {
    pic.notify('picture:recovering');
    await pic.request({ v: 1, picture: 'reset' }, askMs);
    const h = pic.health();
    if (await pic.waitForFrame(h.frames, h.session, againMs)) { pic.notify('picture:ready'); return out('recovered'); }
  }
  const st = recover ? await pic.request({ v: 1, picture: 'status' }, askMs) : null;
  const reason = describePictureStatus(st, pic.health(), prior);
  pic.notify(`picture:no-frames:${reason}`);
  return out('no-frames', { reason, ...(st && st.data ? { bridge: st.data } : {}) });
}

/** PK-02 요청 승인(§16.1-4/7): 짓기와 상관없이 지금 Blender 그림 상태를 물어 이유 한 줄(연결 없으면 묻지 않음) */
/**
 * PK-06 (요청 승인, 총괄 2026-11-09): read-only pick on a frame of THIS Blender connection (the bridge answers from that frame's
 * own view/projection matrices and object places; nothing in Blender is changed). A frame of an earlier connection is never
 * asked: frame numbers restart per connection, so the same number would name another picture.
 */
function blenderPick(input) {
  exactKeys(input, ['frameId', 'session', 'u', 'v'], 'Blender pick');
  const { frameId, session, u, v } = input;
  if (!Number.isInteger(frameId) || frameId < 1) throw new TypeError('frameId must be a positive integer');
  if (!Number.isInteger(session) || session < 1) throw new TypeError('session must be a positive integer');
  if (!isFiniteNumber(u) || !isFiniteNumber(v) || u < 0 || u >= 1 || v < 0 || v >= 1) throw new RangeError('u and v must be in [0, 1)');
  const h = blenderPicture.health();
  if (h.state === 'disconnected') return Promise.resolve({ status: 'not-connected', detail: '' });
  if (h.session !== session) return Promise.resolve({ status: 'rejected', detail: `그 장은 앞선 Blender 연결의 것이에요(지금 연결 ${h.session}) — 새 그림에서 다시 눌러 주세요` });
  return blenderPicture.request({ v: 1, pick: { frameId, u, v } }, 1500);
}
/**
 * PK-16 (EPL-01, 요청 PK-16-source-analysis (a) 반영 — I2 2026-11-09): read the real generating structure of the file that is open
 * in THIS Blender / the network open in THIS TouchDesigner. Read-only on the program side (the bridge never cooks, pulses, writes,
 * changes the frame or runs a driver); the answer's data is checked again by app/src/loop/{blend,toe}-source.ts.
 * Only what a person already opened is read — making an analysis copy is not here (PK16-Q1·Q2 open).
 * 8 s: a large file read inside one Blender timer (measured in real-app 4). No answer in time = 'unknown' like every other request.
 */
// Names are only compared by the bridge (never run). Any printable text, so Korean and other names work; no control characters.
const ANALYZE_NAME = /^[^\u0000-\u001f\u007f]{1,128}$/u;
const ANALYZE_WAIT_MS = 8000;
// exactKeys needs every key → for optional keys check only "nothing else"
function onlyKeys(obj, keys, name) {
  if (!isPlainObject(obj)) throw new TypeError(`${name} must be an object`);
  for (const k of Object.keys(obj)) if (!keys.includes(k)) throw new TypeError(`${name} has unexpected field "${k.slice(0, 64)}"`);
}
function blenderAnalyze(input) {
  onlyKeys(input, ['only', 'samples'], 'Blender analyze');
  const only = input.only ?? null, samples = input.samples ?? null;
  if (only !== null) {
    onlyKeys(only, ['objects', 'trees'], 'Blender analyze only');
    for (const k of ['objects', 'trees']) if (only[k] !== undefined && (!Array.isArray(only[k]) || only[k].length > 64 || !only[k].every((x) => typeof x === 'string' && ANALYZE_NAME.test(x)))) throw new TypeError(`only.${k} must be up to 64 names`);
  }
  if (samples !== null && (!Number.isInteger(samples) || samples < 1 || samples > 256)) throw new RangeError('samples must be 1..256');
  if (blenderPicture.health().state === 'disconnected') return Promise.resolve({ status: 'not-connected', detail: '' });
  return blenderPicture.request({ v: 1, analyze: { ...(only ? { only } : {}), ...(samples ? { samples } : {}) } }, ANALYZE_WAIT_MS);
}
function tdAnalyze(input) {
  onlyKeys(input, ['root'], 'TD analyze');
  const root = input.root ?? null;
  if (root !== null && (typeof root !== 'string' || root.length > STRUCTURE_LIMITS.path || !TD_PATH.test(root))) throw new TypeError('root must be a TD path');
  return tdPicture.request({ v: 1, analyze: root ? { root } : {} }, ANALYZE_WAIT_MS);
}
async function blenderPictureStatus() {
  const h = blenderPicture.health();
  if (h.state === 'disconnected') return { health: h, reason: describePictureStatus(null, h, h) };
  const st = await blenderPicture.request({ v: 1, picture: 'status' }, 3000);
  const now = blenderPicture.health();
  return { health: now, reason: describePictureStatus(st, now, h), ...(st && st.data ? { bridge: st.data } : {}) };
}
/** 사람에게 보일 정확한 이유 한 줄(뭉뚱그린 '연결됨' 대신 — 실행 중/연결/그려짐/앱에 도착을 나눠서). */
function describePictureStatus(answer, health, before) {
  if (health.state === 'disconnected') return 'Blender가 앱과 연결이 끊겼어요 — Blender가 꺼졌거나 다리 스크립트가 멈췄어요(Blender에서 다시 켜면 스스로 이어져요)';
  const wasFlowing = before && before.frames > 0 ? '' : ' (짓기 전에도 그림이 오지 않았어요)';
  if (!answer || answer.status === 'not-connected') return `그림 상태를 물어보지 못했어요(연결이 없음)${wasFlowing}`;
  // 독립 검토 #8: 답이 없는 것(시간 초과)은 '옛 스크립트'로 단정하지 않음 — Blender가 무거운 일로 바쁠 수도
  if (answer.status === 'unknown') return `Blender가 그림 상태 물음에 시간 안에 답하지 않았어요 — 무거운 계산으로 바쁘거나 다리 스크립트가 옛것일 수 있어요(새 실행본의 integrations로 시작 파일을 다시 설치하면 확실)${wasFlowing}`;
  if (answer.status !== 'applied' || !answer.data) return `Blender 다리가 그림 상태 물음을 모르는 명령으로 거절했어요 — 다리 스크립트가 옛것이에요(새 실행본의 integrations로 Blender 시작 파일을 다시 설치)${wasFlowing}`;
  const d = answer.data, pic = d.picture || {}, timer = d.timer || {};
  if (pic.fails > 0) return `Blender에서 3D 화면 그리기가 실패하고 있어요: ${String(pic.error).slice(0, 160)} — ${pic.retry_in}초 뒤 다시 해 봐요${wasFlowing}`;
  if (timer.fails > 0 && /black|empty/.test(String(timer.error))) return `Blender 창이 최소화(또는 가려짐)되어 Blender가 빈 화면만 그려요 — 그동안 그림이 멈춰요. Blender 창을 다시 띄우면 돌아와요${wasFlowing}`;
  if (/minimized/.test(String(d.timerIdle || ''))) return `Blender 창이 최소화되어 3D 화면 크기가 0이에요 — 최소화된 동안은 그림이 멈춰요(창을 다시 띄우면 돌아와요)${wasFlowing}`;
  if (/no 3D view/.test(String(d.timerIdle || ''))) return `Blender 창에 3D 화면(3D Viewport)이 하나도 없어요 — 3D 뷰를 열면 그림이 와요${wasFlowing}`;
  if (timer.fails > 0) return `Blender 창이 안 보일 때 대신 그리기가 실패하고 있어요: ${String(timer.error).slice(0, 160)}${wasFlowing}`;
  if (!d.framesDrawn) return `Blender가 3D 화면을 그리지 않아요 — 3D 뷰가 열려 있는지, 창이 최소화되지 않았는지 확인해 주세요(장면 ${d.scene || '?'})${wasFlowing}`;
  if (d.framesSent && !health.frames) return `Blender는 그림 ${d.framesSent}장을 보냈는데 앱에 닿지 않았어요(연결 문제) — 다시 이어 볼게요${wasFlowing}`;
  return `원인을 특정하지 못했어요(그림 ${d.framesDrawn}장 그림 · ${d.framesSent}장 보냄 · 장면 ${d.scene || '?'})${wasFlowing}`;
}
/** MCP-UNDO-01: 그 짓기가 만든 것만 통째로 지운다(Blender·TD = 되돌리기 파일, Max = 짓기 파일의 varnames만). */
async function mcpUndo(input) {
  exactKeys(input, Object.hasOwn(input ?? {}, 'opId') ? ['build', 'opId'] : ['build'], 'MCP undo');
  // PK-18 요청 B 승인: 거래 id(opId) — 같은 거래를 다시 보내도 허브가 다시 짓지 않음
  if (Object.hasOwn(input, 'opId') && (typeof input.opId !== 'string' || !/^[\w|#:.>\-/ ]{1,200}$/.test(input.opId))) throw new TypeError('opId must be a short id');
  const op = input.opId ? { opId: input.opId } : {};
  const b = Object.hasOwn(mcpHubModule.BUILDS, input.build) ? mcpHubModule.BUILDS[input.build] : null;
  if (!b) throw new TypeError('unknown build');
  const t = MCP_TARGETS[b.target], dir = mcpHubModule.integrationsDir();
  if (!t || !dir) return { status: 'rejected', detail: '되돌릴 길이 없어요' };
  const fs = require('node:fs'), path = require('node:path');
  const on = await t.bridge().request({ v: 1, mcp: 'start' }, 8000);
  if (on.status === 'not-connected') return { status: 'rejected', detail: `${t.name}가 앱에 이어져 있지 않아요` };
  const started = Date.now();
  let r;
  if (t.steps) {
    let plan; try { plan = JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')); } catch { return { status: 'rejected', detail: '짓기 파일을 못 읽었어요' }; }
    r = await theHub().request({ server: t.server, remove: plan.varnames, timeout: 30, ...op }, 300000);
  } else {
    if (!b.undo) return { status: 'rejected', detail: '이 짓기에는 되돌리기 파일이 없어요' };
    r = await theHub().request({ server: t.server, tool: t.tool, args: { [t.arg]: fs.readFileSync(path.join(dir, b.undo), 'utf8') }, timeout: 120, ...op }, 200000);
  }
  const ms = Date.now() - started;
  if (r.ok && !r.isError) return { status: 'applied', detail: String(r.text || '').slice(0, 2000), ms, build: input.build };
  if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 2000), ms, build: input.build };
  return { status: 'rejected', detail: String(r.error || r.text || '').slice(0, 2000), ms, build: input.build };
}
/** Max: 짓기 파일 = 구조 도구 순서. 이미 같은 이름의 물체가 있으면 짓지 않는다(사람이 고친 것을 덮지 않음). */
async function mcpBuildSteps(t, text, on, started, build, op = {}) {
  let plan;
  try { plan = JSON.parse(text); } catch { return { status: 'rejected', detail: '짓기 파일을 못 읽었어요', build }; }
  if (!plan || !Array.isArray(plan.steps) || !Array.isArray(plan.varnames)) return { status: 'rejected', detail: '짓기 파일 모양이 달라요', build };
  if (on.status === 'applied' && !/left as it was/.test(String(on.detail || ''))) await new Promise((r) => setTimeout(r, 2500)); // node.script가 켜질 시간
  const hub = theHub();
  const now = await hub.request({ server: t.server, tool: 'get_objects_in_patch', args: {}, timeout: 20 }, 60000);
  if (!now.ok || now.isError) return { status: 'rejected', detail: `${t.name} MCP에 못 붙었어요: ${String(now.error || now.text || '').slice(0, 1500)} · MCP 켜기: ${on.status} ${on.detail || ''}`, ms: Date.now() - started, build };
  const there = plan.varnames.filter((v) => new RegExp(`["']varname["']\\s*:\\s*["']${v.replace(/[^\w]/g, '')}["']`).test(String(now.text || '')));
  if (there.length) return { status: 'rejected', detail: `이미 지은 물체가 있어요(${there.slice(0, 6).join(', ')}${there.length > 6 ? ' …' : ''}) — 덮지 않아요. 새 기본 패치에서 다시 짓거나 그 물체를 직접 지운 뒤에`, ms: Date.now() - started, build };
  const r = await hub.request({ server: t.server, steps: plan.steps, timeout: 30, ...op }, 900000);
  if (!r.ok && r.unknown) return { status: 'unknown', detail: `${r.done ?? 0}단계까지 지음 · 그다음은 됐는지 몰라요 · ${String(r.error || '').slice(0, 3000)}`, ms: Date.now() - started, build };
  const ms = Date.now() - started;
  if (r.ok) return { status: 'applied', detail: `물체·선 ${r.done}단계 지음\n${String(r.text || '').slice(0, 3000)}`, ms, build };
  return { status: 'rejected', detail: `${r.done ?? 0}단계까지 지음 · ${String(r.error || '').slice(0, 3000)}`, ms, build };
}
function mcpStatus() {
  return { status: mcpHub && mcpHub.status().running ? 'running' : 'off', hub: mcpHub ? mcpHub.status() : { running: false, ready: false, lastError: '', notice: '' },
    builds: Object.entries(mcpHubModule.BUILDS).map(([id, b]) => ({ id, target: b.target, label: b.label })) };
}
function stopMcp() {
  if (mcpHub) mcpHub.stop();
  for (const t of Object.values(MCP_TARGETS)) { try { t.bridge().command({ v: 1, mcp: 'stop' }); } catch { /* not connected */ } }
}

module.exports = {
  subscriptionOnlyEnv, PAID_API_ENV,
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
