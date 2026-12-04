/** BAND-LINK-01: 작품 음악에 저장하는 '크기·대역 값 보내기' 설정(값 계산은 loop/sound-bands.ts) */
/** 작품에 저장하는 설정 — 크기·대역 값을 어느 프로그램으로 보낼지(앱 안 Blender는 잇기가 band:<이름>을 고를 때 끌어감) */
export const BAND_APPS = ['touchdesigner', 'max', 'pd'] as const
export type BandApp = (typeof BAND_APPS)[number]
export interface BandsOut { to: BandApp[] }
export function bandsProblems(v: unknown): string[] {
  if (v === undefined) return []
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return ['music.bands: 객체가 아님']
  const o = v as Record<string, unknown>, out: string[] = []
  for (const k of Object.keys(o)) if (k !== 'to') out.push(`music.bands: 모르는 칸 ${JSON.stringify(k).slice(0, 40)}`)
  if (!Array.isArray(o.to) || o.to.length > BAND_APPS.length || !o.to.every((x) => (BAND_APPS as readonly unknown[]).includes(x)) || new Set(o.to).size !== o.to.length) out.push(`music.bands.to: ${BAND_APPS.join(' | ')} 겹치지 않게`)
  return out
}
