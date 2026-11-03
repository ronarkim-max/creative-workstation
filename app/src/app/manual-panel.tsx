import { useEffect, useState } from 'react'
import { MANUAL, lookupManual } from './manual-data.ts'

export function ManualPanel() {
  const [entry, setEntry] = useState(() => lookupManual(''))
  const [open, setOpen] = useState(true), [all, setAll] = useState(false)
  useEffect(() => {
    const select = (event: Event) => {
      const target = event.target
      if (!(target instanceof Element) || target.closest('[data-manual]')) return
      const control = target.closest('button,input,select,textarea,summary,[data-manual-topic]')
      const label = control?.getAttribute('data-manual-topic') ?? control?.getAttribute('aria-label') ?? control?.textContent?.trim() ?? ''
      const panel = target.closest('[data-panel-id]')?.getAttribute('data-panel-id') ?? undefined
      if (!control && !panel) return
      setEntry(lookupManual(label, panel))
    }
    document.addEventListener('click', select, true); document.addEventListener('focusin', select, true)
    return () => { document.removeEventListener('click', select, true); document.removeEventListener('focusin', select, true) }
  }, [])
  return <aside className={`manual-panel${open ? '' : ' closed'}`} aria-label="매뉴얼" data-manual>
    <div className="manual-heading"><button aria-expanded={open} onClick={() => setOpen(!open)}>ⓘ 매뉴얼</button><span>선택한 기능의 설명</span><button onClick={() => { setAll(!all); setOpen(true) }}>{all ? '문맥 설명' : '전체 매뉴얼'}</button></div>
    {open && <div className="manual-content">{all ? <><nav aria-label="매뉴얼 목차">{MANUAL.map(item => <button key={item.id} onClick={() => { setEntry(item); setAll(false) }}>{item.title}</button>)}</nav><small>현재 구현 기능용 초기 매뉴얼 · 전체 제품 상세 매뉴얼은 계속 작성합니다.</small></> : <article data-manual-id={entry.id}><h2>{entry.title}</h2><p>{entry.body}</p></article>}</div>}
  </aside>
}
