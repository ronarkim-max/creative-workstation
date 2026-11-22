/**
 * TIDE-ANIM-01: 결과 화면 내장 Blender 카드의 애니메이션 렌더 — 머리글 단추 하나(+ 진행) · 그린 프레임을 월드 타임라인 자리에 맞춰 칸 전체에 보임.
 * 규칙·캐시·작업은 blend-anim.ts. 여기서는 설정 고르기(카드 크기·GPU·구간)와 그리기만.
 * ASSUMPTION TIDE-ANIM-UI: 새 칸·판을 만들지 않고 카드 머리글에 단추 하나 — 없음 → '애니메이션 렌더' · 그리는 중 → '렌더 n/N ✕'(누르면 멈춤) ·
 *   일부만 → '이어서 렌더 n/N' · 다 그림 → '렌더 프레임'(누르면 실시간 ↔ 렌더 프레임). 그림 위 왼쪽 아래 글: 어떤 프레임의 진짜 렌더인지 · 지금 프레임과 다르면 둘 다.
 *   기본 설정: 크기 = 칸 비율 · 긴 변 960 · GPU가 보인 장면이면 EEVEE 32샘플, 아니면 Cycles 16샘플(노이즈 제거 · 사이드카가 GPU를 고름 — RENDER-GPU-01) ·
 *   구간 = 월드 반복 구간이 있으면 그 구간, 없으면 장면 프레임 범위 · 모든 프레임(간격 1). 시험·스크립트는 globalThis.__cwAnimSettings로 바꿈(화면 없음).
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { NodeId, Project } from '../model/types.ts'
import { beatsToSeconds, worldClock } from '../loop/world-clock.ts'
import { blendSync } from './blend-client.ts'
import { renderSize, hasGpu } from './blend-quality.ts'
import { animKey, blendAnim, defaultSpan, frameAt, nearestFrame, type AnimCache, type AnimSettings } from './blend-anim.ts'
import './blend-anim.css'

const LONG = 960

/** 지금 작품 상태에 맞는(열쇠가 같은) 가장 최근 캐시 — 편집하면 열쇠가 달라져 없음(= 무효) */
function liveCache(p: Project | null, nodeId: NodeId): AnimCache | null {
  if (!p) return null
  const all = [...blendAnim.caches.values()].reverse()
  return all.find((c) => animKey(p, nodeId, c.settings) === c.key) ?? null
}

function settingsFor(W: number, H: number, gpu: string | null, span: { start: number; end: number }): AnimSettings {
  const size = renderSize(W, H, 1, LONG)
  const base: AnimSettings = { engine: hasGpu(gpu) ? 'EEVEE' : 'CYCLES', samples: hasGpu(gpu) ? 32 : 16, width: size.width, height: size.height, start: span.start, end: span.end, step: 1 }
  const over = (globalThis as unknown as { __cwAnimSettings?: Partial<AnimSettings> }).__cwAnimSettings
  return over ? { ...base, ...over } : base
}

/** 지금 프레임(시계를 따라 자주 바뀜 — 이 작은 글만 다시 그림) · 보이는 렌더와 다를 때만 글로 */
function WantText({ c, shown }: { c: AnimCache; shown: number }) {
  const want = useSyncExternalStore(worldClock.subscribe, () => frameAt(worldClock.get().positionSeconds, { start: c.rangeStart, end: 0, fps: c.fps }))
  return <span data-testid="blend-anim-want" data-want={want}>{want !== shown ? ` · 지금 ${want}(가장 가까운 렌더)` : ''}</span>
}

export function useBlendAnim(o: { nodeId: NodeId; project: () => Project | null; W: number; H: number; gpu: string | null; big: boolean; hidden: boolean; ready: boolean }) {
  useSyncExternalStore(blendAnim.subscribe, blendAnim.version)
  const [off, setOff] = useState(false)
  const p = o.project()
  const c = liveCache(p, o.nodeId)
  const job = blendAnim.job && c && blendAnim.job.key === c.key ? blendAnim.job : null
  const running = blendAnim.isRunning() && !!job && (job.state === 'running' || job.state === 'waiting')
  // 카드(큰 컴포넌트)는 보일 렌더 프레임이 바뀔 때만 다시 그림 — 시계는 초당 수십 번 움직이므로 지금 프레임 글은 작은 자식(WantText)이 따로 구독
  const show = useSyncExternalStore(worldClock.subscribe, () => (c ? nearestFrame(c.sorted, frameAt(worldClock.get().positionSeconds, { start: c.rangeStart, end: 0, fps: c.fps })) : null))
  const name = c && show !== null ? c.frames.get(show) ?? null : null
  const [pic, setPic] = useState<{ name: string; url: string; frame: number } | null>(null)
  useEffect(() => {
    if (!name) return
    let live = true
    const f = show!
    void blendAnim.urls.get(name).then((url) => { if (live && url) setPic({ name, url, frame: f }) })
    // 다음 몇 장을 미리 읽어 둠(재생 중 끊기지 않게)
    if (c) { const i = c.sorted.indexOf(show!); for (const f of c.sorted.slice(i + 1, i + 4)) void blendAnim.urls.get(c.frames.get(f)!) }
    return () => { live = false }
  }, [name]) // eslint-disable-line react-hooks/exhaustive-deps
  // 보이는 그림 = 이 캐시(지금 열쇠)의 그림만 · 글의 프레임 번호 = 실제로 보이는 그림의 프레임(새 그림을 읽는 동안은 앞 그림과 그 번호)
  const on = o.big && !!c && !!name && !!pic && pic.name.startsWith(`anim-${c.key}-`) && !off && !o.hidden

  const start = async () => {
    const pr = o.project(); if (!pr) return
    let range = blendSync.range(o.nodeId)
    if (!range) { await blendSync.frame(o.nodeId, worldClock.get().positionSeconds); range = blendSync.range(o.nodeId) }
    if (!range) return
    const span = defaultSpan(range, worldClock.get().loop, worldClock.tempo(), beatsToSeconds)
    setOff(false)
    void blendAnim.start(o.nodeId, o.project, c && c.frames.size < c.total ? c.settings : settingsFor(o.W, o.H, o.gpu, span), range)
  }
  const complete = !!c && c.frames.size >= c.total
  const label = running ? `렌더 ${job!.done}/${job!.total} ✕` : complete ? '렌더 프레임' : c && c.frames.size ? `이어서 렌더 ${c.frames.size}/${c.total}` : '애니메이션 렌더'
  const title = running ? `${job!.why} — 누르면 멈춤(그린 프레임은 남음)${job!.lastMs ? ` · 한 장 ${Math.round(job!.lastMs)}ms` : ''}`
    : complete ? (off ? '실시간 화면(실제 메시) 보는 중 — 누르면 렌더한 프레임으로' : '렌더한 프레임을 타임라인 자리에 맞춰 보는 중 — 누르면 실시간 화면(실제 메시)')
    : '타임라인 구간의 프레임마다 내장 Blender로 진짜 렌더(장면 카메라 · 거친 차례부터) — 앱 관리 폴더에 그려 두고 재생·옮기기에 맞춰 보여요'
  const click = () => { if (running) blendAnim.stop(); else if (complete) setOff((v) => !v); else void start() }
  const stateAttr = job ? job.state : c ? (complete ? 'done' : 'partial') : 'none'
  const button = o.big ? <>
    <button className="blend-anim-btn" data-testid="blend-anim" data-anim-state={stateAttr} data-anim-key={c?.key ?? ''} data-anim-done={c?.frames.size ?? 0} data-anim-total={c?.total ?? 0} data-anim-on={on ? '1' : '0'}
      aria-pressed={complete ? !off : undefined} disabled={!o.ready && !running} onClick={click} title={title}>{label}</button>
    {job && (job.state === 'waiting' || job.state === 'error' || job.state === 'stopped') && <span className="blend-anim-why" role="status">{job.why}</span>}
  </> : null
  const s = c?.settings
  const layer = on ? <>
    <img className="blend-anim-frame" data-testid="blend-anim-frame" data-frame={pic!.frame} data-name={pic!.name} src={pic!.url} alt="" aria-hidden />
    <span className="blend-anim-label" data-testid="blend-anim-label">렌더 프레임 {pic!.frame}<WantText c={c!} shown={pic!.frame} /> · {c!.engine === 'CYCLES' ? 'Cycles' : c!.engine?.startsWith('BLENDER_EEVEE') ? 'EEVEE' : c!.engine ?? s!.engine} {s!.samples}샘플 · {s!.width}×{s!.height} · {c!.frames.size}/{c!.total}장</span>
  </> : null
  return { button, layer, on, frame: on ? pic!.frame : null, running }
}
