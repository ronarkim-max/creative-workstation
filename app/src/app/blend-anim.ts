/**
 * TIDE-ANIM-01(사용자 PC P33 2026-11-22: 조수정이 결과 화면을 채우지만 "움직이질 않아. 멈춰 있는 장면만 보여 계속. 렌더링이 안 된 거 같은데" ·
 * ART-TIME-01 "타임라인에 따라서 시간에 따라서 변하는 작품"): 내장 Blender 장면의 **애니메이션 렌더** — 타임라인의 프레임 구간을 진짜 렌더로 한 장씩
 * 앱 관리 폴더(anim/ — 원본·사람이 누른 렌더와 섞지 않음)에 그려 두고, 결과 화면이 월드 타임라인의 지금 자리에 맞는 그 프레임을 보인다(재생·옮기기·반복 그대로).
 *
 * 원리(직업 도구의 '플레이블라스트/렌더 캐시'와 같은 생각): 실시간 화면은 평가 메시(빠르지만 장면 빛·카메라가 아님) · 렌더는 느리지만 진짜 그림 →
 * 프레임마다 미리 그려 두고 시간에 맞춰 바꿔 보인다. **지어낸 프레임 없음**: 보이는 그림은 늘 어떤 프레임의 진짜 렌더 파일이고, 지금 프레임이 아직 안 그려졌으면
 * 가장 가까운 그린 프레임을 그 번호와 함께 보인다(섞거나 보간하지 않음).
 *  - 차례: 거친 것부터 고운 것으로(간격 64 → 32 → … → 1) — 몇 장만 그려도 구간 전체를 훑어볼 수 있고, 다 그리면 모든 프레임.
 *  - 열쇠: 장면 사본 · 작품의 편집 기록 · 노출 입력 값 · 이 장면을 겨눈 월드 레인 · 설정(엔진·샘플·크기·구간·간격) → 하나라도 바뀌면 다른 캐시(옛 그림은 안 보임 = 무효).
 *    그리는 도중 열쇠가 바뀌면 그 장은 버리고 멈춤(다른 상태의 그림을 섞지 않음).
 *  - 실시간 값(재생 중 박 → Growth 잇기 등)이 장면을 몰고 있는 동안은 쉼 — 그 값은 작품 기록이 아니라서 그림이 열쇠와 어긋남. 멈추면 이어서 그림.
 *  - 이 장면을 겨눈 월드 레인은 프레임마다 그 시각의 값으로 넣고 그림(driveEval — 작품 기록은 그대로) → 그린 뒤 떼어 냄.
 * ASSUMPTION TIDE-ANIM-CAM: 애니메이션 렌더는 **장면 카메라**(작품이 키프레임으로 정한 장 이동)로 그림 — 자유 시점이 아님. 카메라가 없으면 사이드카의 임시 시점.
 * ASSUMPTION TIDE-ANIM-LIVE: 실시간 잇기 값(소리 → 형태)은 굽지 않음(작품 값으로 그림) — 굽기는 잇기 출력을 프레임마다 기록해야 해서 다음 판.
 * ASSUMPTION TIDE-ANIM-SESSION: 캐시 목록은 이 창 동안(앱을 다시 켜면 새로 그림 · 파일은 관리 폴더에 최근 2묶음만 남음 — desktop/blend-store.cjs).
 */
import type { NodeId, Project, TempoPoint } from '../model/types.ts'
import { isBlendNode } from '../model/blend.ts'
import { lanesOf, worldLaneParamAt, type WorldLane } from '../model/world-lanes.ts'
import { secondsToBeats, type WorldLoop } from '../loop/world-clock.ts'
import { blendBridge } from './blend-bridge.ts'
import { blendSync } from './blend-client.ts'

export type AnimEngine = 'EEVEE' | 'CYCLES'
export interface AnimSettings { engine: AnimEngine; samples: number; width: number; height: number; start: number; end: number; step: number }
export interface FrameRange { start: number; end: number; fps: number }

/** 64비트 FNV-1a(두 32비트) → 16자 — 열쇠 지문(암호용 아님) */
export function fnv(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c ^ (a >>> 7), 0x01000193) >>> 0 }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')
}

/** 이 장면 노드를 겨눈 켜진 월드 레인 */
export const lanesFor = (p: Project, nodeId: NodeId): WorldLane[] => lanesOf(p.timeline).filter((l) => l.node === nodeId && !l.off)

/** 캐시 열쇠: 장면 사본 + 편집 기록 + 노출 입력 값 + 이 장면의 월드 레인 + 템포(레인이 있을 때 박 ↔ 초) + 설정. 장면 노드가 아니면 null */
export function animKey(p: Project, nodeId: NodeId, s: AnimSettings): string | null {
  const n = p.composition.nodes[nodeId]
  if (!isBlendNode(n)) return null
  const lanes = lanesFor(p, nodeId)
  return fnv(JSON.stringify([n.blend.asset.copy, n.blend.edits, n.blend.exposed.map((x) => [x.param, x.input, x.ref]), n.params.map((q) => [q.id, q.base]),
    lanes.map((l) => [l.param, l.min, l.max, l.points]), lanes.length ? p.timeline?.tempo ?? null : null, [s.engine, s.samples, s.width, s.height, s.start, s.end, s.step]]))
}

/** 그릴 차례: 거친 것부터(간격 64·32·…·step) — 프레임마다 한 번씩, 구간 [start, end]에서 start부터 step 간격인 것만 */
export function frameOrder(start: number, end: number, step = 1): number[] {
  const st = Math.max(1, Math.round(step)), lo = Math.round(Math.min(start, end)), hi = Math.round(Math.max(start, end))
  const all = Math.floor((hi - lo) / st) + 1
  const seen = new Uint8Array(all), out: number[] = []
  for (let g = 64; g >= 1; g = g >> 1) for (let i = 0; i < all; i += g) if (!seen[i]) { seen[i] = 1; out.push(lo + i * st) }
  return out
}

/** 월드 시간(초) → 장면 프레임(사이드카 frame과 같은 규칙: 시작 + 반올림(초 × fps)) */
export const frameAt = (seconds: number, r: FrameRange) => r.start + Math.round(Math.max(0, seconds) * r.fps)
export const secondsAt = (frame: number, r: FrameRange) => (r.fps > 0 ? Math.max(0, frame - r.start) / r.fps : 0)

/** 그린 프레임(오름차순) 중 보일 것: want 이하에서 가장 가까운 것, 없으면 그 위에서 가장 가까운 것 · 비었으면 null */
export function nearestFrame(sorted: readonly number[], want: number): number | null {
  if (!sorted.length) return null
  let lo = 0, hi = sorted.length - 1
  if (want < sorted[0]!) return sorted[0]!
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sorted[m]! <= want) lo = m; else hi = m - 1 }
  return sorted[lo]!
}

/** 기본 구간: 월드 반복 구간이 있으면 그 구간의 프레임, 없으면 장면의 프레임 범위 */
export function defaultSpan(r: FrameRange, loop: WorldLoop | null, tempo: readonly TempoPoint[], beatsToSec: (t: readonly TempoPoint[], b: number) => number): { start: number; end: number } {
  if (!loop || loop.lengthBeats <= 0) return { start: r.start, end: r.end }
  const a = frameAt(beatsToSec(tempo, loop.startBeat), r), b = frameAt(beatsToSec(tempo, loop.startBeat + loop.lengthBeats), r) - 1
  return { start: Math.max(r.start, a), end: Math.max(Math.max(r.start, a), Math.min(r.end, b)) }
}

/** 그 프레임 시각의 레인 값(노출 입력 param → 값) */
export function laneValues(lanes: readonly WorldLane[], frame: number, r: FrameRange, tempo: readonly TempoPoint[]): Map<string, number> {
  const beat = secondsToBeats(tempo, secondsAt(frame, r)), m = new Map<string, number>()
  for (const l of lanes) { const v = worldLaneParamAt(l, beat); if (v !== null) m.set(l.param, v) }
  return m
}

/** 그림 이름(관리 폴더 anim/ 안 · desktop/blend-store.cjs 규칙 anim-<묶음>-f<프레임>.png) */
export const frameName = (key: string, run: string, frame: number) => `anim-${key}-${run}-f${frame}.png`

export interface AnimCache { key: string; run: string; settings: AnimSettings; fps: number; rangeStart: number; frames: Map<number, string>; sorted: number[]; total: number; msSum: number; engine: string | null; device: string | null }
export interface AnimJob { key: string; state: 'running' | 'waiting' | 'done' | 'stopped' | 'error'; why: string; done: number; total: number; lastMs: number | null }

/** 그림 데이터(data URL) 최근 것만 기억 — 많으면 관리 폴더에서 다시 읽음 */
const URL_KEEP = 64
class UrlCache {
  private m = new Map<string, string>()
  put(name: string, url: string) { this.m.delete(name); this.m.set(name, url); while (this.m.size > URL_KEEP) this.m.delete(this.m.keys().next().value!) }
  async get(name: string): Promise<string | null> {
    const u = this.m.get(name); if (u) { this.put(name, u); return u }
    const b = blendBridge(); const got = b?.blendRenderImage ? await b.blendRenderImage(name).catch(() => null) : null
    if (got) this.put(name, got)
    return got ?? null
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 애니메이션 렌더 캐시·작업(창 하나에 하나 · 화면이 구독) */
class AnimRender {
  caches = new Map<string, AnimCache>()
  job: AnimJob | null = null
  urls = new UrlCache()
  private subs = new Set<() => void>()
  private ver = 0
  private stopFlag = false
  private running: Promise<void> | null = null
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  version = () => this.ver
  private emit() { this.ver++; this.subs.forEach((f) => f()) }
  cache(key: string | null): AnimCache | null { return key ? this.caches.get(key) ?? null : null }

  /** 멈추기(그린 프레임은 남음 — 다시 누르면 남은 것부터) */
  stop() { this.stopFlag = true }
  isRunning() { return !!this.running }

  /**
   * 그리기 시작(이미 같은 열쇠로 다 그렸으면 아무것도 안 함 · 일부면 남은 것부터). project = 지금 작품을 돌려주는 함수(그리는 동안 편집을 알아챔).
   * 돌려줌: 끝날 때까지의 약속.
   */
  start(nodeId: NodeId, project: () => Project | null, settings: AnimSettings, range: FrameRange): Promise<void> {
    if (this.running) return this.running
    const p0 = project(); const key = p0 ? animKey(p0, nodeId, settings) : null
    if (!p0 || !key) return Promise.resolve()
    let c = this.caches.get(key)
    if (!c) {
      c = { key, run: Date.now().toString(36), settings, fps: range.fps, rangeStart: range.start, frames: new Map(), sorted: [], total: frameOrder(settings.start, settings.end, settings.step).length, msSum: 0, engine: null, device: null }
      this.caches.set(key, c)
      while (this.caches.size > 2) this.caches.delete(this.caches.keys().next().value!) // 관리 폴더도 최근 2묶음
    }
    this.stopFlag = false
    this.running = this.loop(nodeId, project, c, range).finally(() => { this.running = null; this.emit() })
    return this.running
  }

  private set(j: AnimJob) { this.job = j; this.emit() }

  private async loop(nodeId: NodeId, project: () => Project | null, c: AnimCache, range: FrameRange) {
    const order = frameOrder(c.settings.start, c.settings.end, c.settings.step).filter((f) => !c.frames.has(f))
    const job = (state: AnimJob['state'], why: string, lastMs: number | null = this.job?.lastMs ?? null) => this.set({ key: c.key, state, why, done: c.frames.size, total: c.total, lastMs })
    const same = () => { const p = project(); return !!p && animKey(p, nodeId, c.settings) === c.key }
    job('running', '그리는 중')
    let driven = false
    try {
      for (const f of order) {
        // 실시간 값이 장면을 몰거나(재생 중 잇기) 맞춤·다른 렌더가 도는 동안은 기다림 — 작품 기록 상태에서만 그림
        let waited = false
        while (!this.stopFlag && blendSync.busy(nodeId) && !driven) { if (!waited) { waited = true; job('waiting', '장면이 바쁘거나 재생 중 실시간 값이 몰고 있어요 — 멈추면 이어서 그려요') } await wait(150) }
        if (this.stopFlag) { job('stopped', `멈춤 — ${c.frames.size}/${c.total}장 그림(다시 누르면 남은 것부터)`); return }
        if (!same()) { job('stopped', '장면이나 설정이 바뀌어 멈췄어요(그린 것은 옛 상태라 안 보임) — 다시 누르면 새로 그려요'); return }
        if (waited) job('running', '그리는 중')
        const p = project()!
        const lanes = lanesFor(p, nodeId)
        if (lanes.length) { // 이 장면을 겨눈 월드 레인: 그 프레임 시각의 값으로 평가한 뒤 그림
          const r = await blendSync.driveEval(p, nodeId, laneValues(lanes, f, range, p.timeline?.tempo ?? [{ atBeat: 0, bpm: 120 }]))
          driven = true
          if (!r) { job('error', `프레임 ${f}: 레인 값을 넣은 평가를 못 받았어요`); return }
        }
        const t0 = performance.now()
        const shot = await blendSync.render(nodeId, c.settings.width, c.settings.height, { engine: c.settings.engine, samples: c.settings.samples, keep: false, frame: f, out: frameName(c.key, c.run, f) })
        if (!shot) { job('error', `프레임 ${f}을 못 그렸어요(장면이 바뀌었거나 Blender가 거절)`); return }
        if (!same()) { job('stopped', '그리는 동안 장면이 바뀌어 그 장은 버리고 멈췄어요 — 다시 누르면 새로 그려요'); return }
        const ms = shot.ms || performance.now() - t0
        c.frames.set(f, frameName(c.key, c.run, f)); this.urls.put(frameName(c.key, c.run, f), shot.url)
        c.sorted = [...c.frames.keys()].sort((a, b) => a - b); c.msSum += ms; c.engine = shot.engine; c.device = shot.gpu
        job('running', '그리는 중', ms)
      }
      job('done', `다 그림 — ${c.frames.size}장`)
    } finally {
      if (driven) { const p = project(); if (p) blendSync.release(p, nodeId) }
    }
  }
}

export const blendAnim = new AnimRender()
;(globalThis as unknown as { __cwAnim?: unknown }).__cwAnim = blendAnim
