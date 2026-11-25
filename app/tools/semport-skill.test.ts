/**
 * SEMPORT-06(AI-EXT-01 · 지시 4절 "일부를 재사용한다" · 5절 "성공한 절차 → Skill 초안·검증(등록은 사람)"): Max에서 옮긴 Pd 원리를 앱 노드에 잇는 절차를
 * **기존 Skill 수명주기**(skill.ts — draft → tested → registered)로. 새 저장소·새 화면 없음. 등급: unit(진짜 문서 편집기·검사 · 진짜 변환기 글).
 * 확인하는 뜻: 하나로 보기 편집(Pd [send cw_out_spread] 값 → 우리 노드)이 남긴 명령 기록으로 도구 초안 · 기록한 작품에서 격리 시험 통과 · AI는 등록 못 함(사람만) ·
 * 다른 작품의 다른 노드 + 그 작품의 Pd 트랙(AIX-4 Pd 원천 역할)에 다시 씀(실행 취소 한 칸) · 트랙이 없으면 거절(이유).
 */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../src/model/seed.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { addTrack } from '../src/model/music-edit.ts'
import { validateProject } from '../src/model/validate.ts'
import { buildOneGraph, PD_SEND_PORT, pdNodeId } from '../src/loop/one-graph.ts'
import { canConnect, planOneEdit } from '../src/loop/one-graph-edit.ts'
import { pdSourceState } from '../src/loop/pd-out.ts'
import { isMeshRead } from '../src/loop/mesh.ts'
import { dryRun, exampleBindings, registerSkill, roleCandidates, skillFromOps, testSkill, type Skill } from '../src/loop/skill.ts'
import type { Project } from '../src/model/types.ts'

const PATCH = execFileSync('python3', ['-I', resolve('../integrations/pd-port/maxpat2pd.py'), resolve('../integrations/pd-port/fixtures/world-lfo.maxpat'), '--fudi'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()
function work(prefix: string): { p: Project; tr: string } {
  const p = createSeedProject(); let k = 0
  const { music, trackId } = addTrack(undefined, 'empty', (pre) => `${prefix}${pre}-${++k}`, 'Pd')
  music.tracks.find((t) => t.id === trackId)!.pd = { patch: PATCH }
  p.music = music
  return { p, tr: trackId }
}
/** 우리 노드 입력 중 Pd 값을 받을 수 있는 첫 자리 */
function target(p: Project, tr: string, not = '') {
  const g = buildOneGraph({ project: p }), from = { node: pdNodeId(tr, 7), port: PD_SEND_PORT }
  for (const n of g.nodes) if (n.id.startsWith('app:')) for (const q of n.ports) if (q.dir === 'in' && !q.synthetic && n.id !== not && canConnect(g, from, { node: n.id, port: q.id }, { project: p }).ok) return { g, from, to: { node: n.id, port: q.id } }
  throw new Error('받을 자리 없음')
}

describe('SEMPORT-06 옮긴 Pd 원리 잇기 → Skill 초안 · 시험 · 사람 등록 · 다른 작품에 다시 쓰기', () => {
  it('기록 → 도구 초안(역할 = 받는 노드) → 격리 시험 통과 → AI 등록 거절 · 사람 등록 → 다른 작품의 다른 노드에 한 칸으로 · Pd 원천도 역할(AIX-4)', () => {
    const A = work('a'), store = createDocumentStore(A.p)
    expect(PATCH).toMatch(/send cw_out_spread;/)
    const t = target(store.getSnapshot().document, A.tr)
    const plan = planOneEdit(t.g, { type: 'connect', from: t.from, to: t.to }, { project: store.getSnapshot().document })
    expect(plan.ok).toBe(true); if (!plan.ok) return
    const tx = { id: 'og-1', label: plan.note, origin: 'user' as const, ops: plan.ops }
    expect(store.dispatch(tx).ok).toBe(true)
    const doc = store.getSnapshot().document
    expect(validateProject(doc)).toEqual([])
    const read = Object.values(doc.composition.nodes).find(isMeshRead)!
    expect(read.external).toEqual({ program: 'pd', path: `/pd/${A.tr}`, chan: 'cw_out_spread' })

    const draft = skillFromOps('옮긴 LFO 원리를 잇기', [tx], A.p, 'tool', 'ai')
    expect(draft.state).toBe('draft'); expect(draft.mode).toBe('tool')
    expect(draft.roles.map((r) => r.from)).toEqual([t.to.node.slice('app:'.length), A.tr]) // 받는 노드 + Pd 원천(트랙 — AIX-4) · 받기 노드·선은 실행마다 새로
    expect(draft.roles[1]).toMatchObject({ role: '$p1', pd: { chan: 'cw_out_spread' } })
    const tested = testSkill(draft, exampleBindings(draft))
    expect(tested.state).toBe('tested'); expect(tested.test?.ok).toBe(true)
    expect('error' in (registerSkill(tested, 'ai') as object)).toBe(true) // AI가 낸 초안은 AI가 등록 못 함
    const tool = registerSkill(tested, 'user') as Skill
    expect(tool.state).toBe('registered')

    // 다른 작품 B: 같은 패치를 넣은 다른 트랙 · 다른 노드를 역할로
    const B = work('b'), sb = createDocumentStore(B.p)
    // B에서 사람이 같은 종류 노드를 하나 더 만듦(역할 모양 = 종류·포트가 맞아야 함 — 다른 종류는 이유와 함께 거절)
    const src = B.p.composition.nodes[t.to.node.slice('app:'.length)]!
    expect(sb.dispatch({ id: 'mk', label: '노드 더하기', origin: 'user', ops: [{ type: 'node.add', args: { node: { ...structuredClone(src), id: 'node-b-other', label: 'B의 다른 노드' }, position: { x: 900, y: 400 } } }] }).ok).toBe(true)
    const other = Object.values(B.p.composition.nodes).find((n) => n.kind !== src.kind)!
    const wrong = dryRun(tool, sb.getCommittedState(), { $1: other.id, $p1: B.tr })
    expect(wrong.ok).toBe(false) // 역할 모양이 안 맞으면 몰래 다른 노드에 하지 않고 거절
    const noTrack = dryRun(tool, sb.getCommittedState(), { $1: 'node-b-other', $p1: A.tr })
    expect(noTrack.ok).toBe(false); if (!noTrack.ok) expect(noTrack.message).toMatch(/Pd 트랙이 없어요/) // A의 트랙은 B에 없음 → 거절(이유)
    const cands = roleCandidates(tool, sb.getSnapshot().document)
    expect(cands.$p1!.map((c) => c.id)).toEqual([B.tr]) // 사람이 고를 Pd 트랙 후보 = [send cw_out_spread]가 있는 트랙
    const r = dryRun(tool, sb.getCommittedState(), { $1: 'node-b-other', $p1: B.tr })
    expect(r.ok).toBe(true); if (!r.ok) return
    expect(sb.dispatch({ id: 'use', label: '도구 쓰기', origin: 'user', ops: r.ops }).ok).toBe(true)
    const bd = sb.getSnapshot().document, readB = Object.values(bd.composition.nodes).find(isMeshRead)!
    expect(validateProject(bd)).toEqual([])
    expect(readB.external).toEqual({ program: 'pd', path: `/pd/${B.tr}`, chan: 'cw_out_spread' }) // B의 트랙을 들음
    expect(pdSourceState(bd, readB.external!.path, 'cw_out_spread')).toBe('ok')
    sb.undo(); expect(Object.values(sb.getSnapshot().document.composition.nodes).some(isMeshRead)).toBe(false) // 실행 취소 한 칸
  })
})
