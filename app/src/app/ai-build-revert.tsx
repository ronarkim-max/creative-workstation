/**
 * D7 AI 카드 되돌리기(명세 D7 2절): 첫 짓기 뒤에 사람이 고친 것이 있으면 Ctrl+Z 대신 'AI가 지은 것만 되돌리기' — 같은 작품 기록의 새 칸 하나.
 * 부딪히면 이유를 카드에 그대로 보이고(강제 없음), 사람이 '그 뒤 편집도 함께'를 고를 때만 함께 되돌린다.
 */
import { useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { firstBuildEntries, revertFirstBuild } from './ai-first-build.ts'

export function AIBuildRevert({ store, start, buildRevision, onDone }: { store: DocumentStore; start: { doc: unknown } | null; buildRevision: number; onDone: () => void }) {
  const [why, setWhy] = useState<{ text: string; later: string[] } | null>(null)
  const ids = firstBuildEntries(store, start, buildRevision)
  if (!ids.length) return null
  const go = (includeLater: boolean) => {
    const r = revertFirstBuild(store, ids, includeLater)
    if (r.ok) { setWhy(null); onDone(); return }
    setWhy({ text: r.error.message, later: r.plan?.choices.includes('include-later') ? r.plan.conflicts.map((c) => c.why) : [] })
  }
  return <>
    <button onClick={() => go(false)} title="뒤에 사람이 고친 것은 그대로 두고 AI가 지은 칸만 거꾸로 — 새 칸 하나(Ctrl+Z로 다시 돌아옴)">AI가 지은 것만 되돌리기(뒤 편집 유지)</button>
    {why && <div role="alert" aria-label="AI 되돌리기 못 함" className="ai-build-why">
      <p>{why.text}</p>
      {why.later.length > 0 && <><ul>{why.later.map((w, k) => <li key={k}>{w}</li>)}</ul>
        <button onClick={() => go(true)}>그 뒤 편집 {why.later.length}개도 함께 되돌리기</button> <button onClick={() => setWhy(null)}>그대로 두기</button></>}
    </div>}
  </>
}
