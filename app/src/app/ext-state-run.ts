/**
 * EXT-STATE-01 실행 몫: 저장할 때 바깥 앱 상태를 작품에 덧붙이고(model/session.ts setSaveExtras), 다시 열었을 때 다른 것만 골라 사람이 누르면 되살린다(EXT-RESTORE-01 사용자 결정 11-25 '차이 보여 주고 고르기').
 *
 * - 어느 작품의 기록인가: 외부 기록(externalHistory)은 실행 하나에 하나라, 작품을 바꿔 열면 앞 작품에서 보낸 값이 새 작품에 섞일 수 있다.
 *   외부 연결 패널(작품을 열 때마다 새로 붙음 — App.tsx의 key)이 `bindWork(작품 id)`를 부르고, 작품 id가 바뀌면 그때부터의 기록만 그 작품 몫.
 *   ASSUMPTION EXT-STATE-BIND: 첫 작품(아직 묶인 것 없음)은 이번 실행의 모든 기록을 받음 — 보통 앱을 켜고 한 작품으로 일함.
 * - 복원 = 기존 다리 명령 그대로(값 = tdSet·maxSet·abletonSet의 거래 · 조각 = tdPlug 같은 id · 지은 것 = mcpBuild). 모두 앱 실행 취소에 한 칸씩.
 *   값은 '지금 본 값'을 expect로 보내므로 그 사이 사람이 바꿨으면 그 앱이 덮지 않고 거절한다.
 * - 기본은 보여 주기만(자동 복원 안 함 — 요청표 EXT-STATE-AUTO).
 */
import { setSaveExtras } from '../model/session.ts'
import type { ExtApp } from '../model/ext-state.ts'
import type { Project } from '../model/types.ts'
import { appsUsedBy, captureExternal, type AppCompare, type PlugCompare, type SetCompare } from '../loop/ext-state.ts'
import type { DocumentStore } from '../model/history.ts'
import { runGrouped } from './undo-group.ts'
import { structureStores, type TdOp } from '../loop/td-structure.ts'
import type { ExternalChange } from '../loop/external-history.ts'
import { buildExternal, describeResult, editExternalValue, externalHistory, replugExternal } from './external-edits.ts'

let bound: { id: string; since: number } | null = null
/** 외부 연결 패널이 작품마다 부름. 같은 id면 그대로(실험 갈래 오가기) */
export function bindWork(id: string, now = Date.now()): void {
  if (bound?.id === id) return
  bound = { id, since: bound === null ? 0 : now }
}
/** 그 작품에 속한 이번 실행의 외부 기록(되돌리지 않은 것) */
export function entriesFor(id: string): readonly ExternalChange[] {
  if (bound && bound.id !== id) return []
  const since = bound?.since ?? 0
  return externalHistory.entries().filter((c) => c.at >= since)
}

export function captureFor(project: Project, lean = false, now = Date.now()) {
  return captureExternal({
    prev: project.external,
    entries: entriesFor(project.id),
    structures: { td: structureStores.td.get(), max: structureStores.max.get(), ableton: structureStores.ableton.get() },
    uses: appsUsedBy(project),
    now,
    lean,
  })
}

setSaveExtras((project, lean) => {
  const external = captureFor(project, lean)
  return external ? { ...project, external } : project
})

const NAME: Record<ExtApp, string> = { td: 'TouchDesigner', max: 'Max', ableton: 'Ableton Live' }

/** 되살리기 결과 끝에 붙는 실행 취소 말(정직하게 — 바깥 앱 자신의 실행 취소 기록에는 안 들어감) */
export const UNDO_NOTE = '바깥 앱에 이미 쓴 값은 그 앱 자신의 실행 취소(Max·TD의 Ctrl+Z)로는 안 돌아가요 — 이 앱의 실행 취소가 예전 값을 다시 보내는 것뿐이고, 그새 그 앱에서 바뀌었으면 덮지 않아요'

/** EXT-RESTORE-01 고르기 목록의 한 줄 = 되살릴 수 있는 것(다른 값 · 빠진 조각). key는 화면 단추와 같음 */
export type RestorePick = { key: string; kind: 'set'; s: SetCompare } | { key: string; kind: 'plug'; p: PlugCompare }
export const setKey = (s: SetCompare) => `s:${s.item.path}\u0000${s.item.par}`
export function restorePicks(c: AppCompare): RestorePick[] {
  return [
    ...c.sets.filter((s) => s.status === 'differs' && s.now !== undefined).map((s) => ({ key: setKey(s), kind: 'set' as const, s })),
    ...c.plugs.filter((p) => p.status === 'missing').map((p) => ({ key: `p:${p.item.id}`, kind: 'plug' as const, p })),
  ]
}

const oneSet = async (app: ExtApp, s: SetCompare): Promise<string> => {
  // 지금 찾은 자리(이름이 바뀌었으면 안정 ID로 찾은 새 경로)에만 씀 — 못 찾은 것은 고르기 목록에 없음(다른 상자에 쓰지 않음)
  const r = await editExternalValue(app, { path: s.path, par: s.item.par, before: s.now!, after: s.item.value, label: `작품 파일에서 되살리기: ${s.item.label}`.slice(0, 256) })
  return `${s.path} ${s.item.par} → ${String(s.item.value)}: ${describeResult(app, r, '되살렸어요')}`
}

/** 한 항목만 되살리기(사람이 고른 것) — 기존 쓰기 길(값 = 거래 하나 · 실행 취소 한 칸, 조각 = 같은 id tdPlug) */
export async function restorePick(app: ExtApp, pick: RestorePick): Promise<string[]> {
  const line = pick.kind === 'set' ? await oneSet(app, pick.s) : await replugExternal({ ...pick.p.item, ops: pick.p.item.ops as TdOp[] })
  return [line, UNDO_NOTE]
}

/**
 * '전부 되살리기': 우리 몫 중 다른 값·빠진 조각만(같은 값·못 찾은 자리·식이 정하는 자리는 안 건드림).
 * 다른 값이 둘 이상이면 묶음 거래 하나(UNDO-GROUP-01 runGrouped — 하나라도 거절되면 앞서 된 것까지 원래대로 · 실행 취소 한 번 = 모두).
 * 꽂은 조각은 조각마다 기존 꽂기 길(실행 취소 한 칸씩). 돌려주는 것 = 한 줄씩 결과.
 */
export async function restoreApp(c: AppCompare, store: DocumentStore | null = null): Promise<string[]> {
  const out: string[] = []
  const picks = restorePicks(c)
  const sets = picks.flatMap((x) => (x.kind === 'set' ? [x.s] : []))
  if (sets.length === 1) out.push(await oneSet(c.app, sets[0]!))
  else if (sets.length > 1) {
    const r = await runGrouped(store, { label: `작품 파일에서 ${NAME[c.app]} 값 ${sets.length}개 되살리기`, sets: sets.map((s) => ({ source: c.app, path: s.path, par: s.item.par, before: s.now!, after: s.item.value, label: s.item.label })) })
    out.push(r.text)
  }
  for (const x of picks) if (x.kind === 'plug') out.push(await replugExternal({ ...x.p.item, ops: x.p.item.ops as TdOp[] }))
  if (!out.length) out.push(`${NAME[c.app]}: 다시 보낼 것이 없어요(우리 몫이 지금과 같거나 그 자리를 못 찾았어요)`)
  else out.push(UNDO_NOTE)
  return out
}

/** 지은 것 하나 다시 짓기 — 그 앱 안에 이미 있으면 그쪽이 덮지 않고 거절(desktop connections-mcp) */
export async function rebuildApp(app: ExtApp, build: string): Promise<string> {
  if (app === 'ableton') return 'Live에는 앱이 짓는 길이 없어요'
  const r = await buildExternal(build, app, `작품 파일에서 다시 짓기: ${build}`)
  return describeResult(app, r, `${build}을(를) 다시 지었어요`)
}
