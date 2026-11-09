/**
 * PK-15 종료 조건 쪽(BUILD_SPEC PK-15 "A 외부에서 이해·검증하고 B 다른 작품의 소리/시각 모듈에 변형 적용" · §15 6~8 · §16).
 * 등급: unit(fixture A·B — 실제 Max·실제 소리 출력 아님). 확인하는 뜻:
 *  - 조각 = 실제 구조 그대로 + 경계(입구·출구·이름 길·상태·필요 파일) + 출처(SHA-256) + 담은 것/못 담은 것.
 *  - B 작품(CW-007 기준 작품 B)에 옮긴 식을 **그림 입력**에 꽂으면 그 입력의 값 = 옮긴 식(B의 실제 신호로) · gen 코드를 소리로 꽂으면 결과에 소리가 이어짐.
 *  - Max 쪽으로: 조각 → 새 .maxpat 글 → 다시 읽으면 같은 구조·같은 식(입구·출구가 붙어 다른 Max 작품의 추상화로 쓸 수 있음).
 *  - 원본 A 글·지문 그대로 · 원본 쓰기는 거래로 계획만, 켜지지 않음.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { parseProject } from '../model/session.ts'
import { advance } from './external-transaction.ts'
import { controlAt } from './control-graph.ts'
import { soundingExprVoiceIds } from './expr-voice.ts'
import { MAXPAT_WRITE_ENABLED, fragmentToMaxpat, intakeMaxpat, maxpatKnowledge, maxpatLibraryEntry, planMaxpatWrite, readMaxpatLibraryEntry, tearMaxpat, transplantGenOps, transplantRuleOps } from './maxpat-capability.ts'
import { compareRule, genToExpr, ruleFromMaxpat, type MaxpatRule } from './maxpat-rule.ts'
import { sha256Hex } from './maxpat-source.ts'
import { runExpr } from '../model/expr.ts'
import A from './fixtures/maxpat/A-irregular.maxpat?raw'
import voice from './fixtures/maxpat/voice.maxpat?raw'
import bJson from '../../fixtures/benchmarks/B-capture-transplant.v3.json?raw'

const A_SHA = sha256Hex(A)
const intake = () => { const r = intakeMaxpat(A, 'A-irregular.maxpat', { 'voice.maxpat': voice }); if (!r.ok) throw new Error(r.error); return r.analysis }
const rule = (path: string, mode: 'exact' | 'float' = 'exact', a = intake()): MaxpatRule => { const r = ruleFromMaxpat(a, path, mode); if ('error' in r) throw new Error(r.error); return r }
const loadB = () => { const r = parseProject(bJson); if (!r.ok) throw new Error(r.error.message); return r.document }
const apply = (p: ReturnType<typeof loadB>, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'pk15', label: 'Max에서 옮김', origin: 'user', ops }); if (!r.ok) throw new Error(JSON.stringify(r.error)); return r.state.document }

describe('PK-15 조각: 실제 구조 + 경계 + 출처', () => {
  it('scale→mtof 상자 넷: 밖에서 오던 입구(pitch) · 밖으로 가던 출구(flonum·s freq) · 담은 것/못 담은 것', () => {
    const a = intake()
    const f = tearMaxpat(a, '/', ['/obj-11', '/obj-12', '/obj-13'], '/obj-14', { id: 'frag-1', now: 5 })
    expect(f.executableGraph.boxes.map((b) => b.text)).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof'])
    expect(f.executableGraph.lines).toHaveLength(3)
    expect(f.boundary.inputs).toEqual([{ box: '/obj-11', port: 0, other: '/obj-10', otherText: 'flonum' }])
    expect(f.boundary.outputs.map((o) => o.otherText)).toEqual(['flonum', 's freq'])
    expect(f.provenance).toEqual([{ file: 'A-irregular.maxpat', sha256: A_SHA, patcher: '/', boxIds: ['obj-11', 'obj-12', 'obj-13', 'obj-14'], tornAt: 5 }])
    expect(f.sourceVersion).toBe('Max 9.0.7')
    expect(f.fidelity.missing[0]).toContain('실행 중 값')
    // 조각을 고쳐도 분석(원본 읽기)은 그대로
    f.executableGraph.boxes[1]!.text = '* 9'
    expect(a.source.root.boxes.find((b) => b.id === 'obj-12')!.text).toBe('* 0.5')
  })
  it('send를 넣으면 이름 길 경계(받는 곳이 조각 밖) · gen~ 상자는 코드·History 상태까지 · poly~는 목소리 파일 의존', () => {
    const a = intake()
    const f = tearMaxpat(a, '/', ['/obj-14'], '/obj-16', { id: 'f2', now: 1 })
    expect(f.boundary.buses).toEqual([{ name: 'freq', domain: 'control', side: 'send', outside: ['/obj-64'] }])
    const g = tearMaxpat(a, '/', [], '/obj-56', { id: 'f3', now: 1 })
    expect(g.codeAssets.map((c) => c.lang)).toEqual(['genexpr'])
    expect(g.boundary.state.map((s) => s.cls)).toEqual(['gen~', 'gen History', 'gen History'])
    const v = tearMaxpat(a, '/', [], '/obj-60', { id: 'f4', now: 1 })
    expect(v.boundary.resources.map((d) => [d.name, d.status])).toEqual([['voice.maxpat', 'provided']])
    expect(() => tearMaxpat(a, '/', ['/obj-40/obj-2'], '/obj-14', { id: 'x', now: 1 })).toThrow(/한 패치 안/)
  })
})

describe('PK-15 다른 작품 B에 변형 적용(규칙 이식 — 출력 복사 아님)', () => {
  it('Max 소리 높이 규칙 → B의 그림(입자 움직임) 입력: 그 입력 값 = 옮긴 식(B의 바람 신호로), 한 거래', () => {
    const r = rule('/obj-14'), B = loadB()
    const B2 = apply(B, transplantRuleOps(r, { id: 'node-max-pitch', from: { nodeId: 'node-sensor-noise', portId: 'out' }, to: { nodeId: 'node-particle-motion', portId: 'motion' } }))
    expect(B2.composition.nodes['node-max-pitch']!.code).toEqual({ lang: 'expr', source: r.source })
    for (const t of [0.5, 1.7, 3.2, 6.9]) {
      const wind = controlAt(B2, 'node-mapper', 'in', t) // 같은 바람 신호(센서 → Mapper 입력)
      expect(controlAt(B2, 'node-particle-motion', 'motion', t)).toBeCloseTo(runExpr(r.source, wind, t).value, 9)
      expect(controlAt(B2, 'node-particle-motion', 'motion', t)).toBeGreaterThan(100) // mtof 쪽 값(약 130 Hz) — 0끼리 같은 것이 아님
    }
    // 사람이 옮긴 식을 직접 고쳐 변형(* 0.5 → * 2에 해당) — 원본 Max는 그대로
    const edited = r.source.replace('* 0.5', '* 2')
    expect(edited).not.toBe(r.source)
    expect(sha256Hex(A)).toBe(A_SHA)
  })
  it('gen~ 혼돈 목소리 → B의 결과 소리 입력(우리 식 소리, 샘플마다) — 결과까지 이어짐', () => {
    const a = intake(), g = genToExpr(a.code.find((c) => c.lang === 'genexpr')!.code!)
    if ('error' in g) throw new Error(g.error)
    const B2 = apply(loadB(), transplantGenOps(loadB(), g, { id: 'node-gen-voice', label: 'logistic 목소리' }))
    expect(soundingExprVoiceIds(B2)).toContain('node-gen-voice')
    expect(B2.composition.nodes['node-gen-voice']!.code!.source).toBe(g.source)
  })
})

describe('PK-15 Max 쪽으로: 조각 → 새 .maxpat(원본 아님)', () => {
  it('다시 읽으면 같은 상자·연결 + 입구/출구 · 같은 식(입력이 inlet) · 원본 A 지문 그대로', () => {
    const a = intake()
    const f = tearMaxpat(a, '/', ['/obj-11', '/obj-12', '/obj-13'], '/obj-14', { id: 'frag', now: 1 })
    const text = fragmentToMaxpat(f, a.source.appversion)
    const b = intakeMaxpat(text, 'frag.maxpat'); if (!b.ok) throw new Error(b.error)
    const boxes = b.analysis.source.root.boxes
    expect(boxes.filter((x) => x.maxclass === 'newobj').map((x) => x.text)).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof'])
    expect(boxes.filter((x) => x.maxclass === 'inlet').length).toBe(1)
    expect(boxes.filter((x) => x.maxclass === 'outlet').length).toBe(1) // 같은 출구(mtof 0번)에서 둘로 가던 것 = 출구 하나
    const back = rule('/obj-14', 'exact', b.analysis)
    expect(back.source).toBe(rule('/obj-14').source)
    expect(back.input.path).toBe('/cw-in-1')
    expect(b.analysis.source.issues).toEqual([])
    expect(sha256Hex(A)).toBe(A_SHA)
    expect(b.analysis.source.sha256).not.toBe(A_SHA)
  })
  it('하위 패치·gen~ 상자도 통째로 옮겨짐(코드 글자 그대로)', () => {
    const a = intake()
    const text = fragmentToMaxpat(tearMaxpat(a, '/', ['/obj-40'], '/obj-56', { id: 'x', now: 1 }))
    const b = intakeMaxpat(text, 'x.maxpat'); if (!b.ok) throw new Error(b.error)
    expect(b.analysis.code.find((c) => c.lang === 'genexpr')!.code).toBe(a.code.find((c) => c.lang === 'genexpr')!.code)
    expect(b.analysis.deps.map((d) => d.kind).sort()).toEqual(['gen', 'subpatcher'])
  })
})

describe('PK-15 라이브러리 항목(요청 — 모양·다시 읽기만): 새 .maxpat 글 + 출처, 다시 읽을 때 같은 검사', () => {
  it('JSON으로 저장 → 다시 읽기 = 같은 구조 · 깨진/조작된 항목은 버림', () => {
    const a = intake(), f = tearMaxpat(a, '/', ['/obj-11', '/obj-12', '/obj-13'], '/obj-14', { id: 'lib-1', now: 7 })
    const e = maxpatLibraryEntry(f, '소리 높이 규칙')
    const back = readMaxpatLibraryEntry(JSON.parse(JSON.stringify(e)))
    if (!back) throw new Error('읽지 못함')
    expect(back.entry).toEqual(e)
    expect(rule('/obj-14', 'exact', back.analysis).source).toBe(rule('/obj-14').source)
    expect(readMaxpatLibraryEntry({ ...e, text: '{"patcher":' })).toBeNull()
    expect(readMaxpatLibraryEntry({ ...e, origin: { ...e.origin, sha256: 'zz' } })).toBeNull()
    expect(readMaxpatLibraryEntry({ ...e, kind: 'external' })).toBeNull()
    expect(readMaxpatLibraryEntry({ ...e, fidelity: { captured: [1] } })).toBeNull()
  })
})

describe('PK-15 원리 기록(§15.2)과 원본 쓰기(§16 · 꺼짐)', () => {
  it('검증된 것과 짐작을 나눔 · 실수 변형의 반례를 다른 설명으로 남김 · 실제 Max 확인은 UNKNOWN', () => {
    const a = intake(), r = rule('/obj-18'), f = tearMaxpat(a, '/', [], '/obj-18', { id: 'fd', now: 1 })
    const xs = Array.from({ length: 100 }, (_, i) => i - 50)
    const alt = rule('/obj-18', 'float')
    const k = maxpatKnowledge(a, f, r, compareRule(a, r, '/obj-18', xs), 9, { rule: alt, cmp: compareRule(a, alt, '/obj-18', xs) })
    expect(k.evidence.map((e) => e.grade)).toEqual(['SOURCE_VERIFIED', 'RECONSTRUCTED', 'EXPERIMENT_SUPPORTED', 'UNKNOWN'])
    expect(k.counterexamples).toEqual([])
    expect(k.alternativeExplanations[0]).toMatch(/실수로 계산하는 변형.*100개 중 (\d+)개 같음/)
    expect(k.sourceArtifactHash).toBe(A_SHA)
    expect(k.linkedFragmentIds).toEqual(['fd'])
  })
  it('원본 .maxpat 쓰기: 거래로 계획만(사본·사람 승인 먼저) — MAXPAT_WRITE_ENABLED=false라 적용할 길 없음', () => {
    const a = intake()
    const plan = planMaxpatWrite(a, [{ path: '/obj-12', text: '* 0.7' }], { id: 'tx-1', fileRef: 'C:/Users/x/irregular/A-irregular.maxpat', now: 1, target: 'user-file' })
    expect(MAXPAT_WRITE_ENABLED).toBe(false)
    expect(plan.enabled).toBe(false)
    expect(plan.diff).toEqual([{ path: '/obj-12', before: '* 0.5', after: '* 0.7' }])
    expect(plan.tx.target).toEqual({ engine: 'max', kind: 'user-file', ref: 'C:/Users/x/irregular/A-irregular.maxpat' })
    const t = advance(plan.tx, { type: 'check', now: {}, at: 2 })
    expect(t.phase).toBe('prepared')
    expect(t.log.at(-1)!.detail).toContain('사본 먼저')
    expect(() => planMaxpatWrite(a, [{ path: '/nope', text: 'x' }], { id: 'tx-2', fileRef: 'f', now: 1, target: 'copy' })).toThrow()
  })
})
