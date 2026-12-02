/**
 * DEMO-01 「결과 → 구조」 작품 파일 짓기(정본 = 이 글 · 결과 = demo-01.cw.json). docs/working/demos/DEMO_01.md
 * 장면: 원기둥 'Tower'(GN 'D1_Tower' · Sides·Height). 결과 화면에서 그 물체를 누르면 → 그것을 만든 실제 GN 노드 → 거기서 값을 고침 → 진짜 Blender가 다시 계산.
 * 쓰는 법(저장소 뿌리): node integrations/artworks/demo-01/project/build_project.ts [--read]
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { blendNodeOf, demoStore, isMain, sceneFor, sha256 } from '../../demo-kit.ts'

const HERE = new URL('.', import.meta.url).pathname
export const BLEND = resolve(HERE, '../blender/demo-01.blend'), SCENE = resolve(HERE, 'demo-01-scene-read.json'), OUT = resolve(HERE, 'demo-01.cw.json')

export function buildDemo01() {
  const d = demoStore('데모 01 — 결과에서 구조로')
  const node = blendNodeOf(sceneFor(BLEND, SCENE), 'demo01')
  d.run('Blender 장면 가져오기: demo-01.blend', [{ type: 'node.add', args: { node, position: { x: 80, y: 400 } } }])
  return { ...d.finish(), nodeId: node.id }
}

if (isMain(import.meta.url)) { const r = buildDemo01(); writeFileSync(OUT, r.json); console.log(JSON.stringify({ out: OUT, sha256: sha256(r.json), ops: r.ops, nodeId: r.nodeId })) }
