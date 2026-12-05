/**
 * DEMO-03 「AI와 사람이 같은 작품」 작품 파일 짓기(정본 = 이 글 · 결과 = demo-03.cw.json). docs/working/demos/DEMO_03.md
 * 입자 시뮬레이션(그림) → 정렬도 → FM 소리(변조). AI에게 "입자를 모으고 음을 높여"라고 부탁 → 항목별 후보 → 사람이 고른 것만 채택 → 실행 취소 한 칸.
 * 쓰는 법(저장소 뿌리): node integrations/artworks/demo-03/project/build_project.ts
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { demoStore, isMain, sha256 } from '../../demo-kit.ts'
import { template } from '../../../../app/src/loop/templates.ts'

const HERE = new URL('.', import.meta.url).pathname
export const OUT = resolve(HERE, 'demo-03.cw.json')
export const SIM = 'node-d3-particles', FM = 'node-d3-fm'

export function buildDemo03() {
  const d = demoStore('데모 03 — AI와 사람이 같은 작품')
  const sim = { ...template('sim'), id: SIM, label: '입자 무리' }
  const fm = { ...template('audio'), id: FM, label: '입자 소리(FM)' }
  d.run('입자 무리 → 그림 · 정렬도 → FM 소리', [
    { type: 'node.add', args: { node: sim, position: { x: 200, y: 300 } } },
    { type: 'node.add', args: { node: fm, position: { x: 520, y: 420 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d3-sim-img', source: { nodeId: SIM, portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d3-sim-fm', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: FM, portId: 'mod' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d3-fm-out', source: { nodeId: FM, portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } } } },
  ])
  return d.finish()
}

if (isMain(import.meta.url)) { const r = buildDemo03(); writeFileSync(OUT, r.json); console.log(JSON.stringify({ out: OUT, sha256: sha256(r.json), ops: r.ops })) }
