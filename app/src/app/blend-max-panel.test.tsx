/** @vitest-environment jsdom */
// BLEND-MAX-01: 그물 판에 '앱 안 Blender → Max' 줄(잰 값 → 보내기)이 보임 — 사람이 어떤 잰 값이 어디로 가는지 본다. 등급: unit(jsdom · 실제 명령으로 만든 작품).
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MeshPanel } from './mesh-panel.tsx'
import { writeNode } from '../loop/mesh.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { blendSceneNode } from '../model/blend.ts'
afterEach(cleanup)

describe('BLEND-MAX-01 그물 판', () => {
  it('잰 값 → Max 보내기 줄 · 물체·값 이름 · 아직 안 보냄', () => {
    const store = createDocumentStore(aiCanvasProject('bm'))
    const scene = blendSceneNode('node-blend-p', { copy: 'p.blend', source: { name: 'p.blend', sha256: 'c'.repeat(64) }, blenderVersion: '5.3.0' }, [], ['Crystal'])
    const r = store.dispatch({ id: 'x', label: 'x', origin: 'user', ops: [
      { type: 'node.add', args: { node: scene, position: { x: 0, y: 900 } } },
      { type: 'node.add', args: { node: writeNode('node-w', { program: 'max', path: '/max/area_in', par: 'value', label: 'area_in' }, 'area_in'), position: { x: 400, y: 900 } } },
      { type: 'edge.connect', args: { edge: { id: 'e1', source: { nodeId: 'node-blend-p', portId: 'm:Crystal:area' }, target: { nodeId: 'node-w', portId: 'in' } } } },
    ] })
    if (!r.ok) throw new Error(r.error.message)
    render(<MeshPanel project={store.getSnapshot().document} missing={{}} onOpen={() => undefined} onRebuild={() => undefined} onClose={() => undefined} />)
    const row = screen.getByTestId('mesh-blend-row')
    expect(row.textContent).toContain('앱 안 Blender → Max')
    expect(row.textContent).toContain('Crystal area')
    expect(row.textContent).toContain('값 안 옴')
  })
})
