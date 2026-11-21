/**
 * AI-BLEND-KEEP-01(R4 남은 일 5번 · FIX-OR-FEATURE-01 '코드로' — 사용자 사전 구두 승인 11-22 00:55): AI가 Blender MCP(execute_code)로 고친 앱 안 Blender 장면이
 * 작품 기록에 안 남아 다시 열면 사라지던 결함.
 * 원인: 작품은 사본 이름 + 편집 기록만 기억하고(model/blend.ts '기록 = 진실'), MCP 고침은 사이드카 메모리 장면만 바꿈 → 작품을 다시 열거나 사이드카가 다시 켜지면
 *   사본을 열고 기록을 다시 적용 = AI가 지은 것이 없음.
 * 고침: AI 부름이 끝나면 기록에 없는 MCP 고침이 있는지 묻고(사이드카 dirty), 있으면 지금 장면을 **새** 앱 관리 사본으로 떠 둔 뒤(원본·예전 사본은 그대로)
 *   작품 명령 `blend.keep` 한 칸으로 그 사본을 장면 노드에 기록한다. 실행 취소 = 예전 사본 + 예전 기록(장면도 MCP 고침 전으로) · 첫 짓기 카드의 '실행 취소' = 빈 작품.
 */
import type { DocumentStore } from '../model/history.ts'
import { isBlendNode } from '../model/blend.ts'
import { blendSync } from './blend-client.ts'
import { aiBuild } from './ai-build-progress.ts'

export type KeepResult = { kept: true; nodeId: string; copy: string } | { kept: false; why: string } | null

/** 열린 장면에 기록에 없는 MCP 고침이 있으면 새 사본으로 떠 둬 작품에 한 칸으로. null = 남길 것 없음(장면 없음 · 고침 없음) */
export async function keepAiScene(store: DocumentStore, label: string = 'AI가 Blender MCP로 고친 3D 장면을 작품에 남김'): Promise<KeepResult> {
  const id = blendSync.owner()
  if (!id || !isBlendNode(store.getCommittedState().document.composition.nodes[id])) return null
  const snap = await blendSync.snapshot(id)
  if (!snap) return null
  if (!snap.ok) return { kept: false, why: snap.why }
  const n = store.getCommittedState().document.composition.nodes[id]
  // 떠 두는 동안 사람이 그 장면을 고쳤거나 노드가 빠졌으면 넣지 않음(떠 둔 사본에 그 편집이 들어갔는지 모름) — 메모리 장면은 그대로, 다음 부름 끝에 다시
  if (!isBlendNode(n) || JSON.stringify([n.blend.asset.copy, n.blend.edits]) !== snap.at) return { kept: false, why: '떠 두는 동안 장면이 바뀌었어요' }
  const r = store.dispatch({ id: `blend-keep-${Date.now().toString(36)}`, label, origin: 'ai', ops: [{ type: 'blend.keep', args: { nodeId: id, copy: snap.copy, sha256: snap.sha256 } }] })
  return r.ok ? { kept: true, nodeId: id, copy: snap.copy } : { kept: false, why: r.error.message }
}

/** 첫 짓기 카드가 '지었음'으로 뜬 뒤: 떠 두고 카드의 판 번호를 맞춤(카드의 '실행 취소' 단추는 그 판일 때만 보임) · 결과를 카드에 한 줄 */
export async function keepAfterFirstBuild(store: DocumentStore, note = '3D: AI가 MCP로 고친 장면을 작품에 남김(새 사본)', label?: string): Promise<KeepResult> {
  const rev = store.getSnapshot().committedRevision
  const k = await keepAiScene(store, label)
  const s = aiBuild.get()
  if (!k || s.status !== 'applied' || s.revision !== rev) return k // 카드가 닫혔거나 다른 짓기 — 건드리지 않음
  if (k.kept) aiBuild.set({ ...s, revision: store.getSnapshot().committedRevision, summary: s.summary.includes(note) ? s.summary : `${s.summary} · ${note}` })
  else aiBuild.set({ ...s, problems: [...s.problems, `3D: AI가 MCP로 고친 장면을 작품에 남기지 못했어요 — 다시 열면 사라질 수 있어요(${k.why.slice(0, 80)})`] })
  return k
}
