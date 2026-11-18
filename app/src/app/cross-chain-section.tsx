/**
 * CHAIN-01(노션 6절 "프로그램 경계를 넘어 결과 하나의 전체 인과 사슬을 자동 구성한다") — '원인 추적' 칸 안의 **결과에서 거꾸로** 부분(새 패널 아님).
 * 결과 하나(소리 값 · 물체 대표 값 · 카메라 화면 점)와 박을 고르면, 르네트 ↔ 내장 Blender 경계를 넘는 고리를 구조에서 자동으로 지어 차례대로 보인다.
 * '고리마다 꺼 보며 재기': 스텝 끄기·트랙 뮤트·잇기 끊기(르네트 쪽, 음악 사본) · 노드·입력 끄기(사이드카가 한 요청 안에서 되돌림) · 3D→소리 잇기 끊기.
 * 재는 동안 GN 입력을 그 박의 값으로 잠시 넣고(작품 기록 아님 — 매체 잇기와 같은 driveEval), 끝나면 작품 값으로 되돌린다. 작품은 바뀌지 않는다.
 * '작품에 남기기'만 명령(blend.traces — 원인 추적 기록과 같은 칸 · 실행 취소 한 칸). 계산은 loop/cross-chain.ts.
 */
import { useMemo, useState } from 'react'
import type { BlendScene, EvaluatedMesh, BlendCamera } from '../loop/blend-sidecar.ts'
import { chainRecord, chainTargets, crossChain, inputKey, measureChain, SIDE_LABEL, targetLabel, type ChainTarget, type CrossChain, type ChainProbe } from '../loop/cross-chain.ts'
import type { BlendLinks } from '../loop/blend-link.ts'
import { GRADE_LABEL, GRADE_HELP, type TraceRecord } from '../loop/blend-trace.ts'
import { renderMusic } from '../loop/music-render.ts'
import { BLEND_MEASURES, type BlendSpec } from '../model/blend.ts'
import type { MusicSection } from '../model/music.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { blendSync } from './blend-client.ts'
import { pixelAt } from './blend-view.ts'

const COLOR = { structure: '#8fd', measured: '#fd8', estimated: '#f9a' } as const
const keyOf = (t: ChainTarget) => (t.kind === 'sound' ? `s:${t.trackId}.${t.moduleId}.${t.param}` : t.kind === 'mesh' ? `m:${t.object}.${t.measure}` : 'p')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface CrossChainProps {
  project: Project; nodeId: NodeId; node: GraphNode & { blend: BlendSpec }; scene: BlendScene; music: MusicSection; links: BlendLinks | null
  meshes: readonly EvaluatedMesh[]; cameras: readonly BlendCamera[]; ready: boolean
  keep: (rec: (id: string) => TraceRecord, label: string) => void
}

export function CrossChainSection(p: CrossChainProps) {
  const music = p.music
  const trackName = useMemo(() => (id: string) => music.tracks.find((t) => t.id === id)?.name ?? id, [music])
  const targets = useMemo(() => chainTargets(p.scene, p.links), [p.scene, p.links])
  const [choice, setChoice] = useState(''), [beat, setBeat] = useState(0)
  const [cam, setCam] = useState(''), [px, setPx] = useState({ x: 0.5, y: 0.5 })
  const [measured, setMeasured] = useState<{ key: string; chain: CrossChain; summary: string } | null>(null)
  const [busy, setBusy] = useState(''), [note, setNote] = useState('')
  const camera = p.cameras.find((c) => c.name === cam) ?? p.cameras.find((c) => c.active) ?? p.cameras[0]
  const target: ChainTarget | null = useMemo(() => {
    if (choice === 'p') {
      if (!camera) return null
      const seen = pixelAt(p.meshes, camera, px.x, px.y).object
      return seen ? { kind: 'pixel', camera: camera.name, x: px.x, y: px.y, object: seen } : null
    }
    return targets.find((t) => keyOf(t) === choice) ?? targets[0] ?? null
  }, [choice, targets, camera, px, p.meshes])
  const key = target ? `${JSON.stringify(target)}\u0000${beat}\u0000${JSON.stringify(p.links)}` : ''
  const chain = useMemo(() => (target ? crossChain({ target, music: p.music, scene: p.scene, links: p.links, beat, trackName }) : null), [target, p.music, p.scene, p.links, beat, trackName])
  const shown = measured?.key === key ? measured.chain : chain
  const measure = async () => {
    if (!chain || !target || !p.links) return
    const paramOf = new Map(p.node.blend.exposed.map((x) => [inputKey(x.ref.object, x.input), x.param]))
    const missing = p.links.inputs.filter((l) => !paramOf.has(inputKey(l.ref.object, l.input)))
    if (missing.length) { setNote(`잇기 입력 ${missing.map((l) => l.input).join(', ')}이(가) 장면의 노출 입력이 아니어서 넣을 수 없어요`); return }
    const toParams = (v: ReadonlyMap<string, number>) => new Map([...v].map(([k, x]) => [paramOf.get(k)!, x]))
    const probe: ChainProbe = {
      async evaluate(v) { const r = await blendSync.driveEval(p.project, p.nodeId, toParams(v)); return r ? { measures: r.measures, meshes: r.meshes } : null },
      async ablate(v, ref, id, withMeshes) {
        if (!await blendSync.driveEval(p.project, p.nodeId, toParams(v))) return null
        for (let k = 0; k < 20; k++) { // 맞춤 바퀴가 막 끝난 참이면 한 틈 기다림(꺼 보기는 맞춤이 도는 중에는 안 함)
          const r = await blendSync.trace(p.nodeId, { type: 'trace', what: 'ablate', ref, measures: [...BLEND_MEASURES], only: [id], withMeshes })
          const one = r?.what === 'ablate' ? r.ablation.results[0] : undefined
          if (one) return { measures: one.measures ?? [], ...(one.meshes ? { meshes: one.meshes } : {}), ...(one.skipped ? { skipped: one.skipped } : {}) }
          await wait(25)
        }
        return null
      },
      restingValue: (o, i) => p.node.params.find((q) => q.id === paramOf.get(inputKey(o, i)))?.base ?? 0,
      renderSound: (m, bar) => renderMusic(m, { sampleRate: 24000, bars: 1, fromBar: bar }).L,
      pixelAt: (meshes, c, x, y) => pixelAt(meshes, p.cameras.find((q) => q.name === c), x, y),
    }
    const work = structuredClone(chain)
    setBusy('…'); setNote('')
    try {
      const r = await measureChain(work, { music: p.music, links: p.links, probe, onProgress: (d, n) => setBusy(`${d}/${n}`) })
      setMeasured({ key, chain: work, summary: `기준 ${r.base.summary} · 잰 고리 ${r.ablated}(바뀜 ${r.changed} · 변화 없음 ${r.unchanged})${r.skipped ? ` · 건너뜀 ${r.skipped}` : ''}` })
    } catch (e) { setNote(`재지 못했어요: ${e instanceof Error ? e.message : String(e)} — 재생 중이면 멈춘 뒤 다시`) }
    finally { blendSync.release(p.project, p.nodeId); setBusy('') }
  }
  if (!chain || !shown) return <p className="muted">경계를 넘는 사슬: 고를 결과가 없어요(소리로 가는 잇기나 Geometry Nodes 물체가 필요해요)</p>
  const label = (id: string | null) => (id ? shown.hops.find((h) => h.id === id)?.label ?? id : '')
  return <div className="cross-chain" role="group" aria-label="결과에서 거꾸로 — 경계를 넘는 원인 사슬" data-chain-boundaries={shown.boundaries} data-chain-hops={shown.hops.length}
    data-chain-measured={shown.counts.measured} data-chain-estimated={shown.counts.estimated} style={{ marginTop: 8, padding: 6, background: 'rgba(255,255,255,.04)', borderRadius: 6 }}>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <strong>결과에서 거꾸로</strong>
      <label>결과 <select aria-label="사슬을 지을 결과" value={choice || (target ? keyOf(target) : '')} onChange={(e) => setChoice(e.target.value)}>
        {targets.map((t) => <option key={keyOf(t)} value={keyOf(t)}>{targetLabel(t, trackName)}</option>)}
        {p.cameras.length > 0 && <option value="p">카메라 화면의 한 점</option>}
      </select></label>
      {choice === 'p' && <>
        <label>카메라 <select aria-label="점을 볼 카메라" value={camera?.name ?? ''} onChange={(e) => setCam(e.target.value)}>{p.cameras.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
        <label>x <input aria-label="화면 점 x(0~1)" type="number" min={0} max={1} step={0.01} value={px.x} onChange={(e) => setPx({ ...px, x: Math.min(1, Math.max(0, Number(e.target.value))) })} style={{ width: 60 }} /></label>
        <label>y <input aria-label="화면 점 y(0~1)" type="number" min={0} max={1} step={0.01} value={px.y} onChange={(e) => setPx({ ...px, y: Math.min(1, Math.max(0, Number(e.target.value))) })} style={{ width: 60 }} /></label>
        {!target && <span className="muted">그 점에는 아무것도 안 보여요</span>}
      </>}
      <label>박 <input aria-label="사슬을 볼 박(0부터)" type="number" min={0} step={1} value={beat} onChange={(e) => setBeat(Math.max(0, Math.floor(Number(e.target.value) || 0)))} style={{ width: 56 }} /></label>
      <span role="status">고리 {shown.hops.length} · 경계 {shown.boundaries} · 확정 {shown.counts.structure} · 측정 {shown.counts.measured} · 추정 {shown.counts.estimated}</span>
      <button disabled={!p.ready || !!busy || !p.links} onClick={() => void measure()} title="고리마다 원인 하나를 잠시 끄고 고른 결과가 바뀌는지 재요(작품은 그대로 — 끝나면 입력을 작품 값으로 돌려놓아요)">{busy ? `재는 중 ${busy}` : '고리마다 꺼 보며 재기'}</button>
      <button disabled={!!busy} onClick={() => p.keep((id) => chainRecord(id, shown, trackName, measured?.key === key ? `경계를 넘는 사슬 · 박 ${beat} · ${measured.summary}` : undefined), `경계를 넘는 원인 사슬 남기기: ${targetLabel(shown.target, trackName)}`)} title="지금 보이는 고리와 등급을 작품에 기록해요(실행 취소 한 번)">사슬 기록하기</button>
    </div>
    {measured?.key === key && <p className="muted" style={{ margin: '4px 0' }}>{measured.summary}</p>}
    {note && <p role="alert" style={{ color: '#f99', margin: '4px 0' }}>{note}</p>}
    {shown.notes.map((n) => <p key={n} className="muted" style={{ margin: '2px 0' }}>{n}</p>)}
    <ol style={{ margin: '4px 0', paddingLeft: 22, fontSize: 12 }}>{shown.hops.map((h) => <li key={h.id} data-chain-hop={h.id} data-grade={h.grade} data-side={h.side} data-crosses={h.crosses ?? ''} data-changed={h.effect ? String(h.effect.changed) : ''} data-skipped={h.skipped ?? ''}>
      <b style={{ color: COLOR[h.grade] }} title={GRADE_HELP[h.grade]}>{GRADE_LABEL[h.grade]}</b>{' '}
      <small className="muted">[{SIDE_LABEL[h.side]}]</small> {h.label}{h.toward ? <> → {label(h.toward)}</> : <> (고른 결과)</>}
      {h.crosses && <b style={{ marginLeft: 6 }}>⇄ 경계 {h.crosses === 'renat→blender' ? '르네트 → Blender' : 'Blender → 르네트'}</b>}
      <div className="muted">{h.why}{h.skipped ? ` · 건너뜀: ${h.skipped}` : ''}</div>
    </li>)}</ol>
  </div>
}
