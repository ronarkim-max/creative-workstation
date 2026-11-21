import { useEffect, useState, useSyncExternalStore } from 'react'
import { externalBlender } from '../loop/external-blender.ts'
import { appRunStore, RUN_STATE_TEXT, type RunApp } from '../loop/app-run.ts'
import { TdAuthRow } from './td-auth-row.tsx'

const APPS: { app: RunApp; label: string }[] = [{ app: 'touchdesigner', label: 'TouchDesigner' }, { app: 'blender', label: 'Blender' }, { app: 'max', label: 'Max' }]

/**
 * APP-RUN-01(사용자 2026-11-16 07:41 "앱은 백그라운드에서 실행·연결을 유지해"): 외부 앱을 최소화 창으로 켜 두고 지키기.
 * 켜기는 사람이 누를 때만(처음 한 번) — 그 뒤로는 데스크톱이 연결을 지키고, 끊기면 다시 잇고, 앱이 꺼졌으면 다시 켬.
 * '지키기 멈춤'도 앱을 끄지 않음(저장 안 된 작업 보호 — 끄려면 그 앱 창을 닫음). 편집 탭은 여기와 무관(구조 화면의 '세부 수정').
 */
export function AppRunPanel() {
  const c = window.creativeConnections
  const list = useSyncExternalStore(appRunStore.subscribe, appRunStore.get)
  const [note, setNote] = useState('')
  const outsideOn = useSyncExternalStore(externalBlender.subscribe, externalBlender.get) // BLEND-ALL-01: 따로 설치한 Blender는 켰을 때만
  // AUTO-OPEN-01(사용자 11-21 09:26): 앱 켤 때 TD·Max도 뒤에서 켜기 — 기본 켬 · 끌 수 있음
  const [auto, setAuto] = useState<boolean | null>(null)
  useEffect(() => { let live = true; void c?.appAutoGet?.().then((r) => { if (live) setAuto(r.on) }).catch(() => null); return () => { live = false } }, [c])
  if (!c?.appRunStart) return <p className="muted">외부 앱을 뒤에서 켜 두기는 데스크톱 앱에서만 돼요.</p>
  return <section className="app-run" aria-label="외부 앱 뒤에서 실행">
    <h4>뒤에서 실행·연결 유지</h4>
    {auto !== null && <label className="app-run-auto"><input type="checkbox" checked={auto} onChange={(e) => { const on = e.currentTarget.checked; setAuto(on); void c.appAutoSet?.({ on }).then((r) => setNote(r.status === 'saved' ? (on ? '다음에 앱을 켜면 TD·Max도 뒤에서 켜요' : 'TD·Max는 직접 켤 때만') : (r.detail ?? r.status))) }} /> 앱 켤 때 TD·Max도 켜기</label>}
    <ul>{APPS.filter(({ app }) => app !== 'blender' || outsideOn).map(({ app, label }) => {
      const s = list.find((x) => x.app === app), state = s?.state ?? 'off', watching = state !== 'off'
      return <li key={app} data-app={app} data-state={state}>
        <strong>{label}</strong> <span role="status" aria-label={`${label} 실행 상태`}>{RUN_STATE_TEXT[state]}</span>
        {s?.detail && <small> · {s.detail}</small>}
        {!watching || state === 'failed'
          ? <button onClick={async () => { const r = await c.appRunStart!({ app }).catch((e: unknown) => ({ status: String(e instanceof Error ? e.message : e) })); setNote(`${label}: ${r.status}`) }} title={s?.background}>{label} 뒤에서 켜기</button>
          : <button onClick={async () => { const r = await c.appRunStop!({ app }); setNote(r.detail ?? `${label}: ${r.status}`) }}>{label} 지키기 멈춤</button>}
      </li>
    })}</ul>
    <TdAuthRow />
    {note && <p aria-live="polite" className="muted">{note}</p>}
  </section>
}
