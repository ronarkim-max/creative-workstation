/**
 * BLEND-EMBED-01(#112) 결과 화면의 내장 Blender 뷰포트. 사용자 원문(2026-11-17 08:52): "결과 화면의 물체를 클릭하면
 * 실제 Geometry Nodes 그룹 내부를 열고, 노드 값과 소켓 연결을 직접 바꿔서 결과가 달라지는 걸 확인".
 * 그림: 사이드카가 평가한 실제 메시(삼각형)를 Canvas 2D로 — 화가 순서 + 면 법선 음영(three.js 없음, form3d와 같은 방식).
 * 고르기: 화면 좌표 삼각형 안에 든 가장 앞 면의 물체 → '세부 수정' → 구조 보기의 GN 그룹 편집 탭.
 * 등급: 그리기·고르기는 이 파일의 계산(시험: blend-stage.test.ts), 실제 Blender 평가는 사이드카(갈래 A) 몫.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isBlendNode } from '../model/blend.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendSync, type BlendLive } from './blend-client.ts'
import { blendTab } from './blend-tab.ts'
import { cameraFrameRect, meshHash, pickTri, projectCamera, projectMeshes } from './blend-view.ts'

const HUE = [200, 30, 140, 90, 260, 0, 170, 50]

function Viewport({ nodeId, live, name }: { nodeId: NodeId; live: BlendLive; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null), W = 360, H = 240
  const [chosen, setChosen] = useState<string | null>(null)
  // TRACE-01(PK-06 여러 카메라): 시점 = 기본(고정) 또는 장면 카메라. 고른 면이 인스턴스면 원본 물체도 보임(평가가 알려 줄 때만)
  const [view, setView] = useState('')
  const [source, setSource] = useState<string | null>(null)
  const cam = live.cameras.find((c) => c.name === view)
  const tris = useMemo(() => (cam ? projectCamera(live.meshes, cam, W, H) : projectMeshes(live.meshes, W, H)), [live.meshes, cam])
  const names = useMemo(() => [...new Set(live.meshes.map((m) => m.object))], [live.meshes])
  useEffect(() => {
    const g = ref.current?.getContext('2d'); if (!g) return
    g.clearRect(0, 0, W, H)
    for (const t of tris) {
      const hue = HUE[names.indexOf(t.object) % HUE.length]!, l = Math.round(22 + t.shade * 48) + (t.object === chosen ? 10 : 0)
      g.fillStyle = `hsl(${hue} 55% ${l}%)`; g.strokeStyle = `hsl(${hue} 55% ${l - 8}%)`
      g.beginPath(); g.moveTo(...t.pts[0]!); g.lineTo(...t.pts[1]!); g.lineTo(...t.pts[2]!); g.closePath(); g.fill(); g.stroke()
    }
  }, [tris, names, chosen])
  const click = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const t = pickTri(tris, (e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height)
    setChosen(t?.object ?? null); setSource(t?.source ?? null)
  }
  const frame = cam ? cameraFrameRect(cam, W, H) : null
  const file = name // 사람이 고른 파일 이름(사이드카가 연 것은 지문 이름의 앱 관리 사본)
  return <section className="blend-stage" aria-label={`내장 Blender 장면 · ${file}`} data-blend-node={nodeId} data-blend-state={live.state} data-blend-eval={live.evalSeq} data-blend-mesh-hash={meshHash(live.meshes)} data-blend-stale={live.stale} data-blend-view={cam ? cam.name : 'fixed'} data-blend-frame={frame ? `${frame.x},${frame.y},${frame.w},${frame.h}` : ''} data-blend-chosen={chosen ?? ''} data-blend-source={source ?? ''}
    style={{ position: 'absolute', right: 12, bottom: 12, width: W, background: 'rgba(12,14,18,.86)', borderRadius: 8, padding: 8, color: '#dde', font: '12px system-ui', zIndex: 4 }} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
    <header style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}><strong>내장 Blender · {file}</strong><span role="status">{live.state === 'ready' ? `실제 평가 ${live.evalMs ?? '?'}ms` : live.state === 'error' ? '오류' : '계산 중…'}</span></header>
    <canvas ref={ref} width={W} height={H} onClick={click} role="img" aria-label="내장 Blender가 실제로 계산한 메시 — 물체를 눌러 고르기" data-testid="blend-viewport" style={{ width: '100%', cursor: 'pointer', display: 'block' }} />
    {live.error && <p role="alert" style={{ margin: '4px 0', color: '#f99' }}>{live.error}</p>}
    {live.cameras.length > 0 && <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>시점
      <select aria-label="뷰포트 시점" value={cam ? cam.name : ''} onChange={(e) => { setView(e.target.value); setChosen(null); setSource(null) }}>
        <option value="">기본(전체가 보이게)</option>
        {live.cameras.map((c) => <option key={c.name} value={c.name}>{c.name}{c.active ? ' · 장면 카메라' : ''}{c.type === 'ORTHO' ? ' · 직교' : ''}</option>)}
      </select></label>}
    <div role="group" aria-label="물체 고르기(키보드)" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
      {names.map((o) => <button key={o} aria-pressed={chosen === o} onClick={() => { setChosen(o); setSource(null) }}>{o}</button>)}
    </div>
    {chosen && <div className="blend-stage-chosen" style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
      <span>고른 물체: <b>{chosen}</b>{source && <> · 인스턴스 원본 <b>{source}</b><small>(측정)</small></>}</span>
      <button onClick={() => blendTab.open(nodeId, chosen)} title="이 물체의 Geometry Nodes 그룹 안을 구조 보기에서 열어요(노드 값·소켓 연결을 직접 바꿈)">세부 수정</button>
    </div>}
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
