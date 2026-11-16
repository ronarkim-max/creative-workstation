import { useEffect } from 'react'
import type { Project } from '../model/types.ts'
import { availableAIGroups, type AIGroupId } from './ai-groups.ts'
import { nodeContext } from '../loop/ai-collab.ts'
import { aiCollabBus } from './ai-collab-bus.ts'
import { AskAIButton } from './ai-collab-host.tsx'

/**
 * AI-GROUP-ANY(R3 — "특정 노드 가정 제거"): 구조 화면 아래의 "AI 조정" 단추들. 전에는 입자·FM 두 노드 이름에 묶인 단추 둘이
 * 늘 보였고, 그 노드가 없는 작품에서는 눌러야 오류가 났다. 이제 이 작품에 실제로 있는 묶음 + 고른 노드(아무 종류)만 보인다.
 * AI-COLLAB-01: 고른 노드는 "AI와 함께"(항목별 검토·부분 채택·활동 기록)로도 — 단축키 Ctrl+I도 이 노드를 엶.
 */
export function ContextAIActions({ project, selectedId, onRequest }: { project: Project; selectedId: string | null; onRequest: (id: AIGroupId) => void }) {
  const groups = availableAIGroups(project, selectedId)
  const node = selectedId ? project.composition.nodes[selectedId] : undefined
  useEffect(() => {
    aiCollabBus.setFocus('structure', selectedId ? (doc) => nodeContext(doc, selectedId) : null)
  }, [selectedId])
  return <div className="context-ai-actions">
    {groups.map((g) => <button key={g.id} onClick={() => onRequest(g.id)} title="이 값들만 AI에게 맡겨요 — 제안은 검토하거나 실행 취소로 되돌려요">{g.button}</button>)}
    {node && node.params.length > 0 && <AskAIButton where={`구조 노드 ${node.label}`} make={(doc) => nodeContext(doc, node.id)} label="AI와 함께" />}
    {!groups.length && <small className="muted" data-testid="context-ai-empty">노드를 고르면 그 노드의 값을 AI에게 맡길 수 있어요</small>}
  </div>
}
