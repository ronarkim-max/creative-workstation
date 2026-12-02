/**
 * D4(FC-7) '다단 사건' 칸(그물 판 안 — 새 패널 아님) 화면 — 등급 jsdom(진짜 컴포넌트 · 장부는 ChainTracker 그대로, 앱 반응은 시험이 흉내).
 * D4-T03 최근 6개 넘는 사건 고르기·풀기(최신 따라가기) · T01 전체 단계 보기(같은 앱 3번 방문 전부) · T08 짝짓기 '추정' 글(확정으로 안 보임)
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { aiCanvasProject } from '../loop/templates.ts'
import { readNode, writeNode } from '../loop/mesh.ts'
import type { ExternalBinding, Project } from '../model/types.ts'
import { hopsNow, meshChain } from './mesh-chain-run.ts'
import { MeshChainSection } from './mesh-chain-panel.tsx'

function project(): Project {
  const p = aiCanvasProject('d4')
  const r = readNode('r', { program: 'max', path: '/max/freq', par: 'value', label: 'freq' } as ExternalBinding, 'freq', 0, 1) // 다른 프로그램(그 보내기의 다음 입력이 아님)
  const w = writeNode('w', { program: 'td-par', path: '/cw_probe/motion', par: 'const0value', label: 'motion' } as ExternalBinding, 'motion')
  p.composition.nodes.r = r; p.composition.nodes.w = w; p.composition.nodeOrder.push('r', 'w')
  p.composition.edges.e1 = { id: 'e1', source: { nodeId: 'r', portId: 'value' }, target: { nodeId: 'w', portId: 'in' } }; p.composition.edgeOrder.push('e1')
  return p
}
beforeEach(() => meshChain.reset())

describe('다단 사건 칸 — D4', () => {
  it('T03: 사건 10개 → 단추는 최근 6개 + 모든 사건 찾기(10개) · 옛 사건 고르기 → 최신 따라가기로 풀기', () => {
    const p = project(); hopsNow(p)
    meshChain.observe('r', 0, 0)
    for (let i = 1; i <= 10; i++) { meshChain.observe('r', i, i * 100); meshChain.send('w', 'td', i, i * 100 + 5, ['r']) }
    const ids = meshChain.events().filter((e) => e.steps.length).map((e) => e.id)
    expect(ids.length).toBe(10)
    render(<MeshChainSection project={p} />)
    const g = screen.getByRole('group', { name: '사건 고르기' })
    expect(within(g).getAllByRole('button').filter((b) => / · /.test(b.textContent ?? '')).length).toBe(6)
    const all = within(g).getByLabelText('모든 사건 찾기') as HTMLSelectElement
    expect(all.options.length).toBe(11) // 안내 하나 + 10
    fireEvent.change(all, { target: { value: ids[0] } })
    expect(screen.getByTestId('chain-origin').textContent).toContain(`사건 ${ids[0]}`)
    const follow = within(g).getByRole('button', { name: '최신 따라가기' })
    expect(follow.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(follow)
    expect(screen.getByTestId('chain-origin').textContent).toContain(`사건 ${ids[9]}`)
    expect(follow.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('chain-keep').textContent).toContain('보관 사건 10/200')
  })
  it('T01·T08: 한 사건이 같은 앱을 3번 지남 → 줄은 최신 단계 + "3번 지남" · 전체 단계 보기 = 3줄 전부 · 관찰로 짝지은 단계는 "짝짓기 추정"', () => {
    const p = project(); hopsNow(p)
    meshChain.observe('r', 0, 0); meshChain.observe('r', 1, 10)
    for (let k = 0; k < 3; k++) meshChain.send('w', 'td', k + 0.5, 20 + k * 10, ['r'])
    render(<MeshChainSection project={p} />)
    expect(screen.getByTestId('chain-visits').textContent).toContain('3번 지남')
    fireEvent.click(screen.getByRole('button', { name: '전체 단계 보기(3)' }))
    const v = screen.getAllByTestId('chain-visit')
    expect(v.map((x) => x.dataset.visit)).toEqual(['1', '2', '3'])
    expect(screen.getByTestId('chain-summary').textContent).toContain('3단계')
  })
  it('T08: 다음 입력에서 관찰한 단계는 "짝짓기 추정"으로만(확정 인과 글 없음)', () => {
    const p = project(); hopsNow(p)
    // w의 다음 입력은 같은 TD 값 되읽기 받기(r2 — same-value)
    const r2 = readNode('r2', { program: 'td-par', path: '/cw_probe/motion', par: 'const0value', label: 'motion' } as unknown as ExternalBinding, 'motion', 0, 1)
    p.composition.nodes.r2 = r2; p.composition.nodeOrder.push('r2'); hopsNow(p)
    meshChain.observe('r', 0, 0); meshChain.observe('r2', 0, 0); meshChain.observe('r', 1, 10)
    const s = meshChain.send('w', 'td', 0.7, 20, ['r']); meshChain.result(s, 'applied', 25); meshChain.observe('r2', 0.7, 40)
    expect(s.state).toBe('seen')
    render(<MeshChainSection project={p} />)
    const row = screen.getAllByTestId('chain-row').find((x) => x.dataset.write === 'w')!
    expect(row.querySelector('[data-correlation]')?.getAttribute('data-correlation')).toBe('inferred')
    expect(row.textContent).toContain('짝짓기 추정')
    expect(row.textContent).not.toMatch(/확정 인과|인과 확인/)
  })
})
