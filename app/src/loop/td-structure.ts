/**
 * TouchDesigner의 실제 생성 구조(읽기 전용, VISUAL-01-Q 준비, 2026-11-04).
 *
 * TD 설치 스크립트의 `send_picture`가 `out_picture`에서 거슬러 올라가며 만든 스냅숏을 데스크톱이
 * 검증해 넘겨 준다. 여기서는 그것을 보관하고(가장 최근 하나), 화면에 그릴 노드·연결로 바꾼다.
 * 우리 쪽에서 TD에 무엇도 쓰지 않는다.
 */
import { editTabs } from './edit-tabs.ts'
export interface TdPar { name: string; label: string; value: string | number | boolean; mode: 'constant' | 'expression' | 'export' | 'bind'; expr?: string; /** TEAR-SEPARATE-01: 키프레임 곡선 표본 [프레임, 값][] — Blender 움직임 단계(ANIM)에만 */ keys?: [number, number][]; /** MAP-02: 그 프로그램이 선언한 조절 범위(있을 때만) */ range?: [number, number] }
export interface TdOp { path: string; name: string; type: string; family: string; x: number; y: number; inputs: string[]; refs: string[]; pars: TdPar[]; /** CHOP 채널 이름(COMBINE-01, 있을 때만) */ chans?: string[]; /** I119-B: 그 프로그램의 안정 ID(보내는 다리만 — 없으면 이름·종류로만 확인) */ uid?: string
  /** EXT-EDIT-IN-01: inputs마다 [그 원천의 출구 번호, 이 연산자의 입구 번호](TD 단자 · Max 출구/입구) — 없으면 k번째 선 = 입구 k · 출구 0 */ at?: [number, number][] }
/** TD 스냅숏과 Blender 스냅숏이 같은 모양(Blender: family OBJ·MOD·COMP). */
export interface TdStructure { v: 1; root: string; ops: TdOp[] }

export interface TdGraphNode { id: string; op: TdOp; x: number; y: number; isRoot: boolean }
export interface TdGraphEdge { id: string; source: string; target: string; kind: 'wire' | 'ref' }

/** EXT-EDIT-IN-01: k번째 선이 들어가는 입구 · 나오는 출구(at이 없으면 k · 0) */
export const wireIn = (o: Pick<TdOp, 'at'>, k: number) => o.at?.[k]?.[1] ?? k
export const wireOut = (o: Pick<TdOp, 'at'>, k: number) => o.at?.[k]?.[0] ?? 0

/** TD 좌표(y 위로 증가)를 화면 좌표로. 데이터는 왼쪽→오른쪽(입력→출력)으로 흐른다. */
export function tdGraph(s: TdStructure, separateComps = false): { nodes: TdGraphNode[]; edges: TdGraphEdge[] } {
  const known = new Set(s.ops.map((o) => o.path))
  // TD-PLUG-OVERLAP(real-app 2026-11-07): TD 자리 값은 COMP마다 따로라, 꽂힌 /cw_plugged 안의 OP가 /cw_probe의 OP 위에 겹쳐 보였다.
  // 결과가 있는 COMP는 그대로 두고, 다른 COMP의 OP 묶음은 그 아래로 차례로 내려 놓는다(값·연결은 그대로, 보이는 자리만). TD만(Blender 경로는 물체/모디파이어라 묶음이 아님).
  const parentOf = (path: string) => path.slice(0, Math.max(1, path.lastIndexOf('/')))
  const rootParent = parentOf(s.root)
  const groups = [...new Set(s.ops.map((o) => parentOf(o.path)))].sort((a, b) => (a === rootParent ? -1 : b === rootParent ? 1 : 0))
  const shift = new Map<string, number>()
  let bottom = -Infinity
  for (const g of separateComps ? groups : []) {
    const ys = s.ops.filter((o) => parentOf(o.path) === g).map((o) => -o.y * 1.1)
    const top = Math.min(...ys), low = Math.max(...ys)
    const dy = bottom === -Infinity ? 0 : bottom + 200 - top
    shift.set(g, dy); bottom = low + dy
  }
  const nodes = s.ops.map((op) => ({ id: op.path, op, x: op.x * 1.1, y: -op.y * 1.1 + (shift.get(parentOf(op.path)) ?? 0), isRoot: op.path === s.root }))
  const edges: TdGraphEdge[] = []
  for (const op of s.ops) {
    op.inputs.forEach((src, i) => { if (known.has(src)) edges.push({ id: `w:${src}>${op.path}:${wireIn(op, i)}${wireOut(op, i) ? `:o${wireOut(op, i)}` : ''}`, source: src, target: op.path, kind: 'wire' }) })
    for (const src of op.refs) if (known.has(src)) edges.push({ id: `r:${src}>${op.path}`, source: src, target: op.path, kind: 'ref' })
  }
  return { nodes, edges }
}

/** 고른 OP를 만드는 데 쓰인 모든 OP(자기 포함): 결과 → 실제 생성 구조 강조용. */
export function tdUpstream(s: TdStructure, path: string): Set<string> {
  const byPath = new Map(s.ops.map((o) => [o.path, o]))
  const out = new Set<string>(), queue = [path]
  while (queue.length) {
    const p = queue.pop()!
    if (out.has(p) || !byPath.has(p)) continue
    out.add(p)
    const o = byPath.get(p)!
    queue.push(...o.inputs, ...o.refs)
  }
  return out
}

/** 사람이 바꿀 수 있는 모양만(식이 정하는 지금 값은 뺀다) — 시간 기록에서 새 순간인지 가르는 데 쓴다. */
export function shapeKey(s: TdStructure, driven: ReadonlySet<string> = NONE): string {
  return JSON.stringify([s.root, s.ops.map((o) => [o.path, o.type, o.x, o.y, o.inputs, o.refs, o.chans ?? null,
    o.pars.map((p) => p.mode === 'constant' && !driven.has(drivenKey(o.path, p.name)) ? [p.name, p.mode, p.value] : [p.name, p.mode, p.expr ?? null])])])
}
const NONE: ReadonlySet<string> = new Set()
export const drivenKey = (path: string, par: string) => `${path}\u0000${par}`
/**
 * TIMELINE-DRIVEN(잇기): 앱의 잇기(TD → Blender)가 계속 보내는 값은 식이 정하는 값처럼 새 순간으로 치지 않는다 —
 * 잇기를 켜 두면 초당 몇 번씩 값이 바뀌어 300개 기록이 금방 차기 때문. route-runner가 지금 켜진 잇기의 받는 쪽을 알려 준다.
 */
const drivenBy: Record<StructureSource, () => ReadonlySet<string>> = { td: () => NONE, blender: () => NONE, ableton: () => NONE, max: () => NONE }
export function setDrivenPars(source: StructureSource, get: () => ReadonlySet<string>) { drivenBy[source] = get }

/** 외부 프로그램 하나의 가장 최근 구조 스냅숏 보관소. TD와 Blender가 같은 모양을 쓴다. */
export const MAX_MOMENTS = 300
export interface StructureMoment { structure: TdStructure; at: number }
function makeStructureStore(source: StructureSource) {
  let current: StructureMoment | null = null
  /** 받은 구조의 시간 기록(A5 여기서부터 다시): TD는 바뀔 때만, 최대 1초에 한 번 보낸다. 최근 MAX_MOMENTS개. */
  let moments: readonly StructureMoment[] = []
  const listeners = new Set<() => void>()
  return {
    get: () => current,
    moments: () => moments,
    set(structure: TdStructure | null, at = Date.now()) {
      current = structure ? { structure, at } : null
      const prev = moments.at(-1)
      // TIMELINE-DRIVEN (real-app 2026-11-07): 식·내보내기로 움직이는 값(absTime 등)만 바뀐 스냅숏은 새 순간이 아니다 —
      // 그것까지 쌓으면 1초에 하나씩 300개가 5분 만에 차서 사람이 바꾼 순간이 밀려난다. 마지막 순간의 구조만 새것으로
      // 바꾸고 시각(처음 그 모양이 된 때)은 둔다. 식 자체·고정 값·연결·OP가 바뀌면 새 순간.
      // ASSUMPTION(Claude, 2026-11-07): 식이 정하는 값은 식+시간으로 다시 나오므로 순간마다 따로 남기지 않는다.
      if (current && prev && shapeKey(prev.structure, drivenBy[source]()) === shapeKey(structure!, drivenBy[source]())) moments = [...moments.slice(0, -1), { structure: structure!, at: prev.at }]
      else if (current) moments = [...moments, current].slice(-MAX_MOMENTS)
      listeners.forEach((f) => f())
    },
    subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  }
}
export type StructureSource = 'td' | 'blender' | 'ableton' | 'max'
export const structureStores: Record<StructureSource, ReturnType<typeof makeStructureStore>> = { td: makeStructureStore('td'), blender: makeStructureStore('blender'), ableton: makeStructureStore('ableton'), max: makeStructureStore('max') }
export const tdStructureStore = structureStores.td

/** 체인의 각 TOP이 지금 실제로 그리는 작은 그림(경로 → blob URL). 새 그림이 오면 옛 URL은 바로 풀어 준다. */
const thumbs = new Map<string, string>()
/** 같은 그림의 원본 바이트: 뜯을 때 data URL로 저장하는 데 쓴다(실행본은 blob 주소를 다시 읽을 수 없음, connect-src 'none'). */
const thumbBytes = new Map<string, Uint8Array>()
let thumbVersion = 0
const thumbListeners = new Set<() => void>()
export const tdThumbStore = {
  version: () => thumbVersion,
  get: (path: string) => thumbs.get(path),
  /** 이 단계의 마지막 그림을 data:image/jpeg URL로(없으면 undefined). */
  dataUrl(path: string): string | undefined {
    const b = thumbBytes.get(path); if (!b) return undefined
    let bin = ''; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]!)
    return `data:image/jpeg;base64,${btoa(bin)}`
  },
  set(path: string, jpeg: Uint8Array) {
    thumbBytes.set(path, new Uint8Array(jpeg))
    const old = thumbs.get(path)
    thumbs.set(path, URL.createObjectURL(new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' })))
    if (old) URL.revokeObjectURL(old)
    thumbVersion++; thumbListeners.forEach((f) => f())
  },
  clear() { for (const url of thumbs.values()) URL.revokeObjectURL(url); thumbs.clear(); thumbBytes.clear(); thumbVersion++; thumbListeners.forEach((f) => f()) },
  subscribe(f: () => void) { thumbListeners.add(f); return () => { thumbListeners.delete(f) } },
}

/** 결과 화면에 보이는 TD 단계(null = out_picture). 앱이 원하는 값이며, TD가 다시 연결되면 다시 보낸다. */
let viewPath: string | null = null
const viewListeners = new Set<() => void>()
export const tdViewStore = {
  get: () => viewPath,
  set(path: string | null) { if (path === viewPath) return; viewPath = path; viewListeners.forEach((f) => f()) },
  subscribe(f: () => void) { viewListeners.add(f); return () => { viewListeners.delete(f) } },
}

/**
 * "이 화면을 만드는 실제 구조 보기": 구조 자리에 어느 출처의 탭을 열지 요청한다(요청마다 번호가 바뀐다).
 * R0-PICK-TRACE-01: 경로를 함께 실으면(결과에서 고른 실제 물체의 "구조에서 보기") 그 출처의 구조 화면이 그 경로를 골라 준다.
 * 경로는 **한 번만** 쓴다 — 골랐거나, 사람이 다른 것을 고르거나 탭을 바꾸면 `settle`로 지워 지난 요청이 되살아나 선택을 덮지 않게 한다
 * (탭은 요청 번호로 한 번 열릴 뿐 그대로). 화면 선택만 다룬다: 구조 보관소·다리·작품·실행 취소 기록은 건드리지 않는다.
 */
let tabRequest: { source: StructureSource; n: number; path?: string } | null = null
const tabListeners = new Set<() => void>()
export const structureTabRequest = {
  get: () => tabRequest,
  /** 결과 요소의 '세부 수정'(APP-RUN-01): 그 앱 편집 탭을 열고(editTabs) 그 탭으로 — 경로가 있으면 그 단계에 초점 */
  open(source: StructureSource, path?: string) { editTabs.open(source); tabRequest = { source, n: (tabRequest?.n ?? 0) + 1, ...(path ? { path } : {}) }; tabListeners.forEach((f) => f()) },
  /** 그 번호의 요청이 실은 경로를 다 썼다(또는 버린다). 다른 번호(새 요청)는 건드리지 않는다. */
  settle(n: number) { if (!tabRequest || tabRequest.n !== n || tabRequest.path === undefined) return; tabRequest = { source: tabRequest.source, n }; tabListeners.forEach((f) => f()) },
  subscribe(f: () => void) { tabListeners.add(f); return () => { tabListeners.delete(f) } },
}

/** TD 화면 품질(우리 송신기와 우리 out_small만 바뀜). 이 컴퓨터에서 기억하고, TD가 다시 연결되면 다시 보낸다. */
export type TdQuality = 'low' | 'mid' | 'high'
const QUALITY_KEY = 'cw.tdQuality.v1'
let quality: TdQuality = (() => {
  // BACKGROUND-BUILD-01(사용자 "TD로 보면 화질이 개구려짐"): 기본은 high(1280×720) — 사람이 고르면 그대로 기억
  try { const v = globalThis.localStorage?.getItem(QUALITY_KEY); return v === 'low' || v === 'mid' ? v : 'high' } catch { return 'high' }
})()
const qualityListeners = new Set<() => void>()
export const tdQualityStore = {
  get: () => quality,
  set(level: TdQuality) {
    if (level === quality) return
    quality = level
    try { globalThis.localStorage?.setItem(QUALITY_KEY, level) } catch { /* 기억 못 해도 이번 실행은 동작 */ }
    qualityListeners.forEach((f) => f())
  },
  subscribe(f: () => void) { qualityListeners.add(f); return () => { qualityListeners.delete(f) } },
}

/** 여기서부터 다시(A5)로 만든 TD 복사본들. TD는 /cw_versions/v_<id> 안에 원래 결과 단계와 같은 이름으로 만든다. */
export interface TdVersion { id: string; momentAt: number; root: string; source: StructureSource }
let versions: readonly TdVersion[] = []
const versionListeners = new Set<() => void>()
export const tdVersionsStore = {
  get: () => versions,
  add(v: TdVersion) { versions = [...versions.filter((x) => x.id !== v.id), v]; versionListeners.forEach((f) => f()) },
  remove(id: string) { versions = versions.filter((x) => x.id !== id); versionListeners.forEach((f) => f()) },
  subscribe(f: () => void) { versionListeners.add(f); return () => { versionListeners.delete(f) } },
}
export const versionRoot = (id: string, rootPath: string) => `/cw_versions/v_${id.replace(/\W/g, '_')}/${rootPath.split('/').at(-1)}`

/** 두 순간의 실제 구조에서 값이 다른 매개변수 수(같은 경로·이름끼리, 한쪽에만 있는 것도 셈). 버전 나무의 "지금과 다른 값" 표시용. */
export function structureValueDiff(a: TdStructure, b: TdStructure): number {
  const key = (path: string, name: string) => `${path}\u0000${name}`
  const va = new Map<string, unknown>(), vb = new Map<string, unknown>()
  for (const o of a.ops) for (const p of o.pars) va.set(key(o.path, p.name), p.value)
  for (const o of b.ops) for (const p of o.pars) vb.set(key(o.path, p.name), p.value)
  let n = 0
  for (const [k, v] of va) if (!vb.has(k) || !Object.is(vb.get(k), v)) n++
  for (const k of vb.keys()) if (!va.has(k)) n++
  return n
}

/**
 * TIMELINE-HAND(2026-11-07): 앞 순간 → 이 순간에 사람이 바꿀 수 있는 것 중 무엇이 바뀌었나(고정 값·식·연결·단계 더함/뺌).
 * 식이 정하는 지금 값은 넣지 않는다(shapeKey와 같은 기준). 시간 막대에서 앱이 하지 않은 변화(TD·Blender에서 바뀜)를 보여 주는 데 쓴다.
 */
export function momentChanges(prev: TdStructure, next: TdStructure): string[] {
  const out: string[] = []
  const a = new Map(prev.ops.map((o) => [o.path, o])), b = new Map(next.ops.map((o) => [o.path, o]))
  for (const [path, o] of b) {
    const old = a.get(path)
    if (!old) { out.push(`${o.name} 더함`); continue }
    if (old.inputs.join() !== o.inputs.join() || old.refs.join() !== o.refs.join()) out.push(`${o.name} 연결`)
    const pa = new Map(old.pars.map((p) => [p.name, p]))
    for (const p of o.pars) {
      const q = pa.get(p.name)
      if (!q) { out.push(`${o.name}.${p.name}`); continue }
      if (q.mode !== p.mode || (p.mode === 'constant' ? !Object.is(q.value, p.value) : (q.expr ?? '') !== (p.expr ?? ''))) out.push(`${o.name}.${p.name}${p.mode === 'constant' ? '' : ' 식'}`)
    }
    for (const q of old.pars) if (!o.pars.some((p) => p.name === q.name)) out.push(`${o.name}.${q.name}`)
  }
  for (const [path, o] of a) if (!b.has(path)) out.push(`${o.name} 뺌`)
  return out
}

/** EXT-ADOPT-Q(사용자 승인 2026-11-05: 값만): 복사본을 만든 순간 → 지금 원래로 가져올 수 있는 값. */
export interface AdoptItem { path: string; opName: string; par: string; label: string; now: number | boolean; moment: number | boolean }
/**
 * 그 순간과 지금, 같은 경로·이름의 **고정 값**(숫자·켜기/끄기)이 다른 것만. 식·글·한쪽에만 있는 단계는 넣지 않는다
 * (식은 잠금, 단계 더하기·빼기는 계속 금지). 원래 쪽 값을 바꾸는 것이므로 지금 원래에서도 고정 값이어야 한다.
 */
export function adoptableChanges(moment: TdStructure, now: TdStructure): AdoptItem[] {
  const ok = (v: unknown): v is number | boolean => (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean'
  const nowOps = new Map(now.ops.map((o) => [o.path, o]))
  const out: AdoptItem[] = []
  for (const o of moment.ops) {
    const cur = nowOps.get(o.path)
    if (!cur) continue
    for (const p of o.pars) {
      const q = cur.pars.find((x) => x.name === p.name)
      if (!q || p.mode !== 'constant' || q.mode !== 'constant') continue
      if (!ok(p.value) || !ok(q.value) || typeof p.value !== typeof q.value || Object.is(p.value, q.value)) continue
      out.push({ path: o.path, opName: cur.name, par: p.name, label: q.label, now: q.value, moment: p.value })
    }
  }
  return out
}
