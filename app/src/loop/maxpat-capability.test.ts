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
import { MAXPAT_WRITE_ENABLED, compareRuntimeOnIntake, fragmentToMaxpat, genFromBox, genKnowledge, intakeMaxpat, maxpatKnowledge, maxpatLibraryEntry, planMaxpatWrite, readMaxpatKnowledge, readMaxpatLibraryEntry, tearMaxpat, transplantGenOps, transplantRuleOps } from './maxpat-capability.ts'
import { compareRule, genToExpr, ruleFromMaxpat, type MaxpatRule } from './maxpat-rule.ts'
import { EPL_SOURCE_EXPERIMENTS, cleanKnowledge } from './blend-toe-knowledge.ts'
import { PORT_STATE_DEFAULT } from './port-state.ts'
import { renderExprVoice } from './expr-voice.ts'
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
  it('PK-16과 같은 기록 모양(cleanKnowledge 통과) · 검증된 것과 짐작을 나눔 · 우리 모형 위 비교는 RECONSTRUCTED · 실수 변형의 반례 · 실제 Max 확인은 UNAVAILABLE', () => {
    const a = intake(), r = rule('/obj-18'), f = tearMaxpat(a, '/', [], '/obj-18', { id: 'fd', now: 1 })
    const xs = Array.from({ length: 100 }, (_, i) => i - 50)
    const alt = rule('/obj-18', 'float')
    const k = maxpatKnowledge(a, f, r, compareRule(a, r, '/obj-18', xs), 9, { rule: alt, cmp: compareRule(a, alt, '/obj-18', xs) })
    expect(k.evidence.map((e) => e.grade)).toEqual(['SOURCE_VERIFIED', 'RECONSTRUCTED', 'RECONSTRUCTED', 'UNAVAILABLE'])
    expect(k.evidence.map((e) => e.operation)).toEqual(['read-structure', 'translate(exact)', 'reconstruction-compare', 'compare-observed'])
    expect(k.evidence.some((e) => e.grade === 'EXPERIMENT_SUPPORTED')).toBe(false) // 사본 실험 꺼 둠(PK16-Q3) — 실험 등급은 만들지 않음
    expect(k.counterexamples).toEqual([])
    expect(k.mathOrAlgorithm).toEqual({ lang: 'expr', source: r.source })
    expect(k.origin).toMatchObject({ app: 'max', kind: 'maxpat-chain', file: 'A-irregular.maxpat', where: { path: '/obj-18', patcher: '/' } })
    // 같은 검사기(PK-16 cleanKnowledge)가 그대로 받음 — 다시 읽기 = 같은 기록
    expect(cleanKnowledge(JSON.parse(JSON.stringify(k)))).toEqual(k)
    expect(readMaxpatKnowledge(JSON.parse(JSON.stringify(k)))).toEqual(k)
    // 실수 변형 자체를 원리로 담으면 그 반례가 사람 글로 남음(같다고 속이지 않음)
    const kf = maxpatKnowledge(a, f, alt, compareRule(a, alt, '/obj-18', xs), 9)
    expect(kf.counterexamples.length).toBeGreaterThan(0)
    expect(kf.counterexamples[0]).toMatch(/^입력 -?\d+: Max 뜻 모형 -?[\d.]+ · 옮긴 식 -?[\d.]+$/)
    expect(k.alternativeExplanations[0]).toMatch(/실수로 계산하는 변형.*100개 중 (\d+)개 같음/)
    expect(k.sourceArtifactHash).toBe(A_SHA)
    expect(k.linkedFragmentIds).toEqual(['fd'])
  })
  it('손으로 고친 기록은 버림: 실험 기록 없는 EXPERIMENT_SUPPORTED · 출처가 Max가 아님 · 식이 우리 언어가 아님', () => {
    const a = intake(), r = rule('/obj-14'), f = tearMaxpat(a, '/', [], '/obj-14', { id: 'f', now: 1 })
    const k = JSON.parse(JSON.stringify(maxpatKnowledge(a, f, r, null, 3)))
    expect(readMaxpatKnowledge(k)).not.toBeNull()
    expect(readMaxpatKnowledge({ ...k, evidence: [...k.evidence, { operation: 'read-structure', environment: 'x', grade: 'EXPERIMENT_SUPPORTED' }] })).toBeNull()
    expect(readMaxpatKnowledge({ ...k, origin: { ...k.origin, app: 'blender' } })).toBeNull()
    expect(readMaxpatKnowledge({ ...k, mathOrAlgorithm: { lang: 'expr', source: 'x +* 2' } })).toBeNull()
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
  it('PK16-Q3: 분석 사본에 개입하는 실험도 꺼 둠(PK-18 실기기 T1~T6 전) — 공용 EPL_SOURCE_EXPERIMENTS, 대상은 사본(원본 아님)', () => {
    const a = intake()
    const plan = planMaxpatWrite(a, [{ path: '/obj-12', text: '* 0.7' }], { id: 'tx-c', fileRef: 'C:/Users/x/irregular/A-irregular.cw-analysis-20261109-142005.maxpat', now: 1, target: 'copy' })
    expect(EPL_SOURCE_EXPERIMENTS).toBe(false)
    expect(plan.enabled).toBe(false)
    expect(plan.tx.target.kind).toBe('copy')
    expect(plan.why).toMatch(/T1~T6.*PK16-Q3/)
    expect(plan.tx.reads[0]).toEqual({ path: plan.tx.target.ref, par: 'sha256', expect: A_SHA }) // 그새 사본이 바뀌면 쓰지 않음(CAS)
  })
})

describe('PK-15 붙일 때 상태(STATE-DEFAULT-01 — 기본 = 뜯은 순간 = 저장된 파일 상태)', () => {
  const withGenAttr = (attr: string) => { const raw = JSON.parse(A); raw.patcher.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-56').box.text = `gen~ ${attr}`; const r = intakeMaxpat(JSON.stringify(raw), 'A.maxpat', { 'voice.maxpat': voice }); if (!r.ok) throw new Error(r.error); return r.analysis }
  it('gen~ 상자에 저장된 @r 3.95 → 기본(captured)은 그 값에서 · fresh는 코드 기본값 3.9 · 둘 다 노트에 · 소리가 실제로 다름', () => {
    expect(PORT_STATE_DEFAULT).toBe('captured')
    const a = withGenAttr('@r 3.95')
    const cap = genFromBox(a, '/obj-56'), fresh = genFromBox(a, '/obj-56', 'fresh')
    if ('error' in cap || 'error' in fresh) throw new Error('옮기지 못함')
    expect(cap.params).toEqual([{ name: 'r', value: 3.95 }])
    expect(fresh.params).toEqual([{ name: 'r', value: 3.9 }])
    expect(cap.notes.join(' ')).toMatch(/Param r = 3.95\(담은 상태 — gen~ 상자에 저장된 @r; 코드 기본값은 3.9\)/)
    const ra = renderExprVoice(cap.source, 400 / 48000, 48000).pcm, rb = renderExprVoice(fresh.source, 400 / 48000, 48000).pcm
    expect(ra.some((v, i) => Math.abs(v - rb[i]!) > 1e-3)).toBe(true) // 담은 값이 실제 계산에 들어감
    // 속성이 없으면 둘이 같음(지어낸 값 없음) · 숫자가 아닌 속성은 읽지 않음
    const plain = genFromBox(intake(), '/obj-56'); if ('error' in plain) throw new Error(plain.error)
    expect(plain.params).toEqual([{ name: 'r', value: 3.9 }])
    const odd = genFromBox(withGenAttr('@r foo @title chaos'), '/obj-56'); if ('error' in odd) throw new Error(odd.error)
    expect(odd.params).toEqual([{ name: 'r', value: 3.9 }])
    expect(genFromBox(a, '/obj-14')).toMatchObject({ error: expect.stringContaining('gen~ 상자가 아니에요') })
  })
  it('담은 값으로 옮긴 gen 목소리 → B의 결과 소리 · 원리 기록(gen)도 같은 모양', () => {
    const a = withGenAttr('@r 3.95'), g = genFromBox(a, '/obj-56'); if ('error' in g) throw new Error(g.error)
    const B2 = apply(loadB(), transplantGenOps(loadB(), g, { id: 'node-gen-cap', label: 'logistic(담은 r)' }))
    expect(soundingExprVoiceIds(B2)).toContain('node-gen-cap')
    const f = tearMaxpat(a, '/', [], '/obj-56', { id: 'fg', now: 1 })
    const k = genKnowledge(a, f, '/obj-56', g, 4)
    expect(cleanKnowledge(JSON.parse(JSON.stringify(k)))).toEqual(k)
    expect(k.origin.kind).toBe('gen')
    expect(k.claim).toContain('r=3.95')
    expect(k.evidence.map((e) => e.grade)).toEqual(['SOURCE_VERIFIED', 'RECONSTRUCTED', 'UNAVAILABLE'])
  })
  it('새 .maxpat로 낼 때: 조각 밖 preset 상자의 그 상자 칸만 함께(captured 기본) — 다시 읽으면 같은 값 · fresh는 preset 없음 · 원본 그대로', () => {
    const a = intake()
    const f = tearMaxpat(a, '/', ['/obj-10', '/obj-11', '/obj-12', '/obj-13'], '/obj-14', { id: 'fp', now: 1 })
    expect(f.captureState.carriers).toHaveLength(1)
    const back = (t: string) => { const r = intakeMaxpat(t, 'fp.maxpat'); if (!r.ok) throw new Error(r.error); return r.analysis }
    const cap = back(fragmentToMaxpat(f))
    expect(cap.stored.filter((s) => s.kind === 'preset').map((s) => [s.slot, s.values.map((v) => [v.box, v.value])])).toEqual([[1, [['/obj-10', 64]]], [2, [['/obj-10', 96]]]])
    // 조각 밖 상자(/obj-22)의 칸은 따라오지 않음 — 그 상자가 새 패치에 없으니
    expect(JSON.stringify(cap.source.root.boxes.find((b) => b.maxclass === 'preset')!.extra.preset_data)).not.toContain('obj-22')
    const fresh = back(fragmentToMaxpat(f, null, 'fresh'))
    expect(fresh.stored.filter((s) => s.kind === 'preset')).toEqual([])
    expect(cap.source.issues).toEqual([])
    expect(a.stored.filter((s) => s.kind === 'preset').map((s) => s.values.length)).toEqual([2, 2]) // 원본 분석은 그대로
    expect(sha256Hex(A)).toBe(A_SHA)
  })
})

describe('PK-15 분석 사본(PK16-Q1·Q2 — 같은 폴더, 사람이 엶) · 실행 중 Max가 어느 파일인지', () => {
  it('PK-16 checkIntake 그대로: 사본이 열려 있으면 copy-verified · 원본이 열려 있으면 그렇다고 · 기록 없으면 모름 — 어느 경우도 쓰기 없음', () => {
    const r = parseProjectFree()
    const intakeRec = { originalPath: 'C:/Users/x/irregular/A-irregular.maxpat', originalSha256: A_SHA, copyPath: 'C:/Users/x/irregular/A-irregular.cw-analysis-20261109-142005.maxpat', copySha256: A_SHA, copiedAt: 1 }
    const a = intake()
    const copy = compareRuntimeOnIntake(a, r, intakeRec, 'c:\\Users\\x\\irregular\\A-irregular.cw-analysis-20261109-142005.maxpat')
    expect(copy.intake).toMatchObject({ status: 'copy-verified', writesAllowed: false })
    expect(copy.grade).toBe('RUNTIME_OBSERVED')
    expect(compareRuntimeOnIntake(a, r, intakeRec, intakeRec.originalPath).intake.status).toBe('original-open')
    expect(compareRuntimeOnIntake(a, r, null, intakeRec.copyPath).intake.status).toBe('unknown-origin')
    expect(compareRuntimeOnIntake(a, r, intakeRec, intakeRec.copyPath, 'f'.repeat(64)).intake.status).toBe('original-changed')
    // 같은 폴더(Q2): 사본은 원본 옆 — 상대 이름으로 찾는 추상화·목소리 패치가 그대로 찾아짐
    expect(intakeRec.copyPath.replace(/[^/]+$/, '')).toBe(intakeRec.originalPath.replace(/[^/]+$/, ''))
  })
})

/** 다리 스냅숏 모양(cw_max_patch.js — 자리 x = rect·3, y = −rect·4): A의 처음 두 상자만 */
function parseProjectFree() {
  const a = intake(), op = (b: { path: string; text: string | null; maxclass: string; rect: number[] | null }, i: number) => ({ path: `/max/o${i}`, name: b.text ?? b.maxclass, type: 'box', family: 'BOX', x: b.rect![0]! * 3, y: -b.rect![1]! * 4, inputs: [], refs: [], pars: [] })
  return { v: 1 as const, root: '/max', ops: a.source.root.boxes.filter((b) => b.rect && b.maxclass !== 'comment').slice(0, 2).map(op) }
}
