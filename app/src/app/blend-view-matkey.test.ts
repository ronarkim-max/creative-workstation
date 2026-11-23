/** MAT-NODES-01 재질 지문: 점 자리가 같아도 재질 값·노드 트리가 바뀌면 달라져야 옛 Blender 그림을 계속 덮어 두지 않는다. 등급: unit. */
import { describe, expect, it } from 'vitest'
import { materialKey, meshHash } from './blend-view.ts'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'

const mesh = (color: number[]): EvaluatedMesh => ({ object: 'Cube', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], material: { name: 'M', color, metallic: 0, roughness: 0.5, alpha: 1 } } as unknown as EvaluatedMesh)

describe('MAT-NODES-01 materialKey', () => {
  it('메시 지문은 같아도 재질 색이 다르면 다름 · 같은 입력이면 같음', () => {
    const a = [mesh([0.1, 0.2, 0.8])], b = [mesh([0.1, 0.9, 0.05])]
    expect(meshHash(a)).toBe(meshHash(b))
    expect(materialKey(a)).not.toBe(materialKey(b)); expect(materialKey(a)).toBe(materialKey([mesh([0.1, 0.2, 0.8])]))
  })
  it('3D 화면 재질 값이 같아도(이어진 입력 뒤의 노드 값처럼) 읽은 노드 트리가 다르면 다름', () => {
    const a = [mesh([0.1, 0.2, 0.8])]
    expect(materialKey(a, [{ name: 'M', nodes: [{ name: 'Tint', v: 0.9 }] }])).not.toBe(materialKey(a, [{ name: 'M', nodes: [{ name: 'Tint', v: 0.2 }] }]))
    expect(materialKey(a, [])).toBe(materialKey(a))
  })
})
