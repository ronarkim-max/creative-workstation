import { LinkPerformancePanel } from './link-performance-panel.tsx'
import { BAND_LABELS, BAND_NAMES, bandBlendLabel } from '../loop/sound-bands.ts'
import { outValueLabel } from '../model/music-seqtypes.ts'
import { BlendMomentsBox } from './blend-moments-panel.tsx'
/**
 * BLEND-EMBED-01(#112) 합침 — 구조 보기 '내장 Blender' 탭의 **음악과 잇기** 칸: 이 장면이 쓰는 입력(박 → GN 입력)과 출력(3D 계산 값 → 음악 모듈 값)을 보이고 직접 고친다.
 * 사용자 원문(2026-11-17 08:52): "시퀀서 박으로 Geometry Nodes 입력을 움직이고, 3D에서 계산된 값을 다시 신스 파라미터에 연결".
 * 범위 숫자를 고치거나 줄을 지우면 작품 명령 `blend.links`(실행 취소 한 칸). 지금 값은 재생 중 실제로 보낸 값·실제 평가 값(초당 5번까지 갱신).
 * 왕복 오차는 추정(±왕복/2) — 실제 실행 시각이라고 하지 않는다.
 */
import { useMemo, useState, useSyncExternalStore } from 'react'
import { beatAnimation } from '../loop/beat-animation.ts'
import { musicBeatsPerBar } from '../model/timeline.ts' // FX-10: 박 애니메이션 한 번 = 작품 박자의 마디
import { moduleDef } from '../model/music-modules.ts'
import { BEAT_MATERIALS, BLEND_LIMITS, BLEND_MEASURES, isBlendNode, MEASURE_LABEL, type BlendLinkSpec, type BlendRangeMap } from '../model/blend.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { MUSIC_PPQ } from '../model/music.ts'
import { musicTransport } from './music-shared.ts'
import { blendTab } from './blend-tab.ts'
import { blendLinkRun, playMusicOf, usableLinks } from './blend-link-run.ts'
import { blendSync } from './blend-client.ts'
import { graphDrivenInputs } from '../loop/mesh-embed.ts'

let putN = 0
const fmt = (v: number | undefined) => (v === undefined ? '—' : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(3))

function Range({ label, map, k1, k2, onSet }: { label: string; map: BlendRangeMap; k1: keyof BlendRangeMap; k2: keyof BlendRangeMap; onSet: (m: BlendRangeMap) => void }) {
  const box = (k: keyof BlendRangeMap, name: string) => <input type="number" step="any" aria-label={`${label} ${name}`} defaultValue={map[k]} key={`${k}:${map[k]}`} style={{ width: 64 }}
    onBlur={(e) => { const v = Number(e.currentTarget.value); if (Number.isFinite(v) && v !== map[k]) onSet({ ...map, [k]: v }); else e.currentTarget.value = String(map[k]) }}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
  return <span>{box(k1, '시작')} ~ {box(k2, '끝')}</span>
}

type BeatSource = Extract<BlendLinkSpec['inputs'][number]['source'], { kind: 'step-envelope' }>

function BeatExport({ music, source, linkId, idle, bpb }: { music: ReturnType<typeof playMusicOf>; source: BeatSource; linkId: string; idle: boolean; bpb: number }) {
  const [open, setOpen] = useState(false)
  const animation = useMemo(() => open ? beatAnimation(music, linkId, source, bpb) : null, [open, music, linkId, source, bpb])
  return <details onToggle={(e) => setOpen(e.currentTarget.open)}><summary>박을 SVG 애니메이션으로 변환</summary>
    {animation && <>
      <p>{animation.summary}</p>
      <button disabled={idle} onClick={() => {
        const url = URL.createObjectURL(new Blob([animation.svg], { type: 'image/svg+xml' }))
        const a = document.createElement('a')
        a.href = url; a.download = 'beat-animation.svg'; a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }}>움직이는 SVG 저장</button>
    </>}
  </details>
}

function BeatControls({ source, onSet }: { source: BeatSource; onSet: (source: BeatSource, label: string) => void }) {
  const controls = [
    { field: 'rate', label: '시간층 속도 (배)', current: source.rate ?? 1, min: 1 / 16, max: 16, scale: 1 },
    { field: 'chance', min: 0, label: '박마다 연결될 확률 (%)', current: (source.chance ?? 1) * 100, max: 100, scale: 100 },
    { field: 'fadeBeats', min: 0, label: '연결 강도가 최대가 될 때까지 (박)', current: source.fadeBeats ?? 0, max: 256, scale: 1 },
  ] as const
  const names = { envelope: '박의 강도', 'rate-of-change': '강도의 변화율 / 박', accumulation: '반복 시작부터 누적 강도', period: '최근 두 타격의 간격 (박)', density: '패턴의 박당 타격 수' }
  return <><label>연결 재료 <select value={source.material ?? 'envelope'} onChange={e => {
    const material = BEAT_MATERIALS.find(m => m === e.target.value)
    if (material) onSet({ ...source, material }, '박의 연결 재료 변경')
  }}>{BEAT_MATERIALS.map(m => <option key={m} value={m}>{names[m]}</option>)}</select></label>
  {controls.map(({ field, label, current, min, max, scale }) => <label key={field}>{label}
    <input type="number" key={current} disabled={field === 'chance' && !!source.gateLoop} min={min} max={max} step="any" defaultValue={current}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onBlur={(e) => {
        const value = e.currentTarget.valueAsNumber
        if (!Number.isFinite(value) || value < min || value > max) { e.currentTarget.value = String(current); return }
        if (value !== current) onSet({ ...source, [field]: value / scale }, label)
      }} />
  </label>)}</>
}

/** I119-B: 잇는 순간의 Blender 소켓 identifier(장면이 그 이름의 입력을 하나만 가질 때만 — 다시 열 때 이름보다 먼저 봄) */
function gnInputId(scene: { groups: { name: string; interface: { name: string; dir: string; id?: string }[] }[] } | null | undefined, group: string, input: string): { inputId?: string } {
  const xs = scene?.groups.find((g) => g.name === group)?.interface.filter((i) => i.dir === 'in' && i.name === input) ?? []
  return xs.length === 1 && xs[0]!.id ? { inputId: xs[0]!.id } : {}
}
export function BlendLinksPanel({ project, store }: { project: Project; store: DocumentStore }) {
  const view = useSyncExternalStore(blendLinkRun.subscribe, blendLinkRun.getView)
  useSyncExternalStore(blendSync.subscribe, blendSync.version) // I119-B: 장면을 다시 읽으면 잇기 대조도 다시
  const selected = useSyncExternalStore(blendTab.subscribe, blendTab.get)?.nodeId
  const id = selected && isBlendNode(project.composition.nodes[selected]) ? selected
    : [...project.composition.nodeOrder].reverse().find((n) => isBlendNode(project.composition.nodes[n]))
  const node = id ? project.composition.nodes[id] : undefined
  const music = useMemo(() => playMusicOf(project), [project])
  if (!id || !isBlendNode(node)) return null
  const scene = blendSync.live(id)?.scene // I119-B: 읽은 장면과 대조(미해결이면 그 줄이 쉬고 이유)
  const links = node.blend.links ?? { inputs: [], outputs: [] }, { idle } = usableLinks(node, music, scene)
  const twice = graphDrivenInputs(project, id!) // AIX-3: 그래프 선도 모는 입력
  const put = (next: BlendLinkSpec, label: string) => { store.dispatch({ id: `blend-links-${++putN}`, label, origin: 'user', ops: [{ type: 'blend.links', args: { nodeId: id, links: next.inputs.length + next.outputs.length ? next : null } }] }) }
  const trackName = (tid: string) => (tid === 'ret' ? '리턴' : music.tracks.find((t) => t.id === tid)?.name ?? '(없는 트랙)')
  const modName = (tid: string, mid: string) => (tid === 'ret' ? music.ret.chain : music.tracks.find((t) => t.id === tid)?.chain)?.find((m) => m.id === mid)?.type ?? '(없는 모듈)'
  const targets = [...music.tracks, { id: 'ret', name: '리턴', chain: music.ret.chain }].flatMap((track) =>
    track.chain.flatMap((mod) => (moduleDef(mod.type)?.params ?? []).filter((p) => !p.int && !p.choices).map((p) => ({
      target: { trackId: track.id, moduleId: mod.id, param: p.id }, p, label: `${track.name} · ${mod.type} (${mod.id}) · ${p.label}`,
    }))))
  const outputs = node.ports.flatMap((p) => {
    const measure = BLEND_MEASURES.find((m) => p.direction === 'out' && p.id.startsWith('m:') && p.id.endsWith(':' + m))
    return measure ? [{ object: p.id.slice(2, -measure.length - 1), measure, label: p.label }] : []
  })
  const live = view.nodeId === id
  const st = live ? view.stats : null
  return <section className="blend-links" aria-label="내장 Blender 장면과 음악 잇기" data-blend-links-running={live && view.running ? 'true' : 'false'} style={{ padding: 8, borderTop: '1px solid rgba(128,128,128,.3)' }}>
    <header><strong>음악과 잇기</strong> <span className="muted" role="status">{live && view.running ? '재생 중 — 실제 값으로 움직이는 중' : '음악을 재생하면 움직여요(작품 값은 그대로 — 연주 값)'}</span></header>
    <form onSubmit={(e) => {
      e.preventDefault()
      const values = new FormData(e.currentTarget)
      const pick = String(values.get('track') ?? '')
      const track = music.tracks.find((t) => t.id === pick)
      const seqOut = pick.startsWith('out:') ? music.outs?.find((o) => `out:${o.id}` === pick) : undefined // SEQ-OUT-01: 시퀀서 출력(Blender)
      const exposed = node.blend.exposed.find((x) => x.param === values.get('input'))
      const param = node.params.find((p) => p.id === exposed?.param)
      const band = BAND_NAMES.find((n) => pick === bandBlendLabel(n)) // BAND-LINK-01: 소리 크기·대역 → 3D(값 0..1)
      if ((!track && !seqOut && !band) || !exposed || !param) return
      const source = band ? { kind: 'value' as const, label: bandBlendLabel(band) } : seqOut ? { kind: 'value' as const, label: outValueLabel(seqOut) } : { kind: 'step-envelope' as const, trackId: track!.id }
      put({ ...links, inputs: [...links.inputs, { id: crypto.randomUUID(), source, ref: exposed.ref, input: exposed.input, ...gnInputId(scene, exposed.ref.group, exposed.input), map: { inMin: 0, inMax: 1, outMin: param.min, outMax: param.max } }] }, band ? `소리 ${BAND_LABELS[band]} → 3D` : seqOut ? `Seq out ${seqOut.name} → 3D` : '박을 3D 입력에 잇기')
    }}>
      <label>박 트랙 <select name="track">{music.tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}{(music.outs ?? []).filter((o) => o.app === 'blender').map((o) => <option key={o.id} value={`out:${o.id}`}>Seq out · {o.name}</option>)}{BAND_NAMES.map((n) => <option key={n} value={bandBlendLabel(n)}>소리 · {BAND_LABELS[n]}</option>)}</select></label>
      <label>3D 입력 <select name="input">{node.blend.exposed.map((x) => <option key={x.param} value={x.param}>{x.ref.object} · {x.input}</option>)}</select></label>
      <button disabled={!node.blend.exposed.length || links.inputs.length >= BLEND_LIMITS.links} title="박 트랙·시퀀서 출력·소리 크기/대역(앱이 스피커로 내는 소리를 잼 — 그 대역이 커지면 3D 값이 커져요)">박 → 3D 잇기</button>
    </form>
    <form onSubmit={(e) => {
      e.preventDefault()
      const values = new FormData(e.currentTarget)
      const out = outputs[Number(values.get('measure'))], dest = targets[Number(values.get('target'))]
      if (!out || !dest) return
      put({ ...links, outputs: [...links.outputs, { id: crypto.randomUUID(), object: out.object, measure: out.measure, target: dest.target, map: { inMin: 0, inMax: 1, outMin: dest.p.min, outMax: dest.p.max } }] }, '3D 값을 음악에 잇기')
    }}>
      <label>3D 측정값 <select name="measure">{outputs.map((o, i) => <option key={i} value={i}>{o.label}</option>)}</select></label>
      <label>음악 조절값 <select name="target">{targets.map((t, i) => <option key={i} value={i}>{t.label}</option>)}</select></label>
      <button disabled={!outputs.length || !targets.length || links.outputs.length >= BLEND_LIMITS.links}>3D → 음악 잇기</button>
    </form>
    <ul aria-label="들어가는 쪽: 앱 → 3D" style={{ listStyle: 'none', padding: 0, margin: '6px 0' }}>
      {links.inputs.map((l) => <li key={l.id} data-blend-link={l.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span>{l.source.kind === 'step-envelope' ? `시퀀서 '${trackName(l.source.trackId)}' 박` : l.source.label} → <b>{l.ref.object} · {l.input}</b>(Geometry Nodes 입력)</span>
        <span>{l.source.kind === 'value' ? '실시간 입력 · 다시 만들려면 입력 기록 필요' : l.source.score?.cues.length ? '작품에 저장된 연결 연주 기록' : l.source.gateLoop ? '작품에 저장된 네 박 패턴' : l.source.chance !== undefined && l.source.chance < 1 ? '같은 작품 씨앗과 박에서 같은 확률 결과' : '작품에 저장한 박 규칙'}</span>
        {l.source.kind === 'step-envelope' && l.source.material && l.source.material !== 'envelope' &&
          <Range label="재료 입력 범위" map={l.map} k1="inMin" k2="inMax" onSet={map => put({ ...links, inputs: links.inputs.map(x => x.id === l.id ? { ...x, map } : x) }, '재료 입력 범위 변경')} />}
        <Range label={`${l.input} 범위`} map={l.map} k1="outMin" k2="outMax" onSet={(m) => put({ ...links, inputs: links.inputs.map((x) => (x.id === l.id ? { ...x, map: m } : x)) }, `잇기 범위: ${l.input}`)} />
        {l.source.kind === 'step-envelope' && <LinkPerformancePanel id={l.id} source={l.source} music={music}
          save={score => put({ ...links, inputs: links.inputs.map(x => x.id === l.id && x.source.kind === 'step-envelope' ? { ...x, source: { ...x.source, score } } : x) }, '연결 연주 기록 변경')} />}
        {l.source.kind === 'step-envelope' && <BeatControls source={l.source} onSet={(source, label) =>
          put({ ...links, inputs: links.inputs.map((x) => x.id === l.id ? { ...x, source } : x) }, label)} />}
        {l.source.kind === 'step-envelope' && !l.source.score?.areaMix && (!l.source.material || l.source.material === 'envelope') && <BeatExport music={music} source={l.source} linkId={l.id} idle={!!idle[l.id]} bpb={musicBeatsPerBar(project)} />}
        {l.source.kind === 'step-envelope' && <button disabled={!l.source.gateLoop && (!live || !view.running || !blendLinkRun.captureGateLoop(l.id, Math.floor(musicTransport.heardTick() * (l.source.kind === 'step-envelope' ? l.source.rate ?? 1 : 1) / MUSIC_PPQ)))}
          onClick={() => {
            const beat = Math.floor(musicTransport.heardTick() * (l.source.kind === 'step-envelope' ? l.source.rate ?? 1 : 1) / MUSIC_PPQ)
            if (l.source.kind !== 'step-envelope' || (!l.source.gateLoop && beat < 4)) return
            const source = { ...l.source }
            if (source.gateLoop) delete source.gateLoop
            else {
              const pattern = blendLinkRun.captureGateLoop(l.id, beat)
              if (!pattern) return
              source.gateLoop = pattern
            }
            put({ ...links, inputs: links.inputs.map((x) => x.id === l.id ? { ...x, source } : x) }, '확률 연결의 네 박 반복 변경')
          }}>{l.source.gateLoop ? `반복 해제 (${l.source.gateLoop.map((v) => v ? '●' : '○').join(' ')})` : '박 규칙의 직전 네 박 패턴 반복'}</button>}
        {twice.has(`${l.ref.object}\u0000${l.input}`) && <span role="note" data-blend-twice={l.id} title="그물·하나로 잇기(그래프 선)도 이 입력을 몰아요 — 두 값 중 나중에 온 것이 이겨요(동작은 그대로 · 한쪽을 지우거나 쉬게 하면 하나만 몰아요)">⚠ 그래프 선도 이 입력을 몰아요 — 나중 값이 이김</span>}
        <span role="status" aria-label={`${l.input} 지금 보낸 값`}>{idle[l.id] ? `쉼 · ${idle[l.id]}` : `지금 ${fmt(live ? view.inputs[l.id] : undefined)}`}</span>
        <button aria-label={`잇기 지우기: ${l.input}`} onClick={() => put({ ...links, inputs: links.inputs.filter((x) => x.id !== l.id) }, `잇기 지우기: ${l.input}`)}>지우기</button>
      </li>)}
    </ul>
    <ul aria-label="나오는 쪽: 3D → 음악" style={{ listStyle: 'none', padding: 0, margin: '6px 0' }}>
      {links.outputs.map((o) => { const now = live ? view.outputs[o.id] : undefined; return <li key={o.id} data-blend-link={o.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span><b>{o.object} {MEASURE_LABEL[o.measure]}</b>(내장 Blender가 실제로 계산) → {trackName(o.target.trackId)} · {modName(o.target.trackId, o.target.moduleId)} · <b>{o.target.param}</b></span>
        <span>3D 값 <Range label={`${o.object} ${MEASURE_LABEL[o.measure]} 범위`} map={o.map} k1="inMin" k2="inMax" onSet={(m) => put({ ...links, outputs: links.outputs.map((x) => (x.id === o.id ? { ...x, map: m } : x)) }, `잇기 범위: ${o.object} ${MEASURE_LABEL[o.measure]}`)} /></span>
        <span>→ {o.target.param} <Range label={`${o.target.param} 범위`} map={o.map} k1="outMin" k2="outMax" onSet={(m) => put({ ...links, outputs: links.outputs.map((x) => (x.id === o.id ? { ...x, map: m } : x)) }, `잇기 범위: ${o.target.param}`)} /></span>
        <span role="status" aria-label={`${o.target.param} 지금 값`}>{idle[o.id] ? `쉼 · ${idle[o.id]}` : now ? `지금 ${fmt(now.measured)} → ${fmt(now.value)}` : '지금 —'}</span>
        <button aria-label={`잇기 지우기: ${o.target.param}`} onClick={() => put({ ...links, outputs: links.outputs.filter((x) => x.id !== o.id) }, `잇기 지우기: ${o.target.param}`)}>지우기</button>
      </li> })}
    </ul>
    {st && <p className="muted" role="note">3D에 보낸 요청 {st.sent} · 그사이 합친 값 {st.coalesced} · 받은 평가 {st.replies} · 버린 늦은 답 {st.staleDropped + st.lateTimedOut} · 음악에 넣은 값 {st.musicSent}
      {st.lastRttMs !== null && st.lastRttMs > 33 && <span> · 마지막 평가가 33ms 갱신 간격을 넘었어요. 다음 값은 최신 입력으로 합쳐요.</span>}
      {view.estimatedErrorMs !== null ? ` · 왕복 ${Math.round(st.lastRttMs ?? 0)}ms(실행 시각 오차 추정 ±${Math.round(view.estimatedErrorMs)}ms)` : ''}</p>}
    <BlendMomentsBox project={project} store={store} nodeId={id} />
  </section>
}
