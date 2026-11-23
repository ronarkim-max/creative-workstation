import { useEffect, useState } from 'react'
import { PROGRAM_NAMES, type FourChoice, type Program } from '../loop/four-program.ts'
import type { AppToTdRelay } from './app-to-td.ts'

/**
 * FOUR-01 결과 화면의 작은 판: 이 작품을 이루는 네 프로그램과 앱 — 무엇을 썼고(또는 왜 못 썼고), 그 부분을 어디서 고르고 뜯고 잇는지.
 * 새 도구를 만들지 않고(OPEN-CREATIVE/SIMPLE-INTERACTION) 이미 있는 자리로 보낸다: 앱 부분은 그림에서 누르기, 각 프로그램은 그 실제 구조 탭.
 */
export function FourPanel({ report, relay, appInTd, onAppInTd, onOpen, onRebuild, onClose }: {
  report: FourChoice['report']
  relay: AppToTdRelay
  appInTd: boolean
  onAppInTd: (on: boolean) => void
  /** 그 프로그램의 실제 구조 열기(뜯기·꽂기·값 바꾸기가 거기 있음). 'app' = 우리 구조 */
  onOpen: (p: Program | 'app') => void
  /** 지금 이어진 것으로 다시 짓기(새 작품 — 지금 작품은 직전 작업으로 남음) */
  onRebuild: () => void
  onClose: () => void
}) {
  const [, tick] = useState(0)
  useEffect(() => { const t = window.setInterval(() => tick((x) => x + 1), 1000); return () => window.clearInterval(t) }, [])
  const rows: { p: Program | 'app'; name: string; used: boolean; text: string; open: string }[] = [
    { p: 'live', name: PROGRAM_NAMES.live, ...report.live, open: 'Live 구조' },
    { p: 'max', name: PROGRAM_NAMES.max, ...report.max, open: 'Max 구조' },
    { p: 'app', name: '이 앱', used: true, text: '입자 무리(실제 시뮬레이션) → 3D 표면(실제 계산) · 식 소리(샘플마다 계산)', open: '우리 구조' },
    { p: 'td', name: PROGRAM_NAMES.td, ...report.td, open: 'TD 구조' },
    { p: 'blender', name: PROGRAM_NAMES.blender, ...report.blender, open: 'Blender 구조' },
  ]
  const relayText = !relay.available ? '이 실행본은 앱 그림을 TD로 못 보내요' : !appInTd ? '앱 그림 → TD 꺼짐' : relay.status === 'not-connected' ? '앱 그림 → TD: TD가 아직 안 붙음' : relay.status === 'failed' ? '앱 그림 → TD: 보내기 실패' : `앱 그림 → TD from_app ${relay.sent}장 보냄${relay.skipped ? ` · 앞 장이 안 끝나 건너뜀 ${relay.skipped}` : ''}`
  return <aside className="four-panel" aria-label="네 프로그램 한 작품" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>네 프로그램 한 작품</strong><button aria-label="네 프로그램 판 닫기" onClick={onClose}>×</button></header>
    <ul>{rows.map((r) => <li key={r.p} data-used={r.used} data-program={r.p}><b>{r.name}</b><span>{r.used ? r.text : `안 씀 — ${r.text}`}</span><button onClick={() => onOpen(r.p)}>{r.open}</button></li>)}</ul>
    <div className="four-actions">
      <label className="check"><input type="checkbox" checked={appInTd} disabled={!relay.available} onChange={(e) => onAppInTd(e.target.checked)} /> 앱 그림을 TD 안에서 합치기</label>
      <span className="muted" role="status" aria-live="off">{relayText}</span>
      {Object.values(report).some((r) => !r.used) && <button onClick={onRebuild} title="빠진 프로그램이 이제 이어졌으면 그것까지 넣어 새로 지어요(지금 작품은 직전 작업으로 남음)">지금 이어진 것으로 다시 짓기</button>}
    </div>
    <p className="muted">고르기: 합친 그림에서 3D 표면·입자를 누르거나 끌기(TD 화면 위에서도 앱 부분이 골라져요) → 뜯기(라이브러리) → 다른 물체·작품에 꽂기. TD·Blender 단계, Live 리듬·값, Max 계산은 각 구조에서 뜯고 꽂아요.</p>
  </aside>
}
