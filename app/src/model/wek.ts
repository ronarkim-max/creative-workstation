/**
 * WEK-01 "배운 대응"(Wekinator식 대화형 기계학습 — R. Fiebrink, Wekinator 2009~): 사람이 **입력 예 → 출력 예**를 보여 주고 바로 학습·실행·고친다.
 * 이 파일은 작품 문서 안에 저장되는 모양과 그 검사만 담는다(학습·실행 계산은 loop/wek-learn.ts — 모델 층은 계산을 몰라도 됨).
 *
 * 구조를 뜯을 수 있게(AI-STRUCT-CORE): 예 목록·고른 학습 방식·학습 결과(정규화 범위·가중치)가 **전부 작품 안 숫자**로 남는다.
 * 사람이 예를 지우고 고치고, 가중치까지 직접 고칠 수 있고(검사 통과하면), 모든 바꿈은 명령 `node.wek.set` 한 번 = 실행 취소 한 칸.
 * 예가 바뀌면 학습 결과는 버린다(낡은 가중치로 다른 대응을 하는 척하지 않음) — 다시 학습을 눌러야 함(Wekinator와 같음).
 */
export type WekAlgo = 'knn' | 'linear' | 'mlp'
export const WEK_ALGOS: readonly WekAlgo[] = ['knn', 'linear', 'mlp']
export const WEK_ALGO_LABEL: Record<WekAlgo, string> = { knn: '가까운 예(kNN)', linear: '선형 회귀', mlp: '작은 신경망(MLP)' }
export const WEK_LIMITS = { inputs: 2, examples: 200, k: 16, hidden: 16, epochs: 4000 } as const

export interface WekExample { x: number[]; y: number }
/** 학습 결과(정규화 범위는 언제나 · 방식마다 그 가중치). n = 학습한 예 수(검사용) */
export interface WekModel { algo: WekAlgo; n: number; lo: number[]; hi: number[]; w?: number[]; b?: number; w1?: number[][]; b1?: number[]; w2?: number[]; b2?: number }
export interface WekSpec {
  algo: WekAlgo
  /** 쓰는 입력 수(포트 x, y 중 앞에서부터) */
  inputs: number
  examples: WekExample[]
  /** kNN 이웃 수 */
  k: number
  /** MLP 숨은 칸 수 */
  hidden: number
  /** MLP 시작 가중치 시드(같은 예·같은 시드 = 같은 결과) */
  seed: number
  model?: WekModel
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const nums = (v: unknown, n?: number) => Array.isArray(v) && v.every(fin) && (n === undefined || v.length === n)
const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi

/** 문서에 들어갈 수 있는가 — 틀리면 무엇이 틀렸는지(한 줄), 맞으면 null */
export function wekProblem(s: unknown): string | null {
  if (!s || typeof s !== 'object') return '모양이 아니에요'
  const w = s as Record<string, unknown>
  const extra = Object.keys(w).filter((k) => !['algo', 'inputs', 'examples', 'k', 'hidden', 'seed', 'model'].includes(k))
  if (extra.length) return `모르는 칸: ${extra.join(', ')}`
  if (!WEK_ALGOS.includes(w.algo as WekAlgo)) return `학습 방식은 ${WEK_ALGOS.join('·')} 중 하나`
  if (!int(w.inputs, 1, WEK_LIMITS.inputs)) return `입력 수는 1~${WEK_LIMITS.inputs}`
  if (!int(w.k, 1, WEK_LIMITS.k)) return `이웃 수는 1~${WEK_LIMITS.k}`
  if (!int(w.hidden, 1, WEK_LIMITS.hidden)) return `숨은 칸은 1~${WEK_LIMITS.hidden}`
  if (!int(w.seed, 0, 2 ** 31 - 1)) return '시드는 0 이상 정수'
  if (!Array.isArray(w.examples) || w.examples.length > WEK_LIMITS.examples) return `예는 ${WEK_LIMITS.examples}개까지`
  const n = w.inputs as number
  for (const [i, e] of (w.examples as unknown[]).entries()) {
    const ex = e as Record<string, unknown> | null
    if (!ex || typeof ex !== 'object' || Object.keys(ex).some((k) => k !== 'x' && k !== 'y') || !nums(ex.x, n) || !fin(ex.y)) return `${i + 1}번째 예: 입력 ${n}개와 출력 숫자 하나`
  }
  if (w.model === undefined) return null
  const m = w.model as Record<string, unknown>
  if (!m || typeof m !== 'object' || m.algo !== w.algo) return '학습 결과의 방식이 지금 방식과 달라요'
  if (!int(m.n, 1, WEK_LIMITS.examples) || m.n !== (w.examples as unknown[]).length) return '학습 결과가 지금 예 수와 맞지 않아요(다시 학습)'
  if (!nums(m.lo, n) || !nums(m.hi, n)) return '정규화 범위는 입력 수만큼'
  if (w.algo === 'linear' && (!nums(m.w, n) || !fin(m.b))) return '선형 가중치는 입력 수만큼 + 치우침'
  if (w.algo === 'mlp') {
    const h = w.hidden as number
    if (!Array.isArray(m.w1) || m.w1.length !== h || !m.w1.every((r) => nums(r, n)) || !nums(m.b1, h) || !nums(m.w2, h) || !fin(m.b2)) return `신경망 가중치 모양: 숨은 칸 ${h} × 입력 ${n}`
  }
  return null
}
