/**
 * ART-TIDEWELL-01 「조수정 — Tidewell」 앱 시퀀서 편곡 짓기(정본 = 이 글 · 결과 = tidewell-music.json).
 * 72 BPM · 64마디(≈ 3분 33초) · 장 경계 마디 1/13/33/49(콘셉트 문서 2절).
 *
 * 두 단계로 짓는다(어디까지가 AI 편곡 말이고 어디부터가 사람 편집 함수인지 정직하게 나눔):
 *  1) AI 길 — app_music ops(loop/ai-music-ops.ts applyMusicOps: Claude가 MCP app_music으로 보내는 말과 같은 함수).
 *     템포·트랙·클립(스텝 = 확률·미세 타이밍·세기 · 음표 클립).
 *  2) 사람 편집 함수 — model/music-edit.ts(사람이 시퀀서 화면에서 부르는 것과 같은 함수): 악기 값·리턴 리버브·마스터·Pd 패치 달기.
 *     app_music ops에는 이것을 하는 말이 없다(아래 GAPS — 작품 제작 중 찾은 AI 조작 한계로 기록).
 *
 * 쓰는 법: node build_music.ts  → 같은 폴더 tidewell-music.json
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyMusicOps } from '../../../../app/src/loop/ai-music-ops.ts'
import { insertModule, setMaster, setModuleParam, updateTrack } from '../../../../app/src/model/music-edit.ts'
import { musicProblems, type MusicSection } from '../../../../app/src/model/music.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
export const TIDEWELL_BPM = 72
export const TIDEWELL_BARS = 64
/** 장 경계(0부터 센 마디) — I 0–11 · II 12–31 · III 32–47 · IV 48–63 */
export const CHAPTERS = [0, 12, 32, 48, 64] as const

/** 결정적 의사 난수(같은 글 → 같은 편곡) */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 } }

type Note = { at: number; dur: number; pitch: number; vel: number }
/** Pd 트랙(결정 공명)을 치는 음 — 장마다 밀도·음역이 다름. at = 클립 시작부터 박 */
export function pdNotes(): { start: number; length: number; name: string; notes: Note[] }[] {
  const r = rng(0x7a1de)
  const I: Note[] = [0, 8, 16, 24, 32, 40].map((b, i) => ({ at: b, dur: 0.5, pitch: [38, 45, 38, 50, 45, 52][i]!, vel: 70 + i * 3 }))
  I.push({ at: 46, dur: 0.25, pitch: 57, vel: 48 })
  const II: Note[] = []
  const iiSet = [50, 57, 61, 54, 64, 59, 66, 52, 69, 62]
  for (let bar = 0; bar < 20; bar++) {
    const pos = bar < 8 ? [0, 2.5] : [0, 1.5, 2.75]
    pos.forEach((p, k) => II.push({ at: bar * 4 + p, dur: 0.25, pitch: iiSet[(bar * 3 + k) % iiSet.length]!, vel: Math.round(60 + 40 * r()) }))
  }
  const III: Note[] = []
  const iiiSet = [38, 45, 62, 69, 73, 50, 57, 76, 43, 66]
  for (let bar = 0; bar < 16; bar++) for (const p of [0, 0.5, 1.25, 2, 2.5, 3.25, 3.5]) if (p === 0 || r() < 0.62) III.push({ at: bar * 4 + p, dur: 0.2, pitch: iiiSet[Math.floor(r() * iiiSet.length)]!, vel: Math.round(55 + 60 * r()) })
  const IV: Note[] = [64, 61, 57, 54, 50, 45, 43, 38].map((p, i) => ({ at: i * 4, dur: 0.5, pitch: p, vel: 90 - i * 5 }))
  for (const [b, p, v] of [[32, 45, 52], [40, 38, 46], [48, 38, 40]] as const) IV.push({ at: b, dur: 0.5, pitch: p, vel: v })
  return [
    { start: 0, length: 48, name: 'I 핵 — 드문 낮은 결정', notes: I },
    { start: 48, length: 80, name: 'II 부착 — 결정이 늘어남', notes: II },
    { start: 128, length: 64, name: 'III 범람 — 불규칙 타격', notes: III },
    { start: 192, length: 64, name: 'IV 침전 — 하나씩 빠짐', notes: IV },
  ]
}

/** 1단계: AI 편곡 말(app_music ops) */
export function tidewellOps(): unknown[] {
  const ops: unknown[] = [
    { op: 'bpm', bpm: TIDEWELL_BPM },
    { op: 'track', preset: 'perc', name: '물방울 틱', as: 'drip' },
    { op: 'track', preset: 'perc', name: '결정 균열', as: 'crack' },
    { op: 'track', preset: 'chord', name: '염수 드론', as: 'drone' },
    { op: 'track', preset: 'bass', name: '심부 드론', as: 'deep' },
    { op: 'track', preset: 'empty', name: 'Pd 결정 공명', as: 'pd' },
    // 물방울: 장마다 밀도 — 확률(prob)·미세 타이밍(offset)·세기(vel)·음정
    { op: 'clip', track: '$drip', start: 0, length: 48, name: 'I 드문 물방울', steps: { length: 16, div: '1/16', hits: [0, 11], prob: { 0: 0.55, 11: 0.3 }, offset: { 11: 0.22 }, vel: { 0: 70, 11: 48 }, pitch: { 0: 72, 11: 79 } } },
    { op: 'clip', track: '$drip', start: 48, length: 80, name: 'II 맺히는 물방울', steps: { length: 32, div: '1/16', hits: [0, 3, 7, 10, 14, 19, 22, 27, 30], prob: { 3: 0.6, 7: 0.8, 10: 0.5, 14: 0.7, 19: 0.65, 22: 0.45, 27: 0.75, 30: 0.4 }, offset: { 3: 0.15, 10: -0.2, 19: 0.31, 22: -0.12, 30: 0.27 }, vel: { 0: 96, 7: 70, 14: 82, 27: 64 }, pitch: { 0: 86, 3: 93, 7: 89, 10: 98, 14: 84, 19: 95, 22: 91, 27: 100, 30: 88 } } },
    { op: 'clip', track: '$drip', start: 128, length: 64, name: 'III 범람 — 물보라', steps: { length: 16, div: '1/32', hits: [0, 1, 3, 4, 6, 7, 9, 10, 12, 13, 15], prob: { 1: 0.5, 3: 0.7, 4: 0.6, 6: 0.55, 7: 0.4, 9: 0.75, 10: 0.5, 12: 0.65, 13: 0.45, 15: 0.6 }, offset: { 1: 0.3, 4: -0.25, 7: 0.2, 10: -0.3, 13: 0.35 }, vel: { 0: 110, 6: 90, 12: 100 }, pitch: { 0: 79, 1: 96, 3: 88, 4: 103, 6: 84, 7: 99, 9: 91, 10: 106, 12: 81, 13: 94, 15: 101 } } },
    { op: 'clip', track: '$drip', start: 192, length: 64, name: 'IV 마지막 물방울', steps: { length: 64, div: '1/16', hits: [0, 13, 37, 51], prob: { 13: 0.7, 37: 0.5, 51: 0.35 }, offset: { 13: 0.2, 37: -0.18, 51: 0.33 }, vel: { 0: 80, 13: 60, 37: 52, 51: 44 }, pitch: { 0: 84, 13: 89, 37: 82, 51: 86 } } },
    // 결정 균열: II·III에만, 드물고 비틀림
    { op: 'clip', track: '$crack', start: 64, length: 64, name: 'II 균열', steps: { length: 32, div: '1/16', hits: [5, 21, 29], prob: { 5: 0.4, 21: 0.5, 29: 0.25 }, offset: { 5: 0.37, 21: -0.28, 29: 0.11 }, vel: { 5: 70, 21: 90, 29: 55 }, pitch: { 5: 74, 21: 79, 29: 71 } } },
    { op: 'clip', track: '$crack', start: 128, length: 64, name: 'III 균열 폭풍', steps: { length: 16, div: '1/16', hits: [2, 5, 9, 11, 14], prob: { 2: 0.55, 5: 0.45, 9: 0.6, 11: 0.35, 14: 0.5 }, offset: { 2: 0.2, 5: -0.33, 9: 0.27, 11: 0.4, 14: -0.15 }, vel: { 2: 100, 9: 110, 14: 85 }, pitch: { 2: 70, 5: 77, 9: 72, 11: 81, 14: 75 } } },
    // 염수 드론: II에서 희미한 5도, III에서 짙어짐, IV에서 낮게 남음(긴 음표 클립)
    { op: 'clip', track: '$drone', start: 48, length: 80, name: 'II 희미한 5도', notes: [{ at: 0, dur: 38, pitch: 62, vel: 40 }, { at: 8, dur: 30, pitch: 69, vel: 34 }, { at: 40, dur: 38, pitch: 61, vel: 40 }, { at: 48, dur: 30, pitch: 68, vel: 34 }] },
    { op: 'clip', track: '$drone', start: 128, length: 64, name: 'III 짙은 드론', notes: [{ at: 0, dur: 30, pitch: 50, vel: 70 }, { at: 0, dur: 30, pitch: 57, vel: 60 }, { at: 0, dur: 30, pitch: 64, vel: 50 }, { at: 32, dur: 31, pitch: 49, vel: 72 }, { at: 32, dur: 31, pitch: 56, vel: 62 }, { at: 32, dur: 31, pitch: 63, vel: 52 }] },
    { op: 'clip', track: '$drone', start: 192, length: 64, name: 'IV 남은 드론', notes: [{ at: 0, dur: 40, pitch: 50, vel: 48 }, { at: 16, dur: 46, pitch: 45, vel: 40 }] },
    { op: 'clip', track: '$deep', start: 128, length: 64, name: 'III 심부', notes: [{ at: 0, dur: 15.5, pitch: 26, vel: 90 }, { at: 16, dur: 15.5, pitch: 33, vel: 85 }, { at: 32, dur: 15.5, pitch: 25, vel: 92 }, { at: 48, dur: 15.5, pitch: 26, vel: 88 }] },
    { op: 'clip', track: '$deep', start: 192, length: 64, name: 'IV 심부 꼬리', notes: [{ at: 0, dur: 30, pitch: 26, vel: 70 }, { at: 32, dur: 28, pitch: 26, vel: 50 }] },
  ]
  for (const c of pdNotes()) ops.push({ op: 'clip', track: '$pd', start: c.start, length: c.length, name: c.name, notes: c.notes })
  return ops
}

/** 사람 편집 함수로 할 수밖에 없던 것(app_music ops에 말이 없음) — 작품 제작에서 찾은 AI 조작 한계 */
export const GAPS = [
  'app_music ops에 악기 값(모듈 파라미터) 바꾸기가 없음 — fmperc 비율·지수·감쇠, osc 파형·ADSR, filter 주파수를 사람 편집 함수(setModuleParam)로',
  'app_music ops에 기존 트랙에 Pd 패치를 다는 말이 없음 — AI 첫 짓기(xbuild) pd 단계는 새 "Pd · AI" 트랙만 만든다',
  'app_music ops에 믹서(음량·팬·센드)·리턴 체인·마스터 말이 없음',
  'app_music ops에 시퀀서 출력(music.outs → Max·TD·Pd) 말이 없음',
]

/** 전체 짓기: ops → 사람 편집 함수 */
export function buildTidewellMusic(pdPatch: string): { music: MusicSection; alias: Record<string, string>; summary: string } {
  let k = 0
  const newId = (p: string) => `tw-${p}${(++k).toString(36)}`
  const r = applyMusicOps(undefined, tidewellOps(), newId)
  let m = r.music
  const id = (a: string) => r.alias[a]!
  const mod0 = (t: string) => m.tracks.find((x) => x.id === t)!.chain[0]!.id
  const set = (t: string, mid: string, p: Record<string, number>) => { for (const [k2, v] of Object.entries(p)) m = setModuleParam(m, t, mid, k2, v) }
  // 물방울: 높은 변조비 FM + 짧은 피치 드롭 = 수면에 떨어지는 '톡'(물방울의 위로 꺾이는 대신 아래로 짧게 — 동굴 천장 물)
  set(id('$drip'), mod0(id('$drip')), { ratio: 3.71, index: 5.5, ampDecay: 0.09, idxDecay: 0.012, drop: 9, dropTime: 0.012, noise: 0.08, noiseDecay: 0.006, gain: 0.42 })
  // 균열: 금속성 비정수 비 + 노이즈 = 결정이 갈라지는 틱
  set(id('$crack'), mod0(id('$crack')), { ratio: 7.13, index: 11, ampDecay: 0.035, idxDecay: 0.004, drop: 2, dropTime: 0.003, noise: 0.55, noiseDecay: 0.009, gain: 0.3 })
  const drone = m.tracks.find((x) => x.id === id('$drone'))!
  set(drone.id, drone.chain[0]!.id, { wave: 1, attack: 3.5, decay: 2, sustain: 0.85, release: 5, gain: 0.22, voices: 6 })
  set(drone.id, drone.chain[1]!.id, { mode: 0, cutoff: 700, q: 1.6 })
  set(id('$deep'), mod0(id('$deep')), { ratio: 0.5, index: 1.4, idxDecay: 3, idxSustain: 0.4, attack: 2.5, decay: 3, sustain: 0.9, release: 5, gain: 0.32 })
  // 리턴: 긴 동굴 잔향(앱 엔진의 8선 FDN 리버브) — 물방울·균열이 보냄
  const rv = insertModule(m, 'ret', 'reverb', newId); m = rv.music
  set('ret', rv.moduleId, { predelay: 0.045, decay: 7.5, damping: 0.55, mix: 1 })
  m = { ...m, ret: { ...m.ret, level: 0.8 } }
  m = updateTrack(m, id('$drip'), { mix: { gain: -3, pan: -0.15, send: 0.55 } })
  m = updateTrack(m, id('$crack'), { mix: { gain: -6, pan: 0.3, send: 0.45 } })
  m = updateTrack(m, id('$drone'), { mix: { gain: -4, pan: 0, send: 0.25 } })
  m = updateTrack(m, id('$deep'), { mix: { gain: -9, pan: 0, send: 0.1 } })
  m = updateTrack(m, id('$pd'), { mix: { gain: -1, pan: 0, send: 0.12 }, pd: { patch: pdPatch } })
  m = setMaster(m, { gain: -2, limiter: { on: true, ceiling: -1, release: 0.15 } })
  // 시퀀서 출력(SEQ-OUT-01) → Max(tidewell_fdn.maxpat가 /cw/seq/tw_drip · tw_strike로 받음): 물방울·결정 타격 음을 Max FM 목소리로
  m = { ...m, outs: [
    { id: newId('out'), track: id('$drip'), what: 'note', app: 'max', name: 'tw_drip', min: 0, max: 1, on: true },
    { id: newId('out'), track: id('$pd'), what: 'note', app: 'max', name: 'tw_strike', min: 0, max: 1, on: true },
  ] }
  m = { ...m, bars: TIDEWELL_BARS, seed: 0x71de }
  const bad = musicProblems(m)
  if (bad.length) throw new Error(`편곡 검사 실패: ${bad.slice(0, 5).join(' / ')}`)
  return { music: m, alias: r.alias, summary: r.summary }
}

export function readPdPatch(): string { return readFileSync(resolve(HERE, '../pd/tidewell.fudi'), 'ascii') }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = buildTidewellMusic(readPdPatch())
  writeFileSync(resolve(HERE, 'tidewell-music.json'), JSON.stringify(r.music, null, 1) + '\n')
  console.log(JSON.stringify({ tracks: r.music.tracks.map((t) => `${t.name}(${t.arr?.length ?? 0} clips)`), alias: r.alias, summary: r.summary }))
}
