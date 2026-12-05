/**
 * BLEND-EMBED-01(#112) 결과 화면의 내장 Blender 뷰포트. 사용자 원문(2026-11-17 08:52): "결과 화면의 물체를 클릭하면
 * 실제 Geometry Nodes 그룹 내부를 열고, 노드 값과 소켓 연결을 직접 바꿔서 결과가 달라지는 걸 확인".
 * VIEW3D-01(사용자 2026-11-21 15:26 "진짜 블렌더에서 봤을 때처럼 … 그 공간을 내가 자유자재로 이동하면서 … 직접 수정"): 그림 = 사이드카가 평가한 실제 메시를
 *   실시간 WebGL 화면으로(blend-viewport.tsx · blend-gl.ts — 깊이·부드러운 음영·실제 재질 값·격자) · 끌어서 둘러보고 · G·R·S·화살로 고침(실행 취소 한 칸).
 *   예전 Canvas 2D 화가 순서 그림은 없앰(면이 각지고 물체마다 가짜 색이었음). 시점이 멈추면 **지금 시점 그대로** 내장 Blender 실제 그림이 덮음.
 * 고르기: 화면 점의 광선이 맞힌 가장 앞 면의 물체 → '세부 수정' → 구조 보기의 GN 그룹 편집 탭.
 * 등급: 그리기·고르기는 이 파일의 계산(시험: blend-stage.test.ts), 실제 Blender 평가는 사이드카(갈래 A) 몫.
 *
 * AI-SHOW-BLEND-01(사용자 2026-11-20 23:03 "클로드가 블렌더로 만든 거 안 떠. 결과창에 그냥 그 MOCK만 떠"): 작품에 내장 장면이 있으면
 * 그 장면이 **결과 화면 전체**를 차지한다(전에는 오른쪽 아래 360×240 칸 — 짓기 카드에 가려 MOCK 그림만 보였음). '작게'로 예전 칸으로.
 * BLEND-QUALITY-01(11-21): 큰 화면은 장면이 멈추면 저절로 내장 Blender 실제 그림(Solid → GPU면 EEVEE, blend-quality.ts)을 칸의 실제 픽셀 크기로 · '최종 렌더' = Cycles.
 * 메시 미리보기와 구별해 표시(실제로 그린 엔진 이름) · 장면이 바뀌면 다시 실제 메시로(늦은 그림을 보이지 않게).
 */
import { MeshGcPanel, useMeshGcAuto } from './blend-mesh-gc-view.tsx'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isBlendNode } from '../model/blend.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendSync, type BlendLive } from './blend-client.ts'
import { blendTab, shownBlendNode } from './blend-tab.ts'
import { cameraFrameRect, cameraLabel, fitOf, materialKey, meshHash } from './blend-view.ts'
import { BlendViewport3D } from './blend-viewport.tsx'
import { FOV, cameraWorld, clipRange, startView, viewKey, type OrbitView } from './blend-orbit.ts'
import type { DocumentStore } from '../model/history.ts'
import { AUTO_LONG, FINAL_LONG, engineLabel, hasGpu, nextAuto, renderSize, type ShotKind, type ShotNow } from './blend-quality.ts'
import { aiBuild } from './ai-build-progress.ts'
import { embeddedToTd, rtSettled, rtTdNote, rtTdStill, stillPlan, tdLink, tdStillSize, useToTdStatus } from './blend-to-td.ts'
import { linksOf } from '../model/links.ts'
import { worldClock } from '../loop/world-clock.ts'
import { useBlendAnim } from './blend-anim-view.tsx'
import { blendAnim } from './blend-anim.ts'
import { rtSceneOf } from './blend-rt-scene.ts'
import { rtIssueSuffix, rtLabel, useRtStatus } from './blend-rt-clock.ts'
import './blend-stage.css'

const SMALL = { w: 344, h: 230 }

/** 큰 화면/작은 칸 — 사람이 고른 것(작품 데이터 아님 · 이 창 동안) */
const size = { big: true, subs: new Set<() => void>() }
export const blendStageSize = {
  big: () => size.big,
  set(v: boolean) { size.big = v; size.subs.forEach((f) => f()) },
  subscribe(f: () => void) { size.subs.add(f); return () => { size.subs.delete(f) } },
}

/** 그릴 크기(CSS 픽셀) — 칸 크기를 따라감(큰 화면·작은 칸 모두) */
/** RT-Q4: 시점 목록 줄 수(늘 펼친 목록 — 2~4줄 · 넘으면 굴림) */
const viewRows = (cameras: number) => Math.max(2, Math.min(4, 1 + cameras))
function useBox(ref: React.RefObject<HTMLElement | null>): { w: number; h: number } {
  const [box, setBox] = useState(SMALL)
  useEffect(() => {
    const el = ref.current; if (!el) { setBox(SMALL); return }
    const fit = () => { const r = el.getBoundingClientRect(); if (r.width > 40 && r.height > 40) setBox({ w: Math.round(r.width), h: Math.round(r.height) }) }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect()
  }, [ref])
  return box
}

function Viewport({ nodeId, live, name, store, toTd = false }: { nodeId: NodeId; live: BlendLive; name: string; store?: DocumentStore | null; /** EMBED-TO-TD-01: 작품의 'Blender 화면을 TD 안으로' */ toTd?: boolean }) {
  const big = useSyncExternalStore(blendStageSize.subscribe, blendStageSize.big, blendStageSize.big)
  const host = useRef<HTMLDivElement>(null)
  const { w: W, h: H } = useBox(host)
  const [chosen, setChosen] = useState<string | null>(null)
  /** VIEW3D-04: 함께 고른 다른 물체들(Shift+누르기 · A) */
  const [also, setAlso] = useState<string[]>([])
  // TRACE-01(PK-06 여러 카메라): 시점 = 자유(기본 · VIEW3D-01) 또는 장면 카메라. 고른 면이 인스턴스면 원본 물체도 보임(평가가 알려 줄 때만)
  const [view, setView] = useState('')
  const [source, setSource] = useState<string | null>(null)
  const cam = live.cameras.find((c) => c.name === view)
  const names = useMemo(() => [...new Set(live.meshes.map((m) => m.object))], [live.meshes])
  // RT-VIEW-01(RT2): 평가 답에 장면 빛(계약 materials·lights·world)이 있으면 장면 빛 실시간 렌더 — 없으면 스튜디오 빛(옛 답 그대로)
  const lx = live as unknown as { rt?: unknown; lights?: unknown; world?: unknown; materials?: unknown }
  const rt = useMemo(() => rtSceneOf(live), [lx.rt, lx.lights, lx.world, lx.materials, (live as unknown as { view?: unknown }).view]) // eslint-disable-line react-hooks/exhaustive-deps
  const liveLabel = rt ? '실시간(근사) · 장면 빛' : '실시간(실제 메시)'
  const hash = useMemo(() => meshHash(live.meshes), [live.meshes])
  const fit = useMemo(() => fitOf(live.meshes), [live.meshes])
  // VIEW3D-01: 자유 시점 — 사람이 움직이기 전에는 전체가 보이게(장면이 커지면 따라감), 움직인 뒤에는 그 시점 그대로
  // TIDE-RENDER-01: 맞춤 시점이 닫힌 껍데기(동굴·방) 바깥이면 장면 카메라 자리에서 시작(blend-orbit.ts startView) — 바깥에선 빛·물체가 안 보여 그림이 검정이었음.
  // 껍데기 검사는 맞춤·카메라·비율이 바뀔 때만(박마다 평가가 와도 다시 하지 않게 — 메시는 그때의 것)
  const [mine, setMine] = useState<OrbitView | null>(null)
  const fitKey = fit ? `${fit.c.map((x) => x.toFixed(3)).join(',')}|${fit.r.toFixed(3)}` : ''
  // 카메라는 이름·활성만 열쇠로(키프레임 카메라가 재생 중 움직여도 처음 시점은 그대로 — 사람이 움직이기 전 시점이 카메라를 따라 흔들리지 않게)
  const camKey = live.cameras.map((c) => `${c.name}:${c.active ? 1 : 0}`).join(';')
  const aspect = (W / Math.max(1, H)).toFixed(3)
  const start = useMemo(() => startView(live.meshes, fit, Number(aspect), live.cameras), [fitKey, camKey, aspect]) // eslint-disable-line react-hooks/exhaustive-deps
  const orbitView = mine ?? start.view
  const [moving, setMoving] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  // BLEND-QUALITY-01 · VIEW3D-01: 장면·시점이 멈추면 저절로 내장 Blender 실제 그림(① Solid → ② GPU면 재질 보기 — 지금 자유 시점 그대로)을 칸의 실제 픽셀 크기로.
  // 실행기는 하나라 편집·평가·다른 렌더가 있을 때·AI 짓기 중·사람이 시점을 움직이는 중에는 쉼. '최종 렌더' = Cycles(노이즈 제거)·긴 변 3840까지.
  const [shot, setShot] = useState<(ShotNow & { url: string; ms: number; view: string | null; fallback: string | null; studio: boolean }) | null>(null)
  const [rendering, setRendering] = useState<ShotKind | null>(null)
  const [showMesh, setShowMesh] = useState(false)
  const gpu = useRef<string | null>(null)
  const building = useSyncExternalStore(aiBuild.subscribe, () => aiBuild.get().status === 'running', () => false)
  const dpr = big ? Math.min(3, window.devicePixelRatio || 1) : 1
  const auto = renderSize(W, H, dpr, AUTO_LONG)
  /** 그림의 지문: 장면(메시·재질) + 시점 — 둘 중 하나가 바뀌면 그 그림은 옛 것 */
  const matKey = useMemo(() => materialKey(live.meshes, live.scene?.matTrees), [live.meshes, live.scene?.matTrees]) // MAT-NODES-01: 재질만 바뀌어도 옛 그림은 옛 것
  const shotKey = `${hash}|${matKey}|${viewKey(orbitView)}`
  const [renderFailed, setRenderFailed] = useState<string | null>(null) // FX-13: 그 장면 지문에서 그림을 못 받음(이유 글)
  const take = (kind: ShotKind, size: { width: number; height: number }, eeveeSamples = 32) => {
    const at = shotKey, v = orbitView, g = tdLink.gen // Codex 2차 P2: 실패는 요청을 시작한 연결 세대로 적음(그사이 다시 연결되면 새 세대에서 다시 시도)
    setRendering(kind); setRenderFailed(null)
    const opt = kind === 'final' ? { engine: 'CYCLES' as const, samples: 128 } : kind === 'material' ? { engine: 'EEVEE' as const, samples: eeveeSamples, keep: false, studio: true } : { engine: 'WORKBENCH' as const, samples: 8, keep: false }
    void blendSync.render(nodeId, size.width, size.height, { ...opt, fit, view: { matrix: cameraWorld(v), fov: FOV, ...clipRange(v, fit?.r ?? 0) } }).then(async (r) => {
      // 큰 그림은 화면에 넣기 전에 풀어 둠(그림을 바꾸는 순간 화면 스레드가 멈추지 않게 — 음악 화면이 같이 돌 때)
      if (r && typeof Image !== 'undefined') { const im = new Image(); im.src = r.url; try { await im.decode() } catch { /* 못 풀면 그냥 넣음 */ } }
      setRendering(null)
      if (!r) { setRenderFailed(`${at}|${g}`); return }
      if (kind !== 'final' || r.gpu) gpu.current = r.gpu ?? gpu.current
      setShot({ url: r.url, ms: r.ms, hash: at, kind, width: size.width, height: size.height, gpu: r.gpu, engine: r.engine, view: r.view, fallback: r.fallback, studio: !!r.studio }); setShowMesh(false)
    })
  }
  const [tick, setTick] = useState(0)
  const settleWait = useRef({ key: '', n: 0 })
  // TIDE-ANIM-01: 타임라인 재생 중·애니메이션 렌더 중에는 저절로 그림을 쉼 — 재생 중 장면이 프레임마다 바뀌어 그 그림은 곧 버려지고(실행기만 붙잡아 실시간 화면이 늦게 따라옴), 애니메이션 렌더와 실행기를 다투지 않게
  const playing = useSyncExternalStore(worldClock.subscribe, () => worldClock.get().playing)
  // RT-VIEW-01 · RT3: 트랙을 받으면 실시간 화면 글 = "실시간(근사) · NN fps · 지오메트리 프레임 F"(Cycles와 같은 그림이라 주장하지 않음)
  const rts = useRtStatus(nodeId), rtText = rtLabel(rts.status, rts.playing, rts.gpu)
  // ASSUMPTION RT-NO-AUTO-STILL: 트랙을 받은 장면(실시간 화면이 주 길)은 멈춰도 저절로 Solid·EEVEE(스튜디오 빛) 그림을 덮지 않음 — 사람이 누른 '최종 렌더'(Cycles)만 덮음
  // RT2: 장면 빛 칸이 온 장면도 같음(저절로 그림은 스튜디오 빛 Solid·EEVEE라 장면 빛 실시간 그림보다 장면과 멀음)
  const rtOn = rtText !== null || !!rt
  // FX-13(사용자 11-26 "코드로"): RT 켬 장면이라도 TD로 보내는 연결(스위치 + TD 붙음 + 데스크톱 다리)이 있으면 멈출 때 TD용 진짜 그림 한 장(blend-to-td.ts rtTdStill) — 화면은 RT 그대로
  const tdLinked = useSyncExternalStore(tdLink.subscribe, tdLink.get, () => false)
  const tdGen = useSyncExternalStore(tdLink.subscribe, tdLink.getGen, tdLink.getGen) // 연결 세대(새 TD → 지금 그림 다시 · '보냄'은 그 세대 것)
  const failKey = `${shotKey}|${tdGen}` // 그림 실패는 이 장면·이 연결 세대에서만 다시 안 물음(편집·재연결 = 다시 시도)
  const tdStatus = useToTdStatus() // 같은 'sent'라도 다른 그림·세대 것이 되면 다시 그림(fresh 다시 셈)
  const rtTd = rtOn && toTd && tdLinked && embeddedToTd.canSend
  const anim = useBlendAnim({ nodeId, project: () => store?.getSnapshot().document ?? null, W, H, gpu: gpu.current, big, hidden: moving || showMesh, ready: live.state === 'ready' && live.meshes.length > 0 })
  useEffect(() => {
    if ((!big && !rtTd) || rendering || moving || renderFailed === failKey) return
    const o = { hash: shotKey, shot, gpu: gpu.current, ready: live.state === 'ready' && live.meshes.length > 0, busy: playing || blendAnim.isRunning(), building, cameraView: !!cam }
    const size = rtOn ? tdStillSize(W, H) : auto
    const want = rtOn ? rtTdStill({ ...o, want: rtTd, gpu: hasGpu(gpu.current) }) : nextAuto({ ...o, ...auto })
    if (!want || (shot?.kind === 'final' && shot.hash === shotKey)) return
    const plan = stillPlan(rtOn) // RT-TD-STILL-02: TD용 한 장은 2.5 s 멈춘 뒤 · 실시간 화면이 지금 자리를 받은 뒤 · 16표본(blend-to-td.ts)
    if (settleWait.current.key !== shotKey) settleWait.current = { key: shotKey, n: 0 }
    const t = setTimeout(() => { // 실시간 화면을 기다리는 것은 같은 장면에서 8번(≈ 20 s)까지 — 지오메트리가 영영 안 맞아도 TD 한 장이 막히지 않게
      if (blendSync.busy(nodeId) || (rtOn && !rtSettled(rts.status) && settleWait.current.n++ < 8)) setTick((n) => n + 1); else take(want, size, plan.eeveeSamples) }, plan.waitMs)
    return () => clearTimeout(t)
  }, [big, rendering, moving, shotKey, auto.width, auto.height, W, H, shot, building, cam, live.state, live.meshes.length, tick, playing, anim.running, rtOn, rtTd, renderFailed, failKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // EMBED-TO-TD-01: 카드가 받은 실제 사이드카 렌더(저절로 보기 · 최종 렌더 · 구조 보기의 최종 렌더) 중 가장 새것 → TD from_blender(blend-to-td.ts)
  const newest = useRef<string | null>(null)
  useEffect(() => { if (shot?.url) newest.current = shot.url }, [shot?.url])
  useEffect(() => { if (live.render?.url) newest.current = live.render.url }, [live.render?.url])
  useEffect(() => { void embeddedToTd.offer(newest.current, toTd, tdGen) }, [shot?.url, live.render?.url, toTd, tdGen])
  const tdNote = rtTdNote({ rtOn, toTd, linked: tdLinked && embeddedToTd.canSend, ever: tdLink.ever, status: tdStatus, playing: playing || anim.running, cameraView: !!cam, drawing: !!rendering && rendering !== 'final', renderFailed: renderFailed === failKey, fresh: !!shot && shot.hash === shotKey && embeddedToTd.statusFor(shot.url, tdGen), last: embeddedToTd.last })
  const finalNow = () => { if (!rendering && live.state === 'ready' && live.meshes.length) take('final', renderSize(W, H, dpr, FINAL_LONG)) }
  // 그림은 지금 자유 시점에서 찍은 것만 덮음(사이드카가 view: 'free'라고 답한 것 — 다른 시점의 그림을 이 시점 위에 얹지 않음). 고르기·끌기는 그림 아래 실시간 화면이 받음(같은 시점)
  const renderShown = big && !showMesh && !moving && !!shot && shot.hash === shotKey && shot.view === 'free' && !cam && (!rtOn || shot.kind === 'final')
  const frame = cam ? cameraFrameRect(cam, W, H) : null
  const file = name // 사람이 고른 파일 이름(사이드카가 연 것은 지문 이름의 앱 관리 사본)
  const status = live.state === 'ready' ? `실제 평가 ${live.evalMs ?? '?'}ms` : live.state === 'error' ? '오류' : '계산 중…'
  const compact = !big || W < 420 // 바깥 앱 그림이 앞에 있으면 큰 화면도 작은 칸 자리(CSS) — 그때도 '작게'로 알림
  return <section className={`blend-stage${big ? ' big' : ''}`} aria-label={`내장 Blender 장면 · ${file}`} data-blend-node={nodeId} data-blend-state={live.state} data-blend-eval={live.evalSeq} data-blend-mesh-hash={hash} data-blend-material-key={matKey} data-blend-stale={live.stale} data-blend-scene-behind={live.sceneBehind ? '1' : '0'} data-blend-view={cam ? cam.name : 'free'} data-blend-start={start.from} data-blend-frame={frame ? `${frame.x},${frame.y},${frame.w},${frame.h}` : ''} data-blend-size={`${W}x${H}`} data-blend-chosen={chosen ?? ''} data-blend-picked={chosen ? [chosen, ...also].join(',') : ''} data-blend-source={source ?? ''} data-blend-picture={anim.on ? 'anim' : renderShown ? 'render' : 'mesh'} data-blend-rt={rt ? 'on' : ''} data-blend-shot-engine={shot && shot.hash === shotKey ? shot.engine : ''}
    onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
    <header className="blend-stage-head"><strong title="작품 안 Blender 장면(앱에 든 Blender가 실제로 계산) — 끌어서 둘러보고, 물체를 눌러 고르고, G·R·S나 화살로 고쳐요">{compact ? '내장 Blender 장면(작게)' : '내장 Blender'} · {file}</strong><span role="status">{status}</span>
      {big && <span className="blend-stage-what" data-testid="blend-picture-kind" data-blend-engine={renderShown ? shot!.engine : ''} data-blend-shot={renderShown ? `${shot!.kind}:${shot!.width}x${shot!.height}` : ''} data-blend-studio={renderShown && shot!.studio ? 'true' : ''} data-rt-frame={rts.status?.frame ?? ''} data-rt-geo-frame={rts.status?.geoFrame ?? ''} data-rt-sampled={rts.status?.sampled ? '1' : '0'} data-rt-tracks={rts.status?.tracks ?? 'none'} title={renderShown ? `내장 Blender가 실제로 그린 그림 · ${engineLabel(shot!.engine, shot!.kind)} · ${shot!.width}×${shot!.height} · ${Math.round(shot!.ms)}ms${shot!.studio ? ' · 미리보기 조명(장면 세계가 어두워 임시 스튜디오 빛 — 장면은 그대로)' : ''}${shot!.fallback ? ` · ${shot!.fallback}` : ''}` : rendering ? '내장 Blender가 그리는 동안은 실시간 화면(실제 평가 메시)' : (rt ? '실시간(근사): 내장 Blender가 계산한 메시 · 장면의 빛·재질·세계로 앱 GPU가 그림(그림자 지도·화면 공간 굴절·안개 근사 — Cycles 그림과 같지 않음)' : '실시간 화면: 내장 Blender가 실제로 계산한 메시 · 실제 재질 값 · 앱 스튜디오 빛')}>{anim.on ? `렌더 프레임 ${anim.frame}` : renderShown ? `${engineLabel(shot!.engine, shot!.kind)} ${shot!.width}×${shot!.height}${shot!.studio ? ' · 미리보기 조명' : ''}${shot!.fallback ? ' · CPU' : ''}` : rtText ?? `${rendering ? `${liveLabel}…` : liveLabel}${rtIssueSuffix(rts.gpu)}`}</span>}
      {anim.button}
      {big && <button onClick={finalNow} disabled={!!rendering || live.state !== 'ready'} title="지금 보는 시점 그대로 내장 Blender Cycles로 고화질 한 장(노이즈 제거 · 긴 변 3840까지)">{rendering === 'final' ? '최종 렌더 중…' : '최종 렌더'}</button>}
      {tdNote && <span className="blend-stage-td" role="status" data-testid="blend-td-note" data-status={tdNote.status}>{tdNote.text}</span>}
      {big && shot && shot.hash === shotKey && shot.view === 'free' && !cam && (!rtOn || shot.kind === 'final') && <button aria-pressed={!showMesh} onClick={() => setShowMesh((v) => !v)} title="내장 Blender 그림 ↔ 실시간 화면(실제 평가 메시)">{showMesh ? '그림 보기' : '메시 보기'}</button>}
      <button onClick={() => blendStageSize.set(!big)} title={big ? '오른쪽 아래 작은 칸으로(앱 안 그림이 보여요)' : '결과 화면 전체로'}>{big ? '작게' : '크게'}</button></header>
    <div ref={host} className="blend-stage-view">
      <BlendViewport3D nodeId={nodeId} store={store ?? null} meshes={live.meshes} evalSeq={live.evalSeq} fit={fit} W={W} H={H} big={big} view={orbitView} onView={setMine} cam={cam}
        onLeaveCamera={(v) => { setView(''); setMine(v) }} onCameraKey={() => { const a = live.cameras.find((c) => c.active) ?? live.cameras[0]; if (a) setView(a.name) }}
        chosen={chosen} onPick={(o, src) => { setChosen(o); setSource(src) }} also={also} onAlso={setAlso} onStatus={setNote} onMoving={setMoving} rt={rt} />
      {/* 고치는 중 숫자·알림은 그림 아래 띠로(머리글에 넣으면 제목이 잘렸음 — VIEW3D-04) */}
      {note && <span className="blend-stage-note" role="status" data-testid="blend-note">{note}</span>}
      {anim.layer}
      {shot && shot.view === 'free' && <img className={`blend-stage-render${renderShown ? ' on' : ''}`} decoding="async" src={shot.url} alt="" aria-hidden={!renderShown} data-testid={renderShown ? 'blend-render' : undefined} />}
    </div>
    {live.error && <p role="alert" className="blend-stage-error">{live.error}</p>}
    <div className="blend-stage-tools">
      <label>시점
        {/* RT-Q4(PC P38): 펼침 목록(combobox)이면 Windows UIA에 닫힌 동안 항목이 안 나와 agent-desktop select가 'No selection item matched' — 늘 펼친 목록(listbox · size)으로:
            항목이 접근성 트리에 늘 있고(SelectionItem) 이름 = 보이는 글 한 덩어리 · 장면 카메라는 평가 답(cameras)과 같은 때 채워짐 */}
        <select aria-label="뷰포트 시점" className="blend-stage-viewpick" size={viewRows(live.cameras.length)} style={{ height: viewRows(live.cameras.length) * 18 + 6 }} value={cam ? cam.name : ''} data-cameras={live.cameras.length} onChange={(e) => { setView(e.target.value); setChosen(null); setSource(null); setAlso([]) }}>
          <option value="">자유 시점(끌어서 둘러보기)</option>
          {live.cameras.map((c) => <option key={c.name} value={c.name}>{cameraLabel(c)}</option>)}
        </select></label>
      {mine && !cam && <button onClick={() => setMine(null)} title={start.from === 'camera' ? '처음 시점(장면 카메라 자리 — 전체 맞춤은 닫힌 공간 바깥이라)으로' : '전체가 보이는 처음 시점으로(Home)'}>전체 보기</button>}
      <div role="group" aria-label="물체 고르기(키보드)" className="blend-stage-objects">
        {names.map((o) => <button key={o} aria-pressed={chosen === o || also.includes(o)} title="Shift+누르기 = 함께 고르기/빼기" onClick={(e) => { setSource(null)
          if (!e.shiftKey) { setChosen(o); setAlso([]); return }
          const now = chosen ? [chosen, ...also] : []
          if (now.includes(o)) { const rest = now.filter((n) => n !== o); setChosen(rest[0] ?? null); setAlso(rest.slice(1)) } else { setChosen(o); setAlso(now) } }}>{o}</button>)}
      </div>
      {chosen && <div className="blend-stage-chosen">
        <span>고른 물체: <b>{chosen}</b>{also.length > 0 && <> 외 <b>{also.length}</b>개(함께 고침)</>}{source && <> · 인스턴스 원본 <b>{source}</b><small>(측정)</small></>}</span>
        <button onClick={() => blendTab.open(nodeId, chosen)} title="이 물체의 Geometry Nodes 그룹 안을 구조 보기에서 열어요(노드 값·소켓 연결을 직접 바꿈)">세부 수정</button>
        {!cam && <small className="blend-stage-keys">G 옮기기 · R 돌리기 · S 크기 · 손잡이 끌기 · Shift+누르기 더 고르기 · B 상자 고르기 · A 모두 · 고치는 중 숫자 = 값 · Ctrl = 눈금 · I 키프레임</small>}
      </div>}
      <MeshGcPanel />
    </div>
  </section>
}

/** ResultStage 안에 얹는 층: 작품에 내장 장면 노드가 있을 때만. 작품이 바뀔 때마다 사이드카와 맞춘다(늦은 답은 버림) */
export function BlendStageLayer({ project, store }: { project: Project; store?: DocumentStore | null }) {
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  useEffect(() => { blendSync.update(project) }, [project])
  useMeshGcAuto() // D8-CKPT-LIFE: 자동 정리(켠 사람만 — 기본 끔)
  const id = shownBlendNode(project) // PK-02: 구조 보기 칸들과 같은 규칙(마지막 장면 노드)
  if (!id) return null
  const live = blendSync.live(id)
  const node = project.composition.nodes[id]
  return live ? <Viewport nodeId={id} live={live} name={isBlendNode(node) ? node.blend.asset.source.name : '…'} store={store ?? null} toTd={linksOf(project).blenderToTd} /> : null
}
