/**
 * OPEN-BLEND-NEAR-01(2026-11-22 · ART-TIDEWELL-01 빈칸 2 · FIX-OR-FEATURE-01 "코드로"): 작품 파일을 다른 컴퓨터에서 열 때 내장 Blender 장면 사본이 없던 결함.
 * 작품 파일을 열기 직전에 데스크톱(desktop/blend-near.cjs)에 이 작품의 사본 이름들을 보내, 없는 사본은 작품 파일 옆 .blend 중 **지문(sha256)이 정확히 같은 것만** 가져오게 한다.
 * 새 화면·단추 없음 — 결과는 기존 알림 한 줄. 지문이 같은 것이 없으면 장면은 지금처럼 안 열리고 이유를 그대로 알린다(이름이 같다고 가져오지 않음).
 */
import { isBlendNode } from '../model/blend.ts'
import type { Project } from '../model/types.ts'
import { blendBridge, type BlendNearReply } from './blend-bridge.ts'

type Want = { copy: string; name: string }
/** 작품의 내장 Blender 장면 노드가 가리키는 사본 이름(겹침 없이 · 원본 이름은 알림용) */
export function wantedCopies(project: Project): Want[] {
  const out = new Map<string, Want>()
  for (const id of project.composition.nodeOrder) {
    const n = project.composition.nodes[id]
    if (isBlendNode(n) && !out.has(n.blend.asset.copy)) out.set(n.blend.asset.copy, { copy: n.blend.asset.copy, name: n.blend.asset.source.name })
  }
  return [...out.values()]
}

/** 알림 글(가져온 것·못 찾은 것) — 할 말이 없으면 null. 데스크톱이 아니면(다리 없음) 아무것도 안 함 */
export async function bringNearScenes(file: File, project: Project): Promise<string | null> {
  const b = blendBridge(), want = wantedCopies(project)
  if (!b?.blendNear || !want.length) return null
  const r = await b.blendNear(file, want.map((w) => w.copy)).catch((e: unknown): BlendNearReply => ({ status: 'error', why: e instanceof Error ? e.message : String(e) }))
  return nearNotice(want, r)
}

export function nearNotice(want: readonly Want[], r: BlendNearReply): string | null {
  if (r.status === 'error') return `내장 Blender 장면 사본을 작품 파일 옆에서 찾지 못했어요 · ${r.why}`
  const nameOf = (copy: string) => want.find((w) => w.copy === copy)?.name ?? copy
  const lines: string[] = []
  for (const x of r.results) {
    if (x.state === 'imported') lines.push(`작품 파일 옆 ${x.from}에서 장면을 가져왔어요(지문 같음)`)
    else if (x.state === 'missing') {
      const mm = x.mismatched ?? []
      lines.push(`장면 ${nameOf(x.copy)}(지문 ${x.copy.slice(0, 8)}…)이 이 컴퓨터에 없어요 — ${mm.length ? `작품 파일 옆 ${mm.slice(0, 3).join('·')}${mm.length > 3 ? ` 외 ${mm.length - 3}개` : ''}는 지문이 달라 가져오지 않았어요` : '작품 파일 옆(같은 폴더·한 단계 아래)에 .blend가 없어요'}${x.why ? ` · ${x.why}` : ''}`)
    }
  }
  return lines.length ? lines.join(' · ') : null
}
