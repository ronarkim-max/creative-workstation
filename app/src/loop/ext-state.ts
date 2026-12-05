/**
 * EXT-STATE-01 순수 몫: 저장할 때 무엇을 담나(captureExternal) · 다시 열었을 때 지금 그 앱과 무엇이 다른가(compareExternalApp).
 * 담는 것은 우리 몫(앱이 보낸 값·꽂은 조각·지은 것) + 구조 사본. 사람의 그 앱 파일은 읽지도 쓰지도 않는다(다리가 보낸 구조만).
 */
import type { ExtApp, ExtAppState, ExternalState, ExtSavedPlug, ExtSavedSet, ExtStructure } from '../model/ext-state.ts'
import { EXT_APPS, EXT_LIMITS } from '../model/ext-state.ts'
import type { Project } from '../model/types.ts'
import type { ExternalChange } from './external-history.ts'
import { momentChanges, type TdStructure } from './td-structure.ts'
import { uidScope } from './target-resolve.ts'

/** 구조 사본 하나의 상한(글자) — 넘으면 사본은 빼고 그렇다고 적음(우리 몫은 그대로) */
export const STRUCTURE_COPY_MAX = 400_000

const key = (path: string, par: string) => `${path}\u0000${par}`

/** 작품 그래프가 그 앱 값을 쓰는가(외부 노드·받기 노드의 program) — 구조 사본을 담을지 가르는 데 씀 */
export function appsUsedBy(project: Project): Set<ExtApp> {
  const out = new Set<ExtApp>()
  for (const n of Object.values(project.composition.nodes)) {
    const p = n.external?.program
    if (p === 'td' || p === 'td-par') out.add('td'); else if (p === 'max') out.add('max'); else if (p === 'ableton') out.add('ableton')
  }
  return out
}

export interface CaptureInput {
  /** 작품 파일에 이미 있던 것(열었던 파일 · 앞서 저장한 것) */
  prev: ExternalState | undefined
  /** 이 작품에 속한 이번 실행의 외부 기록(되돌리지 않은 것, 오래된 것부터) */
  entries: readonly ExternalChange[]
  /** 지금 다리가 읽은 구조(연결 안 됨 = null) */
  structures: Partial<Record<ExtApp, { structure: TdStructure; at: number } | null>>
  /** 작품 그래프가 쓰는 앱(우리 몫이 없어도 구조 사본을 담음) */
  uses: ReadonlySet<ExtApp>
  now: number
  /** 작게(구조 사본 빼기) — 작품 파일 상한에 걸렸을 때 */
  lean?: boolean
}

/** 저장할 바깥 앱 상태. 담을 것이 하나도 없으면 undefined(작품 파일에 external 칸을 만들지 않음 — 옛 앱도 열 수 있게) */
export function captureExternal(x: CaptureInput): ExternalState | undefined {
  const apps: Partial<Record<ExtApp, ExtAppState>> = {}
  for (const app of EXT_APPS) {
    const old = x.prev?.apps[app]
    const sets = new Map<string, ExtSavedSet>((old?.sets ?? []).map((s) => [key(s.path, s.par), s]))
    const plugs = new Map<string, ExtSavedPlug>((old?.plugs ?? []).map((p) => [p.id, p]))
    const builds = new Set<string>(old?.builds ?? [])
    const live = x.structures[app] ?? null
    let changed = false
    for (const c of x.entries) {
      if (c.source !== app) continue
      if (c.kind === 'set') {
        const uid = live?.structure.ops.find((o) => o.path === c.path)?.uid
        const k = key(c.path, c.par); sets.delete(k) // 마지막 값이 맨 뒤로(복원 순서 = 보낸 순서)
        sets.set(k, { path: c.path, par: c.par, value: c.after, label: c.label.slice(0, 256), ...(uid ? { uid } : {}) }); changed = true
      } else if (c.kind === 'plug' && app === 'td') {
        plugs.set(c.id, { id: c.id, root: c.root, ops: c.ops, label: c.label.slice(0, 256), ...(c.bind && Object.keys(c.bind).length ? { bind: { ...c.bind } } : {}) }); changed = true
      } else if (c.kind === 'build') { builds.add(c.build); changed = true }
      // 'branch'·'remove-copy'(여기서부터 다시 사본)는 담지 않음 — 버전 사본은 그 앱 안 우리 공간의 비교용이라(남은 것)
    }
    const ours = sets.size + plugs.size + builds.size > 0
    if (!ours && !x.uses.has(app) && !old) continue
    const st: ExtAppState = {
      savedAt: changed || !old ? x.now : old.savedAt,
      sets: [...sets.values()].slice(-EXT_LIMITS.sets),
      plugs: [...plugs.values()].slice(-EXT_LIMITS.plugs),
      builds: [...builds].slice(-EXT_LIMITS.builds),
    }
    // 구조 사본: 지금 연결돼 있으면 지금 것, 아니면 앞서 담은 것 그대로(마지막으로 본 모습)
    const copy: { structure: ExtStructure; at: number } | null = live ? { structure: live.structure as ExtStructure, at: live.at } : old?.structure ? { structure: old.structure, at: old.structureAt ?? old.savedAt } : null
    if (copy) {
      const tooBig = x.lean || copy.structure.ops.length > EXT_LIMITS.ops || JSON.stringify(copy.structure).length > STRUCTURE_COPY_MAX
      if (tooBig) st.structureOmitted = 'too-large'
      else { st.structure = copy.structure; st.structureAt = copy.at }
    } else if (old?.structureOmitted) st.structureOmitted = old.structureOmitted
    if (!ours && !st.structure && !st.structureOmitted) continue
    apps[app] = st
  }
  return Object.keys(apps).length ? { v: 1, apps } : undefined
}

export type SetStatus = 'same' | 'differs' | 'missing' | 'unknown'
export interface SetCompare { item: ExtSavedSet; status: SetStatus; /** 지금 찾은 자리(이름이 바뀌었으면 안정 ID로 찾은 새 경로) */ path: string; now?: number | boolean; renamed?: true; why?: string }
export interface PlugCompare { item: ExtSavedPlug; status: 'present' | 'missing' | 'unknown' }
export interface AppCompare {
  app: ExtApp
  connected: boolean
  sets: SetCompare[]
  plugs: PlugCompare[]
  builds: string[]
  /** 저장한 구조 사본 → 지금 구조에서 바뀐 것(사람·그 앱이 바꾼 것 포함 — 보여 주기만). 둘 중 하나가 없으면 null */
  changes: string[] | null
}

const sameValue = (a: unknown, b: number | boolean) => {
  const n = (v: unknown) => v === true ? 1 : v === false ? 0 : typeof v === 'number' ? v : NaN
  const x = n(a), y = n(b)
  return Number.isFinite(x) && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y))
}

/** 저장한 그 앱 몫 ↔ 지금 다리가 읽은 구조. current = null이면 연결 안 됨(모두 '모름') */
export function compareExternalApp(app: ExtApp, saved: ExtAppState, current: TdStructure | null): AppCompare {
  const byPath = new Map((current?.ops ?? []).map((o) => [o.path, o]))
  const sets = saved.sets.map((item): SetCompare => {
    if (!current) return { item, status: 'unknown', path: item.path }
    let op = byPath.get(item.path), renamed = false
    // USER_ACTION_QUEUE 101: 그 경로에 **다른** 저장 id(같은 자리 비교 — uidScope)가 있으면 그 상자가 아님(Max에서 앞 상자를 지워 차례 이름이 밀림) → id로 찾음
    if (op && item.uid && op.uid && op.uid !== item.uid && uidScope(op.uid) === uidScope(item.uid)) op = undefined
    if (!op && item.uid) { op = current.ops.find((o) => o.uid === item.uid); renamed = !!op }
    if (!op) return { item, status: 'missing', path: item.path, why: '그 자리가 지금 구조에 없어요' }
    const p = op.pars.find((q) => q.name === item.par)
    if (!p) return { item, status: 'missing', path: op.path, ...(renamed ? { renamed: true as const } : {}), why: `${item.par} 값이 없어요` }
    if (typeof p.value !== 'number' && typeof p.value !== 'boolean') return { item, status: 'missing', path: op.path, why: '지금은 숫자 값이 아니에요' }
    if (p.mode !== 'constant') return { item, status: 'missing', path: op.path, now: p.value, why: '지금은 식·내보내기가 정하는 값이라 덮지 않아요' }
    return { item, status: sameValue(p.value, item.value) ? 'same' : 'differs', path: op.path, now: p.value, ...(renamed ? { renamed: true as const } : {}) }
  })
  const plugs = saved.plugs.map((item): PlugCompare => {
    if (!current) return { item, status: 'unknown' }
    const at = `/cw_plugged/p_${item.id.replace(/\W/g, '_')}`
    return { item, status: current.ops.some((o) => o.path === at || o.path.startsWith(`${at}/`)) ? 'present' : 'missing' }
  })
  const changes = saved.structure && current ? momentChanges(saved.structure as TdStructure, current) : null
  return { app, connected: !!current, sets, plugs, builds: [...saved.builds], changes }
}

/** '복원'이 보낼 것의 수(우리 몫 중 값이 다름 + 빠진 꽂은 조각). 지은 것은 있는지 구조로 못 가려 따로 '다시 짓기'(그 앱이 이미 있으면 거절) */
export function restorable(c: AppCompare): number {
  return c.sets.filter((s) => s.status === 'differs').length + c.plugs.filter((p) => p.status === 'missing').length
}
