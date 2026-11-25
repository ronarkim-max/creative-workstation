/**
 * EXT-STATE-01 실행 몫: 저장할 때 바깥 앱 상태를 작품에 덧붙이고(model/session.ts setSaveExtras), 다시 열었을 때 사람이 누르면 복원한다.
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
import { appsUsedBy, captureExternal, type AppCompare } from '../loop/ext-state.ts'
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

/** '복원': 우리 몫 중 다른 값·빠진 조각만 보냄(같은 값·사람이 식으로 바꾼 자리·없는 자리는 안 건드림). 돌려주는 것 = 한 줄씩 결과 */
export async function restoreApp(c: AppCompare): Promise<string[]> {
  const out: string[] = []
  for (const s of c.sets) {
    if (s.status !== 'differs' || s.now === undefined) continue
    const r = await editExternalValue(c.app, { path: s.path, par: s.item.par, before: s.now, after: s.item.value, label: `작품 파일에서 복원: ${s.item.label}`.slice(0, 256) })
    out.push(`${s.path} ${s.item.par} → ${String(s.item.value)}: ${describeResult(c.app, r, '복원했어요')}`)
  }
  for (const p of c.plugs) {
    if (p.status !== 'missing') continue
    out.push(await replugExternal({ ...p.item, ops: p.item.ops as TdOp[] }))
  }
  if (!out.length) out.push(`${NAME[c.app]}: 다시 보낼 것이 없어요(우리 몫이 지금과 같거나 그 자리가 없어요)`)
  return out
}

/** 지은 것 하나 다시 짓기 — 그 앱 안에 이미 있으면 그쪽이 덮지 않고 거절(desktop connections-mcp) */
export async function rebuildApp(app: ExtApp, build: string): Promise<string> {
  if (app === 'ableton') return 'Live에는 앱이 짓는 길이 없어요'
  const r = await buildExternal(build, app, `작품 파일에서 다시 짓기: ${build}`)
  return describeResult(app, r, `${build}을(를) 다시 지었어요`)
}
