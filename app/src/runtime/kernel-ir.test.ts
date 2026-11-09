// PK-13 [P/GATED] Typed Program IR v2 + 실행하지 않는 미리 검사. 등급 unit(E1) — 어떤 커널도 실행하지 않는다(시험이 지킴).
import { describe, expect, it } from 'vitest'
import { parseExpr } from '../model/expr.ts'
import {
  ENV_BUDGETS, canPromote, effectiveStatus, kernelHash, liftExprV1, previewKernel, toGraphEffects, validateExprAst,
  type GeneratedKernel, type IrNode, type KernelEvidence, type PreviewReport,
} from './kernel-ir.ts'

const codes = (r: PreviewReport) => r.issues.map((i) => i.code)
const blocking = (r: PreviewReport, b: 'document' | 'run' | 'realtime') => r.issues.filter((i) => i.blocks === b).map((i) => i.code)

/** 앞 출력을 입력 쪽으로 10%씩 다가가게(한 극 저역 — 노드 목록에 없는 상태 법칙) */
function leaky(over: Partial<GeneratedKernel> = {}, steps?: IrNode[]): GeneratedKernel {
  const k: GeneratedKernel = {
    ir: 2, id: 'k-leaky', label: '새는 적분', body: { lang: 'ir-v2', program: { steps: steps ?? [
      { id: 'x', op: 'input', port: 'x' }, { id: 'a', op: 'state.read', slot: 'acc' }, { id: 'k', op: 'const', type: { t: 'f64' }, value: 0.1 },
      { id: 'd', op: 'math', fn: 'sub', args: ['x', 'a'] }, { id: 'm', op: 'math', fn: 'mul', args: ['d', 'k'] }, { id: 'n', op: 'math', fn: 'add', args: ['a', 'm'] },
      { id: 'w', op: 'state.write', slot: 'acc', value: 'n' }, { id: 'o', op: 'output', port: 'out', value: 'n' },
    ] } },
    sourceHash: '', signature: { inputs: [{ id: 'x', type: { t: 'f64' }, rate: 'control' }], outputs: [{ id: 'out', type: { t: 'f64' }, rate: 'control' }] },
    timeDomain: 'control', stateSlots: [{ id: 'acc', type: { t: 'f64' }, init: 0, onOverflow: 'clamp-and-report', serialize: 'exact', restore: 'exact', version: 1 }],
    deterministic: { level: 'yes' }, effects: ['stateful'], numeric: { nonFinite: 'zero-and-report', overflow: 'clamp-and-report' },
    budgets: { opsPerStep: 20, memoryMiB: 1, allocationsPerCallback: 0, maxIterations: 0 },
    tests: { fixtures: [], adverseInput: [], results: [] }, provenance: { author: 'ai', model: 'fixture', revision: 1, sourceRefs: ['PK-13 test'] }, adoptionStatus: 'experimental',
    ...over,
  }
  k.sourceHash = kernelHash(k)
  return k
}

/** Karplus-Strong(뜯는 현) — 버퍼 상태 + 시드 난수. 노드 목록에 없는 DSP, sample 도메인 */
function pluck(): GeneratedKernel {
  return leaky({
    id: 'k-pluck', label: '뜯는 현(버퍼 되먹임)', timeDomain: 'sample',
    signature: { inputs: [{ id: 'gate', type: { t: 'f64' }, rate: 'control' }], outputs: [{ id: 'out', type: { t: 'f64' }, rate: 'sample', range: [-1, 1] }], params: [{ id: 'damp', label: 'Damp', base: 0.996, min: 0.9, max: 1 }] },
    stateSlots: [
      { id: 'buf', type: { t: 'buffer', len: 200 }, init: 0, range: [-1, 1], onOverflow: 'clamp-and-report', serialize: 'exact', restore: 'exact', version: 1 },
      { id: 'pos', type: { t: 'f64' }, init: 0, onOverflow: 'wrap-and-report', serialize: 'exact', restore: 'exact', version: 1 },
      { id: 'seed', type: { t: 'i32' }, init: 12345, onOverflow: 'wrap-and-report', serialize: 'exact', restore: 'exact', version: 1 },
    ],
    effects: ['stateful', 'random-seeded'], deterministic: { level: 'conditional', conditions: ['같은 샘플률'], seeds: ['seed'] },
    budgets: { opsPerStep: 40, memoryMiB: 1, allocationsPerCallback: 0, maxIterations: 0 },
    body: { lang: 'ir-v2', program: { steps: [
      { id: 'p', op: 'state.read', slot: 'pos' }, { id: 'one', op: 'const', type: { t: 'f64' }, value: 1 }, { id: 'half', op: 'const', type: { t: 'f64' }, value: 0.5 },
      { id: 'r0', op: 'buffer.read', slot: 'buf', index: 'p', interp: 'none' }, { id: 'p1', op: 'math', fn: 'add', args: ['p', 'one'] },
      { id: 'r1', op: 'buffer.read', slot: 'buf', index: 'p1', interp: 'none' }, { id: 's', op: 'math', fn: 'add', args: ['r0', 'r1'] }, { id: 'avg', op: 'math', fn: 'mul', args: ['s', 'half'] },
      { id: 'dm', op: 'param', param: 'damp' }, { id: 'dd', op: 'math', fn: 'mul', args: ['avg', 'dm'] },
      { id: 'g', op: 'input', port: 'gate' }, { id: 'nz', op: 'rng', slot: 'seed', dist: 'uniform' }, { id: 'two', op: 'const', type: { t: 'f64' }, value: 2 },
      { id: 'nz2', op: 'math', fn: 'mul', args: ['nz', 'two'] }, { id: 'nz3', op: 'math', fn: 'sub', args: ['nz2', 'one'] }, { id: 'ex', op: 'math', fn: 'mul', args: ['nz3', 'g'] },
      { id: 'v', op: 'math', fn: 'add', args: ['dd', 'ex'] }, { id: 'bw', op: 'buffer.write', slot: 'buf', index: 'p', value: 'v' },
      { id: 'len', op: 'const', type: { t: 'f64' }, value: 200 }, { id: 'np', op: 'math', fn: 'mod', args: ['p1', 'len'] }, { id: 'pw', op: 'state.write', slot: 'pos', value: 'np' },
      { id: 'o', op: 'output', port: 'out', value: 'v' },
    ] } },
  })
}

/** 관계 법칙: 이웃 그래프의 평균 위상으로 끌림(Kuramoto식) — PD-08 state 도메인의 관계 입력, 고정 횟수 반복 */
function relation(timeDomain: GeneratedKernel['timeDomain']): GeneratedKernel {
  const k = leaky({
    id: 'k-relation', label: '이웃 평균으로 끌림', timeDomain,
    signature: {
      inputs: [{ id: 'neigh', type: { t: 'graph', maxNodes: 128, maxEdges: 1024 }, rate: timeDomain === 'offline' ? 'offline' : 'control' }, { id: 'phase', type: { t: 'buffer', len: 128 }, rate: timeDomain === 'offline' ? 'offline' : 'control' }],
      outputs: [{ id: 'next', type: { t: 'buffer', len: 128 }, rate: timeDomain }],
      params: [{ id: 'k', label: 'Coupling', base: 0.3, min: 0, max: 2 }],
    },
    stateSlots: [{ id: 'nx', type: { t: 'buffer', len: 128 }, init: 0, onOverflow: 'wrap-and-report', serialize: 'exact', restore: 'exact', version: 1 }],
    budgets: { opsPerStep: 200_000, memoryMiB: 1, allocationsPerCallback: 0, maxIterations: 128 },
    body: { lang: 'ir-v2', program: {
      functions: [{ id: 'pull', params: [{ id: 'mine', type: { t: 'f64' } }, { id: 'mean', type: { t: 'f64' } }, { id: 'k', type: { t: 'f64' } }], returns: 'r', body: [
        { id: 'fa', op: 'arg', arg: 'mine' }, { id: 'fb', op: 'arg', arg: 'mean' }, { id: 'fk', op: 'arg', arg: 'k' },
        { id: 'fd', op: 'math', fn: 'sub', args: ['fb', 'fa'] }, { id: 'fs', op: 'math', fn: 'sin', args: ['fd'] }, { id: 'fm', op: 'math', fn: 'mul', args: ['fs', 'fk'] }, { id: 'r', op: 'math', fn: 'add', args: ['fa', 'fm'] },
      ] }],
      steps: [
        { id: 'g', op: 'input', port: 'neigh' }, { id: 'ph', op: 'input', port: 'phase' }, { id: 'kk', op: 'param', param: 'k' },
        { id: 'L', op: 'loop', count: 128, carry: [], next: [], body: [
          { id: 'i', op: 'loop.index' }, { id: 'mean', op: 'graph.reduce', graph: 'g', index: 'i', field: 'ph', how: 'mean' },
          { id: 'mine', op: 'buffer.read', of: 'ph', index: 'i', interp: 'none' }, { id: 'nv', op: 'call', fn: 'pull', args: ['mine', 'mean', 'kk'] },
          { id: 'bw', op: 'buffer.write', slot: 'nx', index: 'i', value: 'nv' },
        ] },
        { id: 'res', op: 'state.read', slot: 'nx' }, { id: 'o', op: 'output', port: 'next', value: 'res' },
      ],
    } },
  })
  return k
}

describe('Typed Program IR v2 — 올바른 커널(노드 목록 밖 계산)은 문서·타입·자원·효과 검사를 통과하지만, 실행기는 gated', () => {
  it('새는 적분(control): 통과 · 추론 effect = stateful · 계산 수 정적 추정 · 실행기는 A~D 모두 gated(지금 돌릴 수 없음을 정직하게)', () => {
    const r = previewKernel(leaky())
    expect(r.documentOk).toBe(true)
    expect(blocking(r, 'run')).toEqual([])
    expect(r.inferred.effects).toEqual(['stateful'])
    expect(r.inferred.estimate.opsPerStep).toBe(8)
    expect(r.runnableNow).toBe(false)
    expect(r.executors.filter((x) => x.state === 'gated').map((x) => x.id)).toEqual(['A-wasm', 'B-isolated-js', 'C-external-dsp', 'D-gpu-shader'])
    expect(r.executed).toBe(false)
  })
  it('뜯는 현(sample, 버퍼 되먹임 + 시드 난수): 통과 · 결정성 conditional(시드 선언) · 실시간 예산 안', () => {
    const r = previewKernel(pluck())
    expect(blocking(r, 'document')).toEqual([]); expect(blocking(r, 'run')).toEqual([]); expect(blocking(r, 'realtime')).toEqual([])
    expect(r.inferred.effects).toEqual(['stateful', 'random-seeded'])
    expect(r.inferred.determinism).toBe('conditional')
    expect(r.inferred.estimate.stateBytes).toBe(200 * 8 + 8 + 4)
    expect(r.inferred.estimate.opsPerStep).toBeLessThanOrEqual(ENV_BUDGETS.sample.opsPerStep)
  })
  it('관계 법칙(그래프 이웃 평균 · 순수 함수 · 고정 반복 128): 같은 커널이 control 도메인에서는 환경 예산 넘음(실시간만 막힘), frame·offline에서는 통과 — 상한은 예술이 아니라 환경', () => {
    const c = previewKernel(relation('control')), f = previewKernel(relation('frame')), o = previewKernel(relation('offline'))
    for (const r of [c, f, o]) { expect(r.documentOk).toBe(true); expect(blocking(r, 'run')).toEqual([]) }
    expect(blocking(c, 'realtime')).toContain('env-ops')
    expect(c.issues.find((i) => i.code === 'env-ops')!.message).toMatch(/예술적 상한 아님.*오프라인 렌더는 가능/)
    expect(blocking(f, 'realtime')).toEqual([])
    expect(o.issues.filter((i) => i.blocks === 'realtime')).toEqual([])
    expect(c.inferred.estimate.opsPerStep).toBeGreaterThan(128 * 1024)
  })
  it('열린 범위: 처음 보는 언어·태그도 문서로 저장(실행만 gated) — 예술적 종류 목록으로 막지 않음', () => {
    const k = leaky({ body: { lang: 'my-new-dsl', source: 'grow like moss' }, tags: ['이끼', '느린 침식', '이름 없는 현상'], effects: ['stateful'] })
    const r = previewKernel(k)
    expect(r.documentOk).toBe(true)
    expect(codes(r)).toContain('executor-gated')
    expect(r.runnableNow).toBe(false)
  })
})

describe('미리 검사는 코드를 실행하지 않는다', () => {
  it('js 본문의 무한 반복·전역 쓰기는 돌지 않음(바로 돌아옴, 전역 그대로) · B 후보 gated', () => {
    const g = globalThis as { __pk13_ran?: boolean }
    const k = leaky({ body: { lang: 'js', source: 'globalThis.__pk13_ran = true; while (true) {}' }, effects: ['stateful'] })
    const t0 = performance.now(), r = previewKernel(k)
    expect(performance.now() - t0).toBeLessThan(500)
    expect(g.__pk13_ran).toBeUndefined()
    expect(r.executed).toBe(false)
    expect(r.executors).toEqual([{ id: 'B-isolated-js', state: 'gated', why: expect.stringContaining('ADR-02') }])
  })
  it('glsl·wasm·gen~도 각 후보(D·A·C)로 gated', () => {
    const ex = (lang: string) => previewKernel(leaky({ body: { lang, source: '...' } })).executors[0]!.id
    expect([ex('glsl'), ex('wasm'), ex('gen~'), ex('faust')]).toEqual(['D-gpu-shader', 'A-wasm', 'C-external-dsp', 'C-external-dsp'])
  })
})

describe('적대 입력 — NaN/∞', () => {
  it('상수·처음 상태·범위·매개변수·예산의 NaN/∞는 문서에서 거절', () => {
    const steps = leaky().body as { program: { steps: IrNode[] } }
    const nanConst = steps.program.steps.map((n) => (n.id === 'k' ? { ...n, value: Number.NaN } : n)) as IrNode[]
    expect(blocking(previewKernel(leaky({}, nanConst)), 'document')).toContain('non-finite-const')
    const infConst = steps.program.steps.map((n) => (n.id === 'k' ? { ...n, value: Infinity } : n)) as IrNode[]
    expect(blocking(previewKernel(leaky({}, infConst)), 'document')).toContain('non-finite-const')
    const slot = leaky().stateSlots[0]!
    expect(blocking(previewKernel(leaky({ stateSlots: [{ ...slot, init: Number.NaN }] })), 'document')).toContain('non-finite-init')
    expect(blocking(previewKernel(leaky({ stateSlots: [{ ...slot, range: [-Infinity, Infinity] }] })), 'document')).toContain('bad-range')
    expect(blocking(previewKernel(leaky({ signature: { ...leaky().signature, params: [{ id: 'q', label: 'q', base: Infinity, min: 0, max: 1 }] } })), 'document')).toContain('bad-param')
    expect(blocking(previewKernel(leaky({ budgets: { opsPerStep: Number.NaN, memoryMiB: 1, allocationsPerCallback: 0, maxIterations: 0 } })), 'document')).toContain('bad-budget')
  })
  it('고정 시험 입력의 NaN은 거절 — 적대 입력은 adverseInput으로 선언(이름으로)', () => {
    const k = leaky({ tests: { fixtures: [{ name: 'f', inputs: { x: Number.NaN }, steps: 3 }], adverseInput: ['nan'], results: [] } })
    expect(blocking(previewKernel(k), 'document')).toContain('non-finite-fixture')
  })
  it('조용한 숫자 정책은 없음: NaN을 그대로 흘리거나 넘침을 무시하는 정책은 거절', () => {
    expect(blocking(previewKernel(leaky({ numeric: { nonFinite: 'pass-through', overflow: 'clamp-and-report' } as never })), 'document')).toContain('numeric-policy')
  })
  it('식 트리 직접 받기: 유한하지 않은 숫자 칸 거절', () => {
    expect(validateExprAst({ k: 'num', v: Number.NaN }, 0)).toMatchObject({ ok: false })
    expect(validateExprAst({ k: 'num', v: Infinity }, 0)).toMatchObject({ ok: false })
  })
})

describe('적대 입력 — 자라는 상태', () => {
  it('넘침 정책 "ignore"(조용히 자람)·끝없는 범위는 거절 · 자라는 연산(push)은 IR에 없음', () => {
    const slot = leaky().stateSlots[0]!
    expect(blocking(previewKernel(leaky({ stateSlots: [{ ...slot, onOverflow: 'ignore' as never }] })), 'document')).toContain('silent-overflow')
    const steps = [...((leaky().body as { program: { steps: IrNode[] } }).program.steps), { id: 'grow', op: 'buffer.push', slot: 'acc', value: 'n' } as unknown as IrNode]
    expect(blocking(previewKernel(leaky({}, steps)), 'document')).toContain('unknown-op')
  })
  it('버퍼 길이는 고정 양의 정수 · 너무 큰 버퍼는 메모리 예산(선언·환경)에서 막힘', () => {
    const slot = leaky().stateSlots[0]!
    expect(blocking(previewKernel(leaky({ stateSlots: [slot, { ...slot, id: 'b', type: { t: 'buffer', len: -1 } }] })), 'document')).toContain('bad-type')
    expect(blocking(previewKernel(leaky({ stateSlots: [slot, { ...slot, id: 'b', type: { t: 'buffer', len: 2.5 } }] })), 'document')).toContain('bad-type')
    const huge = previewKernel(leaky({ stateSlots: [slot, { ...slot, id: 'b', type: { t: 'buffer', len: 50_000_000 } }] }))
    expect(blocking(huge, 'run')).toContain('over-declared-memory')
    expect(blocking(huge, 'realtime')).toContain('env-memory')
  })
  it('사건 capacity도 고정(한 걸음에 받는 최대 수) — 없거나 0이면 거절', () => {
    const k = leaky({ signature: { inputs: [{ id: 'x', type: { t: 'f64' }, rate: 'control' }, { id: 'hits', type: { t: 'event', capacity: 0 }, rate: 'event' }], outputs: [{ id: 'out', type: { t: 'f64' }, rate: 'control' }] } })
    expect(blocking(previewKernel(k), 'document')).toContain('bad-type')
  })
  it('식 언어로 lift한 상태 슬롯은 ±STATE_LIMIT 범위 + 자르고 알림(지금 실행기와 같은 약속)', () => {
    const r = liftExprV1('a = a * 2 + 1; a', { id: 'g', timeDomain: 'control' })
    expect(r.ok && r.kernel.stateSlots).toEqual([expect.objectContaining({ id: 'a', range: [-1e6, 1e6], onOverflow: 'clamp-and-report' })])
  })
})

describe('적대 입력 — 무효 그래프', () => {
  const base = (leaky().body as { program: { steps: IrNode[] } }).program.steps
  const with_ = (steps: IrNode[]) => previewKernel(leaky({}, steps))
  it('앞질러 쓰기(같은 걸음 안 고리) · 없는 참조 · 겹친 id', () => {
    const cyc: IrNode[] = [{ id: 'a', op: 'math', fn: 'add', args: ['b', 'b'] }, { id: 'b', op: 'math', fn: 'add', args: ['a', 'a'] }, { id: 'o', op: 'output', port: 'out', value: 'b' }]
    expect(blocking(with_(cyc), 'run')).toContain('bad-ref')
    expect(with_(cyc).issues.find((i) => i.code === 'bad-ref')!.message).toMatch(/되먹임은 state\.read\/write/)
    expect(blocking(with_([...base.slice(0, -1), { id: 'o', op: 'output', port: 'out', value: 'ghost' }]), 'run')).toContain('bad-ref')
    expect(blocking(with_([...base, { id: 'x', op: 'input', port: 'x' }]), 'document')).toContain('duplicate-id')
  })
  it('타입: vec3에 스칼라 출력 · cross는 vec3만 · 인자 수 · 모르는 함수', () => {
    const v: IrNode[] = [{ id: 'c', op: 'const', type: { t: 'vec', n: 3 }, value: [1, 2, 3] }, { id: 'c2', op: 'const', type: { t: 'vec', n: 2 }, value: [1, 2] },
      { id: 'cr', op: 'math', fn: 'cross', args: ['c2', 'c2'] }, { id: 'ar', op: 'math', fn: 'sin', args: ['c', 'c'] }, { id: 'uf', op: 'math', fn: 'teleport', args: ['c'] },
      { id: 'w', op: 'state.write', slot: 'acc', value: 'c' }, { id: 'o', op: 'output', port: 'out', value: 'c' }]
    const r = with_(v)
    expect(blocking(r, 'run')).toEqual(expect.arrayContaining(['type-mismatch', 'arity', 'unknown-fn']))
  })
  it('출력을 안 내보냄 · 두 번 내보냄 · 상태를 한 걸음에 두 번 씀 · 없는 슬롯·포트', () => {
    expect(blocking(with_(base.slice(0, -1)), 'run')).toContain('output-unwritten')
    expect(blocking(with_([...base, { id: 'o2', op: 'output', port: 'out', value: 'n' }]), 'run')).toContain('double-write')
    expect(blocking(with_([...base, { id: 'w2', op: 'state.write', slot: 'acc', value: 'x' }]), 'run')).toContain('double-write')
    expect(blocking(with_([...base, { id: 'q', op: 'state.read', slot: 'nope' }, { id: 'i2', op: 'input', port: 'nope' }]), 'run')).toEqual(expect.arrayContaining(['unknown-slot', 'unknown-port']))
  })
  it('반복: 횟수가 고정 정수가 아니면 거절(실행 중에 정하는 반복·무한 반복 없음) · 선언보다 많은 반복', () => {
    expect(blocking(with_([...base, { id: 'L', op: 'loop', count: Infinity, carry: [], next: [], body: [] }]), 'run')).toContain('dynamic-loop')
    expect(blocking(with_([...base, { id: 'L', op: 'loop', count: 2.5, carry: [], next: [], body: [] }]), 'run')).toContain('dynamic-loop')
    expect(blocking(with_([...base, { id: 'L', op: 'loop', count: 10, carry: [], next: [], body: [{ id: 'q', op: 'loop.index' }] }]), 'run')).toContain('over-declared-iterations')
  })
  it('함수: 재귀·앞으로 부르기 없음 · 함수 안에서 상태·입력 못 씀(순수)', () => {
    const k = leaky({ body: { lang: 'ir-v2', program: {
      functions: [{ id: 'f', params: [{ id: 'a', type: { t: 'f64' } }], returns: 'r', body: [{ id: 'fa', op: 'arg', arg: 'a' }, { id: 'r', op: 'call', fn: 'f', args: ['fa'] }] },
        { id: 'h', params: [], returns: 'hs', body: [{ id: 'hs', op: 'state.read', slot: 'acc' }] }],
      steps: (leaky().body as { program: { steps: IrNode[] } }).program.steps,
    } } })
    expect(blocking(previewKernel(k), 'run')).toEqual(expect.arrayContaining(['unknown-fn', 'impure-function']))
  })
  it('시간 도메인: 커널보다 빠른 입력은 reduce를 명시해야(숨은 변환 없음)', () => {
    const fast = leaky({ signature: { inputs: [{ id: 'x', type: { t: 'f64' }, rate: 'sample' }], outputs: [{ id: 'out', type: { t: 'f64' }, rate: 'control' }] } })
    expect(blocking(previewKernel(fast), 'run')).toContain('rate-mismatch')
    const reduced = leaky({ signature: { inputs: [{ id: 'x', type: { t: 'f64' }, rate: 'sample', reduce: 'rms' }], outputs: [{ id: 'out', type: { t: 'f64' }, rate: 'control' }] } })
    expect(blocking(previewKernel(reduced), 'run')).toEqual([])
  })
  it('rng 시드는 i32 상태 슬롯(시드 없는 난수는 IR로 쓸 수 없음)', () => {
    expect(blocking(previewKernel(leaky({}, [...base, { id: 'z', op: 'rng', slot: 'acc', dist: 'uniform' }])), 'run')).toContain('rng-seed')
  })
})

describe('적대 입력 — 금지된 network/file effect 선언', () => {
  it('network·read-file은 허락이 없으면 막힘(모델 답으로 권한을 넓히지 않음)', () => {
    const r = previewKernel(leaky({ effects: ['stateful', 'network', 'read-file'] }))
    expect(r.issues.filter((i) => i.code === 'permission-denied').length).toBe(2)
    expect(r.runnableNow).toBe(false)
  })
  it('허락이 있어도 소리 콜백(sample·block)에서는 금지', () => {
    const k = pluck(); k.effects = [...k.effects, 'network']; k.sourceHash = kernelHash(k)
    const r = previewKernel(k, { grants: ['network'] })
    expect(blocking(r, 'run')).toContain('io-in-realtime')
  })
  it('허락이 있으면(control) 권한 단계는 통과 — 그래도 IR v2에는 I/O 연산이 없어 "선언만 하고 안 씀"을 알림', () => {
    const r = previewKernel(leaky({ effects: ['stateful', 'network'] }), { grants: ['network'] })
    expect(codes(r)).not.toContain('permission-denied')
    expect(r.issues.find((i) => i.code === 'effect-unused')).toMatchObject({ blocks: null })
  })
  it('검사 못 하는 본문(js)이 pure라 해도 network 선언은 막힘 · 시드 없는 난수 + "결정적" 주장은 모순', () => {
    expect(blocking(previewKernel(leaky({ body: { lang: 'js', source: 'fetch("x")' }, effects: ['network'] })), 'run')).toContain('permission-denied')
    expect(blocking(previewKernel(leaky({ body: { lang: 'js', source: 'Math.random()' }, effects: ['random-unseeded'], deterministic: { level: 'yes' } })), 'run')).toContain('determinism-claim')
  })
  it('쓰는 효과를 선언 안 함(stateful 숨김) · pure와 다른 효과 함께', () => {
    expect(blocking(previewKernel(leaky({ effects: ['pure'] })), 'run')).toContain('effect-undeclared')
    expect(blocking(previewKernel(leaky({ effects: ['pure', 'stateful'] })), 'run')).toContain('pure-conflict')
  })
  it('모르는 effect 이름은 문서 거절', () => {
    expect(blocking(previewKernel(leaky({ effects: ['stateful', 'root-shell' as never] })), 'document')).toContain('unknown-effect')
  })
})

describe('Expression IR v1 → v2 겉옷(lift) · 지금 실행 경로와 맞물림', () => {
  const W3 = 'ph = (ph + 220 * dt) % 1; u = u == 0 ? 0.4 : u * (3.6 + x * 0.39) * (1 - u); sin(2 * pi * ph) * (0.6 + 0.4 * u)'
  it('W3 식 소리: 원문 그대로 · 상태 슬롯 ph·u · stateful · 지금 해석기(expr-interpreter) available · 실시간 예산 안', () => {
    const r = liftExprV1(W3, { id: 'w3', timeDomain: 'sample' })
    expect(r.ok).toBe(true); if (!r.ok) return
    expect(r.kernel.body).toEqual({ lang: 'expr-v1', source: W3 })
    expect(r.kernel.stateSlots.map((s) => s.id)).toEqual(['ph', 'u'])
    const p = previewKernel(r.kernel)
    expect(p.runnableNow).toBe(true); expect(p.realtimeOk).toBe(true)
    expect(p.executors[0]).toMatchObject({ id: 'expr-interpreter', state: 'available' })
    expect(p.inferred.effects).toEqual(['stateful'])
    expect(p.inferred.determinism).toBe('conditional')
  })
  it('지금 해석기의 할당을 숨기지 않음: 함수 호출이 있으면 소리 블록마다 배열 할당 수를 알림(요청 R-2)', () => {
    const r = liftExprV1(W3, { id: 'w3', timeDomain: 'sample' }); if (!r.ok) throw new Error()
    const p = previewKernel(r.kernel)
    expect(p.inferred.estimate.allocationsPerCallback).toBe(128)
    expect(p.issues.find((i) => i.code === 'interpreter-allocates')).toMatchObject({ blocks: null })
  })
  it('파서가 받는 큰 식(329칸)은 지금도 돌지만, 측정 근거로 실시간 소리 예산(64)은 넘는다고 정직하게(오프라인은 됨)', () => {
    const big = Array.from({ length: 66 }, (_, i) => `sin(t * ${i + 1})`).join(' + ')
    const r = liftExprV1(big, { id: 'big', timeDomain: 'sample' }); if (!r.ok) throw new Error(r.error)
    const p = previewKernel(r.kernel)
    expect(p.runnableNow).toBe(true)
    expect(p.realtimeOk).toBe(false)
    expect(blocking(p, 'realtime')).toContain('env-ops')
  })
  it('stateSlots에서 상태를 빼면(PK-09가 담을 수 없음) 막힘 · expr-v1은 입력 x·출력 out 하나', () => {
    const r = liftExprV1(W3, { id: 'w3', timeDomain: 'sample' }); if (!r.ok) throw new Error()
    const k = { ...r.kernel, stateSlots: [] }
    expect(blocking(previewKernel(k), 'run')).toContain('undeclared-state')
    const k2 = { ...r.kernel, signature: { ...r.kernel.signature, inputs: [...r.kernel.signature.inputs, { id: 'y', type: { t: 'f64' as const }, rate: 'control' as const }] } }
    expect(blocking(previewKernel(k2), 'run')).toContain('expr-signature')
  })
  it('틀린 식은 lift가 거절(자리 알림) · frame 도메인은 지금 해석기가 없음', () => {
    expect(liftExprV1('sin(', { id: 'b', timeDomain: 'control' })).toMatchObject({ ok: false })
    const r = liftExprV1('x * 2', { id: 'k', timeDomain: 'control' }); if (!r.ok) throw new Error()
    expect(previewKernel({ ...r.kernel, timeDomain: 'frame', signature: { inputs: r.kernel.signature.inputs, outputs: [{ id: 'out', type: { t: 'f64' }, rate: 'frame' }] } }).executors[0]!.state).toBe('unsuitable')
  })
  it('effect 다리: 커널 effect → 그래프 EffectKind(그래프 계약 그대로)', () => {
    expect(toGraphEffects(['stateful', 'random-seeded'])).toEqual(['stateful'])
    expect(toGraphEffects(['network', 'audio-output'])).toEqual(['external-read', 'device-output'])
    expect(toGraphEffects(['pure'])).toEqual(['pure'])
    expect(toGraphEffects(['pure', 'reads-time'])).toEqual(['reads-time'])
  })
})

describe('바깥에서 온 식 트리 구조 검사(validateExprAst)', () => {
  it('parseExpr 트리는 늘 통과', () => {
    for (const s of ['sin(2 * pi * 220 * t + prev * x * 1.5)', 'a = a + 1; b = a > 3 ? 0 : b; mix(a, b, 0.5)']) {
      const p = parseExpr(s); if (!p.ok) throw new Error(p.error)
      expect(validateExprAst(p.ast, p.names.length).ok).toBe(true)
      for (const st of p.sets) expect(validateExprAst(st.e, p.names.length).ok).toBe(true)
    }
  })
  it('손으로 만든 트리: 프로토타입 이름 함수("constructor"·"__proto__"·"hasOwnProperty")·인자 수·상태 번호 범위·모르는 칸·400칸 넘음 거절', () => {
    for (const fn of ['constructor', '__proto__', 'hasOwnProperty', 'toString']) expect(validateExprAst({ k: 'call', fn, args: [{ k: 'num', v: 1 }] }, 0).ok, fn).toBe(false)
    expect(validateExprAst({ k: 'call', fn: 'sin', args: [] }, 0).ok).toBe(false)
    expect(validateExprAst({ k: 'name', i: 3 }, 2).ok).toBe(false)
    expect(validateExprAst({ k: 'eval', src: '1' }, 0).ok).toBe(false)
    let deep: unknown = { k: 'num', v: 1 }; for (let i = 0; i < 450; i++) deep = { k: 'un', op: '-', a: deep }
    expect(validateExprAst(deep, 0)).toMatchObject({ ok: false, error: expect.stringContaining('400') })
  })
})

describe('채택 상태(experimental → tested-on-fixture → real-app-verified → user-registered)', () => {
  const ev = (k: GeneratedKernel, kind: KernelEvidence['kind'], grade: KernelEvidence['grade'], extra: Partial<KernelEvidence> = {}): KernelEvidence => ({ kind, pass: true, grade, sourceHash: kernelHash(k), at: '2026-11-09T00:00:00Z', ...extra })
  const ready = () => { const k = leaky({ tests: { fixtures: [{ name: 'step', inputs: { x: 1 }, steps: 10, expect: [{ port: 'out', value: 0.6513, tol: 1e-3 }] }], adverseInput: ['nan', 'inf', 'huge', 'step-jump'], results: [] } }); k.sourceHash = kernelHash(k); return k }
  it('검증 안 된 것도 experimental로 저장은 됨 · 건너뛰기 없음', () => {
    const k = leaky()
    expect(effectiveStatus(k)).toBe('experimental')
    expect(canPromote(k, 'real-app-verified', { actor: 'human' })).toMatchObject({ ok: false, reasons: expect.arrayContaining([expect.stringContaining('한 칸씩')]) })
  })
  it('tested-on-fixture: 고정 시험·적대 입력 선언·그 원문에 묶인 통과 증거가 모두 있어야', () => {
    const k = ready()
    expect(canPromote(k, 'tested-on-fixture', { actor: 'ai' })).toMatchObject({ ok: false, reasons: [expect.stringContaining('통과 증거')] })
    k.tests.results.push(ev(k, 'fixture', 'E1'))
    expect(canPromote(k, 'tested-on-fixture', { actor: 'ai' })).toEqual({ ok: true })
    const short = ready(); short.tests.adverseInput = ['nan']; short.tests.results.push(ev(short, 'fixture', 'E1'))
    expect(canPromote(short, 'tested-on-fixture', { actor: 'ai' })).toMatchObject({ ok: false, reasons: [expect.stringContaining('inf, huge, step-jump')] })
  })
  it('원문이 바뀌면 증거는 낡음 → 실제 상태 experimental(말없이 안전하다고 주장하지 않음)', () => {
    const k = ready(); k.tests.results.push(ev(k, 'fixture', 'E1')); k.adoptionStatus = 'tested-on-fixture'
    expect(effectiveStatus(k)).toBe('tested-on-fixture')
    const edited: GeneratedKernel = { ...k, body: { lang: 'ir-v2', program: { steps: (k.body as { program: { steps: IrNode[] } }).program.steps.map((n) => (n.id === 'k' ? { ...n, value: 0.2 } : n)) as IrNode[] } } }
    expect(effectiveStatus(edited)).toBe('experimental')
  })
  it('real-app-verified는 E4 + SHA + 환경 · user-registered는 사람만', () => {
    const k = ready(); k.tests.results.push(ev(k, 'fixture', 'E1')); k.adoptionStatus = 'tested-on-fixture'
    expect(canPromote(k, 'real-app-verified', { actor: 'human' })).toMatchObject({ ok: false })
    k.tests.results.push(ev(k, 'real-app', 'E3', { sha: 'abc', env: 'fake' }))
    expect(canPromote(k, 'real-app-verified', { actor: 'human' })).toMatchObject({ ok: false })
    k.tests.results.push(ev(k, 'real-app', 'E4', { sha: '9ed0340', env: 'Windows 11 · CW exe · Chromium 1243' }))
    expect(canPromote(k, 'real-app-verified', { actor: 'human' })).toEqual({ ok: true })
    k.adoptionStatus = 'real-app-verified'
    expect(effectiveStatus(k)).toBe('real-app-verified')
    expect(canPromote(k, 'user-registered', { actor: 'ai' })).toMatchObject({ ok: false, reasons: [expect.stringContaining('사람만')] })
    expect(canPromote(k, 'user-registered', { actor: 'human' })).toEqual({ ok: true })
  })
  it('소리 커널은 샘플률 2개 이상 시험 + high-frequency·silence 적대 입력이 있어야 올라감', () => {
    const k = pluck(); k.tests = { fixtures: [{ name: 'f', inputs: { gate: 1 }, steps: 400 }], adverseInput: ['nan', 'inf', 'huge', 'step-jump'], results: [] }
    k.sourceHash = kernelHash(k); k.tests.results.push(ev(k, 'fixture', 'E1'))
    const r = canPromote(k, 'tested-on-fixture', { actor: 'ai' })
    expect(r).toMatchObject({ ok: false, reasons: expect.arrayContaining([expect.stringContaining('high-frequency'), expect.stringContaining('샘플률 2개')]) })
  })
  it('지문은 결정적이고 키 순서에 흔들리지 않음 · 본문이 바뀌면 바뀜', () => {
    const a = leaky(), b = JSON.parse(JSON.stringify(a)) as GeneratedKernel
    expect(kernelHash(b)).toBe(kernelHash(a))
    const reordered = { timeDomain: a.timeDomain, stateSlots: a.stateSlots, signature: a.signature, body: a.body }
    expect(kernelHash(reordered)).toBe(kernelHash(a))
    expect(kernelHash({ ...a, timeDomain: 'frame' })).not.toBe(kernelHash(a))
  })
})
