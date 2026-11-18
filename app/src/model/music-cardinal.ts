/**
 * CARDINAL-WASM-01(사용자 11-18 23:10~23:12 "카디날 소스를 개조해가지고 우리만의 시퀀서 렉으로" · "GPL 괜찮음 — 개조해서 합치기"):
 * 트랙 하나를 '카디널 엔진' 트랙으로 — 그 트랙 소리는 Cardinal(Rack 엔진 + Fundamental 모듈)을 wasm으로 빌드한 엔진이 낸다.
 * 작품에는 패치 글만 둔다(engine/cardinal-lite/lite_engine.hpp의 글 형식: module·param·cable·out — rate·frames·seq는 앱이 정함).
 * 0번 모듈 = 우리 시퀀서(출력 0 게이트 10V · 1 V/oct, 0V = C4). 기존 트랙 종류·랙은 그대로(새 종류 하나 — ASSUMPTION CARDINAL-TRACK).
 */
export interface MusicCardinal { patch: string }

export const CARDINAL_MODELS = ['VCO', 'VCF', 'VCA', 'ADSR', 'LFO', 'Mixer'] as const
export const CARDINAL_PATCH_MAX = 16000

/** 기본 패치: VCO 톱니 → VCF(LFO가 차단 주파수를 흔듦) → VCA ← ADSR — evidence/CARDINAL-20261118/patch-bass.txt에서 시퀀서·길이 줄만 뺀 것 */
export const CARDINAL_DEFAULT_PATCH = [
  'module 1 VCO', 'module 2 VCF', 'module 3 VCA', 'module 4 ADSR', 'module 5 LFO',
  'param 2 0 0.35', 'param 2 2 0.55', 'param 2 3 0.4',
  'param 4 0 0.05', 'param 4 1 0.3', 'param 4 2 0.4', 'param 4 3 0.25',
  'param 5 2 -1',
  'cable 0 1 1 0', 'cable 1 2 2 3', 'cable 2 0 3 2', 'cable 0 0 4 4', 'cable 4 0 3 1', 'cable 5 0 2 0',
  'out 3 0',
].join('\n')

const LINE = /^(module \d{1,6} [A-Za-z]{1,16}|param \d{1,6} \d{1,3} -?\d+(\.\d+)?(e-?\d+)?|cable \d{1,6} \d{1,3} \d{1,6} \d{1,3}|out \d{1,6} \d{1,3}|seed \d{1,12} \d{1,12})$/

/** 작품에 넣기 전 검사(글 형식·모듈 이름·길이·out 하나). 엔진이 다시 검사한다(단자 번호 범위 등) — 여기는 모양만. */
export function cardinalProblems(c: unknown, at: string): string[] {
  const out: string[] = []
  if (!c || typeof c !== 'object' || Array.isArray(c)) return [`${at}: 객체가 아님`]
  const keys = Object.keys(c)
  for (const k of keys) if (k !== 'patch') out.push(`${at}.${k}: 모르는 칸`)
  const patch = (c as { patch?: unknown }).patch
  if (typeof patch !== 'string') return [...out, `${at}.patch: 글이 아님`]
  if (patch.length > CARDINAL_PATCH_MAX) out.push(`${at}.patch: ${CARDINAL_PATCH_MAX}자까지`)
  let outs = 0
  patch.split('\n').forEach((raw, i) => {
    const l = raw.trim(); if (!l || l.startsWith('#')) return
    if (!LINE.test(l)) { out.push(`${at}.patch ${i + 1}줄: 모르는 명령 "${l.slice(0, 40)}"`); return }
    const w = l.split(' ')
    if (w[0] === 'module' && !(CARDINAL_MODELS as readonly string[]).includes(w[2]!)) out.push(`${at}.patch ${i + 1}줄: 없는 모듈 ${w[2]}`)
    if (w[0] === 'module' && w[1] === '0') out.push(`${at}.patch ${i + 1}줄: 0번은 시퀀서 자리`)
    if (w[0] === 'out') outs++
  })
  if (outs !== 1) out.push(`${at}.patch: out 줄이 하나여야 함`)
  return out
}
