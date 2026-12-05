/** FX-17: 보기 막대(motion 손잡이)는 작품이 바뀌어 위가 다시 그려져도 다시 그리지 않는다 — 다시 그릴 때마다 motion이 화면 전체 배치를 잼(1000노드 끌기 15%) */
import { useState } from 'react'
import { act, render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

let renders = 0
vi.mock('./panel-icon.tsx', () => ({ PanelIcon: () => { renders++; return null } })) // 막대 안의 아이콘 = 막대가 다시 그려진 횟수
const { ViewBar } = await import('./view-bar.tsx')

it('위가 20번 다시 그려져도(끌기 걸음) 보기 막대는 처음 한 번 · 보기를 바꾸면 다시 그림', () => {
  let bump: () => void = () => undefined, pick: (v: 'result' | 'structure') => void = () => undefined
  const setView = () => undefined
  function Host() {
    const [n, setN] = useState(0), [v, setV] = useState<'result' | 'structure'>('structure'); bump = () => setN(n + 1); pick = setV
    return <div data-n={n}><ViewBar view={v} music={false} setView={setView} hint="h" /></div>
  }
  render(<Host />)
  for (let i = 0; i < 20; i++) act(() => bump())
  expect(renders).toBe(1)
  act(() => pick('result'))
  expect(renders).toBe(2)
})
