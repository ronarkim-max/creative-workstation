import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

/**
 * UI-001-T01 기술 스택 확인용 캔버스.
 *
 * React Flow가 이 툴체인(Vite + React 19 + TS 7)에서 렌더·zoom/pan 되는지만 확인한다.
 * 작품 모델(ProjectState)이 아니며, UI-001-T02에서 React와 분리된 모델로 대체된다.
 */
const stackCheckNodes: Node[] = [
  { id: 'stack-check-a', position: { x: 0, y: 0 }, data: { label: 'Stack check A (placeholder)' } },
  { id: 'stack-check-b', position: { x: 260, y: 90 }, data: { label: 'Stack check B (placeholder)' } },
]

const stackCheckEdges: Edge[] = [
  { id: 'stack-check-a->b', source: 'stack-check-a', target: 'stack-check-b' },
]

export function StackCheckCanvas() {
  return (
    <section className="stack-check" aria-label="기술 스택 확인 캔버스">
      <p className="stack-check-note">
        임시 화면: 노드 에디터 라이브러리 렌더 확인용입니다. 작품 데이터가 아닙니다.
      </p>
      <div className="stack-check-canvas">
        <ReactFlow
          defaultNodes={stackCheckNodes}
          defaultEdges={stackCheckEdges}
          fitView
          // 노드가 적을 때 fitView가 maxZoom(기본 2)까지 확대해 과도하게 커지는 것을 방지
          fitViewOptions={{ maxZoom: 1 }}
          colorMode="dark"
        >
          <Background />
          <Controls />
        </ReactFlow>
      </div>
    </section>
  )
}
