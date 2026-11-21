'use strict';
/**
 * 앱 안 작품 MCP 도구(LIVE-BUILD-01 app_read_work·app_apply_steps — ai-mcp.cjs에서 옮김, 파일 크기 상한) + SPEED-SLIM-01 app_recipe.
 * SPEED-SLIM-01(사용자 2026-11-21 14:50 "작품 만드는 시간이 너무 느리니까 … 빨리빨리 할 수 있는 방법 생각해봐"): app_recipe = 결과(Result)의
 * 소리·그림까지 이미 닿는 검사된 시작 조각(app/src/loop/ai-recipes.ts)을 **한 번에** 넣음 — 화면이 같은 검사(planFromAI)·실행 취소 한 칸으로.
 * 이름 목록은 화면 쪽과 같아야 함(app/src/loop/ai-recipes.test.ts가 이 파일을 읽어 맞춰 봄).
 */
const RECIPES = Object.freeze(['form-breath', 'swarm-voice', 'picture-voice', 'fm-form']);

const APP_TOOLS = Object.freeze([
  { name: 'app_read_work', description: 'Renat Table 앱 안 작품(노드·포트·연결·값)을 지금 그대로 읽음 — 앞서 app_apply_steps로 넣은 노드의 진짜 id도 여기서', inputSchema: { type: 'object', properties: {} } },
  { name: 'app_apply_steps', description: 'Renat Table 앱 안 작품에 단계 몇 개를 **바로** 넣음(최종 JSON의 steps와 같은 말: add·connect·set·disconnect·code). 같은 검사를 거치고, 통과하면 실행 취소 한 칸으로 구조 화면·결과 화면에 바로 생김. 막히면 이유를 돌려줌(작품은 그대로). 새 노드의 "$별명"은 이 부름 안에서만 — 답에 진짜 id가 옴', inputSchema: { type: 'object', properties: { steps: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } } }, required: ['steps'] } },
  { name: 'app_recipe', description: 'FASTEST START: put a checked starter chain that already reaches Result audio+image into the work in ONE call (then adapt it). form-breath = law→3D form pulse, particles→form field, voice; swarm-voice = particles picture + coherence-driven voice; picture-voice = per-pixel picture + voice from one law; fm-form = law pushes 3D form, form energy drives FM. Optional law/voice/picture = your own expressions (graph.exprLanguage) replacing the defaults. Answer gives the real node ids.', inputSchema: { type: 'object', properties: { name: { type: 'string', enum: [...RECIPES] }, law: { type: 'string', maxLength: 2000 }, voice: { type: 'string', maxLength: 2000 }, picture: { type: 'string', maxLength: 2000 } }, required: ['name'] } },
]);

/** 지시문 한 줄(첫 짓기 · 앱 도구가 붙었을 때) */
const appNote = () => '- Renat Table itself (the work in the app): app_recipe({name, law?, voice?, picture?}) puts a checked starter chain that already sounds and shows in ONE call — use it FIRST so a real result exists within seconds, with your own expressions for the request; then app_read_work and app_apply_steps({steps}) (same step language as the final JSON, a few steps per call) to reshape, add and connect so it becomes the piece the request asks for — the starter is only a starting point, change or replace it freely. A rejected call changes nothing and tells you why — fix and call again. Nodes you put in this way are already in the work: the final JSON then holds only what is left (it may have "steps": []), and its "intent" may name those nodes by their real ids.';

/** 도구 부름 — work: app-work-main.cjs의 { ask } · run.writes.app에 기록 */
async function callApp(name, args, work, run, rec, done) {
  const fail = (e) => ({ ok: false, error: e.message });
  if (name === 'app_read_work') { const r = await work.ask({ op: 'read' }).catch(fail); return r.ok ? done(r.text) : done(r.error, true); }
  if (name === 'app_recipe') {
    if (!args || !RECIPES.includes(args.name)) return done(`name: ${RECIPES.join(' | ')}`, true);
    const params = {};
    for (const k of ['law', 'voice', 'picture']) if (typeof args[k] === 'string' && args[k].trim()) params[k] = args[k].slice(0, 2000);
    const r = await work.ask({ op: 'recipe', name: args.name, params }).catch(fail);
    if (r.ok) run.writes.app.push({ at: rec.at, recipe: args.name });
    return r.ok ? done(r.text) : done(r.error, true);
  }
  if (name !== 'app_apply_steps') return done(`모르는 도구: ${name}`, true);
  const steps = args && Array.isArray(args.steps) ? args.steps : null;
  if (!steps || !steps.length || steps.length > 64) return done('steps: 1~64개 배열이 필요해요', true);
  const r = await work.ask({ op: 'apply', steps }).catch(fail);
  if (r.ok) run.writes.app.push({ at: rec.at, steps: steps.length });
  return r.ok ? done(r.text) : done(r.error, true);
}

module.exports = { APP_TOOLS, RECIPES, callApp, appNote };
