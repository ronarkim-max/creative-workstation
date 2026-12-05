/**
 * D8-OPS(사용자 승인 12-03 21:52): 메시 편집 연산 표 — 정본은 integrations/blender_mesh_ops.json(사이드카가 읽음). 이 파일은 같은 표(시험
 * blend-mesh-ops.test.ts가 둘이 똑같은지 봄 — 층 규칙상 model이 바깥 파일을 읽지 않아 옮겨 적음). 앱 화면(편집 모드 연산 칸)·AI(op-help — blend.edit 설명)·
 * 작품 검사(meshEditProblem)가 모두 이 표 하나로 매개변수·기본값·범위·고르기 모드를 정함. 새 연산 = 표 한 줄 + 사이드카 bmesh 연결 한 줄.
 */
export type MeshParamDef =
  | { type: 'float' | 'int'; default: number; min: number; max: number; label: string }
  | { type: 'bool'; default: boolean; label: string }
  | { type: 'pick'; default: 'first' | 'last'; label: string }
/** 그 모드에서 고른 것이 무엇이어야 하나: vert 점 1+ · verts2 점 2+ · edge 양 끝이 골라진 변 1+ · face 모든 점이 골라진 면 1+ */
export type MeshNeeds = 'vert' | 'verts2' | 'edge' | 'face'
export interface MeshOpRow { label: string; key: string; bmesh: string; modes: Partial<Record<'vert' | 'edge' | 'face', MeshNeeds>>; params: Record<string, MeshParamDef> }
export const MESH_OP_TABLE = {
  "bevel": {
    "label": "모서리 깎기",
    "key": "Ctrl+B",
    "bmesh": "bevel",
    "modes": {
      "edge": "edge",
      "vert": "vert"
    },
    "params": {
      "width": {
        "type": "float",
        "default": 0.1,
        "min": 1e-06,
        "max": 1000000,
        "label": "폭(로컬)"
      },
      "segments": {
        "type": "int",
        "default": 1,
        "min": 1,
        "max": 64,
        "label": "분할"
      },
      "profile": {
        "type": "float",
        "default": 0.5,
        "min": 0,
        "max": 1,
        "label": "모양"
      }
    }
  },
  "inset": {
    "label": "안쪽 면 넣기",
    "key": "I",
    "bmesh": "inset_region",
    "modes": {
      "face": "face"
    },
    "params": {
      "thickness": {
        "type": "float",
        "default": 0.1,
        "min": 0,
        "max": 1000000,
        "label": "두께(로컬)"
      },
      "depth": {
        "type": "float",
        "default": 0,
        "min": -1000000,
        "max": 1000000,
        "label": "깊이(로컬)"
      },
      "individual": {
        "type": "bool",
        "default": false,
        "label": "면마다 따로"
      }
    }
  },
  "merge-distance": {
    "label": "거리로 합치기",
    "key": "M → 거리",
    "bmesh": "remove_doubles",
    "modes": {
      "vert": "verts2",
      "edge": "verts2",
      "face": "verts2"
    },
    "params": {
      "distance": {
        "type": "float",
        "default": 0.0001,
        "min": 0,
        "max": 1000000,
        "label": "거리(로컬)"
      }
    }
  },
  "merge-first": {
    "label": "처음 점으로 합치기",
    "key": "M → 처음",
    "bmesh": "pointmerge",
    "modes": {
      "vert": "verts2",
      "edge": "verts2",
      "face": "verts2"
    },
    "params": {
      "at": {
        "type": "pick",
        "default": "first",
        "label": "처음 고른 점"
      }
    }
  },
  "merge-last": {
    "label": "마지막 점으로 합치기",
    "key": "M → 마지막",
    "bmesh": "pointmerge",
    "modes": {
      "vert": "verts2",
      "edge": "verts2",
      "face": "verts2"
    },
    "params": {
      "at": {
        "type": "pick",
        "default": "last",
        "label": "마지막 고른 점"
      }
    }
  }
} as const satisfies Record<string, MeshOpRow>
export type MeshTableKind = keyof typeof MESH_OP_TABLE
export type MeshParams = Record<string, number | boolean>
export const MESH_TABLE_KINDS = Object.keys(MESH_OP_TABLE) as MeshTableKind[]
export const isTableKind = (k: unknown): k is MeshTableKind => typeof k === 'string' && Object.prototype.hasOwnProperty.call(MESH_OP_TABLE, k)
const row = (k: MeshTableKind): MeshOpRow => MESH_OP_TABLE[k] as MeshOpRow

/** 표대로 매개변수 검사(사이드카 table_params와 같은 규칙 — 범위 밖은 거절, 깎아 맞추지 않음). verts = 고른 차례 */
export function tableProblem(kind: MeshTableKind, mode: string, params: unknown, verts: readonly number[]): string | null {
  const r = row(kind)
  if (!(mode in r.modes)) return `${kind}: mode(${Object.keys(r.modes).join('·')})`
  if (params === undefined) return null
  if (!params || typeof params !== 'object' || Array.isArray(params)) return `${kind}: params`
  for (const [name, v] of Object.entries(params as Record<string, unknown>)) {
    const d = r.params[name]; if (!d) return `${kind}: 모르는 매개변수 ${name}(${Object.keys(r.params).join('·')})`
    if (d.type === 'bool') { if (typeof v !== 'boolean') return `${kind}: ${name}(참·거짓)`; continue }
    if (d.type === 'pick') { if (!(v === 'first' || v === 'last' || (Number.isInteger(v) && verts.includes(v as number)))) return `${kind}: ${name}(고른 점 중 하나)`; continue }
    if (typeof v !== 'number' || !Number.isFinite(v) || (d.type === 'int' && !Number.isInteger(v)) || v < d.min || v > d.max) return `${kind}: ${name}(${d.type === 'int' ? '정수' : '수'} ${d.min}~${d.max})`
  }
  return null
}
/** 기본값으로 채운 매개변수(pick = 고른 차례의 처음·마지막 점 번호) */
export function tableDefaults(kind: MeshTableKind, verts: readonly number[]): MeshParams {
  const out: MeshParams = {}
  for (const [name, d] of Object.entries(row(kind).params)) out[name] = d.type === 'pick' ? (d.default === 'first' ? verts[0]! : verts[verts.length - 1]!) : d.default
  return out
}
export const tableNeeds = (kind: MeshTableKind, mode: 'vert' | 'edge' | 'face'): MeshNeeds | null => row(kind).modes[mode] ?? null
export const tableRow = row
/** AI·자동화 설명(op-help의 blend.edit) — 표에서 만든 글(따로 적지 않음) */
export function meshOpHelp(): string {
  return MESH_TABLE_KINDS.map((k) => { const r = row(k); return `${k}(${r.label} · 모드 ${Object.keys(r.modes).join('/')} · ${Object.entries(r.params).map(([n, d]) => d.type === 'float' || d.type === 'int' ? `${n} ${d.type} ${d.min}~${d.max} 기본 ${d.default}` : `${n} ${d.type} 기본 ${d.default}`).join(', ')})` }).join(' · ')
}
