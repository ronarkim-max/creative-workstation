/**
 * JS-BOX-01: 자유 코드 노드(조절값용). 값은 격리 상자(app/js-box-*)가 다른 스레드에서 계산해 한 바퀴 늦게 준다 — 이 층은 "그 노드인가"와 새 노드 모양만 안다.
 * 계산은 바깥 입력처럼 다룬다: 그래프 계산(control-graph)은 살아 있는 값(live)만 읽고, 없으면 0. 다시 돌려 같은 값이 나온다고 말하지 않는다(effects에 random).
 */
import type { GraphNode } from '../model/types.ts'
import { JS_BOX_START } from '../model/js-box.ts'

export const isJsBox = (n: GraphNode | undefined): n is GraphNode & { js: { source: string } } => !!n && n.kind === 'mapper' && !!n.js && !n.code
export function jsBoxNode(id = 'node-js', source: string = JS_BOX_START): GraphNode {
  return { id, kind: 'mapper', label: '자유 코드(JS · 격리 상자)', mock: false, effects: ['stateful', 'reads-time', 'random'], js: { source }, tags: ['js-box'],
    ports: [{ id: 'in', label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Value', direction: 'out', domain: 'control' }],
    params: [], feedthrough: [] }
}
