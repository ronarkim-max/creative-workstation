/** W2-AI pd-chain: Pd 글 구조로 [r cw_td_…] → [s cw_out_…] 길 찾기 · 단계 더하기. 등급: unit. */
import { describe, expect, it } from 'vitest'
import { pdReach, withPdHops, tdBackReadId, pdInWrite } from './pd-chain.ts'
import { readNode, writeNode } from './mesh.ts'
import type { Hop } from './mesh-chain.ts'
import type { Project } from '../model/types.ts'

describe('pdReach', () => {
  it('선 · [s]/[r] 이름 · [s~]/[r~]로 닿음 / 안 닿음 / 하위 패치·[; 이름]은 모름 · 다른 원천을 적음', () => {
    expect(pdReach('obj 1 1 r cw_td_a;\nobj 1 1 s cw_out_y;\nconnect 0 0 1 0;', 'cw_td_a', 'cw_out_y').reach).toBe('yes')
    expect(pdReach('obj 1 1 r cw_td_a;\nobj 1 1 s mid;\nobj 1 1 receive mid;\nobj 1 1 + 1;\nobj 1 1 send cw_out_y;\nconnect 0 0 1 0;\nconnect 2 0 3 0;\nconnect 3 0 4 0;', 'cw_td_a', 'cw_out_y').reach).toBe('yes')
    expect(pdReach('obj 1 1 r cw_td_a;\nobj 1 1 sig~;\nobj 1 1 s~ m;\nobj 1 1 r~ m;\nobj 1 1 snapshot~;\nobj 1 1 s cw_out_y;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 3 0 4 0;\nconnect 4 0 5 0;', 'cw_td_a', 'cw_out_y').reach).toBe('yes')
    expect(pdReach('obj 1 1 r cw_td_a;\nobj 1 1 print x;\nobj 1 1 loadbang;\nobj 1 1 s cw_out_y;\nconnect 0 0 1 0;\nconnect 2 0 3 0;', 'cw_td_a', 'cw_out_y').reach).toBe('no')
    expect(pdReach('obj 1 1 r cw_td_a;\nmsg 1 1 \\; cw_out_y 1;\nobj 1 1 s cw_out_y;\nconnect 0 0 1 0;', 'cw_td_a', 'cw_out_y').reach).toBe('unknown')
    expect(pdReach('obj 1 1 r cw_td_a;\ncanvas 0 0 100 100 sub 0;\nobj 1 1 s cw_out_y;\nrestore 1 1 pd sub;\nobj 1 1 s cw_out_y;', 'cw_td_a', 'cw_out_y').reach).toBe('unknown')
    const mix = pdReach('obj 1 1 r cw_td_a;\nobj 1 1 metro 100;\nobj 1 1 + 0;\nobj 1 1 s cw_out_y;\nconnect 0 0 2 1;\nconnect 1 0 2 0;\nconnect 2 0 3 0;', 'cw_td_a', 'cw_out_y')
    expect(mix).toMatchObject({ reach: 'yes', others: ['metro 100'] })
  })
})

describe('pdReach 하위 패치(W2-AI 1차 검토 D2 재현)', () => {
  it('하위 패치 안 선이 바깥 번호에 섞여도 yes가 아님 — 판정 전 unknown · 설명 상자 사이 진짜 길은 yes', () => {
    const P = ['obj 10 10 r cw_td_a', 'obj 10 200 s cw_out_x', 'canvas 0 50 450 300 sub 0', 'obj 10 10 f', 'obj 10 40 f', 'connect 0 0 1 0', 'restore 100 100 pd sub', 'obj 200 10 r other', 'connect 3 0 1 0'].map((l) => l + ';').join('\n')
    expect(pdReach(P, 'cw_td_a', 'cw_out_x').reach).toBe('unknown')
    const Q = ['obj 10 10 r cw_td_a', 'obj 10 40 f', 'text 10 70 note here', 'obj 10 100 s cw_out_x', 'connect 0 0 1 0', 'connect 1 0 3 0'].map((l) => l + ';').join('\n')
    expect(pdReach(Q, 'cw_td_a', 'cw_out_x').reach).toBe('yes')
  })
})

describe('withPdHops', () => {
  const proj = (patch: string, extra: Project['composition']['nodes'] = {}) => {
    const nodes = { 'r-pd': readNode('r-pd', { program: 'pd', path: '/pd/t1', chan: 'cw_out_y' }, 'y', 0, 1), 'w-td': writeNode('w-td', { program: 'td-par', path: '/a/b', par: 'v', label: 'v' }, 'v'), ...extra }
    return { composition: { nodes, nodeOrder: Object.keys(nodes), edges: {}, edgeOrder: [] }, music: { tracks: [{ id: 't1', name: 'P', pd: { patch } }] } } as unknown as Project
  }
  const base: Hop[] = [{ write: 'w-td', program: 'td', reads: [], feeds: ['r-pd'] }]
  it('TD 보냄 → 가상 받기 · Pd 단계(구조) · 원래 목록 그대로 · 닿지 않으면 Pd 단계 없음', () => {
    const h = withPdHops(base, proj('obj 1 1 r cw_td_a;\nobj 1 1 s cw_out_y;\nconnect 0 0 1 0;'))
    expect(base[0]!.reads).toEqual([])
    expect(h[0]!.reads).toEqual([{ read: tdBackReadId('a'), via: 'unknown', why: expect.stringMatching(/TD 안 계산 길/) }])
    expect(h[1]).toMatchObject({ write: pdInWrite('t1', 'cw_td_a'), program: 'pd', feeds: ['tdback:a'], reads: [{ read: 'r-pd', via: 'structure' }] })
    const none = withPdHops(base, proj('obj 1 1 r cw_td_a;\nobj 1 1 loadbang;\nobj 1 1 s cw_out_y;\nconnect 1 0 2 0;'))
    expect(none).toHaveLength(1); expect(none[0]!.reads.map((r) => r.read)).toEqual(['tdback:a']) // TD 받은 값까지는 이어짐(Pd 출력과는 짝짓지 않음)
  })
  it('TD 되돌림 받기 노드가 있으면 그 노드가 Pd 단계의 앞(가상 받기 없음)', () => {
    const h = withPdHops(base, proj('obj 1 1 r cw_td_a;\nobj 1 1 s cw_out_y;\nconnect 0 0 1 0;', { 'r-back': readNode('r-back', { program: 'td', path: '/cw/td', chan: 'a' }, 'a', 0, 1) }))
    expect(h[0]!.reads).toEqual([]); expect(h[1]!.feeds).toEqual(['r-back'])
  })
})
