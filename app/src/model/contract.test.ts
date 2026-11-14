/**
 * CW-200 통합 명령 계약 (마스터 플랜 P2): 어떤 명령이 와도
 *   (가) 성공하면 → 결과 문서는 검사를 통과하고, 저장 → 다시 열기가 같은 문서이며(저장할 수 없는 작품을 만들지 않음),
 *   (나) 실패하면 → 넘겨준 상태(문서·판 번호)는 그대로이고 오류 코드가 있다. 던지지 않는다.
 * 속성 시험(fast-check)으로 무작위 명령 묶음을 넣어 본다. 두 결함을 처음 이 시험이 잡았다(아래 'CW-200 결함').
 */
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { COMMAND_ERROR_CODES, MAX_DOCUMENT_BYTES, executeTransaction, type CommandState, type Op, type Transaction } from './commands.ts'
import { createSeedProject } from './seed.ts'
import { MAX_PROJECT_BYTES, parseProject, serializeProject } from './session.ts'
import type { GraphNode } from './types.ts'
import { validateProject } from './validate.ts'

const seed = (): CommandState => ({ document: createSeedProject(), revision: 0 })
const tx = (ops: Op[], id = 't'): Transaction => ({ id, label: 'contract', origin: 'user', ops })
const bytes = (s: string) => new TextEncoder().encode(s).byteLength
const NODES = ['node-sensor-noise', 'node-mapper', 'node-audio-fm', 'node-particle-motion', 'node-result', 'ghost']
const PORTS = ['in', 'out', 'mod', 'audio', 'visual', 'motion', 'nope']

// 일부러 파일 형식 밖의 것도 섞는다(종류 'transform', 모르는 칸) — 명령이 받아들이면 저장도 돼야 한다
const extraNode = (id: string, label: string, odd: boolean): GraphNode => ({
  id, kind: (odd ? 'transform' : 'mapper') as GraphNode['kind'], label, mock: true, ...(odd ? { colour: 'red' } : {}),
  ports: [{ id: 'in', label: 'In', direction: 'in', domain: 'control', accepts: 'single' }, { id: 'out', label: 'Out', direction: 'out', domain: 'control' }],
  params: [{ id: 'amount', label: 'Amount', base: 0.5, min: 0, max: 1 }],
})

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ nodeId: fc.constantFrom(...NODES), paramId: fc.constantFrom('amount', 'offset', 'rate', 'seed', 'index', 'carrier', 'zzz'), base: fc.oneof(fc.double({ noNaN: false }), fc.integer({ min: -5, max: 2000 })) })
    .map((args) => ({ type: 'param.set', args }) as Op),
  fc.record({ nodeId: fc.constantFrom(...NODES), x: fc.double(), y: fc.integer() }).map((args) => ({ type: 'node.move', args }) as Op),
  fc.record({ nodeId: fc.constantFrom(...NODES), label: fc.string({ maxLength: 12 }) }).map((args) => ({ type: 'node.rename', args }) as Op),
  fc.record({ nodeId: fc.constantFrom(...NODES) }).map((args) => ({ type: 'node.remove', args }) as Op),
  fc.record({ id: fc.constantFrom('x1', 'x2', 'node-mapper', ''), label: fc.string({ maxLength: 6 }), odd: fc.boolean() })
    .map(({ id, label, odd }) => ({ type: 'node.add', args: { node: extraNode(id, label, odd), position: { x: 1, y: 2 } } }) as Op),
  fc.record({ id: fc.constantFrom('e1', 'e2', 'edge-mapper-fm'), s: fc.constantFrom(...NODES, 'x1'), sp: fc.constantFrom(...PORTS), t: fc.constantFrom(...NODES, 'x1'), tp: fc.constantFrom(...PORTS), replace: fc.boolean() })
    .map(({ id, s, sp, t, tp, replace }) => ({ type: 'edge.connect', args: { edge: { id, source: { nodeId: s, portId: sp }, target: { nodeId: t, portId: tp } }, replace } }) as Op),
  fc.record({ edgeId: fc.constantFrom('e1', 'e2', 'edge-mapper-fm', 'edge-audio-result', 'ghost') }).map((args) => ({ type: 'edge.disconnect', args }) as Op),
)

describe('CW-200 명령 계약 — 무작위 명령', () => {
  it('성공 = 검사 통과 + 저장·다시 열기 같음 · 실패 = 상태 그대로 + 오류 코드, 던지지 않음', () => {
    fc.assert(fc.property(fc.array(fc.array(opArb, { minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 6 }), (batches) => {
      let state = seed()
      for (const [i, ops] of batches.entries()) {
        const before = serializeProject(state.document), rev = state.revision
        const r = executeTransaction(state, tx(ops, `t${i}`))
        if (r.ok) {
          expect(validateProject(r.state.document)).toEqual([])
          expect(r.state.revision).toBe(rev + 1)
          const text = serializeProject(r.state.document)
          const again = parseProject(text)
          expect(again.ok).toBe(true)
          if (again.ok) expect(serializeProject(again.document)).toBe(text)
          expect(serializeProject(state.document)).toBe(before) // 성공해도 입력 문서는 안 바뀜
          state = r.state
        } else {
          expect(COMMAND_ERROR_CODES).toContain(r.error.code)
          expect(serializeProject(state.document)).toBe(before)
          expect(state.revision).toBe(rev)
        }
      }
    }), { numRuns: 300, seed: 20261107 })
  })
})

describe('CW-200 결함 — 저장할 수 없는 작품을 명령이 만들던 것', () => {
  it('글자 수가 한도를 넘는 이름은 명령 단계에서 거절(전에는 받아들인 뒤 저장·자동 저장·잡기가 실패)', () => {
    const r = executeTransaction(seed(), tx([{ type: 'node.rename', args: { nodeId: 'node-mapper', label: 'x'.repeat(MAX_DOCUMENT_BYTES) } }]))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.code).toBe('out-of-range')
  })
  it('한글처럼 글자당 여러 바이트인 이름: 저장되는 것은 반드시 다시 열린다(전에는 저장은 글자 수로, 열기는 바이트로 재서 저장한 파일이 안 열림)', () => {
    const ko = '가'.repeat(Math.floor(MAX_DOCUMENT_BYTES / 2)) // 글자 수는 한도 안, 바이트는 한도 밖
    const r = executeTransaction(seed(), tx([{ type: 'node.rename', args: { nodeId: 'node-mapper', label: ko } }]))
    expect(r.ok).toBe(false)
    // 저장 함수도 같은 기준: 바이트로 넘으면 저장하지 않는다(다시 열 수 없는 파일을 만들지 않음)
    const forced = { ...createSeedProject() }
    forced.composition = { ...forced.composition, nodes: { ...forced.composition.nodes, 'node-mapper': { ...forced.composition.nodes['node-mapper']!, label: ko } } }
    expect(() => serializeProject(forced)).toThrow()
  })
  it('한도 바로 안쪽은 그대로 받아 저장·다시 열기가 된다(한도를 몰래 줄이지 않음)', () => {
    const base = bytes(serializeProject(createSeedProject()))
    const room = MAX_DOCUMENT_BYTES - base - 64
    const r = executeTransaction(seed(), tx([{ type: 'node.rename', args: { nodeId: 'node-mapper', label: 'y'.repeat(room) } }]))
    expect(r.ok).toBe(true)
    if (r.ok) { const t = serializeProject(r.state.document); expect(bytes(t)).toBeLessThanOrEqual(MAX_PROJECT_BYTES); expect(parseProject(t).ok).toBe(true) }
  })
  it('한도는 한 곳: 명령 = 파일', () => {
    expect(MAX_PROJECT_BYTES).toBe(MAX_DOCUMENT_BYTES)
  })
})
