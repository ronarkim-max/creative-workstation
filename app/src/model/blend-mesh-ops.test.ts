/** D8-OPS 연산 표: 앱 표 = 사이드카 정본(integrations/blender_mesh_ops.json)과 똑같음 · 매개변수 검사(범위 밖 거절) · 기본값 · AI 설명은 표에서. 등급: unit. */
import tableText from '../../../integrations/blender_mesh_ops.json?raw'
import { describe, expect, it } from 'vitest'
import { OP_HELP } from './op-help.ts'
import { MESH_OP_TABLE, MESH_TABLE_KINDS, meshOpHelp, tableDefaults, tableProblem } from './blend-mesh-ops.ts'

describe('D8-OPS 메시 연산 표', () => {
  it('앱 표 = 사이드카가 읽는 표(한 정본 — 둘이 어긋나면 실패)', () => {
    const j = JSON.parse(tableText) as Record<string, unknown>
    delete j._
    expect(MESH_OP_TABLE).toEqual(j)
    expect(MESH_TABLE_KINDS).toEqual(['bevel', 'inset', 'merge-distance', 'merge-first', 'merge-last'])
  })
  it('매개변수: 표 범위·형식만 · 모르는 이름·모드 = 거절 · 빠진 것은 기본값', () => {
    expect(tableProblem('bevel', 'edge', { width: 0.2, segments: 3 }, [0, 1])).toBeNull()
    expect(tableProblem('bevel', 'face', {}, [0, 1])).not.toBeNull()
    expect(tableProblem('bevel', 'edge', { width: 0 }, [0, 1])).not.toBeNull()
    expect(tableProblem('bevel', 'edge', { segments: 1.5 }, [0, 1])).not.toBeNull()
    expect(tableProblem('bevel', 'edge', { segments: 65 }, [0, 1])).not.toBeNull()
    expect(tableProblem('inset', 'face', { individual: 1 }, [0, 1, 2])).not.toBeNull()
    expect(tableProblem('inset', 'face', { depth: -0.5 }, [0, 1, 2])).toBeNull()
    expect(tableProblem('merge-first', 'vert', { at: 5 }, [0, 1])).not.toBeNull()
    expect(tableProblem('merge-first', 'vert', { at: 1 }, [0, 1])).toBeNull()
    expect(tableProblem('merge-distance', 'vert', { nope: 1 }, [0, 1])).not.toBeNull()
    expect(tableDefaults('merge-last', [4, 2, 9])).toEqual({ at: 9 })
    expect(tableDefaults('bevel', [0, 1])).toEqual({ width: 0.1, segments: 1, profile: 0.5 })
  })
  it('AI 설명은 표에서 만든 글(연산·모드·범위·기본값)', () => {
    const h = meshOpHelp()
    for (const k of MESH_TABLE_KINDS) expect(h).toContain(k)
    expect(h).toContain('segments int 1~64 기본 1')
    expect(OP_HELP['blend.edit'].does).toContain(h) // AI·자동화가 읽는 명령 설명(같은 표)
  })
})
