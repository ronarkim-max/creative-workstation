import type { GraphNode } from '../model/types.ts'
import { isShape } from '../loop/fragment.ts'
/** 디자인 시스템의 매체 색: 노드 종류 → 매체(구조 카드·Inspector 노브가 같은 색). */
export const mediumOf = (m: GraphNode): string => m.kind === 'audio' ? 'audio' : m.kind === 'visual' ? (isShape(m) ? '3d' : 'image') : m.kind === 'delay' ? 'event' : m.kind === 'output' ? 'out' : 'control'
