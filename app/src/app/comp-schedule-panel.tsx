/**
 * CW-302 S1 — 공통 예약의 상태를 외부 연결 칸에 보인다(대기·정지·미지원·정확도 모름 — 가짜 값 없이 그대로) + 박자를 이끄는 쪽(leader) 고르기.
 * leader 고르기는 이번 실행에서만(작품 저장은 S2 — 사용자 결정 CW302-C-S1: 템포 지도·반복·leader를 그때 저장).
 */
import { useEffect, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { DOMAIN_LABEL, type LeaderKind } from '../loop/comp-sched.ts'
import { createCompScheduleApp, type CompScheduleApp } from './comp-schedule.ts'
import { resultClock } from './result-clock.ts'
import { schedEngine } from './sched-audio.ts'

const apps = new WeakMap<DocumentStore, CompScheduleApp>()
let tdOn = false
/** 앱의 공통 예약 하나(작품 기록마다) — 처음 부를 때 실제 길(결과 시계·소리 처리기·TD 다리)에 잇는다 */
export function compScheduleOf(store: DocumentStore): CompScheduleApp {
  let a = apps.get(store)
  if (!a) {
    const b = typeof window === 'undefined' ? undefined : window.creativeConnections
    const ext = () => b?.tdSet ? {
      tdSet: (i: { path: string; par: string; value: number }) => b.tdSet!(i),
      tdConnected: () => tdOn,
      onTdConnection: (f: (on: boolean) => void) => b.onTdPictureState?.((s) => { tdOn = s === 'connected'; f(tdOn) }) ?? (() => {}),
    } : null
    a = createCompScheduleApp(store, { clock: resultClock, engine: schedEngine, ext })
    apps.set(store, a)
  }
  return a
}

const STATE_TEXT = { ready: '준비', waiting: '기다리는 중', stopped: '멈춤', unsupported: '지원 안 됨' } as const

export function CompSchedulePanel({ store }: { store: DocumentStore }) {
  const app = compScheduleOf(store)
  const [, bump] = useState(0)
  useEffect(() => { const off = app.sched.on(() => bump((n) => n + 1)); const id = setInterval(() => bump((n) => n + 1), 1000); return () => { off(); clearInterval(id) } }, [app])
  const s = app.sched, lines = s.statusLines()
  const setLeader = (k: LeaderKind) => { s.setLeader(k === 'td' ? { kind: 'td', executorId: 'td' } : { kind: k }); bump((n) => n + 1) }
  return <section className="comp-schedule" aria-label="공통 시간표">
    <p><b>공통 시간표</b> · 작품 시간 {s.now().seconds.toFixed(2)}초(세대 {s.now().epoch}){s.paused ? ' · 멈춤' : ''}
      {' '}<label>박자를 이끄는 쪽 <select aria-label="박자를 이끄는 쪽" value={s.leader.kind} onChange={(e) => setLeader(e.target.value as LeaderKind)}>
        <option value="app-result">결과 화면(기본)</option><option value="td">TouchDesigner(끊기면 멈춤)</option>
      </select></label></p>
    <ul aria-label="실행기 상태">{s.executors().map((e) => <li key={e.id}>{DOMAIN_LABEL[e.domain]} · {e.id} · {STATE_TEXT[e.state()]} · 시각 {e.capability.reportsActualTime === 'exact' ? '실제' : e.capability.reportsActualTime === 'observed' ? '추정(확인 왕복)' : '모름'}</li>)}</ul>
    {lines.length > 0 && <ul aria-label="공통 시간표 알림">{lines.map((l) => <li key={l}>{l}</li>)}</ul>}
    <p className="muted">허용 오차: 앱 소리끼리 1샘플 · 앱 그림 33ms · 외부 앱 ±20ms — 확인 못 하면 "정확도 모름"으로 계속. leader 고르기는 이번 실행에서만(작품 저장은 다음 단계).</p>
  </section>
}
