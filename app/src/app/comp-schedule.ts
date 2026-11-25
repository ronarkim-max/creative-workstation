/**
 * CW-302 S1 — 공통 예약(loop/comp-sched.ts)을 이 앱의 **실제 길**에 잇는다(사용자 결정 CW302-C-S1, 11-16).
 *  - 작품 시간 = leader 시계. 기본 leader = 결과 화면 바퀴(result-clock — 지금 동작 그대로). TD를 leader로 고르면 TD가 이어진 동안만 감(끊기면 멈춤).
 *  - 앱 소리: 샘플 정확 처리기(FmVoice.sendSched/onSched — 31번 결정 길). 적용되면 작품에도 적용(param.set · Undo 한 칸) + 처리기에 넘겨주기(handoff) — 소리와 작품이 갈라지지 않게.
 *  - 앱 그림·조절: 결과 바퀴에서 목표 이후 첫 바퀴에 작품 값을 바꿈(param.set). 그림 = visual/output 노드, 조절 = mapper.
 *  - TouchDesigner: tdSet 다리(td-par 묶음 노드의 path·par). 보낸 뒤 확인 왕복으로 TD 실행 시각을 추정(±RTT/2).
 * S2: 작품 시간축(project.timeline — 템포 지도·반복·leader·템포 주인)을 작품 기록에서 읽어 공통 예약에 넣음(열기·편집·Undo 모두 같은 길).
 * S3: Blender(blenderSet · 프레임)·Ableton Live(abletonSet · Live 박 — Live 템포에 쓰지 않음)·Max(maxSet · transport 틱 〔미확인〕) 실행기 — 기존 다리 공개 함수만.
 *  템포 주인이 Live면 Live가 알린 템포(CWV1)를 작품 시간이 따라감(작품 파일은 그대로).
 * Mock 대체 없음 — 길이 없으면 기다림/거절.
 */
import { loopToBeats, worldLoop } from '../model/world-loop.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { CompSchedule } from '../loop/comp-sched.ts'
import { AudioSchedExecutor, ExternalExecutor, TickExecutor, type AudioPort, type ExternalProgram, type TdPort, type TdSetResult, type TickPort } from '../loop/comp-executors.ts'
import { transaction } from './editing.ts'
import type { FmVoice } from './audio-engine.ts'

type Clock = { now: number | null; on(f: (t: number) => void): () => void }
type SetFn = (i: { path: string; par: string; value: number }) => Promise<TdSetResult>
/** 외부 다리(기존 공개 함수만): TD는 S1 이름 그대로, 나머지 셋은 set·connected·onConnection을 앱 이름으로 */
export type Ext = {
  tdSet?: SetFn; onTdConnection?(f: (on: boolean) => void): () => void; tdConnected?(): boolean
  blenderSet?: SetFn; abletonSet?: SetFn; maxSet?: SetFn
  connected?(p: Exclude<ExternalProgram, 'td'>): boolean
  onConnection?(p: Exclude<ExternalProgram, 'td'>, f: (on: boolean) => void): () => void
  /** Live 곡 위치(박)·템포·재생 중·받은 때(앱 ms) — CWV1 값 */
  liveBeat?(): { beat: number; bpm: number; playing: boolean; atMs: number } | null
}
/** 외부 묶음(node.external.program) 이름 ↔ 실행기 */
const BINDING: Record<ExternalProgram, string> = { td: 'td-par', blender: 'blender', live: 'ableton', max: 'max' }
const SETTER: Record<ExternalProgram, keyof Ext> = { td: 'tdSet', blender: 'blenderSet', live: 'abletonSet', max: 'maxSet' }

const doc = (store: DocumentStore): Project => store.getCommittedState().document
const nodeKind = (store: DocumentStore, id: string) => doc(store).composition.nodes[id]?.kind

/** 작품 값 하나를 바꿈(사람 편집과 같은 길 — 기록·Undo 한 칸). 없는 값·범위 밖이면 거절 이유 */
export function applyParam(store: DocumentStore, c: { nodeId: string; param: string; value: number }, label = '박자에 맞춘 예약'): { ok: true } | { ok: false; reason: string } {
  const n = doc(store).composition.nodes[c.nodeId]
  if (!n) return { ok: false, reason: '그 노드가 작품에 없어요' }
  if (!n.params.some((p) => p.id === c.param)) return { ok: false, reason: `그 노드에 '${c.param}' 값이 없어요` }
  const r = store.dispatch(transaction([{ type: 'param.set', args: { nodeId: c.nodeId, paramId: c.param, base: c.value } }], label))
  return r.ok ? { ok: true } : { ok: false, reason: r.error.message }
}

/** 결과 바퀴 → 작품 시간(dt만큼) — 실행기 바퀴보다 먼저 */
export function tickPort(store: DocumentStore, sched: CompSchedule, clock: Clock, kinds: readonly string[]): TickPort {
  return {
    onTick: (f) => clock.on(() => f(sched.now().seconds)),
    running: () => clock.now !== null,
    apply: (c) => applyParam(store, c),
    hasNode: (id) => { const k = nodeKind(store, id); return !!k && kinds.includes(k) },
    read: () => { const out: Record<string, number> = {}; for (const n of Object.values(doc(store).composition.nodes)) if (kinds.includes(n.kind)) for (const p of n.params) out[`${n.id}.${p.id}`] = p.base; return out },
  }
}

export function audioPort(engine: () => Pick<FmVoice, 'state' | 'getSampleSched' | 'schedOn' | 'schedEngine' | 'getIds' | 'schedFrame' | 'sampleRate' | 'sendSched' | 'onSched' | 'clockEpoch'> | null, sched: CompSchedule, voice: () => string | null): AudioPort {
  return {
    ready: () => { const e = engine(); if (!e) return { ok: false, reason: '소리 엔진이 없어요' }; if (!e.getSampleSched()) return { ok: false, reason: '샘플 정확 스위치가 꺼져 있어요' }; if (e.state !== 'on') return { ok: false, reason: '소리가 꺼져 있어요' }; if (!e.schedOn()) return { ok: false, reason: `처리기 준비 안 됨(${e.schedEngine})` }; return { ok: true } },
    sampleRate: () => engine()?.sampleRate() ?? null,
    pair: () => { const f = engine()?.schedFrame(); return f === null || f === undefined ? null : { frame: f, comp: sched.now().seconds } },
    epoch: () => engine()?.clockEpoch ?? 0,
    nodeIds: () => [...(engine()?.getIds() ?? [])],
    post: (m) => { const v = voice(); const e = engine(); return !!(v && e?.sendSched(v, m)) },
    onResult: (f) => engine()?.onSched((_id, m) => f(m as unknown as Record<string, unknown>)) ?? (() => {}),
  }
}

type Timers = { set(ms: number, f: () => void): unknown; clear(h: unknown): void }
const REAL_TIMERS: Timers = { set: (ms, f) => setTimeout(f, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) }

export function tdPort(store: DocumentStore, sched: CompSchedule, ext: () => Ext | null, nowMs: () => number = () => performance.now(), timers: Timers = REAL_TIMERS, program: ExternalProgram = 'td'): TdPort {
  const setter = (): SetFn | undefined => ext()?.[SETTER[program]] as SetFn | undefined
  let last: { comp: number; ms: number } | null = null
  const live = (): boolean => !!last && nowMs() - last.ms <= 1000 && !sched.paused
  const port: TdPort & { note(): void } = {
    note: () => { last = { comp: sched.now().seconds, ms: nowMs() } },
    connected: () => { const e = ext(); if (!setter()) return false; return program === 'td' ? (e?.tdConnected ? e.tdConnected() : true) : (e?.connected ? e.connected(program) : true) },
    onConnection: (f) => (program === 'td' ? ext()?.onTdConnection?.(f) : ext()?.onConnection?.(program, f)) ?? (() => {}),
    resolve: (id) => { const b = doc(store).composition.nodes[id]?.external; return b && b.program === BINDING[program] && 'par' in b ? { path: b.path, par: b.par } : null },
    set: (i) => setter()?.(i) ?? Promise.resolve({ status: 'not-connected' as const }),
    ...(program === 'live' ? { liveBeat: () => ext()?.liveBeat?.() ?? null } : {}),
    tempoOwner: () => doc(store).timeline?.tempoOwner ?? 'app',
    nowMs,
    compToMs: (s) => (live() ? last!.ms + (s - last!.comp) * 1000 : null), // 작품 시간이 실제 시간 빠르기로 감(leader가 결과 바퀴·TD일 때) — 낡았으면(1초) 모름
    msToComp: (ms) => (last ? last.comp + (ms - last.ms) / 1000 : null),
    setTimer: (ms, f) => timers.set(ms, f),
    clearTimer: (h) => timers.clear(h),
  }
  return port
}

/** 구조 서명: 노드 id·종류와 연결 — 값은 빼고 */
export function graphShape(p: Project): string {
  const c = p.composition
  return Object.values(c.nodes).map((n) => `${n.id}:${n.kind}`).sort().join(',') + '|' + Object.values(c.edges).map((e) => e.id).sort().join(',')
}

export interface CompScheduleApp { sched: CompSchedule; stop(): void }

/**
 * 앱의 공통 예약 하나를 만든다. clock = 결과 시계(바퀴마다 tick(초)). 그래프 판 = 작품 기록 revision(구조가 바뀌면 hot reload 정리).
 */
export function createCompScheduleApp(store: DocumentStore, deps: { clock: Clock; engine: () => FmVoice | null; ext: () => Ext | null; voice?: () => string | null; nowMs?: () => number; timers?: Timers }): CompScheduleApp {
  const sched = new CompSchedule()
  let lastT: number | null = null
  const programs: ExternalProgram[] = ['td', 'blender', 'live', 'max']
  const ports = programs.map((p) => tdPort(store, sched, deps.ext, deps.nowMs, deps.timers, p) as TdPort & { note(): void })
  const note = () => { for (const p of ports) p.note() }
  // 작품 시간축(템포 지도·반복·leader) — 처음 + 작품이 바뀔 때마다(열기·편집·Undo) 같은 길
  let tlKey = ''
  // STIME-01: 반복 = 작품의 되풀이 구간 하나(편곡 구간도 — model/world-loop.ts)
  const syncTimeline = () => { const d = doc(store), tl0 = d.timeline ?? null, tl = tl0 && { ...tl0, loop: loopToBeats(worldLoop(d)) }, k = JSON.stringify(tl); if (k !== tlKey) { tlKey = k; sched.setTimeline(tl); note() } }
  // 결과 바퀴 → 작품 시간(실행기 바퀴보다 먼저 등록). 템포 주인이 Live면 Live 템포를 따라감
  const offClock = deps.clock.on((t) => {
    const lb = deps.ext()?.liveBeat?.()
    if (lb && sched.followLiveTempo(lb.bpm)) note()
    if (lastT !== null && t > lastT) sched.advance(t - lastT); lastT = t; note()
  })
  const voice = deps.voice ?? (() => { const e = deps.engine(); return e?.getIds()[0] ?? null })
  sched.add(new AudioSchedExecutor('app-audio', audioPort(deps.engine, sched, voice)))
  sched.add(new TickExecutor('app-picture', 'gpu-video-3d', ['visual', 'output'], tickPort(store, sched, deps.clock, ['visual', 'output'])))
  sched.add(new TickExecutor('app-control', 'event-control', ['mapper'], tickPort(store, sched, deps.clock, ['mapper'])))
  programs.forEach((p, i) => sched.add(new ExternalExecutor(p, ports[i]!, p)))
  syncTimeline()
  // 앱 소리가 적용되면 작품에도 같은 값(갈라지지 않게) + 처리기에 넘겨주기
  const offApplied = sched.on((t) => {
    if (t.domain !== 'audio-rt' || (t.status !== 'applied' && t.status !== 'deferred-applied')) return
    const paramId = t.change.param === 'modRatio' ? 'ratio' : t.change.param
    const r = applyParam(store, { ...t.change, param: paramId })
    const e = deps.engine(), v = voice()
    if (r.ok && e && v) e.schedHandoff(v, t.requestId.slice(0, 64), paramId === 'ratio' ? 'modRatio' : 'index', t.change.value)
    else if (e && v) e.schedRelease(v, t.requestId.slice(0, 64)) // 작품에 못 넣으면 소리도 되돌림
  })
  // 그래프 판 = 구조(노드·연결)가 바뀔 때만 +1 — 값 바꾸기(예약이 한 것 포함)는 hot reload가 아님
  let shape = graphShape(doc(store)), version = 0
  const offStore = store.subscribe(() => { syncTimeline(); const s2 = graphShape(doc(store)); if (s2 !== shape) { shape = s2; sched.updateGraph(++version) } })
  return { sched, stop() { offClock(); offApplied(); offStore(); for (const e of sched.executors()) e.dispose() } }
}
