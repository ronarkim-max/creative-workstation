/**
 * CHAIN-01(노션 6절 "프로그램 경계를 넘어 결과 하나의 전체 인과 사슬을 자동 구성한다") — 결과 하나에서 거꾸로 **르네트 ↔ 내장 Blender ↔ 르네트** 경계를 넘는 원인 사슬.
 * 철학(PROJECT_VISION 4): 결과만이 아니라 실제 노드·연결·외부 입력의 기여 관계까지 추적하고, 확정·측정·추정을 구분한다.
 *
 * 결과(고르는 것):
 *  - sound: 소리 모듈 값 하나(예: FM 베이스의 변조 지수) — 그 값으로 그린 한 마디 소리까지 비교
 *  - mesh: 물체의 대표 값 하나(면적·높이·정점 수·위치)
 *  - pixel: 카메라 화면의 한 점(그 점에 보이는 물체와 깊이)
 * 사슬(결과 → 원인): 소리 값 ← 잇기(3D→소리 · 경계 Blender→르네트) ← 물체 대표 값 ← GN 모디파이어 ← 출력까지 가는 노드 ← 그룹 입력 ← 잇기(소리→3D · 경계 르네트→Blender) ← 트랙(또는 바깥 값) ← 그 박에 친 스텝.
 * 구조만으로 짓는다(지어내지 않음) — 입력에서 출력까지 길이 구조에 없으면 그 고리는 **추정**. 꺼 보기(measureChain)로 고리마다 실제로 재면 **측정**.
 * 사슬에 들지 않는 것: 잇기 없는 GN 입력(Blender 안 값 — 기존 원인 추적 표에 있음), 출력에 닿지 않는 노드, 다른 물체·다른 소리로 가는 잇기.
 * 범위(정직): 내장 Blender 장면 하나와 작품 음악. TouchDesigner·Max·Ableton 실앱은 이 사슬에 없다. 되먹임 잇기(areaMix)는 직전 면적이 섞이므로 그 몫은 넣지 않고 메모로 남긴다.
 * 계산만 — 화면은 app/blend-trace-panel.tsx, 실측은 docs/working/evidence/CHAIN-20261118.
 */
import type { EvaluatedMesh, GnGroup, GnRef, Measure, TraceGrade, BlendScene } from './blend-sidecar.ts'
import { beatStrength, gateAtBeat, mapRange, performanceValue, type BlendInputLink, type BlendLinks, type BlendOutputLink } from './blend-link.ts'
import { upstreamOfOutput, TRACE_FLOOR, type TraceRecord } from './blend-trace.ts'
import { DIV_TICKS, MUSIC_PPQ, type MusicSection } from '../model/music.ts'

export type ChainTarget =
  | { kind: 'sound'; trackId: string; moduleId: string; param: string }
  | { kind: 'mesh'; object: string; measure: Measure['name'] }
  /** x·y는 카메라 화면 안 비율(왼쪽 위 0,0). object는 고른 순간 그 점에 보인 물체(부르는 쪽이 정함) */
  | { kind: 'pixel'; camera: string; x: number; y: number; object: string }

export type HopKind = 'sound' | 'link-out' | 'measure' | 'picture' | 'mesh' | 'modifier' | 'node' | 'input' | 'link-in' | 'track' | 'value' | 'step'
export type Side = 'renat' | 'blender'
export type Ablate =
  | { how: 'step-off'; trackId: string; index: number }
  | { how: 'track-mute'; trackId: string }
  | { how: 'link-in-off'; linkId: string }
  | { how: 'sidecar'; ref: GnRef; id: string }
  | { how: 'link-out-off'; linkId: string }
export interface HopEffect { changed: boolean; summary: string; from?: number | string; to?: number | string; pcmRmsDiff?: number }
export interface Hop {
  id: string
  kind: HopKind
  label: string
  side: Side
  /** 이 고리에서 경계를 넘는가(잇기 줄) */
  crosses?: 'blender→renat' | 'renat→blender'
  /** 결과 쪽으로 다음 고리(맨 끝 결과는 null) */
  toward: string | null
  grade: TraceGrade
  why: string
  ablate?: Ablate
  effect?: HopEffect
  skipped?: string
}
export interface CrossChain { target: ChainTarget; beat: number; hops: Hop[]; notes: string[]; counts: Record<TraceGrade, number>; boundaries: number }

export const SIDE_LABEL: Record<Side, string> = { renat: '르네트', blender: 'Blender' }
export const inputKey = (object: string, input: string) => `${object}\u0000${input}`
const linkRefKey = (r: GnRef) => `${r.object}.${r.modifier}`

export function targetLabel(t: ChainTarget, trackName: (id: string) => string = (x) => x): string {
  if (t.kind === 'sound') return `트랙 ${trackName(t.trackId)}의 ${t.param}`
  if (t.kind === 'mesh') return `${t.object}의 ${t.measure}`
  return `${t.camera} 화면 점(${t.x.toFixed(2)}, ${t.y.toFixed(2)}) — ${t.object}`
}

/** 그 박(박 시작 틱)에 그 트랙에서 마지막으로 친 스텝 번호(꺼짐·뮤트면 null) — stepEnvelope와 같은 뜻 */
export function firedStep(music: MusicSection, trackId: string, tick: number): number | null {
  const t = music.tracks.find((x) => x.id === trackId)
  if (!t || t.mute || t.length <= 0) return null
  const st = DIV_TICKS[t.div], loop = st * t.length, at = ((tick % loop) + loop) % loop
  for (let back = 0; back < t.length; back++) {
    const i = (Math.floor(at / st) - back + t.length) % t.length
    const s = t.steps[i]
    if (s && s.state !== 'off') return i
  }
  return null
}

/** 그 박에 잇기가 GN 입력에 넣는 값(BlendLink.feedMusic와 같은 계산 · 되먹임 몫 제외). 바깥 값 잇기는 values에서 */
export function inputValueAt(music: MusicSection, link: BlendInputLink, tick: number, values: ReadonlyMap<string, number> = new Map()): number | null {
  const src = link.source
  if (src.kind === 'value') { const v = values.get(src.label); return v === undefined ? null : mapRange(v, link.map) }
  const layerTick = Math.max(0, tick) * (src.rate ?? 1), beat = Math.floor(layerTick / MUSIC_PPQ)
  const env = src.score ? performanceValue(music, link.id, src, Math.max(0, tick)) : beatStrength(music, src, layerTick, gateAtBeat(music.seed, link.id, src, beat))
  return mapRange(env, link.map)
}

/** 입력 소켓에서 출력까지 가는 노드(구조상 길) — 입력 쪽부터 차례대로 */
export function pathFromInput(g: GnGroup, input: string): string[] {
  const up = upstreamOfOutput(g)
  const gi = new Set(g.nodes.filter((n) => n.type === 'NodeGroupInput').map((n) => n.name))
  const seen: string[] = [], queue = g.links.filter((l) => gi.has(l.from.node) && l.from.socket === input).map((l) => l.to.node)
  while (queue.length) {
    const n = queue.shift()!
    if (seen.includes(n)) continue
    seen.push(n)
    for (const l of g.links) if (l.from.node === n) queue.push(l.to.node)
  }
  const passive = new Set(['NodeGroupInput', 'NodeGroupOutput', 'NodeFrame', 'NodeReroute'])
  const reachesOut = seen.some((n) => g.nodes.find((x) => x.name === n)?.type === 'NodeGroupOutput')
  return reachesOut ? seen.filter((n) => up.has(n) && !passive.has(g.nodes.find((x) => x.name === n)?.type ?? '')) : []
}
/** 입력이 출력에 닿는가(노드 없이 바로 닿는 경우 포함) */
function inputReaches(g: GnGroup, input: string): boolean {
  const gi = new Set(g.nodes.filter((n) => n.type === 'NodeGroupInput').map((n) => n.name)), up = upstreamOfOutput(g)
  return g.links.some((l) => gi.has(l.from.node) && l.from.socket === input && (up.has(l.to.node) || g.nodes.find((n) => n.name === l.to.node)?.type === 'NodeGroupOutput'))
}

export interface ChainInput {
  target: ChainTarget
  music: MusicSection
  scene: BlendScene
  links: BlendLinks | null | undefined
  /** 박 번호(0부터) — 그 박 시작 시점의 사슬 */
  beat: number
  trackName?: (id: string) => string
}

/** 결과 하나 → 경계를 넘는 원인 사슬(구조만으로). 같은 고리는 한 번만 */
export function crossChain(i: ChainInput): CrossChain {
  const hops: Hop[] = [], notes: string[] = [], tn = i.trackName ?? ((x: string) => x)
  const tick = Math.max(0, Math.floor(i.beat)) * MUSIC_PPQ
  // 같은 고리는 한 번만 — 추정 길로 먼저 들어왔어도 구조 길이 있으면 구조로 올림
  const push = (h: Hop) => { const o = hops.find((x) => x.id === h.id); if (!o) hops.push(h); else if (o.grade === 'estimated' && h.grade === 'structure') { o.grade = 'structure'; o.why = h.why } }
  const inputs = i.links?.inputs ?? [], outputs = i.links?.outputs ?? []

  const sourceHops = (l: BlendInputLink, inId: string, grade: TraceGrade) => {
    const linkHop = `link-in:${l.id}`
    const src = l.source
    const from = src.kind === 'value' ? `바깥 값 ${src.label}` : `트랙 ${tn(src.trackId)}의 박${src.material && src.material !== 'envelope' ? `(${src.material})` : ''}`
    push({ id: linkHop, kind: 'link-in', label: `잇기 ${from} → 입력 ${l.input}`, side: 'renat', crosses: 'renat→blender', toward: inId, grade,
      why: `작품의 잇기 줄: ${l.map.inMin}~${l.map.inMax} → ${l.map.outMin}~${l.map.outMax}${src.kind === 'step-envelope' && src.score?.areaMix ? ' · 되먹임 섞임(직전 면적 — 이 사슬 계산에서 뺌)' : ''}`, ablate: { how: 'link-in-off', linkId: l.id } })
    if (src.kind === 'step-envelope' && src.score?.areaMix) notes.push(`잇기 ${l.id}는 직전 3D 면적을 ${src.score.areaMix} 섞어요 — 이 몫은 사슬에 넣지 않았어요(추정 범위 밖)`)
    if (src.kind === 'value') {
      push({ id: `value:${src.label}`, kind: 'value', label: `바깥 값 ${src.label}`, side: 'renat', toward: linkHop, grade: 'structure', why: '앱이 넘겨 주는 0..1 값(오디오 레벨·LFO 등) — 스텝이 없어요' })
      return
    }
    const t = i.music.tracks.find((x) => x.id === src.trackId)
    const trackHop = `track:${src.trackId}`
    if (!t) { push({ id: trackHop, kind: 'track', label: `트랙 ${src.trackId}`, side: 'renat', toward: linkHop, grade: 'estimated', why: '잇기가 가리키는 트랙이 작품에 없어요 — 원인으로 확인 못 함' }); return }
    const via = grade === 'estimated' ? ' — 이 트랙에서 결과까지 길이 구조에 없어요(추정)' : ''
    push({ id: trackHop, kind: 'track', label: `트랙 ${tn(t.id)}`, side: 'renat', toward: linkHop, grade, why: (t.mute ? '뮤트돼 있어요 — 지금 이 잇기로 가는 신호는 0' : `시퀀서 트랙(${t.length}칸 · ${t.div})`) + via,
      ...(t.mute ? {} : { ablate: { how: 'track-mute' as const, trackId: t.id } }), ...(t.mute ? { skipped: '이미 뮤트' } : {}) })
    const s = src.score ? null : firedStep(i.music, t.id, tick * (src.rate ?? 1))
    if (src.score) notes.push(`잇기 ${l.id}는 연주 기록(악보)으로 움직여요 — 스텝 한 칸 대신 트랙 단위로만 꺼 봐요`)
    if (s !== null) push({ id: `step:${t.id}:${s}`, kind: 'step', label: `${tn(t.id)} ${s + 1}번째 칸(${t.steps[s]!.state === 'accent' ? '강세' : '켬'})`, side: 'renat', toward: trackHop, grade,
      why: `박 ${i.beat}에 이 트랙에서 마지막으로 친 칸${via}`, ablate: { how: 'step-off', trackId: t.id, index: s } })
  }

  /** 물체 하나(메시) → 모디파이어 → 노드 → 입력 → 잇기 → 트랙 → 스텝 */
  const meshHops = (object: string, toward: string) => {
    const obj = i.scene.objects.find((o) => o.name === object)
    if (!obj) { notes.push(`장면에 ${object}가 없어요`); return }
    const mods = obj.modifiers.filter((m) => m.group)
    if (!mods.length) notes.push(`${object}에는 Geometry Nodes가 없어요 — Blender 안의 원인은 기존 원인 추적 표(구조 줄)에서 봐요`)
    for (const m of mods) {
      const g = i.scene.groups.find((x) => x.name === m.group)
      const ref: GnRef = { object, modifier: m.name, group: m.group! }
      const modHop = `modifier:${object}.${m.name}`
      push({ id: modHop, kind: 'modifier', label: `${object}의 모디파이어 ${m.name}(${m.group})`, side: 'blender', toward, grade: 'structure', why: 'Geometry Nodes 모디파이어 — 이 물체의 메시를 만들어요' })
      if (!g) { notes.push(`그룹 ${m.group}를 읽지 못했어요`); continue }
      const linked = inputs.filter((l) => linkRefKey(l.ref) === linkRefKey(ref))
      const loose = g.interface.filter((f) => f.dir === 'in' && f.type !== 'NodeSocketGeometry' && !linked.some((l) => l.input === f.name)).length
      if (loose) notes.push(`${object}: 잇기 없는 입력 ${loose}개는 Blender 안 값이라 사슬 밖이에요(원인 추적 표에 있어요)`)
      for (const l of linked) {
        const path = pathFromInput(g, l.input), reach = path.length > 0 || inputReaches(g, l.input)
        const inId = `input:${object}.${m.name}:${l.input}`
        // 노드: 입력 쪽부터 — 결과 쪽으로 다음 고리를 가리킴
        for (const [k, n] of path.entries()) {
          const node = g.nodes.find((x) => x.name === n)!
          push({ id: `node:${object}.${m.name}:${n}`, kind: 'node', label: `노드 ${node.label || n}`, side: 'blender', toward: k + 1 < path.length ? `node:${object}.${m.name}:${path[k + 1]}` : modHop,
            grade: 'structure', why: `입력 ${l.input}에서 출력까지 가는 길(${node.type.replace(/^(GeometryNode|ShaderNode|FunctionNode)/, '')}${node.operation ? ` ${node.operation}` : ''})`, ablate: { how: 'sidecar', ref, id: `node:${n}` } })
        }
        const firstNode = path.length ? `node:${object}.${m.name}:${path[0]}` : modHop
        push({ id: inId, kind: 'input', label: `입력 ${l.input}(${g.name})`, side: 'blender', toward: firstNode, grade: reach ? 'structure' : 'estimated',
          why: reach ? 'GN 그룹 입력 — 출력까지 길이 있어요' : '잇기는 있지만 이 입력에서 출력까지 가는 길이 구조에 없어요 — 원인으로 확인 못 함', ablate: { how: 'sidecar', ref, id: `input:${l.input}` } })
        sourceHops(l, inId, reach ? 'structure' : 'estimated')
      }
    }
  }

  const t = i.target
  if (t.kind === 'sound') {
    const root = `sound:${t.trackId}.${t.moduleId}.${t.param}`
    push({ id: root, kind: 'sound', label: targetLabel(t, tn), side: 'renat', toward: null, grade: 'structure', why: '고른 결과 — 이 값으로 그 트랙의 소리가 나요' })
    const outs = outputs.filter((o) => o.target.trackId === t.trackId && o.target.moduleId === t.moduleId && o.target.param === t.param)
    if (!outs.length) notes.push('이 소리 값은 3D에서 오지 않아요 — 경계를 넘는 원인이 없어요')
    if (inputs.some((l) => l.source.kind === 'step-envelope' && l.source.trackId === t.trackId)) notes.push(`트랙 ${tn(t.trackId)}은 결과 소리이면서 3D를 움직이는 박이기도 해요 — 칸을 끄면 소리가 바로 바뀌는 길도 있지만, 이 사슬은 3D를 거치는 길만 재요`)
    for (const o of outs) {
      const outHop = `link-out:${o.id}`, mHop = `measure:${o.object}.${o.measure}`
      push({ id: outHop, kind: 'link-out', label: `잇기 ${o.object}의 ${o.measure} → ${t.param}`, side: 'renat', crosses: 'blender→renat', toward: root, grade: 'structure',
        why: `작품의 잇기 줄: ${o.map.inMin}~${o.map.inMax} → ${o.map.outMin}~${o.map.outMax}`, ablate: { how: 'link-out-off', linkId: o.id } })
      push({ id: mHop, kind: 'measure', label: `${o.object}의 ${o.measure}`, side: 'blender', toward: outHop, grade: 'structure', why: 'Blender가 평가한 메시에서 잰 대표 값' })
      meshHops(o.object, mHop)
    }
  } else if (t.kind === 'mesh') {
    const root = `measure:${t.object}.${t.measure}`
    push({ id: root, kind: 'measure', label: targetLabel(t), side: 'blender', toward: null, grade: 'structure', why: '고른 결과 — Blender가 평가한 메시에서 잰 대표 값' })
    meshHops(t.object, root)
  } else {
    const root = `picture:${t.camera}@${t.x.toFixed(3)},${t.y.toFixed(3)}`, meshHop = `mesh:${t.object}`
    push({ id: root, kind: 'picture', label: targetLabel(t), side: 'renat', crosses: 'blender→renat', toward: null, grade: 'structure', why: '고른 결과 — 앱 뷰포트가 Blender 평가 메시를 카메라로 그린 점' })
    push({ id: meshHop, kind: 'mesh', label: `${t.object}의 평가 메시`, side: 'blender', toward: root, grade: 'structure', why: '그 점에 보인 물체(고른 순간)' })
    meshHops(t.object, meshHop)
  }
  const counts: Record<TraceGrade, number> = { structure: 0, measured: 0, estimated: 0 }
  for (const h of hops) counts[h.grade]++
  return { target: i.target, beat: i.beat, hops, notes: [...new Set(notes)], counts, boundaries: hops.filter((h) => h.crosses).length }
}

/** 고를 수 있는 결과: 소리(3D에서 오는 잇기 대상) · 물체 대표 값(GN 물체) */
export function chainTargets(scene: BlendScene, links: BlendLinks | null | undefined): ChainTarget[] {
  const out: ChainTarget[] = [], seen = new Set<string>()
  for (const o of links?.outputs ?? []) {
    const k = `s:${o.target.trackId}.${o.target.moduleId}.${o.target.param}`
    if (o.target.trackId === 'ret' || seen.has(k)) continue
    seen.add(k); out.push({ kind: 'sound', trackId: o.target.trackId, moduleId: o.target.moduleId, param: o.target.param })
  }
  for (const ob of scene.objects) if (ob.modifiers.some((m) => m.group)) {
    const ms = [...new Set((links?.outputs ?? []).filter((o) => o.object === ob.name).map((o) => o.measure))]
    for (const m of ms.length ? ms : (['area'] as const)) out.push({ kind: 'mesh', object: ob.name, measure: m })
  }
  return out
}

// ------------------------------------------------------------------ 꺼 보기(고리마다 실제로 잼)
export interface ProbeReply { measures: Measure[]; meshes?: EvaluatedMesh[]; skipped?: string }
export interface ChainProbe {
  /** 입력 값(키 inputKey)을 모두 넣고 평가. 메시가 필요하면 withMeshes */
  evaluate(values: ReadonlyMap<string, number>, withMeshes: boolean): Promise<ProbeReply | null>
  /** 입력 값을 넣은 상태에서 사이드카 꺼 보기 하나(한 요청 안에서 끄고 재고 되돌림) */
  ablate(values: ReadonlyMap<string, number>, ref: GnRef, id: string, withMeshes: boolean): Promise<ProbeReply | null>
  /** 잇기를 끊었을 때 입력이 돌아가는 값(작품 자신의 값) */
  restingValue(object: string, input: string): number
  /** 소리 결과: 그 값으로 한 마디를 그림(같은 엔진) — 없으면 값만 비교 */
  renderSound?(music: MusicSection, bar: number): Float32Array
  /** 그림 결과: 그 점에 보이는 물체와 깊이 */
  pixelAt?(meshes: readonly EvaluatedMesh[], camera: string, x: number, y: number): { object: string | null; depth: number | null }
  /** 바깥 값 잇기의 지금 값(0..1) */
  values?: ReadonlyMap<string, number>
}
type ResultValue = { num?: number; pcm?: Float32Array; pixel?: { object: string | null; depth: number | null } }

const withStep = (music: MusicSection, trackId: string, index: number): MusicSection => ({ ...music, tracks: music.tracks.map((t) => t.id !== trackId ? t : { ...t, steps: t.steps.map((s, k) => (k === index ? { ...s, state: 'off' as const } : s)) }) })
const muted = (music: MusicSection, trackId: string): MusicSection => ({ ...music, tracks: music.tracks.map((t) => (t.id === trackId ? { ...t, mute: true } : t)) })
const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) >= 1 ? v.toFixed(3) : v.toPrecision(3))
/** 앞·뒤가 보이는 자리에서 같아 보이면 자리를 늘림(작은 차이를 '같음'처럼 보이지 않게) */
function fmtPair(a: number, b: number): [string, string] {
  if (a === b) return [fmt(a), fmt(b)]
  for (let d = 3; d <= 12; d++) { const x = a.toFixed(d), y = b.toFixed(d); if (x !== y) return Math.abs(a) >= 100 && d <= 1 ? [fmt(a), fmt(b)] : [x, y] }
  return [a.toExponential(6), b.toExponential(6)]
}
function setParam(music: MusicSection, o: BlendOutputLink['target'], value: number): MusicSection {
  return { ...music, tracks: music.tracks.map((t) => t.id !== o.trackId ? t : { ...t, chain: t.chain.map((m) => (m.id === o.moduleId ? { ...m, params: { ...m.params, [o.param]: value } } : m)) }) }
}
const docParam = (music: MusicSection, o: BlendOutputLink['target']) => {
  const v = music.tracks.find((t) => t.id === o.trackId)?.chain.find((m) => m.id === o.moduleId)?.params[o.param]
  return typeof v === 'number' ? v : null
}
function rmsDiff(a: Float32Array, b: Float32Array) { const n = Math.min(a.length, b.length); let s = 0; for (let k = 0; k < n; k++) s += (a[k]! - b[k]!) ** 2; return n ? Math.sqrt(s / n) : 0 }

export interface MeasureOpts { music: MusicSection; links: BlendLinks; probe: ChainProbe; onProgress?: (done: number, total: number) => void }
export interface ChainMeasure { base: { value: number | string | null; summary: string }; ablated: number; skipped: number; changed: number; unchanged: number }

/**
 * 고리마다 원인 하나를 잠시 끄고 **고른 결과**가 바뀌는지 잰다 — 스텝 끄기·트랙 뮤트·잇기 끊기(르네트 쪽) · 노드·입력 끄기(사이드카) · 3D→소리 잇기 끊기.
 * 작품은 바꾸지 않는다(음악 사본 · 사이드카는 한 요청 안에서 되돌림 · 끝나면 부르는 쪽이 입력을 작품 값으로 돌려놓음).
 * 측정이 붙은 고리는 등급이 '측정'(바뀜/변화 없음 둘 다). 건너뛴 고리는 이유와 함께 구조 등급 그대로.
 */
export async function measureChain(chain: CrossChain, o: MeasureOpts): Promise<ChainMeasure> {
  const { probe } = o, t = chain.target, tick = Math.max(0, Math.floor(chain.beat)) * MUSIC_PPQ, bar = Math.floor(tick / (MUSIC_PPQ * 4))
  const valuesFor = (music: MusicSection, cut?: string) => {
    const m = new Map<string, number>()
    for (const l of o.links.inputs) {
      const v = l.id === cut ? probe.restingValue(l.ref.object, l.input) : inputValueAt(music, l, tick, probe.values)
      if (v !== null) m.set(inputKey(l.ref.object, l.input), v)
    }
    return m
  }
  const withMeshes = t.kind === 'pixel'
  const outsFor = t.kind === 'sound' ? o.links.outputs.filter((x) => x.target.trackId === t.trackId && x.target.moduleId === t.moduleId && x.target.param === t.param) : []
  // 결과 값 하나(그 박에서): 소리 = 잇기를 지난 값(마지막 잇기가 이김 — BlendLink와 같음) + 그 값으로 그린 한 마디
  const result = (r: ProbeReply, music: MusicSection, cutOut?: string): ResultValue => {
    if (t.kind === 'mesh') return { num: r.measures.find((m) => m.object === t.object && m.name === t.measure)?.value ?? 0 }
    if (t.kind === 'pixel') return { pixel: probe.pixelAt && r.meshes ? probe.pixelAt(r.meshes, t.camera, t.x, t.y) : { object: null, depth: null } }
    let v = docParam(music, t)
    for (const x of outsFor) {
      if (x.id === cutOut) continue
      const m = r.measures.find((mm) => mm.object === x.object && mm.name === x.measure)
      v = mapRange(m?.value ?? 0, x.map)
    }
    const num = v ?? 0
    // 그 트랙 소리만, **원래 음악**에 잇기를 지난 값만 바꿔 그림 — 꺼 본 트랙·칸이 믹스나 그 트랙에서 직접 바꾸는 소리는 세지 않음
    // (CHAIN 첫 측정에서 찾은 잘못: 햇을 끄면 믹스에서 햇 소리가 빠져 '바뀜'으로 셈). 이 사슬은 3D를 거치는 길만 잰다.
    const alone = { ...o.music, tracks: o.music.tracks.map((x) => ({ ...x, mute: x.id !== t.trackId, solo: false })) }
    return { num, ...(probe.renderSound ? { pcm: probe.renderSound(setParam(alone, t, num), bar) } : {}) }
  }
  const compare = (a: ResultValue, b: ResultValue): HopEffect => {
    if (t.kind === 'pixel') {
      const pa = a.pixel!, pb = b.pixel!
      const objChanged = pa.object !== pb.object, dd = pa.depth !== null && pb.depth !== null ? pb.depth - pa.depth : null
      const changed = objChanged || (dd !== null && Math.abs(dd) > 1e-3)
      return { changed, from: pa.object ?? '없음', to: pb.object ?? '없음', summary: objChanged ? `보이는 물체 ${pa.object ?? '없음'} → ${pb.object ?? '없음'}` : dd !== null && changed ? `깊이 ${fmtPair(pa.depth!, pb.depth!).join(' → ')}` : '그 점은 그대로' }
    }
    const x = a.num!, y = b.num!, rel = Math.abs(x) < 1e-12 ? Math.abs(y) : Math.abs(y - x) / Math.abs(x)
    const pcm = a.pcm && b.pcm ? rmsDiff(a.pcm, b.pcm) : undefined
    const changed = rel >= TRACE_FLOOR.value || (pcm !== undefined && pcm > 1e-7)
    return { changed, from: x, to: y, ...(pcm !== undefined ? { pcmRmsDiff: pcm } : {}), summary: changed ? `${fmtPair(x, y).join(' → ')}${pcm !== undefined ? ` · 한 마디 소리 차이 RMS ${pcm.toPrecision(3)}` : ''}` : '변화 없음(지금 값에서)' }
  }
  const baseVals = valuesFor(o.music)
  const baseReply = await probe.evaluate(baseVals, withMeshes)
  if (!baseReply) throw Error('평가하지 못했어요')
  const base = result(baseReply, o.music)
  const targets = chain.hops.filter((h) => h.ablate && !h.skipped)
  let done = 0, ablated = 0, skipped = 0, changed = 0, unchanged = 0
  for (const h of chain.hops) {
    if (!h.ablate) continue
    if (h.skipped) { skipped++; continue }
    const a = h.ablate
    let r: ProbeReply | null = null, music = o.music, cutOut: string | undefined
    if (a.how === 'step-off' || a.how === 'track-mute') { music = a.how === 'step-off' ? withStep(o.music, a.trackId, a.index) : muted(o.music, a.trackId); r = await probe.evaluate(valuesFor(music), withMeshes) }
    else if (a.how === 'link-in-off') r = await probe.evaluate(valuesFor(o.music, a.linkId), withMeshes)
    else if (a.how === 'sidecar') r = await probe.ablate(baseVals, a.ref, a.id, withMeshes)
    else { r = baseReply; cutOut = a.linkId }
    o.onProgress?.(++done, targets.length)
    if (!r || r.skipped) { h.skipped = r?.skipped ?? '재지 못함'; skipped++; continue }
    const e = compare(base, result(r, music, cutOut))
    h.effect = e; h.grade = 'measured'; h.why = `${h.why} · 꺼 보니 ${e.summary}`
    ablated++; if (e.changed) changed++; else unchanged++
  }
  chain.counts = { structure: 0, measured: 0, estimated: 0 }
  for (const h of chain.hops) chain.counts[h.grade]++
  const bv = t.kind === 'pixel' ? base.pixel!.object : base.num!
  return { base: { value: bv ?? null, summary: t.kind === 'pixel' ? `보이는 물체 ${base.pixel!.object ?? '없음'} · 깊이 ${base.pixel!.depth === null ? '없음' : fmt(base.pixel!.depth)}` : `값 ${fmt(base.num!)}` }, ablated, skipped, changed, unchanged }
}

/** 작품에 남기는 모양(blend.traces — 원인 추적 기록과 같은 저장 칸) */
export function chainRecord(id: string, c: CrossChain, trackName?: (id: string) => string, note?: string): TraceRecord {
  const label = (hid: string | null) => (hid ? c.hops.find((h) => h.id === hid)?.label ?? hid : '고른 결과')
  return {
    id, object: targetLabel(c.target, trackName).slice(0, 200),
    rows: c.hops.slice(0, 96).map((h) => ({ id: h.id.slice(0, 400), from: h.label.slice(0, 400), to: label(h.toward).slice(0, 400), medium: (h.crosses ? `경계 ${h.crosses === 'renat→blender' ? '르→B' : 'B→르'}` : SIDE_LABEL[h.side]), grade: h.grade, why: h.why.slice(0, 300) })),
    counts: { ...c.counts },
    note: (note ?? `경계를 넘는 사슬 · 박 ${c.beat} · 경계 ${c.boundaries}번`).slice(0, 300),
  }
}
