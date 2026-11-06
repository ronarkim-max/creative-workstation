/**
 * CW-202 데이터 형식 · v2 → v3 호환 (마스터 플랜 P2).
 *  - 지원하는 옛 파일(v2)은 원래 글을 바꾸지 않고 열리고, 옮긴 결과가 고정 기준(golden)과 글자까지 같다.
 *  - 저장 → 다시 열기 → 저장이 같은 글(옮김이 한 번만 일어나고 의미가 안 변함).
 *  - 알 수 없거나 겹치는 것은 열지 않고 **무엇이 겹쳤는지** 사람 말로(원래 파일은 그대로).
 *  - 아무렇게나 망가진 글을 줘도 던지지 않고 오류 코드로 답한다(fuzz).
 */
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { externalNodeId, linksOf } from './links.ts'
import { parseProject, serializeProject, type ProjectFormatErrorCode } from './session.ts'
import v2Text from '../../fixtures/format/with-routes.v2.json?raw'
import goldenV3 from '../../fixtures/format/with-routes.v3.golden.json?raw'

const CODES: ProjectFormatErrorCode[] = ['invalid-input', 'too-large', 'invalid-json', 'too-deep', 'unsupported-schema', 'dangerous-key', 'non-finite-number', 'negative-zero', 'non-json-value', 'invalid-shape', 'unknown-field', 'invalid-document']
const v2 = () => JSON.parse(v2Text) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const open = (o: unknown) => parseProject(JSON.stringify(o))
const refusedWith = (o: unknown, part: string) => { const r = open(o); expect(r.ok).toBe(false); if (!r.ok) { expect(r.error.message).toContain(part); expect(r.error.message).toContain('원래 파일은 그대로') } }

describe('CW-202 v2 → v3 옮기기', () => {
  it('기준 v2 파일(잇기 3개, TD 채널 하나를 둘이 함께)이 열리고, 옮긴 결과 = 고정 기준(golden) 글자까지', () => {
    const r = parseProject(v2Text)
    expect(r.ok).toBe(true); if (!r.ok) return
    expect(serializeProject(r.document) + '\n').toBe(goldenV3)
    expect(JSON.parse(v2Text).schemaVersion).toBe(2) // 원래 글 그대로
    const l = linksOf(r.document)
    expect(l.routes.map((x) => x.id)).toEqual(['r-height', 'r-scale', 'r-levels']) // 순서 그대로
    expect(l.routes).toEqual(v2().links.routes) // 범위·곡선·부드럽게·새롭게·묶음 모두 그대로
    expect(l.mix).toEqual(v2().links.mix); expect(l.blenderToTd).toBe(false)
    const ext = r.document.composition.nodeOrder.filter((id) => r.document.composition.nodes[id]!.kind === 'external')
    expect(ext).toHaveLength(5) // TD 채널 2(하나는 함께 씀) + Blender 값 3
  })
  it('저장 → 다시 열기 → 저장 = 같은 글(옮김은 한 번, 의미 변화 없음)', () => {
    const once = parseProject(goldenV3)
    expect(once.ok).toBe(true); if (!once.ok) return
    expect(serializeProject(once.document) + '\n').toBe(goldenV3)
  })
  it('겹치는 이름은 열지 않고 무엇이 겹쳤는지 말한다 (전에는 "순서에 반복된 ID"·"포트가 없음")', () => {
    const dup = v2(); dup.links.routes[1].id = 'r-height'
    refusedWith(dup, '두 번 있어요')
    const edge = v2(); const e = edge.composition.edges['edge-audio-result']; delete edge.composition.edges['edge-audio-result']; e.id = 'r-height~in'; edge.composition.edges['r-height~in'] = e
    edge.composition.edgeOrder = edge.composition.edgeOrder.map((x: string) => (x === 'edge-audio-result' ? 'r-height~in' : x))
    refusedWith(edge, '연결 이름')
    const asExt = v2(); asExt.links.routes[2].id = externalNodeId({ program: 'td', path: '/project1/null1', chan: 'tx' })
    refusedWith(asExt, '외부 노드 이름과 같아요')
  })
  it('지원하지 않는 판·섞인 형식은 열지 않는다', () => {
    for (const v of [1, 4, '3', null]) { const o = v2(); o.schemaVersion = v; const r = open(o); expect(r.ok || r.error.code).toBe('unsupported-schema') }
    const mixed = JSON.parse(goldenV3); mixed.links = v2().links
    const r = open(mixed); expect(r.ok || r.error.code).toBe('unknown-field') // v3에 links 칸 = 섞인 파일
  })
})

describe('CW-202 망가진 글 (fuzz)', () => {
  it('기준 파일의 아무 곳을 바꾸거나 잘라도 던지지 않고, 열리면 저장·다시 열기가 같다', () => {
    fc.assert(fc.property(fc.nat({ max: v2Text.length - 1 }), fc.nat({ max: 40 }), fc.string({ maxLength: 6 }), (at, cut, ins) => {
      const text = v2Text.slice(0, at) + ins + v2Text.slice(Math.min(v2Text.length, at + cut))
      const r = parseProject(text)
      if (r.ok) { const s = serializeProject(r.document); const again = parseProject(s); expect(again.ok && serializeProject(again.document)).toBe(s) }
      else expect(CODES).toContain(r.error.code)
    }), { numRuns: 400, seed: 20261107 })
  })
})
