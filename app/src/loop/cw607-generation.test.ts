// CW-607: 뜯어 다른 작품에 옮긴 것이 "결과 출력만 복제"가 아니라 계산 규칙(노드·식·매개변수)인지, 저장 파일만으로 가릴 수 있는가. 등급 unit(저장 파일 왕복 · 앱 없음).
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { firstArtworkProject } from './artwork.ts'
import { aiCanvasProject } from './templates.ts'
import { extractRule } from './object.ts'
import { closureOf } from './closure.ts'
import { buildFragmentPaste } from './cut.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { generationProof, generationText } from './generation-proof.ts'

describe('CW-607 생성 구조가 남았는지 제3자가 가릴 수 있다', () => {
  it('작품 1의 3D 표면 규칙을 다른 작품에 옮기고 저장·다시 읽어도: 옮긴 노드는 모두 규칙(종류·매개변수) · 기록 재생 0 · 어디서 왔는지 꼬리표', () => {
    const a = firstArtworkProject(), json = extractRule(a, [FORM]), closure = closureOf(a, [FORM], json, 1)
    const b = aiCanvasProject('옮길 곳')
    const paste = buildFragmentPaste(b, json, {}, 'm1', [], { closure, lineage: closure.lineage })
    const r = executeTransaction({ document: b, revision: 0 }, { id: 't', label: '붙이기', origin: 'user', ops: paste.ops })
    if (!r.ok) throw new Error(r.error.message)
    const back = parseProject(serializeProject(r.state.document))
    if (!back.ok) throw new Error(back.error.message)
    const g = generationProof(back.document)
    expect(g.transplanted).toBeGreaterThanOrEqual(1)
    expect(g.transplantedReplay).toBe(0)
    const form = g.rows.find((x) => x.nodeId === paste.idOf.get(FORM))!
    expect(form).toMatchObject({ how: 'rule' })
    expect(form.detail).toMatch(/3D 형태\(표면 계산\) · 매개변수 \d+개/)
    expect(form.lineage).toContain(a.id)
    expect(generationText(g)).toMatch(/옮겨 온 노드 \d+개\(그중 기록 재생 0개\)/)
  })
  it('기록 재생 노드(뜯은 재료)는 규칙으로 세지 않고 "기록값"이라고 말함', () => {
    const p = aiCanvasProject('재생'), c = p.composition
    const n = { ...structuredClone(Object.values(firstArtworkProject().composition.nodes).find((x) => x.kind === 'source')!), id: 'mat', label: '뜯은 움직임', params: [], code: undefined, material: { kind: 'motion', samples: [1, 1.2, 0.8], seconds: 1 } } as never
    c.nodes.mat = n; c.nodeOrder.push('mat')
    const row = generationProof(p).rows.find((x) => x.nodeId === 'mat')!
    expect(row.how).toBe('replay')
    expect(row.detail).toMatch(/기록값/)
  })
})
