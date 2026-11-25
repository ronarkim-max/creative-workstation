'use strict';
/**
 * CMO-CAND — 사용자 2026-11-26 06:0x "코드로 (권장)": 앱 안 Pd 쓰기·recipe·music을 Code Mode **후보**로(기존 app.work.apply 후보 구조를 넓힘 · 권한·검사 그대로).
 * 정본 기록: docs/working/CODE_MODE_OPT_CAPS_AUDIT_20261125.md 7절.
 *
 * 새 엔진·새 권한·새 도구 이름 없음 — 직접 길이 이미 주는 도구(app_recipe·app_music·pd_apply·pd_run_code·pd_create_*·pd_connect·pd_disconnect·
 * pd_clear_canvas)를 Code Mode 안에서만 **후보 판**으로 바꿔 씀(cm-write withWrites — 같은 id면 이 판이 이김):
 *  - 같은 공통 정책: lower(args) = 직접 길 도구 인자 → broker가 cm-policy checkCall(같은 함수)로 판정.
 *  - 작품에 바로 넣지 않음: recipe·music = run 후보(tx.staged · tx.music)에만 → 화면 cm-preview가 같은 검사(recipeSteps→planFromAI · applyMusicOps)로
 *    돌려 보기만. 앱 안 Pd = 직접 길과 **같은 거래 함수**(pd-app-tx appPdTx — 사전 검사(진짜 Pd)·적용·전후 비교·소리 검사)를 쓰되, 화면에 묻는
 *    'patch'·'set'만 이 run의 **후보 글**로 돌림(작품의 Pd 트랙은 그대로). 실시간 값(__send)은 후보에서 보내지 않음(소리가 바로 나가 되돌릴 수 없음).
 *  - 채택 = 화면 cm-commit이 작품 명령 **한 칸**(단계·시퀀서·Pd 글 · Blender·Max·TD 걸음과 runGrouped 한 칸) · 버림 = 후보만 버림(copy-only).
 *  - stale: Pd 패치는 작품 문서 안 → revision = 작품 revision(revisionApp 'app') · 채택 때 그 트랙 지금 글 = 시작 글(CAS).
 * 넣지 않음: pd_send_message·pd_set_dsp(external-side-effect — 소리가 바로 나감, 후보 개념 없음).
 */
const C = require('./cm-contract.cjs');
const { RECIPES } = require('./ai-mcp-app.cjs');
const { pdDirectFudi, pdLegacyOps } = require('./ai-mcp-pd.cjs');

const L = (timeoutMs, maxBytes = 140000) => ({ timeoutMs, maxBytes });
const base = (o) => Object.freeze({ version: '1.0.0', outputSchema: { type: ['object', 'array', 'string', 'number', 'null'] }, thread: 'app-main', provenance: 'app:cmo-cand', effect: 'write-owned', rollback: 'copy-only', routes: ['native'], limits: L(30000), ...o });
const ALIAS = { type: 'string', pattern: '^[A-Za-z0-9_-]{1,20}$' };
const EXPR = { type: 'string', maxLength: 2000 };
const SPEC = { type: 'object' };
/** 직접 길 Pd 만들기·잇기 도구(같은 이름 → 같은 patch-control 연산 pdLegacyOps) */
const PD_LEGACY = Object.freeze(['pd_create_object', 'pd_create_message', 'pd_create_comment', 'pd_create_floatatom', 'pd_create_bang', 'pd_create_toggle', 'pd_create_number_box', 'pd_create_slider', 'pd_connect', 'pd_disconnect', 'pd_clear_canvas']);
const MAX_MUSIC = 256;

const pdCap = (tool, o = {}) => base({ id: `pd.mcp.${tool.slice(3)}`, tool, app: 'pd', ownership: 'pd:track-candidate', revisionApp: 'app', inputSchema: { type: 'object' },
  description: `앱 안 Pd ${tool} — Code Mode에서는 후보 글에(직접 길과 같은 이름·인자 → 같은 patch-control 거래 · 작품 Pd 트랙은 채택 전 그대로 · 채택 = 실행 취소 한 칸)`, ...o });

const CAND_CAPS = Object.freeze([
  base({ id: 'app.recipe.apply', tool: 'app_recipe', app: 'app', ownership: 'app:work-candidate',
    inputSchema: { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string', enum: [...RECIPES] }, law: EXPR, voice: EXPR, picture: EXPR, as: ALIAS } },
    lower: (a) => ({ name: a.name, ...(a.law ? { law: a.law } : {}), ...(a.voice ? { voice: a.voice } : {}), ...(a.picture ? { picture: a.picture } : {}) }),
    example: 'await tools.call("app.recipe.apply", { name: "form-breath", law: "0.5 + 0.5 * sin(2 * pi * 0.5 * t)", as: "a" })  // 별명 $a-law·$a-form… (답 aliases)',
    description: '검사된 시작 조각(결과 소리·그림까지 닿는 단계 묶음 — 직접 app_recipe와 같은 단계)을 후보로(채택 전 작품 밖 · 같은 검사 planFromAI로 미리 보기 · as = 별명 앞말, 두 번 넣어도 안 겹침)' }),
  base({ id: 'app.music.apply', tool: 'app_music', app: 'app', ownership: 'app:work-candidate',
    inputSchema: { type: 'object', additionalProperties: false, required: ['ops'], properties: { ops: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'object' } } } },
    lower: (a) => ({ ops: a.ops }),
    example: 'await tools.call("app.music.apply", { ops: [{ op: "track", preset: "kick", as: "k" }, { op: "pattern", track: "$k", steps: "x...x...x...x..." }] })',
    description: '시퀀서(편곡) 연산 묶음(직접 app_music과 같은 말)을 후보로 — run 안 부름끼리 "$별명"이 이어짐 · 채택 = 작품 명령 한 칸(같은 편집 함수 applyMusicOps)' }),
  base({ id: 'pd.patch.apply', tool: 'pd_apply', app: 'pd', ownership: 'pd:track-candidate', revisionApp: 'app', limits: L(60000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['ops'], properties: { ops: { type: 'array', minItems: 1, maxItems: 20000 }, spec: SPEC } },
    lower: (a) => ({ ops: a.ops, ...(a.spec ? { spec: a.spec } : {}) }),
    example: 'await tools.call("pd.patch.apply", { ops: [{ op: "create", id: "o", text: "osc~ 220" }, { op: "create", id: "d", text: "dac~" }, { op: "connect", from: "o", outlet: 0, to: "d", inlet: 0 }] })',
    description: '앱 안 Pd 트랙에 patch-control 거래(직접 pd_apply와 같은 사전 검사·전후 비교·소리 검사)를 후보 글에 — 숫자 ref = 후보 글의 지금 상자 번호 · 채택 전 작품 Pd는 그대로 · __send는 후보에서 안 보냄' }),
  base({ id: 'pd.patch.code', tool: 'pd_run_code', app: 'pd', ownership: 'pd:track-candidate', revisionApp: 'app', limits: L(60000),
    inputSchema: { type: 'object', additionalProperties: false, required: ['code'], properties: { code: { type: 'string', minLength: 1, maxLength: 200000 }, spec: SPEC } },
    lower: (a) => ({ code: a.code, ...(a.spec ? { spec: a.spec } : {}) }),
    example: 'await tools.call("pd.patch.code", { code: "const o = obj(\'osc~ 220\', 20, 20); const d = obj(\'dac~\', 20, 80); connect(o, 0, d, 0)" })',
    description: '앱 안 Pd Code Mode 스크립트(직접 pd_run_code와 같은 격리 실행 → 같은 거래)를 후보 글에 — 상자 수백 개도 부름 1번' }),
  ...PD_LEGACY.map((t) => pdCap(t, t === 'pd_clear_canvas' ? { description: '앱 안 Pd 후보 글 비우기(상자를 뒤에서부터 지우는 같은 거래 · 채택 전 작품 Pd 그대로)' } : {})),
]);
for (const c of CAND_CAPS) { const e = C.capabilityErrors(c); if (e.length) throw new Error(`CMO-CAND ${c.id}: ${e.join(' · ')}`); }
const IDS = new Set(CAND_CAPS.map((c) => c.id));
const PD_IDS = new Set(CAND_CAPS.filter((c) => c.app === 'pd').map((c) => c.id));

/** 지금 연결에서 쓸 수 있나 — Pd 후보는 작품 화면(app)도 있어야(후보 글 미리 보기·채택이 작품 명령) · pd_create_* 등은 그 부름 Pd 도구 목록에 있을 때만(직접 길과 같게) */
function candConnected(c, av = {}) {
  if (c.app === 'app') return !!(av.app && av.app.ok);
  if (!(av.pd && av.pd.ok && av.app && av.app.ok)) return false;
  if (c.tool === 'pd_apply' || c.tool === 'pd_run_code') return true;
  return Array.isArray(av.pd.tools) && av.pd.tools.includes(c.tool);
}

/**
 * Pd 후보 쓰기 하나. pd = { ask }(화면 Pd 질문 — pd-main) · app = { ask }(화면 cm- 질문) · tx = run 상태(tx.pd = { base, patch, track, calls })
 * pdTx = 거래 함수(기본 pd-app-tx appPdTx — 직접 길과 같은 것) · verify = 소리 검사(pd.patch.*만 — 직접 길과 같게; 만들기·잇기 도구는 없음)
 */
async function pdCandidate({ cap, lowered, tx, pd, app, pdTx, verify, stagedFor }) {
  let ops, code;
  if (cap.tool === 'pd_apply') ops = lowered.ops;
  else if (cap.tool === 'pd_run_code') code = lowered.code;
  else if (cap.tool !== 'pd_clear_canvas') {
    const f = pdDirectFudi(cap.tool, lowered);
    if (f.error) return C.failed(null, 'native', C.CODES.SCHEMA, f.error, false);
    ops = pdLegacyOps(cap.tool, lowered);
  }
  let pending;
  const ask = async (q) => {
    if (q.op === 'patch') {
      if (!tx.pd) {
        const r = await pd.ask({ op: 'patch' });
        if (!r || !r.ok) return r || { ok: false, error: '화면 답 없음' };
        tx.pd = { base: String(r.patch || ''), patch: String(r.patch || ''), track: r.track || null, calls: 0 };
      }
      return { ok: true, patch: tx.pd.patch, track: tx.pd.track };
    }
    if (q.op === 'set') { if (q.expect !== tx.pd.patch) return { ok: false, error: '후보 글이 그새 바뀌었어요' }; pending = String(q.patch); return { ok: true, track: tx.pd.track }; }
    return pd.ask(q); // probe(앱 안 Pd에 돌려 본 구조 — pd-serve가 있으면 거래가 그것을 씀)
  };
  if (cap.tool === 'pd_clear_canvas') { // 같은 거래: 후보 글의 상자를 뒤에서부터 지움
    const cur = await ask({ op: 'patch' }); if (!cur || !cur.ok) return C.failed(null, 'native', C.CODES.TOOL_ERROR, String((cur && cur.error) || '화면 답 없음'), true);
    const g = await ask({ op: 'probe', patch: cur.patch });
    let n = 0; try { n = JSON.parse(g.graph).objects.length; } catch { return C.failed(null, 'native', C.CODES.TOOL_ERROR, `후보 글 구조를 못 읽음: ${(g && g.error) || ''}`, true); }
    if (!n) return C.ok(null, 'native', { staged: false, note: '후보 글이 이미 비었어요' });
    ops = Array.from({ length: n }, (_, i) => ({ op: 'delete', ref: n - 1 - i }));
  }
  const r = await pdTx({ ask, inject: null, ...(code !== undefined ? { code } : { ops }), spec: lowered.spec, verify: cap.tool === 'pd_apply' || cap.tool === 'pd_run_code' ? verify : null, label: `Code Mode 후보 · ${cap.id}` });
  const view = { ok: r.ok, phase: r.phase, errors: r.errors, warnings: r.warnings, diff: r.diff, created: r.created, engine: r.engine, objects: r.objects, verify: r.verify,
    ...(r.sends ? { sends: { sent: 0, of: r.sends.of, note: '후보에서는 실시간 값(__send)을 보내지 않음 — 소리가 바로 나가 되돌릴 수 없어서' } } : {}) };
  if (!r.ok) return C.failed(null, 'native', C.CODES.TOOL_ERROR, `후보에 안 넣었어요(후보 글 그대로 · ${r.phase}): ${(r.errors || []).join(' · ').slice(0, 600)}`, false, { data: view });
  if (pending === undefined || pending === tx.pd.patch) return C.ok(null, 'native', { staged: false, committed: false, note: '후보 글이 그대로예요', ...view });
  // 화면이 같은 검사(pdProblems·CAS 꼴)로 지금까지의 후보 전체를 돌려 봄 — 통과해야 후보 글을 바꿈
  const pv = await app.ask({ op: 'cm-preview', ...stagedFor({ pd: { patch: pending, expect: tx.pd.base, track: tx.pd.track } }) });
  if (!pv || !pv.ok) return C.failed(null, 'native', C.CODES.TOOL_ERROR, `후보에 안 넣었어요(후보 글 그대로): ${(pv && pv.error) || '화면 답 없음'}`, false, { data: view });
  tx.pd.patch = pending; tx.pd.calls++;
  return C.ok(null, 'native', { staged: true, committed: false, candidateChars: pending.length, ...view });
}

module.exports = { CAND_CAPS, IDS, PD_IDS, PD_LEGACY, MAX_MUSIC, candConnected, pdCandidate };
