/**
 * PICK-APPS-01(사용자 2026-11-21 12:07 "맨 처음에 시작할 때 블렌더 터디 퓨어데이터 맥스 중에서 뭘 사용할지 체크할 수 있게 하고"):
 * 첫 짓기·대화에서 쓸 바깥 프로그램을 사람이 고른다. 기본 = 'Claude가 알아서'(AUTO-OPEN-01 09:24 — 요청을 보고 Claude가 고름).
 * 고르면 고른 앱의 MCP 도구만 붙고, 안 고른 앱은 켜지도 않는다(desktop/ai-apps.cjs). 첫 짓기는 긴 부름 **전에** 고른 앱이 붙는지 보고,
 * 안 붙으면 카드에서 이유를 보이고 '빼고 계속'/'멈추기'를 묻는다(11-21 12:07: 45분을 기다렸는데 Max가 안 붙어 있었음).
 * 고른 것은 이 창 동안만 기억(sessionStorage · 작품 데이터 아님).
 */
import { useSyncExternalStore } from 'react'
import { aiBuild } from './ai-build-progress.ts'
import './ai-apps.css'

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
  /** 시험·재시작용 */
  reset() { choice = { auto: true, on: APP_KEYS }; ask = null; save(); emit() },
}
/** 대화·첫 짓기 요청에 붙일 조각 */
export const appsField = (): { apps?: AppKey[] } => { const p = aiApps.picked(); return p ? { apps: p } : {} }

type Bridge = { aiAppsCheck?: (apps?: AppKey[]) => Promise<{ status: string; apps: Partial<Record<AppKey, { ok: boolean; why: string }>> }> }
/**
 * 긴 부름 전 확인. 알아서면 묻지 않음. 고른 앱이 다 붙으면 그대로, 안 붙은 게 있으면 카드에서 물음 →
 * '빼고 계속' = 붙은 것만 · '멈추기'(또는 카드의 멈추기) = null.
 */
export async function precheckApps(bridge: Bridge | undefined): Promise<{ apps?: AppKey[] } | null> {
  const picked = aiApps.picked()
  if (!picked || !picked.some((k) => k !== 'music') || !bridge?.aiAppsCheck) return picked ? { apps: picked } : {} // 시퀀서는 앱 안이라 늘 붙음 — 묻지 않음
  aiBuild.step({ phase: 'apps' })
  const ext = picked.filter((k) => k !== 'music') // 시퀀서는 앱 안 — 확인할 것 없음
  const r = await bridge.aiAppsCheck(ext).catch((e: unknown) => ({ status: 'error', apps: Object.fromEntries(ext.map((k) => [k, { ok: false, why: e instanceof Error ? e.message : String(e) }])) as Partial<Record<AppKey, { ok: boolean; why: string }>> }))
  if (r.status === 'off') return { apps: picked }
  const missing = ext.filter((k) => !r.apps[k]?.ok).map((k) => ({ key: k, why: r.apps[k]?.why || '답이 없어요' }))
  if (!missing.length) return { apps: picked }
  const go = await new Promise<boolean>((res) => {
    let done = false
    const answer = (v: boolean) => { if (done) return; done = true; ask = null; off(); emit(); res(v) }
    const off = aiBuild.subscribe(() => { const s = aiBuild.get(); if (s.status !== 'running' || s.stopping) answer(false) })
    ask = { missing, answer }; emit()
  })
  return go ? { apps: picked.filter((k) => !missing.some((m) => m.key === k)) } : null
}

/** 시작 카드·대화 칸의 고르기 줄 */
export function AppsPick() {
  const c = useSyncExternalStore(aiApps.subscribe, aiApps.choice, aiApps.choice)
  return <fieldset className="ai-apps-pick" aria-label="쓸 프로그램">
    <legend>쓸 프로그램</legend>
    <label><input type="checkbox" checked={c.auto} onChange={(e) => aiApps.setAuto(e.target.checked)} /> Claude가 알아서</label>
    {APP_KEYS.map((k) => <label key={k} className={c.auto ? 'muted' : ''}><input type="checkbox" disabled={c.auto} checked={c.auto || c.on.includes(k)} onChange={() => aiApps.toggle(k)} /> {APP_NAMES[k]}</label>)}
    {!c.auto && !c.on.some((k) => k !== 'music') && <span className="muted">바깥 프로그램 없이 앱 안에서만</span>}
  </fieldset>
}

/** 짓기 카드 안: 고른 앱이 안 붙었을 때 묻기 */
export function AppsAsk() {
  const a = useSyncExternalStore(aiApps.subscribe, aiApps.pending, aiApps.pending)
  if (!a) return null
  return <div className="ai-apps-ask" role="alert" data-testid="ai-apps-ask">
    <p><b>고른 프로그램 중 지금 못 쓰는 것이 있어요</b> — 긴 짓기를 시작하기 전에 알려 드려요.</p>
    <ul>{a.missing.map((m) => <li key={m.key}><b>{APP_NAMES[m.key]}</b>: {m.why}</li>)}</ul>
    <div className="ai-build-actions"><button className="primary" onClick={() => a.answer(true)}>빼고 계속</button><button onClick={() => a.answer(false)}>멈추기</button></div>
  </div>
}
