'use strict';
// AI-MODELS-02(사용자 2026-11-16 10:07 "다른 ai 모델도 추가시키고 곳곳에 ai 활용이 가능하게 · ai와 완벽한 협업"):
// 이 컴퓨터에 **실제로 있는** AI(Ollama 모델 · 구독 CLI Claude Code/Codex · 사용자가 띄운 Laya)를 찾아, 역할마다 무엇을 쓸지 정한다.
//  - 역할(LLM): plan(구조 계획 — 노드·연결·값 제안·잇기) · code(식·코드 작성) · explain(설명·요약)
//  - 역할(LLM 아님): route(작업 유형·도구 고르기 — Laya, 없으면 규칙 라우터) · classify(짧은 분류 — Laya, 없으면 없음)
//  - 사람이 역할마다 모델을 고를 수 있다(앱 설정 파일 — 작품 데이터 아님). 고르지 않은 역할은 '자동'.
//  - 자동: 사람이 기본 모델을 직접 고른 적이 있으면 그것. 아니면
//    · plan(구조 짓기) = **Claude Code CLI(구독)** 가 이 컴퓨터에 있으면 그것 — AI-AUTO-PLAN-CLI(사용자 결정 2026-11-18 "구조 짓기만 Claude Code (권장)":
//      PC 실측 구조 짓기 4과제 Claude Code 4/4 · Codex 4/4 · 로컬 qwen3:4b 1/4 · gpt-oss:20b 0/4 — docs/working/AI_MODEL_COMPARE_20261117.md). 구독 사용량을 씀(종량제 아님) — 화면에 그렇게 적음.
//      Claude Code CLI가 없으면 아래 예전 순서로 넘어가고 까닭 글에 "Claude Code CLI 없음"을 적는다(조용히 바꾸지 않음).
//    · code · explain = 예전 그대로(ASSUMPTION AI-AUTO-LOCAL): **이 컴퓨터의 Ollama 모델 중** 역할에 맞는 것(code = 이름에 coder가 있는 것, 없으면 가장 큰 것 · explain = 가장 작은 것 ·
//      plan에서 넘어왔을 때 = 가장 큰 것). Ollama 모델이 없을 때만 구독 CLI(Claude → Codex). 사람이 고르면 언제나 그대로 씀.
//  - 찾은 결과(스냅숏)가 없으면 아무것도 바꾸지 않는다(연결 모듈의 기존 기본 모델) — 찾기는 화면이 'AI 모델' 칸을 열 때·사람이 다시 찾을 때만(네트워크는 127.0.0.1).
//  - 종량제 API는 여기서 다루지 않는다: LLM 호출은 connections.cjs의 기존 길(구독 CLI는 종량제 인증 변수를 지운 환경, NO-PAID-API-01).
const fs = require('node:fs');
const path = require('node:path');

const LLM_ROLES = Object.freeze(['plan', 'code', 'explain']);
const OTHER_ROLES = Object.freeze(['route', 'classify']);
const ROLES = Object.freeze([...LLM_ROLES, ...OTHER_ROLES]);
/** 앱의 AI 부르기(connections.cjs) → 역할 */
const ASK_ROLE = Object.freeze({ askLocalAI: 'plan', askLocalAIPlan: 'plan', askLocalAIRoutes: 'plan' });
const MODEL_NAME = /^[\w.:/@+-]{1,100}$/;
/** 구조 짓기(plan) 자동 기본 — AI-AUTO-PLAN-CLI */
const PLAN_CLI = 'cli:claude';

/** "14.8B" → 14.8e9, 없으면 바이트 크기로 */
function paramsOf(m) {
  const p = typeof m.family === 'string' ? /^([\d.]+)\s*([BM])$/i.exec(m.family.trim()) : null;
  if (p) return Number(p[1]) * (p[2].toUpperCase() === 'B' ? 1e9 : 1e6);
  return typeof m.size === 'number' ? m.size : 0;
}

/** 자동 고르기 — 순수 함수(시험용으로 내보냄). snap = {models:[{name,size,family}], laya:{status,model}} */
function autoPick(role, snap) {
  if (role === 'route') return snap.laya && snap.laya.status === 'ok' ? { model: 'laya', why: `Laya(${snap.laya.model}) 켜짐` } : { model: 'rules', why: 'Laya 꺼짐 → 규칙 라우터(Laya 아님)' };
  if (role === 'classify') return snap.laya && snap.laya.status === 'ok' ? { model: 'laya', why: `Laya(${snap.laya.model}) 켜짐` } : { model: null, why: 'Laya 꺼짐 — 분류 모델 없음' };
  const has = (n) => snap.models.some((m) => m.name === n);
  if (role === 'plan' && has(PLAN_CLI)) return { model: PLAN_CLI, why: '구조 짓기는 Claude Code(구독 사용량 · 종량제 아님) — 사용자 결정 2026-11-18' };
  // AI-DEFAULT-CLAUDE(사용자 11-19 18:01): 설명·코드도 Claude Code가 있으면 먼저(사람이 고른 것은 위에서 이미 우선)
  if (has(PLAN_CLI)) return { model: PLAN_CLI, why: 'Claude Code가 있어서 기본으로 씀(구독 사용량 · 종량제 아님) — 사용자 11-19' };
  const pre = 'Claude Code CLI 없음 → ';
  const local = snap.models.filter((m) => !m.name.startsWith('cli:'));
  if (local.length) {
    const bySize = [...local].sort((a, b) => paramsOf(a) - paramsOf(b) || a.name.localeCompare(b.name));
    if (role === 'explain') return { model: bySize[0].name, why: '이 컴퓨터 Ollama 중 가장 작은 것(빠른 설명)' };
    if (role === 'code') { const coder = bySize.filter((m) => /coder|code/i.test(m.name)).at(-1); if (coder) return { model: coder.name, why: '이름에 coder가 있는 Ollama 모델' }; }
    return { model: bySize.at(-1).name, why: `${pre}이 컴퓨터 Ollama 중 가장 큰 것(${role === 'code' ? 'coder 모델 없음' : '구조 계획'})` };
  }
  const cli = ['cli:claude', 'cli:codex'].find((n) => snap.models.some((m) => m.name === n));
  return cli ? { model: cli, why: `${pre}Ollama 모델 없음 → 구독 CLI(종량제 아님)` } : { model: null, why: '이 컴퓨터에서 찾은 AI 없음' };
}

/**
 * io.cliNames(선택 · 동기): 이 컴퓨터에 있는 구독 CLI 이름들 — 아직 찾기 전(AI 모델 칸을 연 적 없음)에도 구조 짓기 기본이 Claude Code가 되게(한 번만 물음)
 * @param {{ storeFile: string, cliNames?: () => string[], listModels: () => Promise<{models:any[], status?:string, note?:string}>, layaHealth: () => Promise<{status:string, model?:string, note?:string}>, now?: () => number }} io
 */
function createAiModels(io) {
  const now = io.now || Date.now;
  let roles = {};
  try {
    const j = JSON.parse(fs.readFileSync(io.storeFile, 'utf8'));
    if (j && j.version === 1 && j.roles && typeof j.roles === 'object') for (const r of ROLES) if (typeof j.roles[r] === 'string' && MODEL_NAME.test(j.roles[r])) roles[r] = j.roles[r];
  } catch { /* 처음 — 모두 자동 */ }
  let cliKnown = null; // 찾기 전 한 번만 물은 구독 CLI 이름들
  let snap = null; // 마지막으로 찾은 것(없으면 자동 고르기를 하지 않음)

  function save() {
    fs.mkdirSync(path.dirname(io.storeFile), { recursive: true });
    const tmp = `${io.storeFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, roles }, null, 1));
    fs.renameSync(tmp, io.storeFile);
  }

  async function detect() {
    const [m, l] = await Promise.all([
      io.listModels().catch((e) => ({ models: [], status: 'off', note: String(e && e.message || e) })),
      io.layaHealth().catch((e) => ({ status: 'off', note: String(e && e.message || e) })),
    ]);
    const models = (Array.isArray(m && m.models) ? m.models : []).filter((x) => x && typeof x.name === 'string' && MODEL_NAME.test(x.name));
    snap = { at: now(), models, ollama: m && m.status === 'off' ? { status: 'off', note: m.note || '' } : { status: 'ok' }, laya: l && l.status === 'ok' ? { status: 'ok', model: String(l.model || 'laya').slice(0, 100) } : { status: 'off', note: String((l && l.note) || '').slice(0, 300) } };
    return snap;
  }

  /** 역할 → {model, by:'person'|'default'|'auto'|'none', why}. def = connections.cjs의 기본 모델(사람이 직접 골랐는지 포함) */
  function resolveRole(role, def) {
    if (!ROLES.includes(role)) throw new RangeError(`unknown AI role: ${role}`);
    const pick = roles[role];
    const installed = (name) => !snap || name === 'rules' || (name === 'laya' ? snap.laya.status === 'ok' : snap.models.some((m) => m.name === name));
    if (pick && installed(pick)) return { model: pick, by: 'person', why: '사람이 고름' };
    const note = pick ? `사람이 고른 ${pick}이(가) 지금 없음 → ` : '';
    if (LLM_ROLES.includes(role) && def && def.byPerson) return { model: def.chosen, by: 'default', why: `${note}사람이 고른 기본 모델` };
    if (!snap && LLM_ROLES.includes(role)) {
      if (cliKnown === null) { try { cliKnown = io.cliNames ? io.cliNames().filter((n) => typeof n === 'string') : []; } catch { cliKnown = []; } }
      if (cliKnown.includes(PLAN_CLI)) return { model: PLAN_CLI, by: 'auto', why: `${note}구조 짓기는 Claude Code(구독 사용량 · 종량제 아님) — 사용자 결정 2026-11-18` };
    }
    if (!snap) return LLM_ROLES.includes(role) ? { model: def ? def.chosen : null, by: 'default', why: `${note}아직 찾지 않음 → 기본 모델` } : { model: role === 'route' ? 'rules' : null, by: 'default', why: `${note}아직 찾지 않음` };
    const a = autoPick(role, snap);
    return { model: a.model, by: a.model ? 'auto' : 'none', why: note + a.why };
  }

  return {
    ROLES, detect,
    /** connections.cjs가 부름: (역할, 기본) → 모델 이름(없으면 null → 기본 그대로) */
    resolve: (role, def) => { try { return resolveRole(role, def).model; } catch { return null; } },
    resolveRole,
    /** 화면: 찾기(fresh면 다시) + 역할마다 지금 무엇을 쓰는지 */
    async status(input, def) {
      if (input && input.fresh === true || !snap) await detect();
      return { status: 'ok', at: snap.at, models: snap.models, ollama: snap.ollama, laya: snap.laya, roles: Object.fromEntries(ROLES.map((r) => [r, { pick: roles[r] || 'auto', ...resolveRole(r, def) }])) };
    },
    /** 사람이 역할의 모델을 고름('auto' = 자동으로 되돌림). 지금 찾은 목록에 없는 이름은 거절 */
    async setRole(input, def) {
      if (!input || typeof input !== 'object' || Object.keys(input).sort().join() !== 'model,role') throw new TypeError('AI role choice must be {role, model}');
      const { role, model } = input;
      if (!ROLES.includes(role)) throw new RangeError(`unknown AI role: ${role}`);
      if (typeof model !== 'string' || !MODEL_NAME.test(model)) throw new TypeError('model must be a model name');
      if (model === 'auto') delete roles[role];
      else {
        if (!snap) await detect();
        const ok = LLM_ROLES.includes(role) ? snap.models.some((m) => m.name === model) : role === 'route' ? model === 'rules' || (model === 'laya' && snap.laya.status === 'ok') : model === 'laya' && snap.laya.status === 'ok';
        if (!ok) throw new RangeError(`${model} is not available for ${role} on this computer`);
        roles[role] = model;
      }
      save();
      return { role, pick: roles[role] || 'auto', ...resolveRole(role, def) };
    },
  };
}

module.exports = { createAiModels, autoPick, ROLES, LLM_ROLES, ASK_ROLE, PLAN_CLI };
