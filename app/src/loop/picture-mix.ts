/**
 * 여러 외부 화면 합성(VISUAL-01 "외부 프로그램을 결합해 만든 최종 결과물", 2026-11-04 첫 단계).
 * TD와 Blender 화면이 둘 다 올 때: 하나만 앞에 보이기(지금까지) 또는 겹치기(층 순서·섞는 방식·투명도).
 *
 * ASSUMPTION: 이번에는 이 컴퓨터에 기억하는 보기 설정. 작품 파일 안의 실제 합성 노드(Undo·저장 포함)로 옮기는 것은 트랙 C1/C4.
 */
export type PictureKey = 'td' | 'blender'
export const BLENDS = ['normal', 'plus-lighter', 'screen', 'multiply', 'difference'] as const
export type Blend = (typeof BLENDS)[number]
export const BLEND_NAMES: Record<Blend, string> = { normal: '보통(덮기)', 'plus-lighter': '더하기', screen: '스크린', multiply: '곱하기', difference: '차이' }

export interface PictureMix {
  mode: 'front' | 'layer'
  /** 'front'일 때 앞에 둘 화면 */
  front: PictureKey
  /** 'layer'일 때 위에 올릴 화면(다른 하나는 아래, 보통으로) */
  top: PictureKey
  blend: Blend
  /** 위 층 투명도 0~1 */
  opacity: number
}
export const defaultMix = (): PictureMix => ({ mode: 'front', front: 'td', top: 'blender', blend: 'screen', opacity: 1 })

const isKey = (v: unknown): v is PictureKey => v === 'td' || v === 'blender'
/** 저장된 것을 다시 읽을 때: 모르는 값은 기본값으로(작업은 막지 않음). */
export function cleanMix(v: unknown): PictureMix {
  const d = defaultMix()
  if (typeof v !== 'object' || v === null) return d
  const o = v as Record<string, unknown>
  return {
    mode: o.mode === 'layer' ? 'layer' : 'front',
    front: isKey(o.front) ? o.front : d.front,
    top: isKey(o.top) ? o.top : d.top,
    blend: (BLENDS as readonly unknown[]).includes(o.blend) ? (o.blend as Blend) : d.blend,
    opacity: typeof o.opacity === 'number' && Number.isFinite(o.opacity) ? Math.min(1, Math.max(0, o.opacity)) : d.opacity,
  }
}

export interface LayerStyle { visible: boolean; z: number; blend: Blend; opacity: number; /** 비율이 달라 생기는 빈 테두리를 투명하게(위 층) */ clearEdges: boolean }

/**
 * 지금 오는 화면(live)과 설정으로 각 화면을 어떻게 그릴지. 하나만 오면 섞을 것이 없으니 그 하나를 보통으로.
 * 'front'의 앞 화면이 안 오면 오는 다른 화면을 보인다(지금까지와 같음).
 */
export function layerStyles(mix: PictureMix, live: Record<PictureKey, boolean>): Record<PictureKey, LayerStyle> {
  const off: LayerStyle = { visible: false, z: 0, blend: 'normal', opacity: 1, clearEdges: false }
  const plain = (z: number): LayerStyle => ({ visible: true, z, blend: 'normal', opacity: 1, clearEdges: false })
  const both = live.td && live.blender
  if (!both) return { td: live.td ? plain(1) : off, blender: live.blender ? plain(1) : off }
  if (mix.mode === 'front') return mix.front === 'td' ? { td: plain(1), blender: off } : { td: off, blender: plain(1) }
  const bottom: PictureKey = mix.top === 'td' ? 'blender' : 'td'
  const top: LayerStyle = { visible: true, z: 2, blend: mix.blend, opacity: mix.opacity, clearEdges: true }
  return { [bottom]: plain(1), [mix.top]: top } as Record<PictureKey, LayerStyle>
}

/** 결과 화면 위에서 고르기·단계 띠·"실제 구조 보기"가 기준으로 삼을 화면: 겹치기면 위 층, 아니면 보이는 하나. */
export function mainPicture(mix: PictureMix, live: Record<PictureKey, boolean>): PictureKey | null {
  const s = layerStyles(mix, live)
  if (s.td.visible && s.blender.visible) return mix.top
  return s.td.visible ? 'td' : s.blender.visible ? 'blender' : null
}

const KEY = 'cw.pictureMix.v1'
export function readMix(storage: Pick<Storage, 'getItem'> | null): PictureMix {
  try { const raw = storage?.getItem(KEY); return raw ? cleanMix(JSON.parse(raw)) : defaultMix() } catch { return defaultMix() }
}
export function writeMix(storage: Pick<Storage, 'setItem'> | null, mix: PictureMix): void {
  try { storage?.setItem(KEY, JSON.stringify(mix)) } catch { /* 이번 실행 동안만 */ }
}
