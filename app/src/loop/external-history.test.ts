import { describe, expect, it } from 'vitest'
import { ExternalHistory, pickRedo, pickUndo, type ExternalChange } from './external-history.ts'

const ch = (after: number, at: number): ExternalChange => ({ kind: 'set', source: 'td', path: '/p/look', par: 'harmon', label: 'Harmonics', before: after - 1, after, at })

/** 작품 기록을 흉내: 실제 문서 기록처럼 다시 해도 원래 바꾼 시각을 그대로 둔다. App이 하는 것과 같은 규칙. */
function mixed() {
  const ext = new ExternalHistory()
  const docPast: { name: string; at: number }[] = [], docFuture: { name: string; at: number; undoneAt: number }[] = []
  const extNames = new Map<number, string>()
  let clock = 0
  const doc = (name: string) => { docPast.push({ name, at: ++clock }); docFuture.length = 0 }
  const edit = (name: string) => { const at = ++clock; extNames.set(at, name); ext.record(ch(at, at)) }
  const undo = () => {
    const which = pickUndo(docPast.at(-1)?.at, ext.lastPastAt())
    if (which === 'doc') { const d = docPast.pop()!; docFuture.push({ ...d, undoneAt: ++clock }); return `undo ${d.name}` }
    if (which === 'ext') { const c = ext.undo(++clock)!; return `undo ${extNames.get(c.at)}` }
    return 'nothing'
  }
  const redo = () => {
    const which = pickRedo(docFuture.at(-1)?.undoneAt, ext.lastUndoneAt())
    if (which === 'doc') { const d = docFuture.pop()!; docPast.push({ name: d.name, at: d.at }); return `redo ${d.name}` }
    if (which === 'ext') { const c = ext.redo()!; return `redo ${extNames.get(c.at)}` }
    return 'nothing'
  }
  return { doc, edit, undo, redo }
}

describe('외부 값 바꾸기 기록 + 작품 Undo와 시간 순서로 섞기', () => {
  it('실행 취소는 가장 나중 것부터, 작품·외부가 섞여도 순서대로', () => {
    const m = mixed()
    m.doc('A'); m.edit('X'); m.doc('B'); m.edit('Y')
    expect([m.undo(), m.undo(), m.undo(), m.undo(), m.undo()]).toEqual(['undo Y', 'undo B', 'undo X', 'undo A', 'nothing'])
  })
  it('다시 실행은 가장 최근에 되돌린 것부터, 다시 한 뒤 실행 취소해도 원래 순서를 지킨다', () => {
    const m = mixed()
    m.edit('X'); m.doc('Y')
    expect(m.undo()).toBe('undo Y'); expect(m.undo()).toBe('undo X')
    expect(m.redo()).toBe('redo X'); expect(m.redo()).toBe('redo Y')
    // X(원래 시각)는 Y보다 먼저 일어났으므로 다시 실행 취소하면 Y부터
    expect(m.undo()).toBe('undo Y')
  })
  it('새로 바꾸면 외부 다시 실행 목록은 비워진다', () => {
    const h = new ExternalHistory()
    h.record(ch(1, 1)); h.undo(2)
    expect(h.peekRedo()).toMatchObject({ after: 1 })
    h.record(ch(5, 3))
    expect(h.peekRedo()).toBeUndefined()
  })
  it('기록 한도를 넘으면 가장 오래된 것부터 버린다', () => {
    const h = new ExternalHistory(2)
    h.record(ch(1, 1)); h.record(ch(2, 2)); h.record(ch(3, 3))
    expect([h.undo(4), h.undo(5), h.undo(6)]).toMatchObject([{ after: 3 }, { after: 2 }, undefined])
  })
})

describe('TIMELINE-HAND: 앱이 그 프로그램을 건드린 시각', () => {
  it('기록·되돌리기·다시 하기·잇기(touch) 시각이 남고, 되돌려 목록에서 빠져도 남는다', async () => {
    const { ExternalHistory } = await import('./external-history.ts')
    const h = new ExternalHistory()
    h.record({ kind: 'set', path: '/p/a', par: 'v', before: 0, after: 1, source: 'td', label: 'a', at: 1000 })
    h.undo(2000)
    expect(h.entries()).toHaveLength(0)
    h.touch('blender', 3000)
    expect(h.touchedAt('td')).toEqual([1000, 2000])
    expect(h.touchedAt('blender')).toEqual([3000])
    for (let i = 0; i < 600; i++) h.touch('td', 4000 + i)
    expect(h.touchedAt('td').length + h.touchedAt('blender').length).toBe(500)
  })
})
