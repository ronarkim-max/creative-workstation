/**
 * LIB-PROJECTS-01: 라이브러리 '프로젝트'에서 고른 예시 작품을 연다 — 데스크톱이 읽어 준 글을 File로 감싸 **작품 파일 열기와 같은 길**(App.load)로.
 * 장면 사본은 데스크톱이 이미 예시 폴더에서 지문으로 가져왔음 → 그 결과를 같은 알림 글(blend-near.ts nearNotice)로.
 */
import type { Project } from '../model/types.ts'
import { nearNotice, wantedCopies } from './blend-near.ts'

export type NearFor = (doc: Project) => Promise<string | null>

export async function openExample(id: string, load: (file: File, nearFor?: NearFor) => void, setError: (t: string) => void): Promise<void> {
  const b = window.creativeConnections
  if (!b?.exampleOpen) return
  const r = await b.exampleOpen(id).catch((e: unknown) => ({ status: 'error' as const, why: e instanceof Error ? e.message : String(e) }))
  if (r.status !== 'ok') { setError(`예시 작품을 못 열었어요 · ${r.why}`); return }
  const near = r.near
  load(new File([r.text], r.name, { type: 'application/json' }), async (doc) => (near ? nearNotice(wantedCopies(doc), near) : null))
}
