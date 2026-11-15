/**
 * 음악 트랙의 구조 — 파생 보기(MUSIC-STRUCT-01 · 사용자 결정 11-16 07:41, 요청 표 36 길 ①).
 * 작품 그래프 노드가 아니다: 음악 데이터(MusicSection)에서 그때그때 읽어 만든 **읽기 전용** 노드·연결. 아무것도 저장하지 않고, 작품 형식·소리 길을 바꾸지 않는다.
 * 고치는 곳은 음악 편집(같은 편집 함수 · 같은 실행 취소) — 노드의 `jump`가 그 모듈을 가리킨다.
 *
 * 무엇을 잇나(엔진이 실제로 그렇게 처리하는 순서 — music-graph·music-dsp와 같은 뜻):
 *  - 체인 트랙: 고른 스텝 → (노트 모듈 차례대로) → 음원 → (효과 차례대로) → 믹서 → 마스터, 믹서 센드 > 0이면 → 센드 리턴(리턴 효과 차례대로) → 마스터
 *    · 조절원(LFO·엔벨로프·S&H·팔로워) → 보낼 값(점선) · 팔로워 ← 읽을 트랙 · 고른 스텝의 락 → 그 모듈 값
 *  - 랙 트랙: 소리는 체인 대신 랙이 낸다(체인은 남아 있지만 쉼) — 랙 모듈 + 케이블 그대로 · qmap·liasse가 가리키는 대상(점선) · 고른 스텝 → 스텝 입력(keys)
 */
import type { MusicModule, MusicSection, MusicTrack } from './music.ts'
import { moduleDef } from './music-modules.ts'
import { rackDef } from './music-rack-defs.ts'

export type StructNodeKind = 'step' | 'module' | 'rack' | 'mixer' | 'return' | 'master' | 'track'
/** 음악 편집에서 그 자리로 가기(모듈 = 체인 모듈 · rack = 랙 모듈 · mixer = 트랙 믹서) */
export type StructJump = { to: 'module' | 'rack'; trackId: string; moduleId: string } | { to: 'mixer'; trackId: string } | { to: 'return'; moduleId: string }
export interface StructNode {
  id: string
  kind: StructNodeKind
  label: string
  /** 작은 글: 역할·종류·주요 값 */
  sub: string
  col: number
  row: number
  bypass?: boolean
  jump?: StructJump
}
export type StructEdgeKind = 'note' | 'audio' | 'mod' | 'lock' | 'send' | 'source' | 'cable' | 'map'
export interface StructEdge { id: string; from: string; to: string; kind: StructEdgeKind; label: string }
export interface MusicStructure { trackId: string; trackName: string; rack: boolean; steps: number[]; nodes: StructNode[]; edges: StructEdge[]; notes: string[] }

const ROLE = { note: '노트', inst: '음원', fx: '효과', mod: '조절' } as const
const fmt = (v: number) => (Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 1000) / 1000))
const stepsText = (steps: readonly number[]) => (!steps.length ? '스텝' : steps.length === 1 ? `스텝 ${steps[0]! + 1}` : steps[steps.length - 1]! - steps[0]! === steps.length - 1 ? `스텝 ${steps[0]! + 1}–${steps[steps.length - 1]! + 1}(${steps.length}칸)` : steps.length <= 4 ? `스텝 ${steps.map((i) => i + 1).join(', ')}` : `스텝 ${steps.length}칸`)

function moduleLabel(m: MusicModule) { return moduleDef(m.type)?.label ?? m.type }
function paramLabel(m: MusicModule | undefined, p: string) { return (m && moduleDef(m.type)?.params.find((x) => x.id === p)?.label) ?? p }

/**
 * 트랙 하나의 파생 구조. 없는 트랙이면 null. steps = 고른 스텝 번호(0부터).
 * 같은 음악·같은 고름 → 같은 결과(순수 함수).
 */
export function deriveTrackStructure(music: MusicSection, trackId: string, steps: readonly number[] = []): MusicStructure | null {
  const t = music.tracks.find((x) => x.id === trackId)
  if (!t) return null
  const picked = [...new Set(steps)].filter((i) => i >= 0 && i < t.length).sort((a, b) => a - b)
  return t.rack ? rackStructure(music, t, picked) : chainStructure(music, t, picked)
}

function chainStructure(music: MusicSection, t: MusicTrack, steps: number[]): MusicStructure {
  const nodes: StructNode[] = [], edges: StructEdge[] = [], notes: string[] = []
  const nid = (m: MusicModule) => `m:${m.id}`
  const edge = (from: string, to: string, kind: StructEdgeKind, label: string) => edges.push({ id: `${kind}:${from}>${to}:${edges.length}`, from, to, kind, label })
  nodes.push({ id: 'step', kind: 'step', label: stepsText(steps), sub: stepSub(t, steps), col: 0, row: 0 })
  // 엔진 순서: 노트 모듈(체인 순서) → 첫 음원 → 효과(체인 순서). 조절원은 따로(아래 줄)
  const role = (m: MusicModule) => moduleDef(m.type)?.role
  const noteMods = t.chain.filter((m) => role(m) === 'note'), inst = t.chain.find((m) => role(m) === 'inst'), fx = t.chain.filter((m) => role(m) === 'fx'), mods = t.chain.filter((m) => role(m) === 'mod')
  const extraInst = t.chain.filter((m) => role(m) === 'inst' && m !== inst)
  let col = 1, prev = 'step', prevKind: StructEdgeKind = 'note'
  const place = (m: MusicModule, row = 0) => {
    const d = moduleDef(m.type)
    const main = d?.params.slice(0, 2).map((p) => `${p.label} ${fmt(m.params[p.id] ?? p.def)}`).join(' · ') ?? ''
    nodes.push({ id: nid(m), kind: 'module', label: moduleLabel(m), sub: `${d ? ROLE[d.role] : '모름'}${main ? ` · ${main}` : ''}`, col: row ? col - 1 : col, row, bypass: m.bypass || undefined, jump: { to: 'module', trackId: t.id, moduleId: m.id } })
  }
  for (const m of noteMods) { place(m); edge(prev, nid(m), 'note', '음표'); prev = nid(m); col++ }
  if (inst) { place(inst); edge(prev, nid(inst), 'note', '음표'); prev = nid(inst); prevKind = 'audio'; col++ }
  else notes.push('음원이 없어 소리가 나지 않아요')
  for (const m of fx) { place(m); edge(prev, nid(m), inst ? 'audio' : 'note', inst ? '소리' : '음표'); prev = nid(m); col++ }
  nodes.push({ id: 'mixer', kind: 'mixer', label: `${t.name} 믹서`, sub: `음량 ${fmt(t.mix.gain)} dB · 팬 ${fmt(t.mix.pan)} · 센드 ${fmt(t.mix.send)}${t.mute ? ' · 뮤트' : ''}${t.solo ? ' · 솔로' : ''}`, col, row: 0, jump: { to: 'mixer', trackId: t.id } })
  edge(prev, 'mixer', prevKind === 'audio' ? 'audio' : 'note', '소리')
  const mixCol = col; col++
  nodes.push({ id: 'master', kind: 'master', label: '마스터', sub: masterSub(music), col: col + Math.max(0, music.ret.chain.length - 1), row: 0 })
  edge('mixer', 'master', 'audio', '소리')
  // 센드 리턴(공유) — 센드가 0이면 그리지 않음(엔진도 보내지 않음)
  if (t.mix.send > 0 && music.ret.chain.length) {
    let rp = 'mixer', rc = mixCol + 1
    music.ret.chain.forEach((m, k) => {
      const id = `r:${m.id}`
      nodes.push({ id, kind: 'return', label: `리턴 · ${moduleLabel(m)}`, sub: `센드 리턴(트랙 공유) · 레벨 ${fmt(music.ret.level)}`, col: rc++, row: 1, bypass: m.bypass || undefined, jump: { to: 'return', moduleId: m.id } })
      edge(rp, id, k === 0 ? 'send' : 'audio', k === 0 ? `센드 ${fmt(t.mix.send)}` : '소리'); rp = id
    })
    edge(rp, 'master', 'audio', '리턴')
  }
  // 조절원: 아래 줄(리턴·쉬는 음원 줄이 있으면 그 아래), 보낼 값마다 점선
  const modRow = nodes.some((n) => n.row === 1) || extraInst.length ? 2 : 1
  mods.forEach((m, k) => {
    const id = nid(m)
    const d = moduleDef(m.type)
    nodes.push({ id, kind: 'module', label: moduleLabel(m), sub: `조절${d?.params[0] ? ` · ${d.params[0].label} ${fmt(m.params[d.params[0].id] ?? d.params[0].def)}` : ''}`, col: 1 + k, row: modRow, bypass: m.bypass || undefined, jump: { to: 'module', trackId: t.id, moduleId: m.id } })
    for (const x of m.targets ?? []) {
      const target = t.chain.find((y) => y.id === x.module)
      if (target) edge(id, nid(target), 'mod', `${paramLabel(target, x.param)} ${x.amount >= 0 ? '+' : ''}${fmt(x.amount)}`)
      else notes.push(`${moduleLabel(m)}의 보낼 곳이 없어요(지워진 모듈)`)
    }
    if (m.type === 'follower' && m.source) {
      const src = music.tracks.find((y) => y.id === m.source)
      if (src) { const sid = `t:${src.id}`; if (!nodes.some((n) => n.id === sid)) nodes.push({ id: sid, kind: 'track', label: `트랙 ${src.name}`, sub: '팔로워가 읽는 소리', col: 0, row: modRow }); edge(sid, id, 'source', '읽음') }
    }
  })
  for (const m of extraInst) { nodes.push({ id: nid(m), kind: 'module', label: moduleLabel(m), sub: '음원 · 쉼(엔진은 첫 음원만 씀)', col: 1, row: 1, bypass: true, jump: { to: 'module', trackId: t.id, moduleId: m.id } }) }
  // 고른 스텝의 락 → 그 모듈(값마다 하나, 같은 모듈·값은 한 줄로)
  const locks = new Map<string, { module: string; param: string; values: number[] }>()
  for (const i of steps) for (const l of t.steps[i]?.locks ?? []) {
    const k = `${l.module}|${l.param}`
    const e = locks.get(k) ?? { module: l.module, param: l.param, values: [] }
    e.values.push(l.value); locks.set(k, e)
  }
  for (const l of locks.values()) {
    const target = t.chain.find((y) => y.id === l.module)
    if (!target) { notes.push('락의 대상 모듈이 없어요(지워짐) — 그 락은 쉬어요'); continue }
    const vs = [...new Set(l.values.map(fmt))]
    edge('step', nid(target), 'lock', `락 ${paramLabel(target, l.param)} = ${vs.length > 3 ? `${vs.slice(0, 3).join(', ')}…` : vs.join(', ')}`)
  }
  if (t.rack) notes.push('이 트랙은 랙이 소리를 내요')
  return { trackId: t.id, trackName: t.name, rack: false, steps, nodes, edges, notes }
}

function rackStructure(_music: MusicSection, t: MusicTrack, steps: number[]): MusicStructure {
  const r = t.rack!
  const nodes: StructNode[] = [], edges: StructEdge[] = [], notes: string[] = ['체인은 남아 있지만 쉬어요(소리는 랙 패치)']
  nodes.push({ id: 'step', kind: 'step', label: stepsText(steps), sub: stepSub(t, steps), col: 0, row: 2 })
  // 줄: 0 아래(연주) → 화면 맨 아래. 화면 줄 = 2 - row (위 = 효과·출력)
  const byRow = new Map<number, typeof r.modules>()
  for (const m of r.modules) { const a = byRow.get(m.row) ?? []; a.push(m); byRow.set(m.row, a) }
  for (const [row, ms] of byRow) [...ms].sort((a, b) => a.x - b.x).forEach((m, k) => {
    const d = rackDef(m.type)
    nodes.push({ id: `k:${m.id}`, kind: 'rack', label: d?.label ?? m.type, sub: `${d?.group ?? '랙'}${d?.params[0] ? ` · ${d.params[0].label} ${fmt(m.params[d.params[0].id] ?? d.params[0].def)}` : ''}`, col: 1 + k, row: 2 - row, bypass: m.bypass || undefined, jump: { to: 'rack', trackId: t.id, moduleId: m.id } })
  })
  const port = (mid: string, pid: string, out: boolean) => { const m = r.modules.find((x) => x.id === mid), d = m && rackDef(m.type); return (out ? d?.outs : d?.ins)?.find((p) => p.id === pid)?.label ?? pid }
  r.cables.forEach((c, k) => {
    if (!r.modules.some((m) => m.id === c.from.m) || !r.modules.some((m) => m.id === c.to.m)) { notes.push('끝이 없는 케이블이 있어요'); return }
    const mod = [c.atten !== undefined && c.atten !== 1 ? `감쇠 ${fmt(c.atten)}` : '', c.offset ? `오프셋 ${fmt(c.offset)}` : '', c.slew ? `slew ${fmt(c.slew)}` : ''].filter(Boolean).join(' · ')
    edges.push({ id: `cable:${c.id}:${k}`, from: `k:${c.from.m}`, to: `k:${c.to.m}`, kind: 'cable', label: `${port(c.from.m, c.from.p, true)} → ${port(c.to.m, c.to.p, false)}${mod ? ` (${mod})` : ''}` })
  })
  for (const m of r.modules) for (const x of m.map ?? []) if (r.modules.some((y) => y.id === x.m) && x.m !== m.id) edges.push({ id: `map:${m.id}>${x.m}:${x.slot}:${x.p}`, from: `k:${m.id}`, to: `k:${x.m}`, kind: 'map', label: x.p === '*' ? '묶음' : `값 ${x.p}` })
  const keys = r.modules.find((m) => m.type === 'keys')
  if (keys) edges.push({ id: 'note:step>keys', from: 'step', to: `k:${keys.id}`, kind: 'note', label: '음표' })
  else notes.push('스텝 입력(keys) 모듈이 없어요 — 스텝이 랙에 닿지 않아요')
  if (!r.cables.some((c) => r.modules.find((m) => m.id === c.to.m)?.type === 'out')) notes.push('랙의 트랙 출력에 케이블이 없어 소리가 나지 않아요')
  return { trackId: t.id, trackName: t.name, rack: true, steps, nodes, edges, notes }
}

function stepSub(t: MusicTrack, steps: number[]): string {
  if (!steps.length) return `${t.name} · 고른 스텝 없음`
  const s = steps.map((i) => t.steps[i]!).filter(Boolean)
  const on = s.filter((x) => x.state !== 'off').length, locks = s.reduce((n, x) => n + (x.locks?.length ?? 0), 0)
  return `${t.name} · 켬 ${on}/${s.length}${locks ? ` · 락 ${locks}` : ''}`
}
function masterSub(m: MusicSection): string {
  const lim = m.master.limiter, clip = m.master.clip
  const old = !lim && !clip
  return `음량 ${fmt(m.master.gain)} dB · ${old ? '클립 0.8(옛 작품)' : `${clip?.on ? `클립 ${fmt(clip.at)}` : '클립 끔'} · ${lim?.on ? `리미터 ${fmt(lim.ceiling)} dBTP` : '리미터 끔'}`}`
}
