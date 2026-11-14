/**
 * MAXPAT-FILE-ENTRY-01 — 읽은 .maxpat에서 "작품에 넣을 수 있는 원리 후보"를 찾는 묶음. 등급: unit(fixture A — 실제 Max 저장본·실제 Max 값 아님).
 * 확인하는 뜻: ① 가장 긴 사슬만 후보(앞부분을 따로 세지 않음) ② 후보마다 입력 100개를 **따로 계산한** Max 뜻 모형과 견줌 — 정수 계산을 실수로 바꾼 변형은 반례가 남음
 * ③ 상태·오른쪽 입구는 식으로 옮기지 않고 이유·자리를 남김 ④ 원리 기록이 PK-16 검사기(cleanKnowledge)를 그대로 통과하고 작품에 한 거래로 들어가 그 식대로 값이 나옴
 * ⑤ gen~은 식 소리로 결과 소리에 ⑥ 원본 글은 그대로.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { runExpr } from '../model/expr.ts'
import { applyPrinciple, cleanKnowledge } from './blend-toe-knowledge.ts'
import { firstArtworkProject } from './artwork.ts'
import { soundingExprVoiceIds } from './expr-voice.ts'
import { intakeMaxpat } from './maxpat-capability.ts'
import { COMPARE_INPUTS, chainRecord, genOps, genRecord, maxpatCandidates, type ChainCandidate, type GenCandidate } from './maxpat-candidates.ts'
import { sha256Hex } from './maxpat-source.ts'
import A from './fixtures/maxpat/A-irregular.maxpat?raw'
import broken from './fixtures/maxpat/broken.maxpat?raw'

const analysis = () => { const r = intakeMaxpat(A, 'A-irregular.maxpat'); if (!r.ok) throw new Error(r.error); return r.analysis }
const chain = (c: ReturnType<typeof maxpatCandidates>, target: string) => c.cands.find((x): x is ChainCandidate => x.kind === 'maxpat-chain' && x.target === target)!

describe('MAXPAT-FILE-ENTRY-01 원리 후보', () => {
  it('가장 긴 사슬만 후보 · 입력 100개를 Max 뜻 모형과 견줌 · 상자 하나씩 빼 본 변화', () => {
    const a = analysis(), c = maxpatCandidates(a)
    expect(COMPARE_INPUTS).toHaveLength(100)
    const pitch = chain(c, '/obj-66')
    expect(pitch.rule.steps.map((s) => s.text)).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof', 'ftom'])
    expect(pitch.cmp).toMatchObject({ n: 100, same: 100 })
    expect(pitch.contributions).toHaveLength(5)
    // 그 사슬의 앞부분(…→ mtof 까지 등)은 따로 후보가 아니다
    const chains = c.cands.filter((x) => x.kind === 'maxpat-chain')
    expect(chains.filter((x) => x.rule.input.path === pitch.rule.input.path)).toHaveLength(1)
    expect(c.scanned).toBe(c.total); expect(c.more).toBe(0)
  })
  it('정수 계산(/ 2)은 Max 뜻 그대로 옮기고, 실수로 바꾼 변형은 같지 않다고 반례와 함께 남긴다', () => {
    const half = chain(maxpatCandidates(analysis()), '/obj-18')
    expect(half.cmp.same).toBe(100)
    expect(half.float).not.toBeNull()
    expect(half.float!.cmp.same).toBeLessThan(50); expect(half.float!.cmp.counterexamples.length).toBeGreaterThan(0)
  })
  it('상태 있는 물체·오른쪽 입구로 인자가 바뀌는 상자는 후보가 아니고 이유와 자리가 남는다 · 숫자 상자·빈 상자는 거절 목록을 채우지 않는다', () => {
    const c = maxpatCandidates(analysis())
    const why = (at: string) => c.refused.find((r) => r.at === at)?.why ?? ''
    expect(why('/obj-32')).toContain('상태'); expect(why('/obj-21')).toContain('2번째 입구')
    expect(c.cands.some((x) => x.target === '/obj-32' || x.target === '/obj-21')).toBe(false)
    expect(c.refused.some((r) => /숫자 상자|들어오는 선이 없어요/.test(r.why))).toBe(false)
    expect(c.refused.some((r) => r.at === '/obj-56')).toBe(false) // gen~은 식 소리 후보
  })
  it('원리 기록은 PK-16 검사기를 통과 · 작품에 한 거래로 들어가 그 식대로 값이 나온다 · 디스크 지문을 주면 그것을 출처로', () => {
    const a = analysis(), c = maxpatCandidates(a), half = chain(c, '/obj-18')
    const rec = chainRecord(a, half, 'exact', 5, 'f'.repeat(64))
    expect(cleanKnowledge(rec)).not.toBeNull()
    expect(rec.sourceArtifactHash).toBe('f'.repeat(64)); expect(rec.origin).toMatchObject({ app: 'max', kind: 'maxpat-chain' })
    expect(rec.evidence.some((e) => e.grade === 'UNAVAILABLE' && e.environment.includes('실제 Max'))).toBe(true) // 실제 Max 비교는 안 했다고 남음
    expect(rec.alternativeExplanations.join(' ')).toContain('실수로 계산하는 변형')
    expect(chainRecord(a, half, 'exact', 5).sourceArtifactHash).toBe(sha256Hex(A)) // 디스크 지문이 없으면 읽은 글의 지문
    const tx = applyPrinciple(rec, { nodeId: 'n-max' }); if ('error' in tx) throw new Error(tx.error)
    const p0 = firstArtworkProject(), r = executeTransaction({ document: p0, revision: 0 }, tx); if (!r.ok) throw new Error(r.error.message)
    const n = r.state.document.composition.nodes['n-max']!
    expect(n.label).toContain('Max 원리'); expect(n.tags).toContain(`principle:${rec.principleId}`)
    const src = rec.mathOrAlgorithm!.source
    for (const x of [7, 8, -3, -4]) expect(runExpr(src, x, 0, 0, 0, 0, new Float64Array(8)).value).toBe(Math.trunc(Math.trunc(x) / 2)) // Max 정수 나눗셈(0 쪽으로)
    // 실수 변형을 고르면 본문이 그 식 · 정확 옮기기는 "다른 설명"으로
    const fl = chainRecord(a, half, 'float', 5)
    expect(fl.mathOrAlgorithm!.source).toBe(half.float!.rule.source); expect(fl.counterexamples.length).toBeGreaterThan(0)
  })
  it('gen~ 상자는 식 소리 후보 → 결과 소리에 한 거래로 꽂힌다', () => {
    const a = analysis(), g = maxpatCandidates(a).cands.find((x): x is GenCandidate => x.kind === 'gen')!
    expect(g.target).toBe('/obj-56')
    const { rec, gen } = genRecord(a, g, 'captured', 9)
    expect(cleanKnowledge(rec)).not.toBeNull(); expect(rec.origin.kind).toBe('gen')
    const p0 = firstArtworkProject(), ops = genOps(p0, g, gen, 'n-gen', rec.principleId); if ('error' in ops) throw new Error(ops.error)
    const r = executeTransaction({ document: p0, revision: 0 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message)
    expect(soundingExprVoiceIds(r.state.document)).toContain('n-gen')
  })
  it('깨진 파일은 읽지 않고 이유를 말한다 · 원본 글은 그대로', () => {
    const before = sha256Hex(A); maxpatCandidates(analysis()); expect(sha256Hex(A)).toBe(before)
    const r = intakeMaxpat(broken, 'broken.maxpat'); expect(r.ok).toBe(false)
  })
})
