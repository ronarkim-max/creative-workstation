/**
 * D8-T06: 파일 통째로 바꾸기(D8-A) 전에 보이는 것 — 그 파일에서 점·면 수가 바뀐(위상이 바뀐) 물체와, 그 물체 포트에 걸린 잇기.
 * 물체가 아예 없어지면 그 잇기는 끊김, 위상만 바뀌면 "다시 확인"(잰 값·노출 입력의 뜻이 달라질 수 있음). 잇기를 저절로 고치거나 지우지 않음(T07).
 */
import type { Project } from '../model/types.ts'
import type { SceneState } from './blend-sidecar.ts'

export interface TopologyNote { changed: string[]; gone: string[]; broken: string[]; review: string[] }

const objOfPort = (port: string) => /^(?:gn|m):([^:]+):/.exec(port)?.[1] ?? null
export function topologyNote(project: Project, nodeId: string, mine: SceneState, theirs: SceneState): TopologyNote {
  const a = new Map(mine.objects.map((o) => [o.name, o])), b = new Map(theirs.objects.map((o) => [o.name, o]))
  const changed: string[] = [], gone: string[] = []
  for (const [n, o] of a) {
    const t = b.get(n)
    if (!t) { gone.push(n); continue }
    if (o.mesh && t.mesh && (o.mesh.verts !== t.mesh.verts || o.mesh.faces !== t.mesh.faces)) changed.push(`${n} (점 ${o.mesh.verts}→${t.mesh.verts} · 면 ${o.mesh.faces}→${t.mesh.faces})`)
  }
  const changedNames = new Set(changed.map((c) => c.split(' (')[0]!)), goneNames = new Set(gone)
  const broken: string[] = [], review: string[] = []
  for (const e of Object.values(project.composition.edges)) {
    const end = e.source.nodeId === nodeId ? e.source.portId : e.target.nodeId === nodeId ? e.target.portId : null
    const obj = end ? objOfPort(end) : null
    if (!obj) continue
    const label = `${e.source.nodeId}.${e.source.portId} → ${e.target.nodeId}.${e.target.portId}`
    if (goneNames.has(obj)) broken.push(label); else if (changedNames.has(obj)) review.push(label)
  }
  return { changed, gone, broken, review }
}
