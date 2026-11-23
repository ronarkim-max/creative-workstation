import { tearExternal, type ExternalItem } from '../loop/external-fragment.ts'
import type { TdStructure } from '../loop/td-structure.ts'

/**
 * R0-PICK-TEAR-01: 결과에서 고른 외부(Blender) 구조 단계 하나를 그 자리에서 라이브러리로 — 구조 화면의 뜯기와 같은 tearExternal
 * (위쪽 단계는 넣지 않음 · 바깥과 이어지던 자리는 기억 · 읽기만). 돌려주는 글 = 한 일 또는 못 한 이유(화면에 그대로 보임).
 */
export function tearStepToLibrary(structure: TdStructure | null | undefined, source: 'td' | 'blender', path: string, addExternal: (item: ExternalItem) => string | null): string {
  if (!structure) return `아직 ${source === 'td' ? 'TouchDesigner' : 'Blender'} 구조를 못 받았어요 — 구조가 오면 다시 눌러 주세요`
  try {
    const item = tearExternal(structure, source, path, [], { id: `ext-${crypto.randomUUID()}`, now: Date.now() })
    return addExternal(item) ?? `뜯었어요 · ${item.name} · 단계 ${item.ops.length}개 · 바깥 연결 ${item.sockets.length}곳 (라이브러리 · 외부 조각)`
  } catch (e) { return e instanceof Error ? e.message : '뜯지 못했어요' }
}
