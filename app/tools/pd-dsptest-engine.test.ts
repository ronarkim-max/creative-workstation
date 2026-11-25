/**
 * PD-MCP-PORT-01 6B·6D·6A 진짜 엔진 시험(등급: unit — 앱이 쓰는 진짜 Pd wasm(app/src/worklets/pd/pd-lite.wasm)을 Node에서 오프라인 블록 처리, 오디오 장치 없음).
 * 계측 네이티브 주인(integrations/pd-port/dsptest/native/build.sh)이 있으면 같은 판정·실제 DSP 순서까지 대조한다.
 */
import { describe, expect, it } from 'vitest'
import { verify, checkKinds } from './pd-dsptest/checks.ts'
import { nativeAvailable, runPatch } from './pd-dsptest/engine.ts'
import { BROKEN, EXAMPLES } from './pd-dsptest/examples.ts'
import { cpuPerObject, dspOrderReconstructed, lint, measureObjects } from './pd-dsptest/introspect.ts'
import { parsePatch, toFudi } from './pd-dsptest/patch.ts'
import { stats } from './pd-dsptest/analysis.ts'

const same = (a: Float32Array, b: Float32Array) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))

describe('PD-MCP-PORT-01 자동 DSP 검증(진짜 Pd 엔진)', () => {
  for (const e of EXAMPLES) it(`${e.name}: "${e.intent}" 통과 · 틀린 패치(${e.wrong.why})는 실패`, () => {
    const ok = verify(e.patch, e.spec)
    expect(ok.verdicts.filter((v) => !v.pass).map((v) => v.reason)).toEqual([])
    const bad = verify(e.wrong.patch, e.wrong.spec ?? e.spec)
    expect(bad.pass).toBe(false)
    expect(bad.verdicts[0]!.pass).toBe(false) // 의도 검사 자체가 잡아야 함(건강 검사만으로가 아니라)
    if (nativeAvailable()) { // (있으면) 계측 네이티브도 같은 판정
      expect(verify(e.patch, e.spec, 'native').pass).toBe(true)
      expect(verify(e.wrong.patch, e.wrong.spec ?? e.spec, 'native').verdicts[0]!.pass).toBe(false)
    }
  })
  it('등록 구조: 검사기 목록 · 모르는 검사는 이유와 함께 실패', () => {
    expect(checkKinds()).toEqual(expect.arrayContaining(['sine', 'filter', 'fm', 'am', 'delay', 'decay', 'envelope', 'density', 'healthy', 'silent']))
    const r = verify(EXAMPLES[0]!.patch, { seconds: 0.1, checks: [{ kind: 'nope' }] })
    expect(r.pass).toBe(false); expect(r.verdicts[0]!.reason).toMatch(/모르는 검사/)
  })
})

describe('PD-MCP-PORT-01 가상 프로브(원본 그대로)', () => {
  it('프로브를 끼워도 원본 글·출력 바이트가 그대로 · 프로브 신호 = 그 지점(osc~ 진폭 1, *~ 뒤 0.2) · 결정적', () => {
    const p = EXAMPLES[0]!.patch, keep = p
    const a = runPatch(p, { seconds: 0.5 }), b = runPatch(p, { seconds: 0.5, probes: [{ id: 'osc', path: '0' }, { id: 'gain', path: '1' }, { id: 'osc2', path: '0' }] })
    expect(p).toBe(keep)
    expect(same(a.out[0]!, b.out[0]!)).toBe(true)
    expect(stats(b.probes.osc!).peak).toBeCloseTo(1, 3); expect(stats(b.probes.gain!).peak).toBeCloseTo(0.2, 3)
    expect(same(b.probes.osc!, b.probes.osc2!)).toBe(true) // 다른 그림에서 잰 같은 지점이 바이트까지 같음
    expect(same(b.probes.gain!, b.out[0]!)).toBe(true)
    expect(b.renders).toBe(3)
  })
  it('(있으면) 앱 wasm과 계측 네이티브 출력이 비트까지 같음(9 예제) · 네이티브 프로브 채널(3+)이 출력·프로브 값을 바꾸지 않음', () => {
    if (!nativeAvailable()) return
    for (const e of EXAMPLES) { const o = { seconds: 0.5, before: e.spec.before }; expect(same(runPatch(e.patch, o).out[0]!, runPatch(e.patch, { ...o, engine: 'native' }).out[0]!)).toBe(true) }
    const p = EXAMPLES[2]!.patch, w = runPatch(p, { seconds: 0.5, probes: [{ id: 'm', path: '2' }] }), n = runPatch(p, { seconds: 0.5, engine: 'native', probes: [{ id: 'm', path: '2' }] })
    expect(same(w.out[0]!, n.out[0]!)).toBe(true); expect(same(w.probes.m!, n.probes.m!)).toBe(true); expect(n.renders).toBe(1)
  })
  it('.pd 파일 꼴(하위 패치 포함)도 읽어 하위 패치 안 지점에 프로브', () => {
    const pd = '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 300;\n#N canvas 0 50 450 300 gain 0;\n#X obj 10 10 inlet~;\n#X obj 10 40 *~ 0.25;\n#X obj 10 70 outlet~;\n#X connect 0 0 1 0;\n#X connect 1 0 2 0;\n#X restore 10 40 pd gain;\n#X obj 10 70 dac~;\n#X connect 0 0 1 0;\n#X connect 1 0 2 0;\n'
    expect(toFudi(parsePatch(pd))).toMatch(/__send pd-gain obj 10 40 \*~ 0.25;/)
    const r = runPatch(pd, { seconds: 0.2, probes: [{ id: 'inner', path: '1/1' }] })
    expect(stats(r.out[0]!).peak).toBeCloseTo(0.25, 3); expect(stats(r.probes.inner!).peak).toBeCloseTo(0.25, 3)
  })
  it('객체별 입출력 측정: FM 패치의 각 신호 출구(진폭 = 계산값)', () => {
    const m = Object.fromEntries(measureObjects(EXAMPLES[2]!.patch, { seconds: 0.5 }).map((x) => [x.path, x.stats.peak]))
    expect(m['0']).toBeCloseTo(1, 2); expect(m['1']).toBeCloseTo(200, 0); expect(m['2']).toBeCloseTo(1200, 0); expect(m['4']).toBeCloseTo(0.2, 2)
  })
})

describe('PD-MCP-PORT-01 introspection', () => {
  it('DSP 실행 순서: 재구성(d_ugen 규칙) — (있으면) 계측 네이티브의 실제 순서와 모든 예제에서 같음', () => {
    expect(dspOrderReconstructed(EXAMPLES[3]!.patch)).toEqual(['1', '0', '2', '3', '4']) // 링: 나중에 만든 osc~ 120이 먼저
    if (nativeAvailable()) for (const e of EXAMPLES) expect(runPatch(e.patch, { seconds: 0.05, engine: 'native' }).native!.dspOrder).toEqual(dspOrderReconstructed(e.patch))
  })
  it('연결 오류·비정상: 끊긴 신호 입력 · 지연 없는 신호 고리(+엔진 DSP loop 로그) · 못 만든 상자(Max 이름 groove~)', () => {
    const kinds = (p: string) => { const r = runPatch(p, { seconds: 0.05 }); return lint(p, r.log, r.graph) }
    expect(kinds(BROKEN.unconnected).map((i) => [i.kind, i.path])).toEqual([['unconnected-signal-input', '1']])
    const loop = kinds(BROKEN.loop)
    expect(loop.find((i) => i.kind === 'feedback-loop-no-delay')!.detail).toMatch(/\[1, 2\]/)
    expect(loop.some((i) => i.kind === 'engine-error' && /DSP loop/.test(i.text))).toBe(true)
    const f = kinds(BROKEN.failed); expect(f.map((i) => i.kind)).toContain('failed-object'); expect(f.find((i) => i.kind === 'failed-object')!.text).toBe('groove~ 440')
    expect(kinds(EXAMPLES[6]!.patch)).toEqual([]) // delwrite~/delread~ 고리는 정상
  })
  it('(있으면) 객체별 CPU·RSS: 모든 신호 상자가 블록마다 불림 · 몫 합 1', () => {
    if (!nativeAvailable()) return
    const r = runPatch(EXAMPLES[6]!.patch, { seconds: 1, engine: 'native', before: '__send trig bang;' })
    const cpu = cpuPerObject(r.native!), blocks = r.frames / 64
    expect(cpu.find((c) => c.text === 'vline~')!.calls).toBe(blocks)
    expect(cpu.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1, 6)
    expect(r.native!.rssKb.afterRender).toBeGreaterThan(0)
  })
})
