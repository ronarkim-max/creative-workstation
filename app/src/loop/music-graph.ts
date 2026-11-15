/**
 * 작품의 음악 칸 → 소리 엔진(worklets/music-dsp.ts)이 읽는 숫자 표 · 계획 이벤트 → 목표 프레임 이벤트(MUSIC-V1).
 * 실시간(app/music-transport.ts)과 WAV(loop/music-render.ts)가 같은 변환을 쓴다.
 */
import { moduleDef } from '../model/music-modules.ts'
import type { MusicSection } from '../model/music.ts'
import { audibleTracks, seeded, tickToFrame, type PlanEvent } from './music-plan.ts'
import { builtinPcm, type Pcm } from './music-samples.ts'

export interface EngineModule { id: string; type: string; role: string; bypass: boolean; p: number[]; lo: number[]; hi: number[]; log: number[]; en: number[]; names: string[]; sample?: string; targets?: { mi: number; pi: number; amount: number }[]; source?: number }
export interface EngineGraph { bpm: number; seg?: { tick: number; frame: number }; tracks: { id: string; gain: number; pan: number; send: number; audible: boolean; chain: EngineModule[] }[]; ret: { chain: EngineModule[]; level: number }; master: number; prevIds?: string[] }

const dbLin = (db: number) => (db <= -60 ? 0 : Math.pow(10, db / 20))

function engineModule(m: MusicSection['tracks'][number]['chain'][number], chain: MusicSection['tracks'][number]['chain'], trackIndex: Map<string, number>): EngineModule | null {
  const def = moduleDef(m.type)
  if (!def) return null
  const out: EngineModule = {
    id: m.id, type: m.type, role: def.role, bypass: m.bypass, names: def.params.map((p) => p.id), p: def.params.map((p) => m.params[p.id] ?? p.def),
    lo: def.params.map((p) => p.min), hi: def.params.map((p) => p.max), log: def.params.map((p) => (p.log ? 1 : 0)), en: def.params.map((p) => (p.choices ? 1 : 0)),
  }
  if (m.sample) out.sample = m.sample
  if (m.targets) out.targets = m.targets.flatMap((t) => { const mi = chain.findIndex((x) => x.id === t.module); const d = mi >= 0 ? moduleDef(chain[mi]!.type) : undefined; const pi = d ? d.params.findIndex((p) => p.id === t.param) : -1; return mi >= 0 && pi >= 0 ? [{ mi, pi, amount: t.amount }] : [] })
  if (m.source) out.source = trackIndex.get(m.source) ?? -1
  return out
}

export function engineGraph(music: MusicSection, seg?: { tick: number; frame: number }, prevIds?: string[]): EngineGraph {
  const audible = audibleTracks(music), idx = new Map(music.tracks.map((t, i) => [t.id, i]))
  return {
    bpm: music.bpm, ...(seg ? { seg } : {}), ...(prevIds ? { prevIds } : {}),
    tracks: music.tracks.map((t) => ({ id: t.id, gain: dbLin(t.mix.gain), pan: t.mix.pan, send: t.mix.send, audible: audible.has(t.id), chain: t.chain.flatMap((m) => engineModule(m, t.chain, idx) ?? []) })),
    ret: { chain: music.ret.chain.flatMap((m) => engineModule(m, music.ret.chain, idx) ?? []), level: music.ret.level },
    master: dbLin(music.master.gain),
  }
}

export interface EngineEvent { f: number; k: number; tr: number; id: number; g: number; p: number; v: number; m: number; pi: number; val: number; own: number; rnd: number }
const KIND: Record<PlanEvent['kind'], number> = { off: 0, unlock: 1, lock: 2, on: 3 }

/** 음 ID·주인·셀 묶음 번호(글 → 숫자). 엔진에는 숫자만 간다. 같은 글은 같은 번호 — 단 fresh()로 새로 시작하면 옛 번호와 겹치지 않음 */
export class EventIds {
  private next = 1
  private notes = new Map<string, number>()
  private owners = new Map<string, number>()
  private groups = new Map<string, number>()
  readonly noteText = new Map<number, string>()
  note(s: string): number { let n = this.notes.get(s); if (n === undefined) { n = this.next++; this.notes.set(s, n); this.noteText.set(n, s) } return n }
  owner(s: string): number { let n = this.owners.get(s); if (n === undefined) { n = this.next++; this.owners.set(s, n) } return n }
  group(s: string): number { let n = this.groups.get(s); if (n === undefined) { n = this.next++; this.groups.set(s, n) } return n }
  /** 다음 제출부터 새 음 번호(편집 경계 뒤 다시 계획한 음은 옛 끄기와 섞이지 않음) */
  fresh(): void { this.notes.clear(); this.owners.clear(); this.groups.clear() }
}

/** 계획 이벤트 → 목표 프레임 이벤트(같은 순서 유지 — 계획기가 이미 정렬) */
export function toEngineEvents(music: MusicSection, plan: PlanEvent[], sampleRate: number, seg: { tick: number; frame: number }, ids: EventIds): EngineEvent[] {
  const tIdx = new Map(music.tracks.map((t, i) => [t.id, i]))
  const out: EngineEvent[] = []
  for (const e of plan) {
    const t = music.tracks[tIdx.get(e.track) ?? -1]
    if (!t) continue
    const mi = e.module ? t.chain.findIndex((m) => m.id === e.module) : -1
    const def = mi >= 0 ? moduleDef(t.chain[mi]!.type) : undefined
    const pi = def && e.param ? def.params.findIndex((p) => p.id === e.param) : -1
    const cell = `${e.track}/${e.step}/${e.cycle}`
    out.push({
      f: tickToFrame(e.tick, music.bpm, sampleRate, seg), k: KIND[e.kind], tr: tIdx.get(e.track)!, id: e.note ? ids.note(e.note) : -1, g: ids.group(cell),
      p: e.pitch ?? 60, v: e.vel ?? 1, m: mi, pi, val: e.value ?? 0, own: e.owner ? ids.owner(e.owner) : -1,
      rnd: e.kind === 'on' ? seeded(music.seed, e.track, e.step, e.cycle, `sh:${e.note}`) : 0,
    })
  }
  // 같은 음의 끄기가 켜기와 같은 프레임(아주 짧은 음)이면 1프레임 뒤로 — 끄기가 먼저 처리돼 음이 걸리지 않게(최소 1샘플)
  const onAt = new Map<number, number>()
  for (const e of out) if (e.k === 3) onAt.set(e.id, e.f)
  for (const e of out) if (e.k === 0) { const f = onAt.get(e.id); if (f !== undefined && e.f <= f) e.f = f + 1 }
  return out
}

/** 이 작품이 쓰는 샘플 PCM(생성음은 다시 만들고, 파일은 세션 보관함에서). 없는 것은 missing에 */
export function samplesFor(music: MusicSection, files: (sha256: string) => Pcm | null): { pcm: Map<string, Pcm>; missing: string[] } {
  const pcm = new Map<string, Pcm>(), missing: string[] = []
  for (const a of music.assets) {
    const p = a.kind === 'builtin' ? builtinPcm(a.builtin ?? '') : a.file ? files(a.file.sha256) : null
    if (p) pcm.set(a.id, p); else missing.push(a.id)
  }
  return { pcm, missing }
}
