// 검토 E4(D4D5-1 · 재현 zz-d4-fmt): 못 읽는 사건 연산 글(다음 판 연산 등)이 든 작품도 열림 · 글은 그대로 보존(다시 저장 같은 바이트) · 그 노드만 꺼짐 · 길이·제어 문자만 정확한 이유로 거절.
// 등급: unit(진짜 형식 parse/serialize · 진짜 노드 만들기). 옛 작품 열기는 기존 형식 시험.
import { expect, it } from 'vitest'
import { createSeedProject } from './seed.ts'
import { parseProject, serializeProject } from './format.ts'
import { readNode } from '../loop/mesh.ts'
import { addTrack } from './music-edit.ts'
import { EVENT_OPS_MAX, parseEventOps } from './event-ops.ts'
import type { Project } from './types.ts'

function withPdEvents(events: string): string {
  const p = createSeedProject() as Project
  let k = 0
  const mm = addTrack(p.music, 'empty', (x: string) => `${x}fm${++k}`).music
  const music = { ...mm, tracks: mm.tracks.map((t, i) => (i === mm.tracks.length - 1 ? { ...t, id: 'trk', pd: { patch: 'obj 10 10 s cw_out_go;' } } : t)) }
  const n = readNode('node-pd-ev', { program: 'pd', path: '/pd/trk', chan: 'cw_out_go', events } as never, 'x', 0, 1)
  const q = { ...p, music, composition: { ...p.composition, nodes: { ...p.composition.nodes, [n.id]: n }, nodeOrder: [...p.composition.nodeOrder, n.id] }, layout: { ...p.layout, nodes: { ...p.layout.nodes, [n.id]: { x: 0, y: 0 } } } } as Project
  return serializeProject(q)
}

it('읽히는 연산: 왕복 같은 글·같은 바이트', () => {
  const s = withPdEvents('route go | delay 50 | pulse 100')
  const a = parseProject(s); expect(a.ok).toBe(true)
  if (!a.ok) return
  expect((a.document.composition.nodes['node-pd-ev'] as unknown as { external: { events: string } }).external.events).toBe('route go | delay 50 | pulse 100')
  expect(serializeProject(a.document)).toBe(s)
})
it('못 읽는 연산(gate 3): 작품이 열림 · 글 보존 · 다시 저장 같은 바이트 · 그 노드 연산만 무효(이유 글)', () => {
  const good = withPdEvents('counter')
  const bad = JSON.parse(good); bad.composition.nodes['node-pd-ev'].external.events = 'gate 3'
  const txt = JSON.stringify(bad, null, 2)
  const b = parseProject(txt)
  expect(b.ok, JSON.stringify(!b.ok && b.error)).toBe(true)
  if (!b.ok) return
  expect((b.document.composition.nodes['node-pd-ev'] as unknown as { external: { events: string } }).external.events).toBe('gate 3')
  const again = parseProject(serializeProject(b.document)); expect(again.ok).toBe(true)
  expect('error' in parseEventOps('gate 3')).toBe(true)
})
it('너무 긴 글·제어 문자만 거절 — 이유가 사건 연산(경로·이름 아님)', () => {
  const good = JSON.parse(withPdEvents('counter'))
  for (const ev of ['x'.repeat(EVENT_OPS_MAX + 1), 'counter\n| state']) {
    const bad = structuredClone(good); bad.composition.nodes['node-pd-ev'].external.events = ev
    const r = parseProject(JSON.stringify(bad))
    expect(r.ok).toBe(false)
    if (!r.ok) { expect(JSON.stringify(r.error)).toMatch(/사건 연산\(events\)/); expect(JSON.stringify(r.error)).not.toMatch(/경로·이름/) }
  }
})
