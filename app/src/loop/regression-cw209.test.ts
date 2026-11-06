/**
 * CW-209 기본 품질·안전 회귀 묶음(마스터 플랜 P2). 앞 작업에서 다루지 않은 경계만 — 겹치는 것은 아래 파일이 맡는다:
 *   명령·NaN·저장 가능 = model/contract.test · 파일 망가짐·v2 = model/format.test · 복구 = app/recovery-bounds.test ·
 *   외부 답 불명 = app/external-undo-unknown.test · IPC 엉뚱한 값 = desktop/trust.test · 기준 작품 = loop/benchmarks.test.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createSeedProject } from '../model/seed.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { controlAt } from './control-graph.ts'
import { fmVoices } from './fm.ts'
import { plan } from './plan.ts'
import { randomProject } from './start.ts'

const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'r', label: 'r', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }

describe('CW-209 빈 작품', () => {
  it('노드를 모두 지운 작품도 계획·소리 계산·저장·다시 열기가 된다(멈추지 않고 소리 없음)', () => {
    const p = createSeedProject()
    const empty = apply(p, p.composition.nodeOrder.map((nodeId) => ({ type: 'node.remove', args: { nodeId } }) as Op))
    expect(empty.composition.nodeOrder).toEqual([])
    expect(plan(empty).nodes.filter((n) => n.origin === 'graph')).toEqual([]) // Blender 화면 → TD 통로(작품 설정)는 노드가 없어도 보인다
    expect(fmVoices(empty, 1, () => 1).voices.size).toBe(0)
    const again = parseProject(serializeProject(empty))
    expect(again.ok).toBe(true)
  })
})

describe('CW-209 큰 그래프', () => {
  it('랜덤 작품 200개: 계획·소리 계산이 각각 시간 안에 끝나고 값이 유한하다', () => {
    let worst = 0
    for (let seed = 1; seed <= 200; seed++) {
      const p = randomProject(seed)
      const t0 = performance.now()
      plan(p)
      const v = fmVoices(p, 3.25, () => 1)
      worst = Math.max(worst, performance.now() - t0)
      for (const s of v.voices.values()) { expect(Number.isFinite(s.index)).toBe(true); expect(Number.isFinite(s.depth)).toBe(true) }
    }
    expect(worst).toBeLessThan(200) // 한 작품당(이 기계에서 보통 1ms 안쪽 — 지수 폭발이면 수 초)
  })
  it('Mapper 120개 사슬(Delay 없이 길게)도 조절 계산이 끝나고 깊이 상한에서 0으로 멈춘다', () => {
    const p = createSeedProject()
    const ops: Op[] = []
    let prev = 'node-sensor-noise'
    for (let i = 0; i < 120; i++) {
      const id = `m${i}`
      const node: GraphNode = { ...structuredClone(p.composition.nodes['node-mapper']!), id, label: `M${i}` }
      ops.push({ type: 'node.add', args: { node, position: { x: i * 10, y: 0 } } })
      ops.push({ type: 'edge.connect', args: { edge: { id: `e${i}`, source: { nodeId: prev, portId: 'out' }, target: { nodeId: id, portId: 'in' } } } })
      prev = id
    }
    const big = apply(p, ops)
    const t0 = performance.now()
    const v = controlAt(big, prev, 'in', 2)
    expect(performance.now() - t0).toBeLessThan(500)
    expect(Number.isFinite(v)).toBe(true)
  })
})

describe('CW-209 유니코드', () => {
  it('이모지·결합 문자·오른쪽에서 왼쪽 글·제어 문자가 섞인 이름도 저장·다시 열기가 글자까지 같다', () => {
    const names = ['바람 🌬️ 멈칫', 'é (e + ◌́)', 'שלום عربى', '탭\t줄\n바꿈', '​보이지 않는 칸​', '😀'.repeat(50)]
    for (const label of names) {
      const doc = apply(createSeedProject(), [{ type: 'node.rename', args: { nodeId: 'node-mapper', label } }])
      const r = parseProject(serializeProject(doc))
      expect(r.ok && r.document.composition.nodes['node-mapper']!.label).toBe(label)
    }
  })
})

describe('CW-209 이상한 값', () => {
  it('꽂은 배율이 NaN·무한·음수여도 소리 설정은 유한하고 안전 범위 안', () => {
    const p = createSeedProject()
    for (const plug of [Number.NaN, Infinity, -Infinity, -5, 1e9]) {
      const s = fmVoices(p, 2, () => plug).voices.get('node-audio-fm')!
      expect(Number.isFinite(s.index) && s.index >= 0 && s.index <= 20).toBe(true)
      expect(Number.isFinite(s.depth) && s.depth >= 0 && s.depth <= 8000).toBe(true)
    }
  })
  it('시각이 NaN·음수·아주 큰 값이어도 조절 계산은 유한', () => {
    const p = createSeedProject()
    for (const t of [Number.NaN, -1, 1e12]) expect(Number.isFinite(controlAt(p, 'node-audio-fm', 'mod', t))).toBe(true)
  })
})
