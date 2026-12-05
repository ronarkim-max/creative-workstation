'use strict';
// 구독 CLI(Claude Code·Codex) 한 번 부르기 — connections.cjs에서 옮김(파일 크기 상한 · 동작 그대로) + AI-DEEP-01 · AI-ATTACH-01.
//
// AI-DEEP-01(사용자 2026-11-20 23:03 "작업 시간 너무 짧아 … 시간이 오래 걸리더라도 내가 명령한 거를 좀 깊게 생각해가지고 만들었으면 좋겠고"):
//   시작 화면 첫 짓기(deep)만 — Claude Code를 가장 깊은 생각(--effort max)으로, 기다리는 시간 상한 45분, 작업 순서(읽기 → 구상 → 짓기 → 확인 → 다듬기)를 지시문에.
//   그 밖의 부름(AI 요청 칸 등)은 지금 그대로(인자·시간 같음). 비용: 구독 CLI만 — 종량제 인증 변수는 여전히 지움(NO-PAID-API-01).
//   ASSUMPTION AI-DEEP-FLAGS: --effort·--tools·--restricted는 사용자 PC의 Claude Code 2.1.292 `claude --help`로 확인(11-20). 더 옛 CLI는 모르는 인자로 실패 → 이유가 카드에.
// AI-ATTACH-01(같은 원문 "이미 있는 프로젝트라던가 사진이나 영상 같은 거를 따로 첨부해가지고 클로드한테 설명을 해주면은 그걸 보고서 작업할 수 있게"):
//   첨부는 앱 관리 폴더의 **사본**(ai-attach.cjs)을 이 부름의 빈 임시 폴더 attach/ 안에 다시 복사해 둔다. Claude는 --restricted로 파일 도구가 그 작업 폴더에만
//   갇힌 Read·Glob·Grep만 받는다(셸·쓰기·웹 없음) — 그림(사진·영상의 장면)은 Read로 직접 본다.
const PAID = ['Bash', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'WebFetch', 'WebSearch', 'Task'];
const DEEP_TIMEOUT_MS = 45 * 60 * 1000;
const READ_TOOLS = 'Read,Glob,Grep';

/**
 * AI-TIME-5MIN-01(사용자 11-21 12:09 "테스트하는 중에는 45분이 아니라 5분 제한으로 해가지고 그 안에 만들게 하자. 퀄리티가 낮더라도."):
 * 화면이 이번 부름에 줄 시간(deepMs)을 넘김 → 그 시간 안에 끊고, 생각 깊이와 지시문의 시간 계획을 그 시간에 맞춤.
 * 생각 깊이: 7분 이하 medium · 20분 이하 high · 그 위 max (Claude Opus 최소 Medium — AGENTS.md 모델 결정).
 */
function deepMinutes(ms) { return Math.max(1, Math.round((ms || DEEP_TIMEOUT_MS) / 60000)) }
function effortFor(ms) { const m = deepMinutes(ms); return m <= 7 ? 'medium' : m <= 20 ? 'high' : 'max' }
/** 깊게 짓기 작업 순서(지시문에 덧붙임) — 앱이 확인하는 규칙은 그대로, 시간에 맞춰 생각·확인의 양을 정함 */
function deepNote(ms) {
  const m = deepMinutes(ms), short = m <= 7, answerBy = Math.max(1, m - (short ? 1 : 5))
  return [
    short
      ? `QUICK BUILD — you have only ${m} minutes in total. The person accepts lower quality to get a result in time. Make one solid, specific piece; do not polish.`
      : `DEEP BUILD — the person wants high quality and gives you up to ${m} minutes. Do not settle for the first idea.`,
    'Work in passes before you answer:',
    '1. Study: read the request word by word, every attached file in ./attach (open each image/frame with Read and look closely), and what is already in the programs (MCP read tools)' + (short ? ' — briefly.' : '.'),
    '2. Concept: decide what the piece should feel and do — its materials, motion, sound, how the media drive each other — concretely, for this request only (no generic demo).',
    '3. Build: make it specific to the request. Build IN PLACE as you go (LIVE-BUILD-01): app nodes with app_apply_steps a few steps at a time, the 3D scene with blender_execute_code in small pieces — the person watches each part appear in the app while you work. If a tool call fails, read its error and change the code; do not repeat the same failing call.',
    short ? 'FIRST MINUTE (required): call app_recipe once (fastest — a checked chain that already reaches Result audio and image; give your own law/voice/picture expressions for the request) or app_apply_steps with a small complete chain, so a real result exists even if time runs out. Then reshape it into the requested piece.' : '',
    short ? '4. Check once: read back what you built (scene info, errors) and fix only what is broken.' : '4. Check: read back what you built through the MCP tools (scene info, errors, objects) and compare with the request part by part.',
    short ? '5. No refine rounds.' : '5. Refine: fix what is weak, generic, broken or missing, then check again.',
    `Time budget: you MUST answer within about ${answerBy} minute${answerBy > 1 ? 's' : ''}${short ? '' : ' — at most two Check→Refine rounds'}. The app stops you at ${m} minutes; what you built in place stays, but only your JSON answer tells the person what you made, so always leave time for it.`,
    'Only then answer with the JSON (its steps hold only what is not already in the work; empty is fine if everything went in through app_apply_steps). Every claim in the summary must be true of what you built.',
  ].filter(Boolean).join('\n')
}
const DEEP_NOTE = deepNote(DEEP_TIMEOUT_MS)
/** SPEED-PAR-01: 다른 부름들이 바깥 프로그램을 동시에 짓는 동안 이 부름은 앱 안만 */
const PARALLEL_LINE = 'PARALLEL BUILD — other agents are building Blender, TouchDesigner, Pure Data and Max for this same request right now. You build ONLY inside Renat Table (app nodes via app_apply_steps and your JSON steps; rhythm/melody/song form via app_music — at 120 bpm one bar = the 2-second common pulse); do not add blender/td/pd/max steps. Make the app nodes that produce the shared signals (sound = an FM voice on node-result.audio, surface = a 3D form, swarm = particles on node-result.image) so the other programs can follow them. COMMON PULSE: unless the request names a speed, the shared speed is ONE cycle every 2 seconds (0.5 Hz) — drive your law expression with sin(2*pi*0.5*t) or the like so the app moves at the same speed as the other programs.'

/** Claude 인자: 지금 인자(ai-mcp-cli.claudeArgs) + deep이면 가장 깊은 생각 + 첨부가 있으면 작업 폴더에 갇힌 읽기 도구 */
function claudeArgsFor(base, mcp, opts) {
  const args = base(mcp);
  if (!opts || (!opts.deep && !opts.attach)) return args;
  const out = [...args];
  if (opts.deep) out.push('--effort', opts.part && !opts.whole ? 'medium' : effortFor(opts.deepMs)); // SPEED-PAR-01: 프로그램별 부름은 medium · ONE-AGENT-01 한 AI 짓기는 깊게
  if (opts.attach) {
    out.push('--restricted', '--tools', READ_TOOLS);
    const i = out.indexOf('--allowedTools');
    if (i >= 0) out[i + 1] = `${out[i + 1]},${READ_TOOLS}`; else out.push('--allowedTools', READ_TOOLS);
  }
  return out;
}

function createCliRun(ctx) {
  const { PROC, CLI_MODELS, maxBytes, extractJson, subscriptionOnlyEnv, STOPPED_TEXT, stops, aiMcpCli, CLI_TIMEOUT_MS } = ctx;
  return function runCliOnce(id, body, mcp, opts = {}) {
    const { spawn } = require('node:child_process'), os = require('node:os'), fsx = require('node:fs'), pathx = require('node:path');
    const dir = fsx.mkdtempSync(pathx.join(os.tmpdir(), 'cw-ai-'));
    let attachNote = '';
    if (opts.attach) { try { attachNote = opts.attach.stage(pathx.join(dir, 'attach')); } catch (e) { try { fsx.rmSync(dir, { recursive: true, force: true }); } catch { /* 임시 폴더 */ } return Promise.reject(new Error(`첨부를 준비하지 못했어요: ${e.message}`)); } }
    const sys = body.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const user = body.messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n\n');
    const prompt = `${sys}${mcp ? `\n\n${mcp.note}` : ''}${opts.part ? `\n\n${opts.part}` : opts.deep ? `\n\n${deepNote(opts.deepMs)}${opts.parallel ? `\n${PARALLEL_LINE}` : ''}` : ''}${attachNote ? `\n\n${attachNote}` : ''}\n\nAnswer with ONLY one JSON object (no prose, no code fence) that matches this JSON Schema:\n${JSON.stringify(body.format)}\n\nRequest:\n${user}\n`;
    const out = pathx.join(dir, 'last.txt');
    const args = id === 'cli:claude' ? claudeArgsFor(aiMcpCli.claudeArgs, mcp, opts) : ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--output-last-message', out, '-'];
    return new Promise((resolve, reject) => {
      // Windows는 .cmd(npm이 까는 claude·codex)를 셸로만 실행 — 셸은 인자를 따옴표로 묶지 않으므로 빈칸 있는 경로(사용자 이름에 빈칸)는 묶는다
      const win = PROC.platform === 'win32', q = (a) => (win && /[\s&()^|<>",]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a);
      const child = spawn(win ? q(CLI_MODELS[id].bin) : CLI_MODELS[id].bin, win ? args.map(q) : args, { cwd: dir, shell: win, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: subscriptionOnlyEnv(PROC.env) });
      let stdout = '', stderr = '', done = false;
      const finish = (err, v) => { if (done) return; done = true; clearTimeout(timer); stops.clear(stop); try { fsx.rmSync(dir, { recursive: true, force: true }); } catch { /* 임시 폴더 */ } if (err) reject(err); else resolve(v); };
      const limit = opts.deep ? (opts.deepMs || DEEP_TIMEOUT_MS) : mcp ? aiMcpCli.CLI_MCP_TIMEOUT_MS : CLI_TIMEOUT_MS;
      const timer = setTimeout(() => { child.kill(); finish(new Error(`${CLI_MODELS[id].label}가 ${limit / 1000}초 안에 답하지 않았어요`)); }, limit);
      const stop = () => { child.kill(); finish(new Error(STOPPED_TEXT)); }; stops.set(stop);
      child.stdout.on('data', (d) => { stdout += d; if (stdout.length > maxBytes * 4) { child.kill(); finish(new Error('AI 답이 너무 커요')); } });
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
  };
}

module.exports = { createCliRun, claudeArgsFor, deepNote, effortFor, PARALLEL_LINE, DEEP_NOTE, DEEP_TIMEOUT_MS, READ_TOOLS, PAID };
