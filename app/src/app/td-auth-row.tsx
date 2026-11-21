import { useEffect, useState } from 'react'

/**
 * TD-TOKEN-01(사용자 2026-11-21 09:51 "권장하는 대로 하자"): TD 허가(MCP 동의)를 암호화해 기억한 상태 한 줄 + 'TD 허가 지우기'.
 * 값(출입증)은 화면에 오지 않는다 — 데스크톱이 주는 상태 글만.
 */
export function TdAuthRow() {
  const c = window.creativeConnections
  const [s, setS] = useState<{ mode: string; text: string } | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    let on = true
    void c?.tdAuth?.({ action: 'status' }).then((r) => { if (on && r && typeof r.text === 'string') setS({ mode: r.mode, text: r.text }) }).catch(() => {})
    return () => { on = false }
  }, [c])
  if (!c?.tdAuth) return null
  return <p className="td-auth" data-td-auth={s?.mode ?? ''}>
    <small>{s?.text ?? 'TD 허가 상태 확인 중…'}</small>{' '}
    {s?.mode === 'saved' && <button onClick={async () => { const r = await c.tdAuth!({ action: 'forget' }); setS({ mode: r.mode, text: r.text }); setNote(r.detail ?? '') }} title="기억한 TD 허가를 지워요 — 다음 연결 때 브라우저에서 한 번 다시 허가">TD 허가 지우기</button>}
    {note && <small aria-live="polite"> · {note}</small>}
  </p>
}
