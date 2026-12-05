'use strict';
/**
 * 앱 안 작품 MCP 도구(LIVE-BUILD-01 app_read_work·app_apply_steps — ai-mcp.cjs에서 옮김, 파일 크기 상한) + SPEED-SLIM-01 app_recipe.
 * SPEED-SLIM-01(사용자 2026-11-21 14:50 "작품 만드는 시간이 너무 느리니까 … 빨리빨리 할 수 있는 방법 생각해봐"): app_recipe = 결과(Result)의
 * 소리·그림까지 이미 닿는 검사된 시작 조각(app/src/loop/ai-recipes.ts)을 **한 번에** 넣음 — 화면이 같은 검사(planFromAI)·실행 취소 한 칸으로.
 * 이름 목록은 화면 쪽과 같아야 함(app/src/loop/ai-recipes.test.ts가 이 파일을 읽어 맞춰 봄).
 */
const RECIPES = Object.freeze(['form-breath', 'swarm-voice', 'picture-voice', 'fm-form']);

/** FX-03 범위 읽기 인자(앱 ai-read-fit.ts readRange와 같은 모양) */
const READ_SCHEMA = Object.freeze({ type: 'object', additionalProperties: false, properties: { focus: { type: 'array', maxItems: 64, items: { type: 'string', minLength: 1, maxLength: 160 } }, hops: { type: 'integer', minimum: 0, maximum: 6 } } });
/** 검토 ④: 범위 읽기 인자 검사 — 틀린 모양은 고치지 않고 거절(빈 범위로 바뀌면 AI가 다른 것을 읽음) · 거절 글 또는 null */
function readProblem(a) {
  if (a === undefined || a === null) return null; // 인자 없음 = 기본 읽기
  if (typeof a !== 'object' || Array.isArray(a)) return '인자는 {focus?, hops?} 객체';
  const extra = Object.keys(a).filter((k) => k !== 'focus' && k !== 'hops');
  if (extra.length) return `모르는 칸: ${extra.slice(0, 4).join(', ')} (focus·hops만)`;
  if (a.focus !== undefined && !(Array.isArray(a.focus) && a.focus.length <= 64 && a.focus.every((x) => typeof x === 'string' && x.length >= 1 && x.length <= 160))) return 'focus: 노드·트랙 id 글자(1~160자) 배열, 64개까지';
  if (a.hops !== undefined && !(Number.isInteger(a.hops) && a.hops >= 0 && a.hops <= 6)) return 'hops: 0~6 정수';
  return null;
}
/** 읽기 인자 → 화면 질문(readProblem을 통과한 것만 부름) */
const readArgs = (a) => ({ ...(a && Array.isArray(a.focus) ? { focus: a.focus.filter((x) => typeof x === 'string' && x && x.length <= 160).slice(0, 64) } : {}), ...(a && Number.isInteger(a.hops) && a.hops >= 0 && a.hops <= 6 ? { hops: a.hops } : {}) });

const APP_TOOLS = Object.freeze([
  { name: 'app_read_work', description: 'Renat Table 앱 안 작품(노드·포트·연결·값·시퀀서)을 지금 그대로 읽음 — 앞서 app_apply_steps로 넣은 노드의 진짜 id도 여기서. 작품이 커서 다 못 실으면 온전한 JSON에 "partial"·"omitted"로 무엇을 뺐는지 적음(뺀 것은 지어내지 말 것) — focus(노드·트랙 id)+hops(0..6)로 그 둘레를 전문으로 다시 읽음', inputSchema: READ_SCHEMA },
  { name: 'app_apply_steps', description: 'Renat Table 앱 안 작품에 단계 몇 개를 **바로** 넣음(최종 JSON의 steps와 같은 말: add·connect·set·disconnect·code). 같은 검사를 거치고, 통과하면 실행 취소 한 칸으로 구조 화면·결과 화면에 바로 생김. 막히면 이유를 돌려줌(작품은 그대로). 새 노드의 "$별명"은 이 부름 안에서만 — 답에 진짜 id가 옴', inputSchema: { type: 'object', properties: { steps: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } } }, required: ['steps'] } },
  { name: 'app_recipe', description: 'FASTEST START: put a checked starter chain that already reaches Result audio+image into the work in ONE call (then adapt it). form-breath = law→3D form pulse, particles→form field, voice; swarm-voice = particles picture + coherence-driven voice; picture-voice = per-pixel picture + voice from one law; fm-form = law pushes 3D form, form energy drives FM. Optional law/voice/picture = your own expressions (graph.exprLanguage) replacing the defaults. Answer gives the real node ids.', inputSchema: { type: 'object', properties: { name: { type: 'string', enum: [...RECIPES] }, law: { type: 'string', maxLength: 2000 }, voice: { type: 'string', maxLength: 2000 }, picture: { type: 'string', maxLength: 2000 } }, required: ['name'] } },
  { name: 'app_music', description: 'SEQUENCER (arrangement) of the work in Renat Table — build beats/melodies as clips on an endless timeline, in ONE call per group of ops (atomic, one undo step; a rejected call changes nothing and says why). Time unit = beats (quarter notes); 4 beats = 1 bar. At 120 bpm one bar = 2 seconds = the shared COMMON PULSE cycle. ops: {op:"bpm",bpm} · {op:"track",preset:"kick|hat|snare|bass|chord|perc|lead|slice|empty",name?,as?} · {op:"pattern",track,steps} (the track base pattern; a track without clips loops it forever) · {op:"clip",track,start,length,steps?|notes?,content?,loop?,name?,as?} · {op:"move",track,clip,start?,to?} · {op:"resize",track,clip,length} · {op:"remove",track,clip} · {op:"loop",from,to}|{op:"loop",off:true} · {op:"rename",track,clip,name} · {op:"shift",clips:[{track,clip}],by?,tracks?} (move several clips together by beats and/or track rows, keeping their spacing) · {op:"dup",clips:[{track,clip}]} (duplicate several clips right after the group). steps = "x...X...x...x..." (x on, X accent, 16ths) or {hits:[0,4],accents?,length?,div?,pitch?:{"0":36,"4":[60,64]},prob?:{"3":0.5},offset?:{"3":0.2},vel?:{"3":90},gate?:{"3":0.3}} (prob = chance 0..1, offset = micro-timing -0.49..0.49 of a step, vel 1..127, gate 0.01..1 per step index). notes = [{at,dur,pitch,vel?}] in beats from the clip start (content = beats of one content loop, default = clip length). track/clip = real ids (app_read_work → sequencer) or "$alias" made with as in the same call. The answer returns the new ids and the whole sequencer as it is now. It plays through the app music engine (same audio as WAV export) and follows the world timeline.', inputSchema: { type: 'object', properties: { ops: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } } }, required: ['ops'] } },
]);

/** 지시문 한 줄(첫 짓기 · 앱 도구가 붙었을 때) */
const appNote = () => '- Renat Table itself (the work in the app): app_recipe({name, law?, voice?, picture?}) puts a checked starter chain that already sounds and shows in ONE call — use it FIRST so a real result exists within seconds, with your own expressions for the request; then app_read_work and app_apply_steps({steps}) (same step language as the final JSON, a few steps per call) to reshape, add and connect so it becomes the piece the request asks for — the starter is only a starting point, change or replace it freely. A rejected call changes nothing and tells you why — fix and call again. Nodes you put in this way are already in the work: the final JSON then holds only what is left (it may have "steps": []), and its "intent" may name those nodes by their real ids. For rhythm, melody or song form over time use app_music({ops}) — tracks and clips on the endless arrangement (beats; 120 bpm → 1 bar = 2 s = the common pulse); app_read_work shows it under "sequencer".';

/** 앱 안 작품 도구의 인자 검사(cm-policy.cjs checkCall과 callApp이 같이 부름 — CM-01) — 거절 글 또는 null */
function appArgsProblem(name, args) {
  if (name === 'app_read_work') return readProblem(args);
  if (name === 'app_recipe') return !args || !RECIPES.includes(args.name) ? `name: ${RECIPES.join(' | ')}` : null;
  if (name === 'app_music') { const ops = args && Array.isArray(args.ops) ? args.ops : null; return !ops || !ops.length || ops.length > 64 ? 'ops: 1~64개 배열이 필요해요' : null; }
  if (name !== 'app_apply_steps') return `모르는 도구: ${name}`;
  const steps = args && Array.isArray(args.steps) ? args.steps : null;
  return !steps || !steps.length || steps.length > 64 ? 'steps: 1~64개 배열이 필요해요' : null;
}

/** 도구 부름 — work: app-work-main.cjs의 { ask } · run.writes.app에 기록 */
async function callApp(name, args, work, run, rec, done) {
  const fail = (e) => ({ ok: false, error: e.message });
  const why = appArgsProblem(name, args); if (why) return done(why, true);
  if (name === 'app_read_work') { const r = await work.ask({ op: 'read', ...readArgs(args) }).catch(fail); return r.ok ? done(r.text) : done(r.error, true); }
  if (name === 'app_recipe') {
    const params = {};
    for (const k of ['law', 'voice', 'picture']) if (typeof args[k] === 'string' && args[k].trim()) params[k] = args[k].slice(0, 2000);
    const r = await work.ask({ op: 'recipe', name: args.name, params }).catch(fail);
    if (r.ok) run.writes.app.push({ at: rec.at, recipe: args.name });
    return r.ok ? done(r.text) : done(r.error, true);
  }
  if (name === 'app_music') {
    const ops = args.ops;
    const r = await work.ask({ op: 'music', ops }).catch(fail);
    if (r.ok) run.writes.app.push({ at: rec.at, music: ops.length });
    return r.ok ? done(r.text) : done(r.error, true);
  }
  const steps = args.steps;
  const r = await work.ask({ op: 'apply', steps }).catch(fail);
  if (r.ok) run.writes.app.push({ at: rec.at, steps: steps.length });
  return r.ok ? done(r.text) : done(r.error, true);
}

module.exports = { APP_TOOLS, RECIPES, callApp, appNote, appArgsProblem, READ_SCHEMA, readArgs, readProblem };
