/**
 * PD-07 식 소리(샘플마다 글로 쓴 계산). 등급: unit(실제 계산). 소리 스레드 처리기 원문(EXPR_VOICE_WORKLET)을 Node에서
 * 가짜 AudioWorklet 틀에 올려 메인 쪽 계산(renderExprVoice)과 샘플 단위로 맞춰 본다. 진짜 브라우저 소리는 e2e/audio-real.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { EXPR_VOICE_WORKLET, programOf, repetition, exprVoiceNode, exprVoices, pcmStats, renderExprVoice, soundingExprVoiceIds } from './expr-voice.ts'
import { observeChange } from './ai-observe.ts'
import { planFromAI } from './ai-plan.ts'
import { emitExprWasm as _emit } from '../model/expr-wasm.ts'
import { parseExpr as _parse } from '../model/expr.ts'
import { parseExpr, MAX_DELAYS as _MAX_DELAYS, MAX_DELAY_SECONDS as _MAX_DELAY_SECONDS, MAX_DELAY_SAMPLES as _MAX_DELAY_SAMPLES } from '../model/expr.ts'
import { SimLive } from './sim-live.ts'
import { exprNode } from './templates.ts'
import { controlAt } from './control-graph.ts'
import { parseProject } from '../model/session.ts'
import w2Json from '../../fixtures/benchmarks/W2-ai-fire-law.v3.json?raw'
import w3Json from '../../fixtures/benchmarks/W3-ai-chaos-voice.v3.json?raw'
import answer2 from '../../../docs/working/evidence/PD-07/answer-2.json?raw'
import { plan } from './plan.ts'

type Proc = { port: { onmessage: ((m: { data: unknown }) => void) | null }; process(i: unknown, o: Float32Array[][], p: Record<string, Float32Array>): boolean }
function worklet(sampleRate: number) {
  let Cls: (new () => Proc) | undefined
  const reports: unknown[] = []
  class Base { port = { onmessage: null as ((m: { data: unknown }) => void) | null, postMessage: (m: unknown) => { reports.push(m) } } }
  // 시험에서만 원문을 함수로 올린다(앱은 AudioWorklet.addModule — eval 아님)
  new Function('sampleRate', 'registerProcessor', 'AudioWorkletProcessor', EXPR_VOICE_WORKLET)(sampleRate, (_: string, c: new () => Proc) => { Cls = c }, Base)
  return { proc: new Cls!(), reports }
}
function runWorklet(source: string, seconds: number, sr: number, x: number, level = 1, interp = false, wasm: Uint8Array | null = null) {
  const { proc, reports } = worklet(sr)
  proc.port.onmessage!({ data: { prog: programOf(source), interp, wasm } })
  const n = Math.round(seconds * sr), out = new Float32Array(n)
  for (let i = 0; i < n; i += 128) { const b = new Float32Array(Math.min(128, n - i)); proc.process([], [[b]], { x: new Float32Array([x]), level: new Float32Array([level]) }); out.set(b, i) }
  return { out, reports }
}

describe('소리 스레드 처리기 = 메인 쪽 계산(같은 뜻)', () => {
  for (const src of ['sin(2 * pi * 220 * t + prev * x * 1.5)', 'prev * (3.5 + x * 0.49) * (1 - prev) + (t < 0.0001 ? 0.3 : 0)', 't * 110 % 1 * 2 - 1', 'tanh(sin(2*pi*55*t) * (1 + x * 8))', 'ph = (ph + 220 * dt) % 1; u = u == 0 ? 0.4 : u * (3.6 + x * 0.39) * (1 - u); sin(2 * pi * ph) * (0.6 + 0.4 * u)'])
    it(src, () => {
      const sr = 16000, a = runWorklet(src, 0.5, sr, 0.7).out, b = renderExprVoice(src, 0.5, sr, () => Math.fround(0.7)).pcm // AudioParam은 32비트 — 혼돈 지도는 그 차이도 키움
      expect(a.length).toBe(b.length)
      let worst = 0; for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i]! - b[i]!))
      expect(worst).toBeLessThan(1e-6)
      expect(pcmStats({ pcm: b, bad: 0, clipped: 0, sampleRate: sr }).peak).toBeGreaterThan(0.05)
    })
  // EXPR-CLOSURE-01(ADR-02 ①): 처리기의 묶은 길과 해석기 길이 샘플마다 **비트까지** 같고(같은 32비트 x), 보고가 어느 길로 돌았는지 말한다
  for (const src of ['sin(2 * pi * 220 * t + prev * x * 1.5)', 'prev * (3.5 + x * 0.49) * (1 - prev) + (t < 0.0001 ? 0.3 : 0)', 'ph = (ph + 220 * dt) % 1; u = u == 0 ? 0.4 : u * (3.6 + x * 0.39) * (1 - u); sin(2 * pi * ph) * (0.6 + 0.4 * u)', 'log(sin(t * 900) - 0.2)', 'boom = boom * 3 + 1; boom * 1e-5 % 1'])
    it(`처리기 안: 묶은 길 = 해석기 길 · ${src}`, () => {
      const a = runWorklet(src, 0.5, 16000, 0.7, 1, false), b = runWorklet(src, 0.5, 16000, 0.7, 1, true)
      for (let i = 0; i < a.out.length; i++) if (!Object.is(a.out[i], b.out[i])) throw new Error(`샘플 ${i}: 묶음 ${a.out[i]} ≠ 해석기 ${b.out[i]}`)
      const ra = a.reports as { bad: number; clipped: number; mode: string; ms: number; state: { prev: number; vars: number[] } }[], rb = b.reports as typeof ra
      expect(ra.map((r) => [r.bad, r.clipped, r.state.prev, ...r.state.vars])).toEqual(rb.map((r) => [r.bad, r.clipped, r.state.prev, ...r.state.vars]))
      expect(ra[0]!.mode).toBe('closure'); expect(rb[0]!.mode).toBe('interp')
      expect(ra[0]!.ms).toBeGreaterThanOrEqual(0)
    })
  // EXPR-MEMORY-01: delay — 처리기(두 길) = 메인 쪽, 샘플마다. 상한 숫자도 같아야 함
  for (const src of ['s = (t < 0.01 ? sin(t * 9000) : 0) + 0.498 * (delay(s, 1 / 110) + delay(s, 1 / 110 + dt)); s', 'y = sin(2 * pi * 330 * t) * (t < 0.05) + 0.6 * delay(y, 0.031 + 0.004 * sin(t * 3)); y * 0.5', 'delay(sin(t * 700), 0.01 * x) + delay(prev, 5)'])
    it(`delay: 처리기 묶은 길 = 해석기 길 = 메인 쪽 · ${src}`, () => {
      const sr = 16000, a = runWorklet(src, 0.6, sr, 0.7, 1, false).out, b = runWorklet(src, 0.6, sr, 0.7, 1, true).out, m = renderExprVoice(src, 0.6, sr, () => Math.fround(0.7)).pcm
      for (let i = 0; i < a.length; i++) { if (!Object.is(a[i], b[i])) throw new Error(`샘플 ${i}: 묶음 ${a[i]} ≠ 해석기 ${b[i]}`); if (!Object.is(a[i], m[i])) throw new Error(`샘플 ${i}: 처리기 ${a[i]} ≠ 메인 ${m[i]}`) }
      expect(pcmStats({ pcm: m, bad: 0, clipped: 0, sampleRate: sr }).peak).toBeGreaterThan(0.05)
    })
  // EXPR-WASM-01: 처리기의 WebAssembly 길 = 닫힘 함수 길, 샘플마다 비트까지 · 보고(깨진·잘린 수, 상태)도 같고 mode가 'wasm' · 못 올리면 닫힘 함수로 물러남
  for (const src of ['sin(2 * pi * 220 * t + prev * x * 1.5)', 'prev * (3.5 + x * 0.49) * (1 - prev) + (t < 0.0001 ? 0.3 : 0)', 'ph = (ph + 220 * dt) % 1; u = u == 0 ? 0.4 : u * (3.6 + x * 0.39) * (1 - u); sin(2 * pi * ph) * (0.6 + 0.4 * u)', 'log(sin(t * 900) - 0.2)', 'boom = boom * 3 + 1; boom * 1e-5 % 1', 's = (t < 0.01 ? sin(t * 9000) : 0) + 0.498 * (delay(s, 1 / 110) + delay(s, 1 / 110 + dt)); s', 'delay(sin(t * 700), 0.01 * x) + delay(prev, 5)'])
    it(`처리기 안: WebAssembly 길 = 닫힘 함수 길 · ${src}`, () => {
      const p = _parse(src); if (!p.ok) throw new Error(p.error)
      const a = runWorklet(src, 0.5, 16000, 0.7, 1, false, _emit(p)), b = runWorklet(src, 0.5, 16000, 0.7)
      for (let i = 0; i < a.out.length; i++) if (!Object.is(a.out[i], b.out[i])) throw new Error(`샘플 ${i}: WASM ${a.out[i]} ≠ 닫힘 ${b.out[i]}`)
      const ra = a.reports as { bad: number; clipped: number; mode: string; state: { prev: number; vars: number[] } }[], rb = b.reports as typeof ra
      expect(ra.map((r) => [r.bad, r.clipped, r.state.prev, ...r.state.vars])).toEqual(rb.map((r) => [r.bad, r.clipped, r.state.prev, ...r.state.vars]))
      expect(ra[0]!.mode).toBe('wasm'); expect(rb[0]!.mode).toBe('closure')
    })
  it('WebAssembly를 못 올리면(잘못된 바이트 = CSP가 막은 것과 같은 길) 닫힘 함수로 돌고 그렇게 보고 · 해석기 스위치가 켜져 있으면 WASM도 안 씀', () => {
    const src = 'sin(2 * pi * 220 * t)', p = _parse(src); if (!p.ok) throw new Error(p.error)
    const broken = runWorklet(src, 0.5, 16000, 0, 1, false, new Uint8Array([0, 1, 2, 3])), plain = runWorklet(src, 0.5, 16000, 0)
    expect((broken.reports[0] as { mode: string }).mode).toBe('closure'); expect([...broken.out]).toEqual([...plain.out])
    expect((runWorklet(src, 0.5, 16000, 0, 1, true, _emit(p)).reports[0] as { mode: string }).mode).toBe('interp')
  })
  it('delay 상한 숫자가 처리기와 model/expr.ts에서 같다 · 식이 바뀌면 처리기의 지연 기억도 처음부터', () => {
    const m = /const MAX_DELAYS = (\d+), MAX_DELAY_SECONDS = (\d+), MAX_DELAY_SAMPLES = (\d+)/.exec(EXPR_VOICE_WORKLET)!
    expect([Number(m[1]), Number(m[2]), Number(m[3])]).toEqual([_MAX_DELAYS, _MAX_DELAY_SECONDS, _MAX_DELAY_SAMPLES])
    const { proc } = worklet(16000), blk = () => { const b = new Float32Array(128); proc.process([], [[b]], { x: new Float32Array([1]), level: new Float32Array([1]) }); return b }
    proc.port.onmessage!({ data: { prog: programOf('delay(x, 0.001)') } }); blk(); expect(blk()[0]).toBe(1)
    proc.port.onmessage!({ data: { prog: programOf('delay(x, 0.001) * 1') } }); expect(blk()[0]).toBe(0) // 새 식 = 빈 기억
  })
  it('처리기 원문에 eval·new Function·importScripts·fetch가 없다 · WebAssembly는 메인이 준 바이트를 올리는 한 곳뿐(EXPR-WASM-01, 사용자 승인 11-13) · 모르는 함수 이름·깨진 트리는 NaN → 0으로 내고 셈', () => {
    const code = EXPR_VOICE_WORKLET.replace(/\/\/.*$/gm, '')
    expect(code).not.toMatch(/\beval\s*\(|new\s+Function|importScripts|\bfetch\s*\(|compileStreaming|instantiateStreaming/)
    expect(code.match(/new WebAssembly\.\w+/g)).toEqual(['new WebAssembly.Instance', 'new WebAssembly.Module'])
    const { proc, reports } = worklet(16000)
    proc.port.onmessage!({ data: { prog: { ast: { k: 'call', fn: 'constructor', args: [{ k: 'num', v: 1 }] }, sets: [{ i: 0, e: { k: 'nope' } }], n: 1 } } })
    const out = new Float32Array(4096); for (let i = 0; i < 4096; i += 128) { const blk = new Float32Array(128); proc.process([], [[blk]], { x: new Float32Array([0]), level: new Float32Array([1]) }); out.set(blk, i) }
    expect(out.every((v) => v === 0)).toBe(true)
    expect((reports[0] as { mode: string }).mode).toBe('closure')
    // 해석기 길도 같은 거절(물려받은 이름 constructor를 함수로 부르지 않음) · 해석기 길에서는 묶지 않는다(끄는 스위치가 묶기까지 건너뜀)
    const w2 = worklet(16000); w2.proc.port.onmessage!({ data: { interp: true, prog: { ast: { k: 'call', fn: 'constructor', args: [{ k: 'num', v: 1 }] }, sets: [], n: 0 } } })
    const blk2 = new Float32Array(128); for (let i = 0; i < 4096; i += 128) w2.proc.process([], [[blk2]], { x: new Float32Array([0]), level: new Float32Array([1]) })
    expect(blk2.every((v) => v === 0)).toBe(true)
    expect((w2.reports[0] as { mode: string; bad: number; clock: string }).mode).toBe('interp'); expect((w2.reports[0] as { bad: number }).bad).toBe(4096)
    expect((w2.proc as unknown as { out: unknown }).out).toBeNull()
    expect(['performance', 'date']).toContain((w2.reports[0] as { clock: string }).clock)
    expect((reports[0] as { bad: number }).bad).toBe(4096) // 첫 보고(4000샘플을 넘긴 덩어리 끝 = 4096)까지 전부 깨진 샘플로 셈
  })
  it('깨진 샘플(log 음수)은 0으로 내고 세어서 알린다 · 식이 없으면 조용', () => {
    const { out, reports } = runWorklet('log(-1 - x)', 0.5, 16000, 0)
    expect(out.every((v) => v === 0)).toBe(true)
    expect((reports[0] as { bad: number }).bad).toBeGreaterThan(0)
    expect(renderExprVoice('log(-1 - x)', 0.5, 16000).bad).toBe(8000)
  })
})

describe('새 소리 계산 법칙이 실제 파형을 바꾼다', () => {
  it('되먹임(prev) 세기 x가 커지면 파형이 거칠어짐(0 지나기 늘어남) — 같은 식, 다른 입력', () => {
    const src = 'sin(2 * pi * 220 * t + prev * x * 1.5)'
    const calm = pcmStats(renderExprVoice(src, 1, 16000, () => 0)), rough = pcmStats(renderExprVoice(src, 1, 16000, () => 1))
    expect(Math.abs(calm.zeroCrossHz - 220)).toBeLessThan(3) // 되먹임 없으면 220Hz 사인
    expect(rough.zeroCrossHz).not.toBeCloseTo(calm.zeroCrossHz, 0)
  })
  it('사람이 식 한 줄을 고치면(명령, 실행 취소 한 칸) 실제 파형이 바뀌고 원래 작품은 그대로', () => {
    const p = withVoice(), before = JSON.stringify(p)
    const r = executeTransaction({ document: p, revision: 0 }, { id: 'h', label: '식 소리 고침', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: 'v1', source: 'sin(2 * pi * 330 * t + prev * x * 3)' } }] })
    if (!r.ok) throw new Error(r.error.message)
    const q = r.state.document
    const a = renderExprVoice(p.composition.nodes.v1!.code!.source, 0.5, 16000, () => 0.5).pcm, b = renderExprVoice(q.composition.nodes.v1!.code!.source, 0.5, 16000, () => 0.5).pcm
    expect(a.some((v, i) => Math.abs(v - b[i]!) > 0.01)).toBe(true)
    expect(JSON.stringify(p)).toBe(before)
    expect(q.composition.nodes.v1!.effects).toEqual(expect.arrayContaining(['device-output', 'stateful', 'reads-time']))
  })
})

function withVoice(source?: string, level?: number): Project {
  const n = exprVoiceNode('v1', source)
  if (level !== undefined) n.params[0]!.base = level
  const r = executeTransaction({ document: firstArtworkProject(), revision: 0 }, { id: 'w', label: '식 소리 더함', origin: 'user', ops: [
    { type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-v1-x', source: { nodeId: 'node-form3d', portId: 'energy' }, target: { nodeId: 'v1', portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-v1-r', source: { nodeId: 'v1', portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } } } },
  ] })
  if (!r.ok) throw new Error(r.error.message)
  return r.state.document
}

describe('작품 안에서: 결과에 이으면 소리 실행자 · x는 연결대로', () => {
  it('3D 표면 에너지 → 식 소리 x: plan은 web-audio(상태 식 실행자 아님), x는 연결대로 0이 아님', () => {
    const p = withVoice()
    expect(soundingExprVoiceIds(p)).toEqual(['v1'])
    const v = plan(p).nodes.find((x) => x.id === 'v1')!
    expect(v.executors).toEqual(['web-audio'])
    expect(plan(p).nodes.find((x) => x.id === 'node-form3d')!.executors).toContain('web-audio')
    const live = new Map([['node-form3d:energy', 0.4]])
    expect(exprVoices(p, 1, undefined, live).voices.get('v1')!.x).toBeCloseTo(0.4, 6)
  })
})

describe('AI가 새 소리 계산 법칙을 쓰고 실제 파형 관찰로 고친다', () => {
  let k = 0
  const ids = () => `ai-${++k}`
  const base = () => ({ document: firstArtworkProject(), revision: 0 })
  it('add expr-voice + code + 연결 → 관찰에 실제 파형 사실 · 소리 안 냄(Level 0)·깨짐은 문제', () => {
    const good = planFromAI(JSON.stringify({ steps: [{ add: 'expr-voice', as: 'v', code: 'sin(2*pi*110*t + prev*(0.5 + x*2))' }, { connect: { from: 'node-form3d.energy', to: '$v.in' } }, { connect: { from: '$v.out', to: 'node-result.audio' } }] }), base(), ids)
    if (!good.ok) throw new Error(good.problems.join())
    const after = executeTransaction(base(), good.proposal.transaction); if (!after.ok) throw new Error(after.error.message)
    const seen = observeChange(base().document, after.state.document, 6)
    expect(seen.problems).toEqual([])
    expect(seen.facts.join('\n')).toMatch(/실제 파형\(앞 6초, 16000Hz로 샘플마다 계산\): 세기 0\.\d+/)
    const broken = withVoice('sqrt(-1 - x)'), mute = withVoice(undefined, 0)
    expect(observeChange(firstArtworkProject(), broken, 1).problems.join()).toMatch(/숫자를 깨뜨림/)
    expect(observeChange(firstArtworkProject(), mute, 1).problems.join()).toMatch(/소리를 안 내요/)
  })
})

describe('이름 붙인 상태(gen~ History 차용) — 식 언어 확장', () => {
  it('위상을 스스로 쌓는 발진기: ph = (ph + 220·dt) % 1 → 220Hz', () => {
    expect(Math.abs(pcmStats(renderExprVoice('ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)', 1, 16000)).zeroCrossHz - 220)).toBeLessThan(2)
  })
  it('줄 앞에서 읽으면 앞 바퀴 값, 뒤에서 읽으면 이번 값 · 정해진 이름·"=" 잘못 쓰기는 거절 · 이름 8개 상한', () => {
    // a는 이번 바퀴에 1 더해지고, b는 a를 정하기 전(앞 바퀴 a)을 읽음 → 출력 = a - b = 1
    const pcm = renderExprVoice('b = a; a = a + 1; a - b', 0.01, 1000).pcm
    expect(Array.from(pcm).every((v) => v === 1)).toBe(true)
    expect(parseExpr('x = 1; x').ok).toBe(false)
    expect(parseExpr('sin = 1; sin').ok).toBe(false)
    const eq = parseExpr('a = 1; a = 2'); expect(eq.ok).toBe(false)
    expect(parseExpr(Array.from({ length: 9 }, (_, i) => `s${i} = 1;`).join(' ') + ' 0').ok).toBe(false)
    const ok = parseExpr('acc = acc + x * dt; acc'); expect(ok.ok && ok.usesState && ok.names).toEqual(['acc'])
  })
  it('결과 바퀴(조절 식)에서도 이름 상태가 이어진다: acc = acc + x·dt는 x를 쌓음(적분)', () => {
    const book = new SimLive(), p = firstArtworkProject(), r = executeTransaction({ document: p, revision: 0 }, { id: 'i', label: '적분 식', origin: 'user', ops: [
      { type: 'node.add', args: { node: { ...exprNode('acc', 'acc = acc + x * dt; acc') }, position: { x: 0, y: 0 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-acc', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'acc', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-acc-o', source: { nodeId: 'acc', portId: 'out' }, target: { nodeId: 'node-form3d', portId: 'twist' } } } },
    ] })
    if (!r.ok) throw new Error(r.error.message)
    const q = r.state.document
    let t = 0, last = 0, sum = 0
    for (let k = 0; k < 60; k++) { t += 1 / 30; const live = book.step(q, t, 1 / 30); sum += (controlAt(q, 'acc', 'in', t, undefined, live)) / 30; last = live.get('acc') ?? 0 }
    expect(last).toBeGreaterThan(0)
    expect(Math.abs(last - sum)).toBeLessThan(0.05)
  })
})

describe('실제 AI(Claude Opus 5.5)가 만든 작품 W3 — 주기 배가 혼돈 소리', () => {
  const w3 = (): Project => { const r = parseProject(w3Json); if (!r.ok) throw new Error(r.error.message); return r.document }
  const w2 = (): Project => { const r = parseProject(w2Json); if (!r.ok) throw new Error(r.error.message); return r.document }
  it('기록된 마지막 AI 답(answer-2)을 W2에 같은 계약으로 다시 적용하면 W3와 같은 구조', () => {
    let k = 0
    const r = planFromAI(answer2, { document: w2(), revision: 0 }, () => `re-${++k}`)
    if (!r.ok) throw new Error(r.problems.join())
    const after = executeTransaction({ document: w2(), revision: 0 }, r.proposal.transaction); if (!after.ok) throw new Error(after.error.message)
    const shape = (p: Project) => ({ labels: p.composition.nodeOrder.map((id) => p.composition.nodes[id]!.label), codes: Object.values(p.composition.nodes).map((x) => x.code?.source ?? null).sort(), edges: p.composition.edgeOrder.length })
    expect(shape(after.state.document)).toEqual(shape(w3()))
  })
  it('관찰한 대로: 표면 에너지가 낮으면 110Hz로 되풀이(1주기), 중간이면 55Hz(2주기), 높으면 되풀이가 무너짐(혼돈)', () => {
    const src = Object.values(w3().composition.nodes).find((n) => n.kind === 'audio' && n.code)!.code!.source
    const at = (x: number) => { const r = renderExprVoice(src, 1, 16000, () => x); return repetition(r.pcm, 16000, 8000, 8000) }
    expect(at(0.1).periodHz).toBeCloseTo(110, -1)
    expect(at(0.5).periodHz).toBeCloseTo(55, -1)
    expect(at(0.5).periodicity).toBeGreaterThan(0.95)
    expect(at(0.95).periodicity).toBeLessThan(0.8)
  })
})

import { STATE_LIMIT as _STATE_LIMIT } from '../model/expr.ts'
import { describe as _d, it as _i, expect as _e } from 'vitest'
_d('식 소리 처리기 파일(real-app 2026-11-09: blob: 대신 앱 파일)', () => {
  _i('파일의 LIMIT가 model/expr.ts STATE_LIMIT와 같다', () => { const m = /const LIMIT = ([0-9.e+]+)/.exec(EXPR_VOICE_WORKLET); _e(m && Number(m[1])).toBe(_STATE_LIMIT) })
})
