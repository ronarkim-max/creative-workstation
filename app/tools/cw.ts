/**
 * 작품 파일 CLI (품질 감사 Q-14 첫 조각): GUI와 **같은 함수**로 작품을 읽고 검사한다. 쓰기는 하지 않는다(읽기 전용).
 *   node tools/cw.ts check <작품.json>   — 열기 검사(앱의 "열기"와 같은 parseProject)
 *   node tools/cw.ts plan  <작품.json>   — 무엇이 실제로 무엇을 움직이는지(구조 화면 표시와 같은 plan)
 *   --json 을 붙이면 기계가 읽는 JSON
 * 끝 코드: 0 성공 · 1 작품 문제 · 2 사용법/파일 문제
 */
import { readFileSync } from 'node:fs'
import { parseProject } from '../src/model/session.ts'
import { plan, planText } from '../src/loop/plan.ts'

const [cmd, file, ...rest] = process.argv.slice(2)
const json = rest.includes('--json')
if ((cmd !== 'check' && cmd !== 'plan') || !file) {
  console.error('사용법: node tools/cw.ts check|plan <작품.json> [--json]')
  process.exit(2)
}
let text: string
try { text = readFileSync(file, 'utf8') } catch (e) { console.error(`파일을 읽을 수 없어요: ${(e as Error).message}`); process.exit(2) }
const parsed = parseProject(text)
if (!parsed.ok) {
  if (json) console.log(JSON.stringify({ ok: false, error: parsed.error }))
  else console.error(`열 수 없는 작품: ${parsed.error.message}`)
  process.exit(1)
}
if (cmd === 'check') {
  const c = parsed.document.composition
  console.log(json ? JSON.stringify({ ok: true, nodes: c.nodeOrder.length, edges: c.edgeOrder.length }) : `열 수 있는 작품 · 노드 ${c.nodeOrder.length}개 · 연결 ${c.edgeOrder.length}개`)
} else {
  const p = plan(parsed.document)
  console.log(json ? JSON.stringify(p, null, 2) : planText(p))
}
