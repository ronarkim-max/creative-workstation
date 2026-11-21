/**
 * BLEND-EMBED-01(#112) 결과 화면의 내장 Blender 뷰포트. 사용자 원문(2026-11-17 08:52): "결과 화면의 물체를 클릭하면
 * 실제 Geometry Nodes 그룹 내부를 열고, 노드 값과 소켓 연결을 직접 바꿔서 결과가 달라지는 걸 확인".
 * 그림: 사이드카가 평가한 실제 메시(삼각형)를 Canvas 2D로 — 화가 순서 + 면 법선 음영(three.js 없음, form3d와 같은 방식).
 * 고르기: 화면 좌표 삼각형 안에 든 가장 앞 면의 물체 → '세부 수정' → 구조 보기의 GN 그룹 편집 탭.
 * 등급: 그리기·고르기는 이 파일의 계산(시험: blend-stage.test.ts), 실제 Blender 평가는 사이드카(갈래 A) 몫.
 *
 * AI-SHOW-BLEND-01(사용자 2026-11-20 23:03 "클로드가 블렌더로 만든 거 안 떠. 결과창에 그냥 그 MOCK만 떠"): 작품에 내장 장면이 있으면
 * 그 장면이 **결과 화면 전체**를 차지한다(전에는 오른쪽 아래 360×240 칸 — 짓기 카드에 가려 MOCK 그림만 보였음). '작게'로 예전 칸으로.
 * BLEND-QUALITY-01(11-21): 큰 화면은 장면이 멈추면 저절로 내장 Blender 실제 그림(Solid → GPU면 EEVEE, blend-quality.ts)을 칸의 실제 픽셀 크기로 · '최종 렌더' = Cycles.
 * 메시 미리보기와 구별해 표시(실제로 그린 엔진 이름) · 장면이 바뀌면 다시 실제 메시로(늦은 그림을 보이지 않게).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isBlendNode } from '../model/blend.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendSync, type BlendLive } from './blend-client.ts'
import { blendTab } from './blend-tab.ts'
import { cameraFrameRect, fitOf, meshHash, pickTri, projectCamera, projectMeshes } from './blend-view.ts'
import { AUTO_LONG, FINAL_LONG, engineLabel, nextAuto, renderSize, type ShotKind, type ShotNow } from './blend-quality.ts'
import { aiBuild } from './ai-build-progress.ts'
import './blend-stage.css'

const HUE = [200, 30, 140, 90, 260, 0, 170, 50]
const SMALL = { w: 360, h: 240 }

/** 큰 화면/작은 칸 — 사람이 고른 것(작품 데이터 아님 · 이 창 동안) */
const size = { big: true, subs: new Set<() => void>() }
export const blendStageSize = {
  big: () => size.big,
  set(v: boolean) { size.big = v; size.subs.forEach((f) => f()) },
  subscribe(f: () => void) { size.subs.add(f); return () => { size.subs.delete(f) } },
}

/** 큰 화면의 그릴 크기(CSS 픽셀) — 칸 크기를 따라감 */
function useBox(ref: React.RefObject<HTMLElement | null>, on: boolean): { w: number; h: number } {
  const [box, setBox] = useState(SMALL)
  useEffect(() => {
    const el = ref.current; if (!on || !el) { setBox(SMALL); return }
    const fit = () => { const r = el.getBoundingClientRect(); if (r.width > 40 && r.height > 40) setBox({ w: Math.round(r.width), h: Math.round(r.height) }) }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect()
  }, [ref, on])
  return box
}

function Viewport({ nodeId, live, name }: { nodeId: NodeId; live: BlendLive; name: string }) {
  const big = useSyncExternalStore(blendStageSize.subscribe, blendStageSize.big, blendStageSize.big)
  const ref = useRef<HTMLCanvasElement>(null), host = useRef<HTMLDivElement>(null)
  const { w: W, h: H } = useBox(host, big)
  const [chosen, setChosen] = useState<string | null>(null)
  // TRACE-01(PK-06 여러 카메라): 시점 = 기본(고정) 또는 장면 카메라. 고른 면이 인스턴스면 원본 물체도 보임(평가가 알려 줄 때만)
  const [view, setView] = useState('')
  const [source, setSource] = useState<string | null>(null)
  const cam = live.cameras.find((c) => c.name === view)
  const tris = useMemo(() => (cam ? projectCamera(live.meshes, cam, W, H) : projectMeshes(live.meshes, W, H)), [live.meshes, cam, W, H])
  const names = useMemo(() => [...new Set(live.meshes.map((m) => m.object))], [live.meshes])
  const hash = useMemo(() => meshHash(live.meshes), [live.meshes])
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!c || !g) return
    const dpr = big ? Math.min(2, window.devicePixelRatio || 1) : 1
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    if (big) { const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#20242c'); bg.addColorStop(1, '#0c0e12'); g.fillStyle = bg; g.fillRect(0, 0, W, H) }
    g.lineJoin = 'round'; g.lineWidth = big ? 0.6 : 1
    for (const t of tris) {
      const hue = HUE[names.indexOf(t.object) % HUE.length]!, l = Math.round(22 + t.shade * 48) + (t.object === chosen ? 10 : 0)
      g.fillStyle = `hsl(${hue} 55% ${l}%)`; g.strokeStyle = big ? `hsl(${hue} 55% ${l}%)` : `hsl(${hue} 55% ${l - 8}%)` // 큰 화면: 면 사이 틈만 메움(선이 그림을 덮지 않게)
      g.beginPath(); g.moveTo(...t.pts[0]!); g.lineTo(...t.pts[1]!); g.lineTo(...t.pts[2]!); g.closePath(); g.fill(); g.stroke()
    }
  }, [tris, names, chosen, W, H, big])
  // BLEND-QUALITY-01: 큰 화면은 장면이 멈추면 저절로 내장 Blender 실제 그림(① Solid → ② GPU면 재질 보기)을 칸의 실제 픽셀 크기로.
  // 실행기는 하나라 편집·평가·다른 렌더가 있을 때·AI 짓기 중에는 쉼(편집이 렌더 뒤에 줄 서지 않게). '최종 렌더' = Cycles(노이즈 제거)·긴 변 3840까지.
  const [shot, setShot] = useState<(ShotNow & { url: string; ms: number; view: string | null; fallback: string | null }) | null>(null)
  const [rendering, setRendering] = useState<ShotKind | null>(null)
  const [showMesh, setShowMesh] = useState(false)
  const gpu = useRef<string | null>(null)
  const building = useSyncExternalStore(aiBuild.subscribe, () => aiBuild.get().status === 'running', () => false)
  const dpr = big ? Math.min(3, window.devicePixelRatio || 1) : 1
  const auto = renderSize(W, H, dpr, AUTO_LONG)
  const fit = useMemo(() => fitOf(live.meshes), [live.meshes])
  const take = (kind: ShotKind, size: { width: number; height: number }) => {
    const at = hash
    setRendering(kind)
    const opt = kind === 'final' ? { engine: 'CYCLES' as const, samples: 128 } : kind === 'material' ? { engine: 'EEVEE' as const, samples: 32, keep: false } : { engine: 'WORKBENCH' as const, samples: 8, keep: false }
    void blendSync.render(nodeId, size.width, size.height, { ...opt, fit }).then(async (r) => {
      // 큰 그림은 화면에 넣기 전에 풀어 둠(그림을 바꾸는 순간 화면 스레드가 멈추지 않게 — 음악 화면이 같이 돌 때)
      if (r && typeof Image !== 'undefined') { const im = new Image(); im.src = r.url; try { await im.decode() } catch { /* 못 풀면 그냥 넣음 */ } }
      setRendering(null)
      if (!r) return
      if (kind !== 'final' || r.gpu) gpu.current = r.gpu ?? gpu.current
      setShot({ url: r.url, ms: r.ms, hash: at, kind, width: size.width, height: size.height, gpu: r.gpu, engine: r.engine, view: r.view, fallback: r.fallback }); setShowMesh(false)
    })
  }
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!big || rendering) return
    const want = nextAuto({ hash, ...auto, shot, gpu: gpu.current, ready: live.state === 'ready' && live.meshes.length > 0, busy: false, building, cameraView: !!cam })
    if (!want || (shot?.kind === 'final' && shot.hash === hash)) return
    const t = setTimeout(() => { if (blendSync.busy(nodeId)) setTick((n) => n + 1); else take(want, auto) }, 700)
    return () => clearTimeout(t)
  }, [big, rendering, hash, auto.width, auto.height, shot, building, cam, live.state, live.meshes.length, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const finalNow = () => { if (!rendering && live.state === 'ready' && live.meshes.length) take('final', renderSize(W, H, dpr, FINAL_LONG)) }
  const renderShown = big && !showMesh && !!shot && shot.hash === hash && !cam
  // 렌더는 장면의 활성 카메라로 찍힘(카메라 없는 장면은 앱 고정 시점의 임시 카메라) → 렌더 위 고르기는 그 시점의 면으로(ASSUMPTION BLEND-RENDER-PICK: 렌더 비율 = 칸 비율)
  const active = live.cameras.find((c) => c.active)
  const renderTris = useMemo(() => (!renderShown ? null : shot!.view === 'temp' ? tris : active ? projectCamera(live.meshes, active, W, H) : null), [renderShown, shot, active, live.meshes, W, H, tris])
  const click = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const t = renderShown ? (renderTris ? pickTri(renderTris, (e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height) : null) : pickTri(tris, (e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height)
    setChosen(t?.object ?? null); setSource(t?.source ?? null)
  }
  const frame = cam ? cameraFrameRect(cam, W, H) : null
  const file = name // 사람이 고른 파일 이름(사이드카가 연 것은 지문 이름의 앱 관리 사본)
  const status = live.state === 'ready' ? `실제 평가 ${live.evalMs ?? '?'}ms` : live.state === 'error' ? '오류' : '계산 중…'
  return <section className={`blend-stage${big ? ' big' : ''}`} aria-label={`내장 Blender 장면 · ${file}`} data-blend-node={nodeId} data-blend-state={live.state} data-blend-eval={live.evalSeq} data-blend-mesh-hash={hash} data-blend-stale={live.stale} data-blend-view={cam ? cam.name : 'fixed'} data-blend-frame={frame ? `${frame.x},${frame.y},${frame.w},${frame.h}` : ''} data-blend-size={`${W}x${H}`} data-blend-chosen={chosen ?? ''} data-blend-source={source ?? ''} data-blend-picture={renderShown ? 'render' : 'mesh'}
    onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
    <header className="blend-stage-head"><strong>내장 Blender · {file}</strong><span role="status">{status}</span>
      {big && <span className="blend-stage-what" data-testid="blend-picture-kind" data-blend-engine={renderShown ? shot!.engine : ''} data-blend-shot={renderShown ? `${shot!.kind}:${shot!.width}x${shot!.height}` : ''} title={renderShown ? `내장 Blender가 실제로 그린 그림 · ${engineLabel(shot!.engine, shot!.kind)} · ${shot!.width}×${shot!.height} · ${Math.round(shot!.ms)}ms${shot!.fallback ? ` · ${shot!.fallback}` : ''}` : rendering ? '내장 Blender가 그리는 동안은 실제 평가 메시' : shot && shot.hash !== hash ? '장면이 바뀌어 그림을 다시 기다림' : '내장 Blender가 실제로 계산한 메시'}>{renderShown ? `${engineLabel(shot!.engine, shot!.kind)} ${shot!.width}×${shot!.height}${shot!.fallback ? ' · CPU' : ''}` : rendering ? '실제 메시(평가)…' : '실제 메시(평가)'}</span>}
      {big && <button onClick={finalNow} disabled={!!rendering || live.state !== 'ready'} title="지금 장면을 내장 Blender Cycles로 고화질 한 장(노이즈 제거 · 긴 변 3840까지)">{rendering === 'final' ? '최종 렌더 중…' : '최종 렌더'}</button>}
      {big && shot && shot.hash === hash && !cam && <button aria-pressed={!showMesh} onClick={() => setShowMesh((v) => !v)} title="내장 Blender 그림 ↔ 실제 평가 메시">{showMesh ? '그림 보기' : '메시 보기'}</button>}
      <button onClick={() => blendStageSize.set(!big)} title={big ? '오른쪽 아래 작은 칸으로(앱 안 그림이 보여요)' : '결과 화면 전체로'}>{big ? '작게' : '크게'}</button></header>
    <div ref={host} className="blend-stage-view">
      <canvas ref={ref} width={W} height={H} onClick={click} role="img" aria-label="내장 Blender가 실제로 계산한 메시 — 물체를 눌러 고르기" data-testid="blend-viewport" style={{ width: big ? '100%' : W, height: big ? '100%' : H }} />
      {renderShown && <img className="blend-stage-render" decoding="async" src={shot!.url} alt={`내장 Blender 실제 그림(${engineLabel(shot!.engine, shot!.kind)}) — 물체를 눌러 고르기`} data-testid="blend-render" onClick={click} />}
    </div>
    {live.error && <p role="alert" className="blend-stage-error">{live.error}</p>}
    <div className="blend-stage-tools">
      {live.cameras.length > 0 && <label>시점
        <select aria-label="뷰포트 시점" value={cam ? cam.name : ''} onChange={(e) => { setView(e.target.value); setChosen(null); setSource(null) }}>
          <option value="">기본(전체가 보이게)</option>
          {live.cameras.map((c) => <option key={c.name} value={c.name}>{c.name}{c.active ? ' · 장면 카메라' : ''}{c.type === 'ORTHO' ? ' · 직교' : ''}</option>)}
        </select></label>}
      <div role="group" aria-label="물체 고르기(키보드)" className="blend-stage-objects">
        {names.map((o) => <button key={o} aria-pressed={chosen === o} onClick={() => { setChosen(o); setSource(null) }}>{o}</button>)}
      </div>
      {chosen && <div className="blend-stage-chosen">
        <span>고른 물체: <b>{chosen}</b>{source && <> · 인스턴스 원본 <b>{source}</b><small>(측정)</small></>}</span>
        <button onClick={() => blendTab.open(nodeId, chosen)} title="이 물체의 Geometry Nodes 그룹 안을 구조 보기에서 열어요(노드 값·소켓 연결을 직접 바꿈)">세부 수정</button>
      </div>}
    </div>
  </section>
}

/** ResultStage 안에 얹는 층: 작품에 내장 장면 노드가 있을 때만. 작품이 바뀔 때마다 사이드카와 맞춘다(늦은 답은 버림) */
export function BlendStageLayer({ project }: { project: Project }) {
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  useEffect(() => { blendSync.update(project) }, [project])
  const ids = project.composition.nodeOrder.filter((id) => isBlendNode(project.composition.nodes[id]))
  if (!ids.length) return null
  const id = ids[ids.length - 1]!, live = blendSync.live(id)
  const node = project.composition.nodes[id]
  return live ? <Viewport nodeId={id} live={live} name={isBlendNode(node) ? node.blend.asset.source.name : '…'} /> : null
}
