/**
 * CW-309 "50회 반복 수정·작품 전환·Undo 후 자원이 누수되지 않고" — 결과 바퀴 장부(SimLive)의 모든 상태 자원(입자·3D 형태·발진기·상태 식)을 센다.
 * 등급: unit(진짜 문서 기록·명령·SimLive.step — 화면·소리 장치 아님). 기존 p5-capture의 CW-309 시험(입자, 수정·실행 취소)에 **작품 전환**과 **다른 상태 종류**를 더한다.
 * 확인하는 뜻: 바퀴마다 살아 있는 자원 = 그 작품에서 지금 필요한 것과 정확히 같고(남는 것 0), 만든 수 − 지운 수 = 살아 있는 수.
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { firstArtworkProject } from './artwork.ts'
import { simExampleProject } from './particles.ts'
import { isStatefulExpr } from './control-graph.ts'
import { isOscNode } from './oscillators.ts'
import { SimLive, liveFormIds, liveSimIds } from './sim-live.ts'
import { exprNode } from './templates.ts'

describe('CW-309 자원 수명(작품 전환 포함)', () => {
  it('50번: 작품 전환 · 상태 식 노드 넣기/빼기 · 값 바꾸기 · 실행 취소/다시 실행을 섞어도 장부에 남는 자원이 없다', () => {
    const works: DocumentStore[] = [createDocumentStore(firstArtworkProject()), createDocumentStore(simExampleProject()), createDocumentStore(firstArtworkProject())]
    const book = new SimLive()
    let r = 7, t = 0, w = 0, added = 0, switched = 0
    for (let i = 0; i < 50; i++) {
      r = (r * 48271) % 2147483647
      const k = r % 5, store = works[w]!, doc = store.getSnapshot().document
      if (k === 0) { w = (w + 1) % works.length; switched++ } // 작품 전환(같은 장부가 다른 작품을 받음)
      else if (k === 1) { // 상태 식 노드를 넣어 아무 조절 입력에 이음(결과에 닿는 길 위)
        const target = doc.composition.nodeOrder.map((id) => doc.composition.nodes[id]!).flatMap((n) => n.ports.filter((p) => p.direction === 'in' && p.domain === 'control').map((p) => ({ nodeId: n.id, portId: p.id })))[r % 3]
        const id = `x-${i}`, res = store.dispatch({ id: `a${i}`, label: 'x', origin: 'user', ops: [{ type: 'node.add', args: { node: exprNode(id, 'prev * 0.9 + x * 0.1 + 0.01'), position: { x: 0, y: 900 + i } } }, ...(target ? [{ type: 'edge.connect' as const, args: { edge: { id: `e-${i}`, source: { nodeId: id, portId: 'out' }, target }, replace: true } }] : [])] })
        if (res.ok) added++
      } else if (k === 2) { const n = doc.composition.nodeOrder.map((id) => doc.composition.nodes[id]!).find((x) => x.params.length); if (n) store.dispatch({ id: `p${i}`, label: 'x', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: n.id, paramId: n.params[0]!.id, base: n.params[0]!.base } }] }) }
      else if (k === 3) store.undo()
      else store.redo()
      const now = works[w]!.getSnapshot().document
      for (let f = 0; f < 3; f++) { t += 1 / 60; book.step(now, t, 1 / 60) }
      const nodes = now.composition.nodes
      expect(book.entries.size, `입자 ${i}`).toBe(liveSimIds(now).length)
      expect(book.forms.size, `형태 ${i}`).toBe(liveFormIds(now).length)
      expect([...book.oscs.keys()].every((id) => isOscNode(nodes[id])), `발진기 ${i}`).toBe(true)
      expect([...book.exprs.keys()].every((id) => isStatefulExpr(nodes[id])), `상태 식 ${i}`).toBe(true)
      expect(book.counters.created - book.counters.released, `계수기 ${i}`).toBe(book.entries.size + book.forms.size + book.oscs.size)
    }
    expect(switched).toBeGreaterThan(5); expect(added).toBeGreaterThan(5); expect(book.counters.released).toBeGreaterThan(5)
  })
})
