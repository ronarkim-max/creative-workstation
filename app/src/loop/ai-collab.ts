import type { Project } from '../model/types.ts'
import { aiLaneTouch } from './lane-touch.ts'
import { executeTransaction, type CommandState, type Op, type Transaction } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import { applyProposal, createProposal, type Proposal } from '../model/session.ts'
import type { MusicSection, MusicTrack, StepState } from '../model/music.ts'
import { setStepFields, setModuleParam } from '../model/music-edit.ts'
import { moduleDef } from '../model/music-modules.ts'
import { rackDef } from '../model/music-rack-defs.ts'
import { setCableMods, setRackParam } from '../model/music-rack.ts'
import type { TdOp } from './td-structure.ts'

/**
 * AI-COLLAB-01(사용자 11-16 10:07 "곳곳에 ai 활용 … ai와 완벽한 협업"): 어디서 부르든 같은 길.
 *  고른 것(노드·음악 스텝·음악 모듈·랙 모듈·결과 요소·외부 앱 단계) → **AI 문맥**(숫자 대상 목록 + 지금 값 읽기 + 고친 값으로 명령 만들기)
 *  → 기존 AI 다리(askLocalAI — 대상은 nodeId/paramId/범위로만 보냄, 구독 CLI·Ollama, 종량제 차단 그대로)
 *  → **항목별 제안**(사람이 하나씩 고르고 값을 고친 뒤 채택 = 부분 채택) → 작품 안 대상은 기존 제안 경로(createProposal·dryRun·applyProposal, origin ai, 실행 취소 한 칸)
 *  · 외부 앱 대상은 기존 외부 값 바꾸기(바꾸기 전 값 기록 → 실행 취소).
 * 이 파일은 순수(화면·다리 없음). 이름 붙은 기능마다 패널을 따로 만들지 않고, 문맥만 다르게 같은 입구·같은 검토를 쓴다.
 */

export type AISource = 'node' | 'music-steps' | 'music-module' | 'rack-module' | 'result' | 'external'
export const SOURCE_LABEL: Record<AISource, string> = { node: '구조 노드', 'music-steps': '음악 스텝', 'music-module': '음악 모듈', 'rack-module': '랙 모듈', result: '결과 요소', external: '외부 앱' }

/** AI에게 보내는 숫자 대상 하나(다리 계약 그대로: nodeId·paramId·label·base·min·max) + 정수인지 */
export interface AITarget { nodeId: string; paramId: string; label: string; base: number; min: number; max: number; int?: boolean }

export type AIApplyKind =
  | { kind: 'store'; build: (doc: Project, values: ReadonlyMap<string, number>) => Op[] }
  | { kind: 'external'; source: 'td' | 'blender'; path: string }

export interface AIContext {
  source: AISource
  /** 사람에게 보이는 대상 이름(예: "킥 · 스텝 3칸") */
  label: string
  /** AI에게 보낼 때 앞에 붙는 한 줄(무엇을 고르고 있는지 — 값 뜻) */
  hint: string
  targets: AITarget[]
  /** 충돌 검사용 읽은 키(작품 안 대상) — 기존 제안 경로의 base 판·읽은 키 검사에 그대로 */
  readKeys: string[]
  /** 지금 문서에서 대상 값 읽기(충돌 표시: 사람이 그 사이 바꿨나) */
  read: (doc: Project, key: string) => number | null
  apply: AIApplyKind
}

export const targetKey = (t: Pick<AITarget, 'nodeId' | 'paramId'>) => `${t.nodeId}/${t.paramId}`
const rk = (parts: string[]) => JSON.stringify(parts)
/** 다리 상한(desktop validateAIRequest: 1..32) */
export const MAX_TARGETS = 32

// ---------------------------------------------------------------- 작품 그래프 노드(구조 보기 · 결과 요소)
export function nodeContext(doc: Project, nodeId: string, source: 'node' | 'result' = 'node'): AIContext | null {
  const node = doc.composition.nodes[nodeId]
  if (!node || !node.params.length) return null
  const targets = node.params.slice(0, MAX_TARGETS).map((p) => ({ nodeId, paramId: p.id, label: `${node.label} / ${p.label}`, base: p.base, min: p.min, max: p.max }))
  return {
    source, label: `${node.label}${source === 'result' ? ' (결과에서 고름)' : ''}`, hint: `대상: 작품 노드 "${node.label}"의 값들`,
    targets, readKeys: targets.map((t) => rk(['param.value', nodeId, t.paramId])),
    read: (d, key) => { const [, pid] = key.split('/'); const p = d.composition.nodes[nodeId]?.params.find((x) => x.id === pid); return p ? p.base : null },
    apply: { kind: 'store', build: (_d, values) => [...values].map(([key, v]) => ({ type: 'param.set', args: { nodeId, paramId: key.split('/')[1]!, base: v } }) as Op) },
  }
}

// ---------------------------------------------------------------- 음악
const STATE_N: Record<StepState, number> = { off: 0, on: 1, accent: 2 }
const N_STATE: StepState[] = ['off', 'on', 'accent']
const trackOf = (doc: Project, id: string): MusicTrack | undefined => doc.music?.tracks.find((t) => t.id === id)
const musicSet = (music: MusicSection): Op => ({ type: 'music.set', args: { music } }) as Op

/** 고른 스텝: 칸마다 켬(0 끔·1 켬·2 강세)·세기·확률·게이트. 다리 상한 32에 맞춰 칸이 많으면 뒤 속성부터 뺌(무엇을 뺐는지 hint에 적음) */
export function musicStepsContext(doc: Project, trackId: string, idx: readonly number[]): AIContext | null {
  const t = trackOf(doc, trackId)
  if (!t || !idx.length) return null
  const cells = [...new Set(idx)].filter((i) => i >= 0 && i < t.length).sort((a, b) => a - b).slice(0, MAX_TARGETS)
  const attrs = (['on', 'vel', 'prob', 'gate'] as const).slice(0, Math.max(1, Math.min(4, Math.floor(MAX_TARGETS / cells.length))))
  const nid = `music:${trackId}`
  const val = (tt: MusicTrack, i: number, a: (typeof attrs)[number]) => {
    const s = tt.steps[i]; if (!s) return null
    return a === 'on' ? STATE_N[s.state] : a === 'vel' ? (s.velocity ?? tt.velocity) : a === 'prob' ? (s.prob ?? 1) : (s.gate ?? tt.gate)
  }
  const RANGE = { on: [0, 2, true], vel: [1, 127, true], prob: [0, 1, false], gate: [0.01, 1, false] } as const
  const NAME = { on: '켬(0 끔·1 켬·2 강세)', vel: '세기', prob: '확률', gate: '게이트' }
  const targets: AITarget[] = cells.flatMap((i) => attrs.map((a) => ({ nodeId: nid, paramId: `step${i + 1}.${a}`, label: `${t.name} 스텝 ${i + 1} ${NAME[a]}`, base: val(t, i, a)!, min: RANGE[a][0], max: RANGE[a][1], ...(RANGE[a][2] ? { int: true } : {}) })))
  const parse = (key: string) => { const m = /\/step(\d+)\.(on|vel|prob|gate)$/.exec(key); return m ? { i: Number(m[1]) - 1, a: m[2] as (typeof attrs)[number] } : null }
  const dropped = attrs.length < 4 ? ` (칸이 많아 ${['on', 'vel', 'prob', 'gate'].slice(attrs.length).map((a) => NAME[a as 'on']).join('·')}은 뺐어요)` : ''
  return {
    source: 'music-steps', label: `${t.name} · 스텝 ${cells.length}칸`, hint: `대상: 음악 트랙 "${t.name}"의 스텝 ${cells.map((i) => i + 1).join(',')}(값: ${attrs.map((a) => NAME[a]).join(', ')})${dropped}`,
    targets, readKeys: [rk(['music', `track:${trackId}`])],
    read: (d, key) => { const tt = trackOf(d, trackId), p = parse(key); return tt && p ? val(tt, p.i, p.a) : null },
    apply: { kind: 'store', build: (d, values) => {
      let m = d.music
      if (!m) return []
      for (const [key, v] of values) {
        const p = parse(key); if (!p) continue
        m = setStepFields(m, trackId, [p.i], p.a === 'on' ? { state: N_STATE[Math.round(v)] ?? 'on' } : p.a === 'vel' ? { velocity: Math.round(v) } : p.a === 'prob' ? { prob: v } : { gate: v })
      }
      return [musicSet(m)]
    } },
  }
}

/** 체인 모듈 하나(트랙 또는 리턴 'ret')의 값들 — 모듈 정의 범위 그대로 */
export function musicModuleContext(doc: Project, owner: string | 'ret', moduleId: string): AIContext | null {
  const music = doc.music
  const chain = owner === 'ret' ? music?.ret.chain : trackOf(doc, owner)?.chain
  const mod = chain?.find((x) => x.id === moduleId), def = mod ? moduleDef(mod.type) : undefined
  if (!mod || !def || !def.params.length) return null
  const oname = owner === 'ret' ? '리턴' : trackOf(doc, owner)!.name, nid = `music:${owner}:${moduleId}`
  const targets: AITarget[] = def.params.slice(0, MAX_TARGETS).map((p) => ({ nodeId: nid, paramId: p.id, label: `${oname} ${def.label} / ${p.label}${p.choices ? `(${p.choices.map((c, i) => `${i}=${c}`).join(' ')})` : ''}`, base: mod.params[p.id] ?? p.def, min: p.min, max: p.max, ...(p.int || p.choices ? { int: true } : {}) }))
  return {
    source: 'music-module', label: `${oname} · ${def.label}`, hint: `대상: 음악 모듈 "${def.label}"(${def.does})`,
    targets, readKeys: [rk(['music', owner === 'ret' ? 'meta' : `track:${owner}`])],
    read: (d, key) => { const c = owner === 'ret' ? d.music?.ret.chain : trackOf(d, owner)?.chain, mm = c?.find((x) => x.id === moduleId), pid = key.split('/')[1]!; return mm ? (mm.params[pid] ?? def.params.find((p) => p.id === pid)?.def ?? null) : null },
    apply: { kind: 'store', build: (d, values) => { let m = d.music; if (!m) return []; for (const [key, v] of values) m = setModuleParam(m, owner, moduleId, key.split('/')[1]!, v); return [musicSet(m)] } },
  }
}

/** 랙 모듈 하나: 전면 값 + 이 모듈로 들어오는 케이블의 감쇠·오프셋(케이블 제안) */
export function rackModuleContext(doc: Project, trackId: string, moduleId: string): AIContext | null {
  const t = trackOf(doc, trackId), r = t?.rack, mod = r?.modules.find((x) => x.id === moduleId), def = mod ? rackDef(mod.type) : undefined
  if (!t || !r || !mod || !def) return null
  const nid = `rack:${trackId}:${moduleId}`
  const params: AITarget[] = def.params.map((p) => ({ nodeId: nid, paramId: `p.${p.id}`, label: `${def.label} / ${p.label}${p.choices ? `(${p.choices.map((c, i) => `${i}=${c}`).join(' ')})` : ''}`, base: mod.params[p.id] ?? p.def, min: p.min, max: p.max, ...(p.int || p.choices ? { int: true } : {}) }))
  const cables: AITarget[] = r.cables.filter((c) => c.to.m === moduleId).flatMap((c) => [
    { nodeId: nid, paramId: `c.${c.id}.atten`, label: `케이블 ${c.from.m}.${c.from.p} → ${c.to.p} 감쇠`, base: c.atten ?? 1, min: -2, max: 2 },
    { nodeId: nid, paramId: `c.${c.id}.offset`, label: `케이블 ${c.from.m}.${c.from.p} → ${c.to.p} 오프셋`, base: c.offset ?? 0, min: -10, max: 10 },
  ])
  const targets = [...params, ...cables].slice(0, MAX_TARGETS)
  if (!targets.length) return null
  const readOne = (rr: typeof r, key: string) => {
    const k = key.split('/')[1]!, mm = rr.modules.find((x) => x.id === moduleId)
    if (k.startsWith('p.')) { const pid = k.slice(2); return mm ? (mm.params[pid] ?? def.params.find((p) => p.id === pid)?.def ?? null) : null }
    const [, cid, f] = k.split('.'); const c = rr.cables.find((x) => x.id === cid); return c ? (f === 'atten' ? (c.atten ?? 1) : (c.offset ?? 0)) : null
  }
  return {
    source: 'rack-module', label: `${t.name} 랙 · ${def.label}`, hint: `대상: 음악 랙 모듈 "${def.label}"(${def.does})의 값과 들어오는 케이블`,
    targets, readKeys: [rk(['music', `track:${trackId}`])],
    read: (d, key) => { const rr = trackOf(d, trackId)?.rack; return rr ? readOne(rr, key) : null },
    apply: { kind: 'store', build: (d, values) => {
      const m = d.music, tt = m && trackOf(d, trackId); if (!m || !tt?.rack) return []
      let rr = tt.rack
      for (const [key, v] of values) {
        const k = key.split('/')[1]!
        if (k.startsWith('p.')) rr = setRackParam(rr, moduleId, k.slice(2), v)
        else { const [, cid, f] = k.split('.'); rr = setCableMods(rr, cid!, f === 'atten' ? { atten: v } : { offset: v }) }
      }
      return [musicSet({ ...m, tracks: m.tracks.map((x) => (x.id === trackId ? { ...x, rack: rr } : x)) })]
    } },
  }
}

// ---------------------------------------------------------------- 외부 앱(TD·Blender) 단계 — 상수 숫자 값만(식·드라이버는 덮어쓰지 않음)
export function externalContext(source: 'td' | 'blender', op: TdOp, readNow: (path: string, par: string) => number | null): AIContext | null {
  const pars = op.pars.filter((p) => p.mode === 'constant' && typeof p.value === 'number').slice(0, MAX_TARGETS)
  if (!pars.length) return null
  const nid = `${source}:${op.path}`
  const targets: AITarget[] = pars.map((p) => {
    const v = p.value as number
    // 범위: 그 프로그램이 선언한 범위가 있으면 그것, 없으면 지금 값 둘레(정직하게 '추정' — label에 적음)
    const [lo, hi] = p.range ?? [Math.min(v, 0) - Math.max(1, Math.abs(v)), Math.max(v, 0) + Math.max(1, Math.abs(v))]
    return { nodeId: nid, paramId: p.name, label: `${op.name} / ${p.label}${p.range ? '' : ' (범위 추정)'}`, base: v, min: Math.min(lo, v), max: Math.max(hi, v) }
  })
  return {
    source: 'external', label: `${source === 'td' ? 'TouchDesigner' : 'Blender'} · ${op.name}`, hint: `대상: ${source === 'td' ? 'TouchDesigner' : 'Blender'} 단계 "${op.name}"(${op.type})의 상수 값`,
    targets, readKeys: [], read: (_d, key) => readNow(op.path, key.split('/')[1]!), apply: { kind: 'external', source, path: op.path },
  }
}

// ---------------------------------------------------------------- 제안 항목(부분 채택)
export interface AIItem {
  key: string; label: string
  /** 제안을 받을 때의 값(기준) */
  before: number
  /** AI가 낸 값 */
  ai: number
  /** 채택할 값 — 사람이 고칠 수 있음 */
  value: number
  pick: boolean
  int?: boolean
}

/** AI 답(바뀌는 것만 담긴 changes)을 항목으로. 대상 밖·범위 밖은 거절(전부) — 다리 검사(validateAIAnswer)와 같은 뜻을 한 번 더 */
export function itemsFromAnswer(ctx: AIContext, changes: readonly { nodeId: string; paramId: string; value: number }[]): AIItem[] {
  const by = new Map(ctx.targets.map((t) => [targetKey(t), t]))
  return changes.map((c) => {
    const t = by.get(targetKey(c))
    if (!t) throw new Error(`AI가 대상 밖 값을 바꾸려 했어요: ${c.nodeId}/${c.paramId}`)
    if (!Number.isFinite(c.value) || c.value < t.min || c.value > t.max) throw new Error(`AI 값이 범위 밖이에요: ${t.label} = ${c.value} (${t.min}..${t.max})`)
    const v = t.int ? Math.round(c.value) : c.value
    return { key: targetKey(t), label: t.label, before: t.base, ai: v, value: v, pick: v !== t.base, ...(t.int ? { int: true } : {}) }
  })
}

/** 사람이 고친 값 — 범위 안으로 자르고 정수면 반올림. 잘렸으면 note */
export function editItem(ctx: AIContext, item: AIItem, raw: number): { item: AIItem; note?: string } {
  const t = ctx.targets.find((x) => targetKey(x) === item.key)!
  if (!Number.isFinite(raw)) return { item, note: '숫자가 아니에요' }
  let v = Math.min(t.max, Math.max(t.min, raw))
  if (t.int) v = Math.round(v)
  return { item: { ...item, value: v, pick: true }, ...(v !== raw ? { note: `${t.label}: 범위 ${t.min}..${t.max}로 맞춤` } : {}) }
}

/** 충돌: 제안을 받은 뒤 사람이(또는 다른 무엇이) 같은 대상을 바꿨나 — 항목마다 지금 값 */
export function conflictsNow(ctx: AIContext, doc: Project, items: readonly AIItem[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const it of items) { const now = ctx.read(doc, it.key); if (now !== null && now !== it.before) out.set(it.key, now) }
  return out
}

/** 고른 항목 → 지금 문서 위에서 명령(작품 대상). 다른 곳의 사람 편집은 그대로 남음(지금 문서에서 다시 만듦) */
export function opsFor(ctx: AIContext, doc: Project, items: readonly AIItem[]): Op[] {
  if (ctx.apply.kind !== 'store') return []
  const picked = items.filter((i) => i.pick)
  return picked.length ? ctx.apply.build(doc, new Map(picked.map((i) => [i.key, i.value]))) : []
}

// ---------------------------------------------------------------- 공통 활동 기록(사람·AI 한 줄씩)
export interface AIActivity { at: number; who: 'ai' | 'human'; source: AISource; target: string; what: string }
const MAX_LOG = 200
function makeActivity() {
  let list: AIActivity[] = []
  let version = 0
  const subs = new Set<() => void>()
  return {
    push(e: Omit<AIActivity, 'at'> & { at?: number }) { list = [...list, { ...e, at: e.at ?? Date.now() }].slice(-MAX_LOG); version++; for (const s of subs) s() },
    list: () => list,
    getVersion: () => version,
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
    clear() { list = []; version++; for (const s of subs) s() },
  }
}
export const aiActivity = makeActivity()

// ---------------------------------------------------------------- 적용(작품 안 대상) — 기존 제안 경로 그대로
let adoptSeq = 0
/**
 * 고른 항목을 **지금 문서 위에서** 명령으로 만들어 기존 제안 경로(createProposal → applyProposal, origin ai)로 한 번 적용 → 실행 취소 한 칸.
 * 그 사이 사람이 고친 다른 곳은 그대로 남는다(옛 문서로 덮어쓰지 않음). 같은 대상 충돌은 부르는 쪽이 conflictsNow로 먼저 묻는다.
 */
export function adoptItems(store: DocumentStore, ctx: AIContext, items: readonly AIItem[], label: string): { ok: true } | { ok: false; message: string } {
  const current = store.getCommittedState()
  const ops = opsFor(ctx, current.document, items)
  if (!ops.length) return { ok: false, message: '고른 항목이 없어요' }
  const tx: Transaction = { id: `ai-collab-${++adoptSeq}`, label, origin: 'ai', ops }
  const ex = executeTransaction(current, tx)
  if (!ex.ok) return { ok: false, message: ex.error.message }
  const made = createProposal(current, tx, { readKeys: ctx.readKeys, scope: ex.entry.writeKeys })
  if (!made.ok) return { ok: false, message: made.error.message }
  const r = applyProposal(store, made.proposal, { alsoOps: aiLaneTouch }) // WORLD-LANE-TOUCH: 타임라인이 잡은 값이면 그 자리에 점(같은 칸)
  return r.status === 'applied' ? { ok: true } : { ok: false, message: r.status === 'failed' ? r.error.message : r.message }
}

/** 제안을 받은 판의 기준 제안(충돌 판정용 — dryRun이 base 판 이후 읽은 키 변화를 알려 줌). 만들 수 없으면 null */
export function baseProposalFor(base: CommandState, ctx: AIContext, items: readonly AIItem[], label: string): Proposal | null {
  if (ctx.apply.kind !== 'store' || !items.length) return null
  const ops = opsFor(ctx, base.document, items.map((i) => ({ ...i, pick: true })))
  if (!ops.length) return null
  const tx: Transaction = { id: `ai-collab-base-${++adoptSeq}`, label, origin: 'ai', ops }
  const ex = executeTransaction(base, tx)
  if (!ex.ok) return null
  const r = createProposal(base, tx, { readKeys: ctx.readKeys, scope: ex.entry.writeKeys })
  return r.ok ? r.proposal : null
}
