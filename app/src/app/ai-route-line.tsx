/**
 * D5 / FC-10: AI 카드 안 TaskRoute 한 덩이 — 이유 · 실제 길 · 비용(추정/실측 구분) · 전환/복구 상태 + '다음 부름은 다른 길로' 단추(한 번만).
 * 단추는 다음 AI 부름 한 번만 바꿈(설정은 그대로) — 앞 부름의 미채택 후보·원본은 데스크톱이 건드리지 않음(desktop/cm-task-route.cjs).
 */
import { useState } from 'react'
import { routeLines, otherRoute, type TaskRouteView } from './ai-route-report.ts'
import { codeModeSetting } from './code-mode-setting.ts'

export function AIRouteLine({ route }: { route: TaskRouteView }) {
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(false)
  const l = routeLines(route)
  const to = otherRoute(route)
  return <span className="ai-route" data-testid="ai-route-line">
    <br />{l.head}{l.state.length > 0 && <> · {l.state.join(' · ')}</>}
    {' '}<button onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '길 이유 닫기' : '길 이유·비용'}</button>
    {to && <> <button data-testid="ai-route-switch" onClick={() => { void codeModeSetting.once(to, route.transactionId ?? undefined, route.selectedRoute).then((d) => setNote(d ? `다음 AI 부름 한 번은 ${to === 'direct' ? 'Direct' : 'Code Mode'} — 다시 짓기를 누르세요` : '데스크톱에 못 보냄')) }}>다음 부름은 {to === 'direct' ? 'Direct' : 'Code Mode'}로</button></>}
    {note && <> {note}</>}
    {open && <span data-testid="ai-route-detail"><br />{l.why.map((w, i) => <span key={i}>· {w}<br /></span>)}{l.cost}</span>}
  </span>
}
