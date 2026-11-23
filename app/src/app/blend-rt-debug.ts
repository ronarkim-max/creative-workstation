/**
 * RT-TDR-01 실시간 화면 **시험·진단 손잡이**(새 사용자 UI 아님 · 기본값은 아무것도 안 끔).
 * PC P45(Windows NVIDIA · Electron ANGLE D3D11 · 조수정 장 IV 프레임 4241)에서 머리글 "화면 문제: GPU 문맥 잃음" → P43 → P44에 새로 생긴 렌더 일이 원인으로 보임.
 * 어느 항인지 PC에서 하나씩 끄며 찾도록: 앱을 켤 때 환경 변수
 *   CW_RT_OFF   = 쉼표 목록(아래 RT_OFF_KEYS 이름 — 예 'vpl,water') → 그 항을 셰이더 정의·렌더러 차례에서 뺌
 *   CW_RT_FORCE = safe | full | studio → 시작 길(문맥을 잃으면 똑같이 한 단씩 내림 — 거듭 잃어 Chromium이 3D를 막지 않게)
 * desktop main(rt-debug.cjs 'cw:rt-debug') → preload rtDebug() → 여기 rtDebug.set → blend-gl(화면 스레드) / blend-gl-remote → 일꾼('debug' 글).
 * 안전 길(RT_SAFE · P43 방식) = P44 여섯 항(P44_KEYS)을 다 끈 것과 같은 정의 묶음.
 */
export type RtMode = 'full' | 'safe' | 'studio'
/** 끌 수 있는 항(이름 → 무엇이 빠지나). 앞 여섯은 P43 → P44에 새로 생긴 렌더 일 · 뒤는 그 전부터 있던 무거운 일(대조용) */
export const RT_OFF_KEYS = {
  shadow8: '그림자 표본기 8칸·모든 빛 그림자 → 표본기 5칸·단계별 5/4/3 빛(P43)',
  pcfloop: 'PCF 단계 고리(uPcf로 끊음) → 고정 12탭(P43)',
  vpl: '간접광 점(겉면 조도 · 물에 비친 점)',
  water: '물 판 안쪽 되비침(굴절 광선 · 8걸음)',
  relief: '노드 바위 결(Voronoi·잡음 사슬) → 예전 범프 근사',
  tone3d: '3D 톤 표(Blender OCIO) → AgX 근사',
  fog: '안개·빛살 차례(½ 해상도 광선 걸음)',
  ssr: '화면 공간 반사 걸음',
  layers: '겉면 층(소금꽃·결정 줄)',
  coat: '코트(젖은 막) 두 번째 빛 합',
  hires: '고해상도 → 그림 ≤ 1280×720',
} as const
export type RtOffKey = keyof typeof RT_OFF_KEYS
export const P44_KEYS: readonly RtOffKey[] = ['shadow8', 'pcfloop', 'vpl', 'water', 'relief', 'tone3d']
/** 항 → 셰이더 정의(정의가 없는 항은 렌더러 차례에서만 뺌) */
export const OFF_DEFINE: Partial<Record<RtOffKey, string>> = { shadow8: 'RT_SH5', pcfloop: 'RT_PCF12', vpl: 'RT_NO_VPL', water: 'RT_NO_WATER', relief: 'RT_NO_RELIEF', tone3d: 'RT_NO_LUT', coat: 'RT_NO_COAT' }
export const HIRES_OFF_PX = 1280 * 720
export interface RtDebug { off: RtOffKey[]; force: RtMode | null; /** 모르는 이름(오타 — 머리글에 보임) */ unknown: string[] }
export const NO_DEBUG: RtDebug = Object.freeze({ off: [], force: null, unknown: [] }) as RtDebug

/** 환경 변수 글 → 설정(대소문자·빈칸·세미콜론 무시 · 같은 이름 한 번 · 'p44'·'all' = 여섯 항) */
export function parseRtDebug(env: { CW_RT_OFF?: unknown; CW_RT_FORCE?: unknown } | null | undefined): RtDebug {
  const off: RtOffKey[] = [], unknown: string[] = []
  for (const raw of String(env?.CW_RT_OFF ?? '').split(/[\s,;]+/)) {
    const k = raw.trim().toLowerCase(); if (!k) continue
    const ks = k === 'p44' || k === 'all' ? P44_KEYS : k in RT_OFF_KEYS ? [k as RtOffKey] : null
    if (!ks) { if (!unknown.includes(raw.trim())) unknown.push(raw.trim()); continue }
    for (const x of ks) if (!off.includes(x)) off.push(x)
  }
  const f = String(env?.CW_RT_FORCE ?? '').trim().toLowerCase()
  const force = f === 'safe' || f === 'full' || f === 'studio' ? f : null
  if (f && !force) unknown.push(`CW_RT_FORCE=${f}`)
  return { off, force, unknown }
}
const same = (a: RtDebug, b: RtDebug) => a.force === b.force && a.off.join() === b.off.join() && a.unknown.join() === b.unknown.join()

/** 렌더러가 한 길(지금/안전)을 만들 때 빼는 것: 셰이더 정의 + 차례에서 빼는 것 */
export interface RtCuts { keys: RtOffKey[]; defines: string[]; sh5: boolean; vpl: boolean; water: boolean; lut: boolean; fog: boolean; ssr: boolean; layers: boolean; maxPx: number | null }
export function rtCuts(safe: boolean, off: readonly RtOffKey[] = []): RtCuts {
  const k = new Set<RtOffKey>([...(safe ? P44_KEYS : []), ...off])
  const keys = (Object.keys(RT_OFF_KEYS) as RtOffKey[]).filter((x) => k.has(x))
  return { keys, defines: [...(safe ? ['RT_SAFE'] : []), ...keys.map((x) => OFF_DEFINE[x]).filter((d): d is string => !!d)],
    sh5: k.has('shadow8'), vpl: !k.has('vpl'), water: !k.has('water'), lut: !k.has('tone3d'), fog: !k.has('fog'), ssr: !k.has('ssr'), layers: !k.has('layers'), maxPx: k.has('hires') ? HIRES_OFF_PX : null }
}

let cur: RtDebug = NO_DEBUG
const subs = new Set<(d: RtDebug) => void>()
/** 지금 스레드의 시험 설정(화면 스레드 = 데스크톱에서 · 일꾼 = 화면이 보낸 것) */
export const rtDebug = {
  get: (): RtDebug => cur,
  set(d: RtDebug) { if (same(d, cur)) return; cur = { off: [...d.off], force: d.force, unknown: [...d.unknown] }; subs.forEach((f) => f(cur)) },
  subscribe(f: (d: RtDebug) => void) { subs.add(f); return () => { subs.delete(f) } },
}
/** 머리글 짧은 글(아무것도 없으면 '') — 예 "시험: 끔 vpl,water · 길 safe" */
export function rtDebugLabel(d: RtDebug = cur): string {
  const p = [d.off.length ? `끔 ${d.off.join(',')}` : '', d.force ? `길 ${d.force}` : '', d.unknown.length ? `모르는 이름 ${d.unknown.join(',')}` : ''].filter(Boolean)
  return p.length ? `시험: ${p.join(' · ')}` : ''
}

/** 진단 수(__cwRt.stats() · 일꾼이면 stats 글로 화면 스레드에 옮김) */
export interface RtDiag { lost: number; restored: number; mode: RtMode; /** 마지막으로 문맥을 잃은 때의 길 */ lostMode: RtMode | null; downs: string[]; passMs: Record<string, number>; gpuMs: number; timer: string; cuts: string[]; debug: RtDebug }
export const rtDiag: RtDiag = { lost: 0, restored: 0, mode: 'full', lostMode: null, downs: [], passMs: {}, gpuMs: 0, timer: '', cuts: [], debug: NO_DEBUG }
export const rtDiagSnapshot = (): RtDiag => ({ ...rtDiag, downs: [...rtDiag.downs], passMs: { ...rtDiag.passMs }, cuts: [...rtDiag.cuts], debug: rtDebug.get() })

/** 화면 스레드: 데스크톱이 준 환경 변수를 한 번 읽음(없으면 그대로 — 웹·시험) */
export function loadRtDebug(w: unknown = globalThis): void {
  const c = (w as { creativeConnections?: { rtDebug?(): Promise<{ off?: string; force?: string } | null> } }).creativeConnections
  void c?.rtDebug?.().then((r) => rtDebug.set(parseRtDebug({ CW_RT_OFF: r?.off, CW_RT_FORCE: r?.force }))).catch(() => undefined)
}
if (typeof window !== 'undefined') loadRtDebug(window)
