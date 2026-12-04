/**
 * PICK-APPS-01 고른 프로그램 상태(화면 없는 부분) — ai-apps.tsx에서 떼어냄(CM-SEQ-LINK-01: cm-work.ts가 데스크톱 Node 시험에서도
 * 진짜로 읽히므로 .tsx·css를 끌어오지 않게). 고른 것은 이 창 동안만 기억(sessionStorage · 작품 데이터 아님).
 */
// SEQ-LINK-01(사용자 12-04 12:37 "우리 음악 프로그램도 선택하게"): music = 앱 안 음악 시퀀서(바깥 앱이 아님 — 늘 붙음 · 고르면 AI가 반드시 시퀀서로 음악을 짓고 다른 프로그램과 이음)
export type AppKey = 'music' | 'blender' | 'td' | 'pd' | 'max'
export const APP_KEYS: readonly AppKey[] = ['music', 'blender', 'td', 'pd', 'max']
export const APP_NAMES: Record<AppKey, string> = { music: 'Renat 음악(시퀀서)', blender: 'Blender', td: 'TouchDesigner', pd: 'Pure Data', max: 'Max' }
type Choice = { auto: boolean; on: readonly AppKey[] }
const KEY = 'cw.ai-apps'

function load(): Choice {
  try {
    const v = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? 'null') as Partial<Choice> | null
    if (v && typeof v.auto === 'boolean' && Array.isArray(v.on)) return { auto: v.auto, on: APP_KEYS.filter((k) => v.on!.includes(k)) }
  } catch { /* 저장소를 못 쓰면 기본 */ }
  return { auto: true, on: APP_KEYS }
}
let choice: Choice = load()
type Ask = { missing: { key: AppKey; why: string }[]; answer: (go: boolean) => void }
let ask: { missing: { key: AppKey; why: string }[]; answer: (go: boolean) => void } | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const save = () => { try { globalThis.sessionStorage?.setItem(KEY, JSON.stringify(choice)) } catch { /* 이 창 메모리만 */ } }

export const aiApps = {
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  choice: (): Choice => choice,
  /** 부름에 실을 값: 알아서면 undefined(예전처럼) */
  picked: (): AppKey[] | undefined => (choice.auto ? undefined : [...choice.on]),
  setAuto(auto: boolean) { choice = { ...choice, auto }; save(); emit() },
  toggle(k: AppKey) { choice = { ...choice, on: APP_KEYS.filter((x) => (x === k ? !choice.on.includes(k) : choice.on.includes(x))) }; save(); emit() },
  pending: () => ask,
  /** 확인 카드 묻기 설정·지우기(ai-apps.tsx precheckApps) */
  setAsk(a: Ask | null) { ask = a; emit() },
  /** 시험·재시작용 */
  reset() { choice = { auto: true, on: APP_KEYS }; ask = null; save(); emit() },
}
/** 대화·첫 짓기 요청에 붙일 조각 */
export const appsField = (): { apps?: AppKey[] } => { const p = aiApps.picked(); return p ? { apps: p } : {} }
