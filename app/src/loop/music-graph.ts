/**
 * 작품의 음악 칸 → 소리 엔진(worklets/music-dsp.ts)이 읽는 숫자 표 · 계획 이벤트 → 목표 프레임 이벤트(MUSIC-V1).
 * 실시간(app/music-transport.ts)과 WAV(loop/music-render.ts)가 같은 변환을 쓴다.
 */
import { pdEngineText } from '../model/pd-defs-run.ts'
import { islandRun } from '../model/pd-island-plan.ts'
import { PD_APP_SOURCE, type MusicPd } from '../model/music-pd.ts'
import { PD_MIC_REC, PD_MIC_SOURCE } from '../model/music-mic.ts'
import { moduleDef } from '../model/music-modules.ts'
import { rackDef } from '../model/music-rack-defs.ts'
import type { MusicRack } from '../model/music-rack.ts'
import { masterSettings, type MusicSection } from '../model/music.ts'
import { audibleTracks, seeded, tickToFrame, type PlanEvent } from './music-plan.ts'
import { builtinPcm, type Pcm } from './music-samples.ts'

/** RUE P3 D2: 채택·검증된 섬 계획이면 섬마다 엔진 글(worklets/pd-islands.ts) — 아니면 원래 track(없음) */
const pdIslandsOf = (pd: MusicPd) => { const r = islandRun(pd); return r.texts ? { islands: r.texts } : {} }

export interface EngineModule { id: string; type: string; role: string; bypass: boolean; p: number[]; lo: number[]; hi: number[]; log: number[]; en: number[]; it: number[]; names: string[]; sample?: string; targets?: { mi: number; pi: number; amount: number }[]; source?: number }
export interface EngineGraph { bpm: number; seg?: { tick: number; frame: number }; tracks: { id: string; gain: number; pan: number; send: number; audible: boolean; micMute?: true; micFed?: true; micGate?: true; chain: EngineModule[]; rack?: EngineRack | { engine: 'cardinal'; patch: string } | { engine: 'pd'; patch: string; islands?: string[]; ins?: { t: number; c: number }[]; outs?: number; fx?: true; rec?: { id: string; beat0: number; bpm: number } } }[]; ret: { chain: EngineModule[]; level: number }; master: number; masterCfg: { clipOn: boolean; clipAt: number; clipW: number; limOn: boolean; ceiling: number; release: number }; prevIds?: string[] }

const dbLin = (db: number) => (db <= -60 ? 0 : Math.pow(10, db / 20))

function engineModule(m: MusicSection['tracks'][number]['chain'][number], chain: MusicSection['tracks'][number]['chain'], trackIndex: Map<string, number>): EngineModule | null {
  const def = moduleDef(m.type)
  if (!def) return null
  const out: EngineModule = {
    id: m.id, type: m.type, role: def.role, bypass: m.bypass, names: def.params.map((p) => p.id), p: def.params.map((p) => m.params[p.id] ?? p.def),
    lo: def.params.map((p) => p.min), hi: def.params.map((p) => p.max), log: def.params.map((p) => (p.log ? 1 : 0)), en: def.params.map((p) => (p.choices ? 1 : 0)), it: def.params.map((p) => (p.choices || p.int ? 1 : 0)),
  }
  if (m.sample) out.sample = m.sample
  if (m.targets) out.targets = m.targets.flatMap((t) => { const mi = chain.findIndex((x) => x.id === t.module); const d = mi >= 0 ? moduleDef(chain[mi]!.type) : undefined; const pi = d ? d.params.findIndex((p) => p.id === t.param) : -1; return mi >= 0 && pi >= 0 ? [{ mi, pi, amount: t.amount }] : [] })
  if (m.source) out.source = trackIndex.get(m.source) ?? -1
  return out
}

/** 마스터 설정 → 엔진(master-dsp). clipW = 1 − at 을 6자리로 반올림 — at 0.8이면 w가 정확히 0.2(예전 한계와 비트까지 같게) */
export function masterCfg(music: MusicSection): EngineGraph['masterCfg'] {
  const s = masterSettings(music.master)
  return { ...s, clipW: Math.round((1 - s.clipAt) * 1e6) / 1e6 }
}

/**
 * D3-T04: 마이크 실시간(@mic)이 닿는 트랙 — 바로(그 Pd 트랙의 [adc~]) 또는 사이 트랙을 거쳐(다른 Pd 트랙이 그 트랙 소리를 받음) — 모두.
 * 모니터링을 따로 허락하기 전에는 이 트랙들은 들리지 않음(audible 거짓 = 믹서·센드에서 0 — 그래도 다음 Pd 입력으로는 감: Pd 안 처리는 계속).
 */
export function micFedTracks(music: MusicSection): Set<string> {
  const fed = new Set<string>()
  if (!micLiveMode(music)) return fed // D3 M2: 작품 모드가 Live·Capture가 아니면 '@mic'은 조용함(엔진도 원천을 잇지 않음) — 닿는 트랙 없음
  for (let changed = true; changed;) {
    changed = false
    for (const t of music.tracks) if (!fed.has(t.id) && t.pd?.ins?.some((x) => x.track === PD_MIC_SOURCE || fed.has(x.track))) { fed.add(t.id); changed = true }
  }
  return fed
}
/** D3 M2: 작품이 마이크 실시간을 허락하는 모드(Live·Capture)인가 — 아니면 런타임 Live 길이 열려 있어도 엔진은 '@mic'을 0으로 */
export const micLiveMode = (music: MusicSection) => music.mic?.mode === 'live' || music.mic?.mode === 'capture'
/** D3: 모니터링 문이 막은 트랙 = 마이크가 닿고 · 그 문이 없었으면 들렸을 트랙(뮤트·솔로로 이미 안 들리는 건 빼고). 엔진(스피커 0 · 미터는 셈)과 화면('모니터링 꺼짐')이 같은 규칙 */
export function micHeldTracks(music: MusicSection, monitor: boolean, audible: Set<string> = audibleTracks(music)): Set<string> {
  const held = new Set<string>()
  if (!monitor) for (const id of micFedTracks(music)) if (audible.has(id)) held.add(id)
  return held
}
const srcIndex = (x: string, idx: Map<string, number>, mic: boolean) => (x === PD_APP_SOURCE ? -2 : x === PD_MIC_SOURCE ? (mic ? -3 : -1) : x === PD_MIC_REC ? -4 : (idx.get(x) ?? -1))

export function engineGraph(music: MusicSection, seg?: { tick: number; frame: number }, prevIds?: string[], o: { micMonitor?: boolean } = {}): EngineGraph {
  const audible = audibleTracks(music), idx = new Map(music.tracks.map((t, i) => [t.id, i]))
  const micOn = micLiveMode(music), fed = micFedTracks(music), gate = o.micMonitor === true ? new Set<string>() : fed // D3 M1: 마이크가 닿고 허락 전 = 그 블록부터 스피커 0(램프 없이) — 원천 더함·모드·뮤트·솔로·보내기·모니터링 거둠 모든 전환
  const held = micHeldTracks(music, o.micMonitor === true, audible)
  for (const id of held) audible.delete(id) // D3: 모니터링 허락 전 — 마이크 원음이 닿는 길은 스피커로 안 감
  const rec = music.mic?.rec ? { id: music.mic.rec.asset, beat0: music.mic.rec.beat0, bpm: music.mic.rec.bpm } : undefined
  return {
    bpm: music.bpm, ...(seg ? { seg } : {}), ...(prevIds ? { prevIds } : {}),
    tracks: music.tracks.map((t) => ({ id: t.id, gain: dbLin(t.mix.gain), pan: t.mix.pan, send: t.mix.send, audible: audible.has(t.id), ...(held.has(t.id) ? { micMute: true as const } : {}), ...(fed.has(t.id) ? { micFed: true as const } : {}), ...(gate.has(t.id) ? { micGate: true as const } : {}), chain: t.chain.flatMap((m) => engineModule(m, t.chain, idx) ?? []), ...(t.pd ? { rack: { engine: 'pd' as const, patch: pdEngineText(t.pd), ...pdIslandsOf(t.pd), ...(t.pd.ins?.length ? { ins: t.pd.ins.map((x) => ({ t: srcIndex(x.track, idx, micOn), c: x.ch })) } : {}), ...(rec && t.pd.ins?.some((x) => x.track === PD_MIC_REC) ? { rec } : {}), ...(t.pd.outs && t.pd.outs !== 2 ? { outs: t.pd.outs } : {}), ...(t.pd.fx === true ? { fx: true as const } : {}) } } : t.cardinal ? { rack: { engine: 'cardinal' as const, patch: t.cardinal.patch } } : t.rack ? { rack: engineRack(t.rack) } : {}) })),
    ret: { chain: music.ret.chain.flatMap((m) => engineModule(m, music.ret.chain, idx) ?? []), level: music.ret.level },
    master: dbLin(music.master.gain),
    masterCfg: masterCfg(music),
  }
}

export interface EngineRack {
  policy: string
  mods: { id: string; type: string; bypass: boolean; p: number[]; names: string[]; nin: number; nout: number; con: boolean[]; outCon: boolean[]; bus: number[]; stIn: boolean[]; stOut: boolean[]; inIx: Record<string, number>; outIx: Record<string, number>; sample?: string; members?: number }[]
  cables: { id: string; fm: number; fo: number; tm: number; ti: number; atten: number; offset: number; slew: number; shape: number; back: boolean }[]
  order: number[]
  /** qmap 슬롯 → 대상 모듈 값(q = qmap 모듈 순번, slot 0..15, tm = 대상 모듈 순번, tp = 값 순번, 범위·로그·정수) */
  maps: { q: number; slot: number; tm: number; tp: number; lo: number; hi: number; log: boolean; int: boolean }[]
}
const BUS_CODE: Record<string, number> = { pitch: 1, gate: 2, vel: 3, trig: 4, clock: 5 }

/** 랙 → 엔진 표. 실행 순서 = 케이블 위상 정렬(줄·위치 순으로 동률 정리), 고리에 남은 모듈은 줄·위치 순 — 순서상 앞으로 가는 케이블은 back(한 구간 늦게 읽음) */
export function engineRack(r: MusicRack): EngineRack {
  const mods = r.modules.filter((m) => rackDef(m.type))
  const mi = new Map(mods.map((m, i) => [m.id, i]))
  const cables = r.cables.flatMap((c) => {
    const fi = mi.get(c.from.m), ti = mi.get(c.to.m)
    if (fi === undefined || ti === undefined) return []
    const fd = rackDef(mods[fi]!.type)!, td = rackDef(mods[ti]!.type)!
    const fo = fd.outs.findIndex((p) => p.id === c.from.p), tp = td.ins.findIndex((p) => p.id === c.to.p)
    if (fo < 0 || tp < 0) return []
    return [{ id: c.id, fm: fi, fo, tm: ti, ti: tp, atten: c.atten ?? 1, offset: c.offset ?? 0, slew: c.slew ?? 0, shape: c.shape ?? 0, back: false }]
  })
  // qmap 가리킴(MUSIC-RACK 묶음 E): 안정 ID로 풀어 순번으로 · 대상이 qmap 뒤에 계산되게 실행 순서에 넣음
  const maps = mods.flatMap((m, q) => m.type !== 'qmap' ? [] : (m.map ?? []).flatMap((e) => {
    const tm = mi.get(e.m); if (tm === undefined || tm === q) return []
    const td = rackDef(mods[tm]!.type)!, tp = td.params.findIndex((x) => x.id === e.p); if (tp < 0) return []
    const pd = td.params[tp]!
    return [{ q, slot: e.slot - 1, tm, tp, lo: pd.min, hi: pd.max, log: !!pd.log, int: !!(pd.int || pd.choices) }]
  }))
  const rank = (i: number) => { const m = mods[i]!; return m.row * 1000 + m.x }
  const indeg = mods.map(() => 0), adj = mods.map(() => [] as number[])
  for (const c of cables) if (c.fm !== c.tm) { indeg[c.tm]!++; adj[c.fm]!.push(c.tm) }
  for (const e of maps) { indeg[e.tm]!++; adj[e.q]!.push(e.tm) }
  const order: number[] = [], done = new Set<number>()
  const ready = mods.map((_, i) => i).filter((i) => indeg[i] === 0)
  while (order.length < mods.length) {
    if (!ready.length) { const rest = mods.map((_, i) => i).filter((i) => !done.has(i)).sort((a, b) => rank(a) - rank(b)); ready.push(rest[0]!) } // 고리: 줄·위치가 앞선 것부터 끊음
    ready.sort((a, b) => rank(a) - rank(b))
    const i = ready.shift()!
    if (done.has(i)) continue
    done.add(i); order.push(i)
    for (const j of adj[i]!) { indeg[j]!--; if (indeg[j] === 0 && !done.has(j)) ready.push(j) }
  }
  const pos = new Map(order.map((i, k) => [i, k]))
  for (const c of cables) c.back = pos.get(c.fm)! >= pos.get(c.tm)!
  return {
    policy: r.policy, order, cables, maps,
    mods: mods.map((m, i) => {
      const d = rackDef(m.type)!
      const hasIn = d.ins.map((p) => cables.some((c) => c.tm === i && c.ti === d.ins.indexOf(p)))
      const bus = d.ins.map((p, k) => (!hasIn[k] && p.bus && r.policy === 'chassis' && !(m.unbus ?? []).includes(p.id) ? BUS_CODE[p.bus]! : 0))
      return {
        id: m.id, type: m.type, bypass: m.bypass, names: d.params.map((p) => p.id), p: d.params.map((p) => m.params[p.id] ?? p.def), nin: d.ins.length, nout: d.outs.length,
        con: d.ins.map((_, k) => hasIn[k]! || bus[k]! > 0), outCon: d.outs.map((_, k) => cables.some((c) => c.fm === i && c.fo === k)), bus,
        stIn: d.ins.map((p) => !!p.stereo), stOut: d.outs.map((p) => !!p.stereo), inIx: Object.fromEntries(d.ins.map((p, k) => [p.id, k])), outIx: Object.fromEntries(d.outs.map((p, k) => [p.id, k])),
        ...(m.sample ? { sample: m.sample } : {}),
        ...(m.type === 'liasse' ? { members: (m.map ?? []).length } : {}),
      }
    }),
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
    const cell = `${e.track}/${e.step}/${e.cycle}${e.clip ? `#${e.clip}` : ''}` // ARRANGE-01: 같은 내용을 쓰는 두 클립의 셀 묶음이 섞이지 않게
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
