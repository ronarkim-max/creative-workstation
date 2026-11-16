/**
 * AI-MODELS-02 — 모델 카드 목록(사용자 2026-11-16 10:07 "다른 ai 모델도 추가시키고 곳곳에 ai 활용이 가능하게").
 *
 * 무엇이 있나: archive 28(Laya 우선 전문 AI 포트폴리오)·DECISIONS AI-STRUCT-CORE의 후보 중 **로컬에서 돌 수 있는 것**을 카드로.
 * 설치 상태는 지어내지 않는다 — desktop(`cw:ai-models-status`)이 이 컴퓨터에서 실제로 찾은 것(Ollama 목록·구독 CLI·Laya /health)만 '설치됨'.
 * 내장(MAP-Elites·DDSP·규칙 라우터)은 앱 안 코드라 언제나 있음. 재료 모델은 '설치 전'(ai-materials.ts).
 *
 * 구조/결과 구분(AI-STRUCT-CORE): 'structure' = 구조(노드·식·값)를 내놓거나 뜯음 · 'route' = 고르기만(만들지 않음) · 'result' = 결과만(구조 없는 재료).
 */
import { MATERIAL_MODELS } from './ai-materials.ts'

/** AI-MODELS-02 역할: LLM(plan 구조 계획 · code 식/코드 · explain 설명) · LLM 아님(route 작업 유형·도구 고르기 · classify 짧은 분류) */
export type AiRole = 'plan' | 'code' | 'explain' | 'route' | 'classify'
export interface AiRoleState { pick: string; model: string | null; by: 'person' | 'default' | 'auto' | 'none'; why: string }
export interface AiModelsStatus {
  status: 'ok'; at: number
  models: { name: string; size: number | null; family: string | null }[]
  ollama: { status: 'ok' } | { status: 'off'; note: string }
  laya: { status: 'ok'; model: string } | { status: 'off'; note: string }
  roles: Record<AiRole, AiRoleState>
}

export type ModelKind = 'structure' | 'route' | 'result'
export type ModelState = 'installed' | 'builtin' | 'not-installed' | 'off'

export interface ModelCard {
  id: string
  label: string
  /** 이 모델이 맡을 수 있는 역할 */
  roles: AiRole[]
  kind: ModelKind
  license: string
  size: string
  /** 어디서 도나 */
  runs: 'ollama' | 'cli' | 'laya' | 'app' | 'not-installed'
  note: string
  state: ModelState
  /** 고를 때 쓰는 이름(desktop이 받는 값) — 고를 수 없으면 null */
  pickName: string | null
}

export const ROLE_LABEL: Record<AiRole, string> = { plan: '구조 계획(노드·연결·값·잇기)', code: '식·코드 쓰기', explain: '설명·요약', route: '작업 유형·도구 고르기', classify: '짧은 분류' }
export const ROLE_ORDER: AiRole[] = ['plan', 'code', 'explain', 'route', 'classify']
export const LLM_ROLES: AiRole[] = ['plan', 'code', 'explain']

/** 늘 있는 카드(찾기와 상관없이 목록에 보임 — 상태는 찾은 것으로 채움) */
const FIXED: Omit<ModelCard, 'state' | 'pickName'>[] = [
  { id: 'cli:claude', label: 'Claude (구독 · Claude Code CLI)', roles: ['plan', 'code', 'explain'], kind: 'structure', license: '구독(종량제 API 아님 — NO-PAID-API-01)', size: '원격', runs: 'cli', note: '읽기 전용 계획 모드 · 종량제 인증 변수를 지운 환경' },
  { id: 'cli:codex', label: 'GPT (구독 · Codex CLI)', roles: ['plan', 'code', 'explain'], kind: 'structure', license: '구독(종량제 API 아님)', size: '원격', runs: 'cli', note: '읽기 전용 샌드박스' },
  { id: 'laya', label: 'Laya (convaiinnovations/laya — 사용자 PC 실행기)', roles: ['route', 'classify'], kind: 'route', license: 'Apache 2.0', size: '421M(영어) · 322M(다국어) · 421M(typed-decisions)', runs: 'laya', note: 'LLM 아닌 고르기 모델 — 정해진 유형 중 하나를 고름(만들지 않음). integrations/laya/server.py가 127.0.0.1:8765에 띄움' },
  { id: 'rules', label: '규칙 라우터(앱 안 · Laya 아님)', roles: ['route'], kind: 'route', license: '앱 코드', size: '—', runs: 'app', note: 'Laya가 꺼졌을 때 대신 — 결정적·네트워크 없음' },
  { id: 'map-elites', label: 'MAP-Elites(앱 안 탐색)', roles: [], kind: 'structure', license: '앱 코드(원리 차용 — pyribs 코드 없음)', size: '—', runs: 'app', note: '점수 없이 성질 격자를 넓게 — 사람이 고친 값 그대로 유전자' },
  { id: 'ddsp', label: 'DDSP식 분석·재합성(앱 안 · 학습 없음)', roles: [], kind: 'structure', license: '앱 코드(원리 차용)', size: '—', runs: 'app', note: 'f0·배음·잡음 숫자 구조로 뜯음 — 신경망 DDSP 아님' },
]

/** Ollama 모델 이름 → 카드(설치된 것만 — 이름은 그대로, 역할은 이름으로 짐작: coder = 코드) */
function ollamaCard(m: { name: string; size: number | null; family: string | null }): ModelCard {
  const coder = /coder|code/i.test(m.name)
  return {
    id: m.name, label: `로컬 ${m.name}`, roles: coder ? ['code', 'plan', 'explain'] : ['plan', 'code', 'explain'], kind: 'structure',
    license: 'Ollama 모델 카드 확인(모델마다 다름)', size: [m.family, m.size ? `${(m.size / 1e9).toFixed(1)}GB` : null].filter(Boolean).join(' · ') || '—',
    runs: 'ollama', note: coder ? '이름에 coder — 식·코드에 먼저' : '로컬 · 비용·한도 없음', state: 'installed', pickName: m.name,
  }
}

/** 찾은 것(desktop) + 고정 카드 + 재료 모델 → 화면 목록. status가 없으면(브라우저·데스크톱 아님) 내장만 '있음' */
export function modelCards(status: AiModelsStatus | null): ModelCard[] {
  const names = new Set(status?.models.map((m) => m.name) ?? [])
  const fixed = FIXED.map((c): ModelCard => {
    const state: ModelState = c.runs === 'app' ? 'builtin' : c.runs === 'laya' ? (status?.laya.status === 'ok' ? 'installed' : 'off') : names.has(c.id) ? 'installed' : 'not-installed'
    const pickName = c.id === 'rules' ? 'rules' : state === 'installed' ? c.id : null
    return { ...c, label: c.id === 'laya' && status?.laya.status === 'ok' ? `Laya — ${status.laya.model}` : c.label, state, pickName }
  })
  const ollama = (status?.models ?? []).filter((m) => !m.name.startsWith('cli:')).map(ollamaCard)
  const materials = MATERIAL_MODELS.map((m): ModelCard => ({ id: m.id, label: m.label, roles: [], kind: 'result', license: m.license, size: '—', runs: 'not-installed', note: `${m.gives} — ${m.notStructure}`, state: 'not-installed', pickName: null }))
  return [...fixed.slice(0, 2), ...ollama, ...fixed.slice(2), ...materials]
}

/** 역할에 고를 수 있는 이름들('auto' 먼저) */
export function choicesFor(role: AiRole, cards: ModelCard[]): { value: string; label: string }[] {
  const out = [{ value: 'auto', label: '자동' }]
  for (const c of cards) if (c.pickName && c.roles.includes(role)) out.push({ value: c.pickName, label: c.label })
  return out
}

export const BY_LABEL: Record<'person' | 'default' | 'auto' | 'none', string> = { person: '사람이 고름', default: '기본 모델', auto: '자동', none: '없음' }
