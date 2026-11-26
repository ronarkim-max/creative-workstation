/**
 * SEMPORT-02(AI-EXT-01 묶음 2) — Max 시간·상태 원리(envelope line~ · 되먹임 지연 tapin~/tapout~)를 Pd로 옮겨 **진짜 Pd PCM**으로 대조.
 * 등급: 실제 엔진(VM 진짜 Pd 0.56.5 pd-serve, 오프라인 블록 처리 48 kHz) + 단위(해석 기준 = 원리의 식). **Max 실행 대조 아님**(PC 몫).
 * 비교 셋(같은 fixture · 같은 엔진 · 같은 입력): ① 이번 의미 규칙(vanilla) ② 옛 변환기(이름 치환 기준선 — f92d51f6 판 그대로)
 * ③ cyclone/line~(Max 판을 따라 쓴 다른 구현 — envelope만). 수용 기준: docs/working/AI_EXT_20261125.md 묶음 2 AC(구현 전 고정).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { PD_SERVE, runPatch } from './pd-dsptest/engine.ts'
import { allBoxes, parsePatch } from './pd-dsptest/patch.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..')
const FIX = (n: string) => resolve(ROOT, `integrations/pd-port/fixtures/${n}.maxpat`)
const tmp = mkdtempSync(join(tmpdir(), 'semport-dsp-'))
const OLD = join(tmp, 'old')
execFileSync('mkdir', ['-p', OLD])
for (const f of ['maxpat2pd.py', 'objects.json']) writeFileSync(join(OLD, f), execFileSync('git', ['-C', ROOT, 'show', `f92d51f6:integrations/pd-port/${f}`]))
// oxlint-disable-next-line no-explicit-any
type Any = any
function convert(name: string, o: { old?: boolean; libs?: string } = {}) {
  const tag = `${name}-${o.old ? 'old' : 'new'}-${o.libs ?? 'v'}`, out = join(tmp, `${tag}.pd`), rep = join(tmp, `${tag}.json`)
  const conv = o.old ? join(OLD, 'maxpat2pd.py') : resolve(ROOT, 'integrations/pd-port/maxpat2pd.py')
  execFileSync('python3', ['-I', conv, FIX(name), '-o', out, '--report', rep, '--force', ...(o.libs ? ['--libs', o.libs] : [])], { stdio: 'pipe' })
  return { text: readFileSync(out, 'utf8'), report: JSON.parse(readFileSync(rep, 'utf8')) as Any }
}
const SR = 48000
const render = (text: string, seconds: number, before: string) => runPatch(text, { seconds, engine: 'native', sampleRate: SR, before })
const maxErr = (x: Float32Array, f: (n: number) => number, from = 0, to = x.length) => { let m = 0, at = -1; for (let n = from; n < to; n++) { const e = Math.abs(x[n]! - f(n)); if (e > m) { m = e; at = n } } return { m, at } }
const firstAt = (x: Float32Array, p: (v: number) => boolean, from = 0) => { for (let n = from; n < x.length; n++) if (p(x[n]!)) return n; return -1 }

describe.skipIf(!existsSync(PD_SERVE))('SEMPORT-02 시간·상태 원리 Max → Pd(진짜 Pd PCM)', () => {
  // envelope: 원리 = 지금 값에서 목표로 곧게, 구간마다 차례로 — "1 2 0 405" = 2 ms에 1로, 이어서 405 ms에 0으로 · glide = [pack 0. 30] → 30 ms에 v로
  const A = 2 * SR / 1000, D = 405 * SR / 1000, G = 30 * SR / 1000
  const env = (n: number) => (n <= A ? n / A : Math.max(0, 1 - (n - A) / D))
  const glide = (n: number) => 0.8 * Math.min(1, n / G)
  const BEFORE_ENV = '__send go bang; __send go2 0.8;'

  it('AC-E1 envelope·glide: 의미 규칙(vline~ + 구간 이어 쓰기 + [pack 0. 30] 인자 보존) PCM = 원리의 식(오차 < 한 표본 경사)', () => {
    const { text, report } = convert('envelope')
    expect(text).toMatch(/^#X msg \d+ \d+ 1 2 \\, 0 405 2;$/m)
    expect(text).toMatch(/^#X obj \d+ \d+ pack 0\. 30;$/m)
    const r = render(text, 0.5, BEFORE_ENV), L = r.out[0]!, R = r.out[1]!
    const e = maxErr(L, env, 0, Math.round(0.45 * SR)), g = maxErr(R, glide, 0, Math.round(0.45 * SR))
    expect(e.m).toBeLessThan(1 / A + 1e-6) // 오르막 한 표본(가장 가파른 곳) 안
    expect(g.m).toBeLessThan(0.8 / G + 1e-6)
    expect(Math.abs(firstAt(L, (v) => v >= 1 - 1e-6) - A)).toBeLessThanOrEqual(1)
    expect(Math.abs(firstAt(L, (v) => v <= 1e-6, A + 10) - (A + D))).toBeLessThanOrEqual(1)
    // 끝 bang 출구(1) 선은 Pd에 없음 → 미지원으로 정직하게(조용히 지우지 않음)
    expect(report.dropped_cords.length).toBe(1)
    expect(report.semantic.items.filter((i: Any) => i.level === 'unsupported').map((i: Any) => i.aspect)).toEqual(['cord'])
    expect(report.semantic.items.filter((i: Any) => i.max === 'line~').map((i: Any) => i.level)).toEqual(['conditional', 'conditional'])
  })

  it('AC-E2 기준선(옛 변환기)은 envelope가 무음(max/line~ 자리)·glide 인자 잃음 — 시험이 차이를 잡음', () => {
    const { text, report } = convert('envelope', { old: true })
    expect(report.unconverted.map((u: Any) => u.max)).toEqual(['line~', 'line~'])
    expect(text).toMatch(/^#X obj \d+ \d+ pack;$/m) // 옛 fill: 'types/initial...' 이름이 {types} 자리에 안 들어감
    const r = render(text, 0.5, BEFORE_ENV)
    expect(Math.max(...r.out[0]!.map(Math.abs))).toBe(0)
  })

  it('AC-E3 다른 구현(cyclone/line~ = Max 판 따름)과도 같은 식 안 — 두 구현 차이를 수치로', () => {
    const { text } = convert('envelope', { libs: 'vanilla,cyclone' })
    expect(text).toMatch(/cyclone\/line~/)
    const r = render(text, 0.5, BEFORE_ENV), L = r.out[0]!
    const vline = render(convert('envelope').text, 0.5, BEFORE_ENV).out[0]!
    expect(maxErr(L, env, 0, Math.round(0.45 * SR)).m).toBeLessThan(1 / A + 1e-6)
    let d = 0; for (let n = 0; n < L.length; n++) d = Math.max(d, Math.abs(L[n]! - vline[n]!))
    expect(d).toBeLessThan(1 / A + 1e-6) // 시작 자리(블록·표본) 차이만
  })

  // 되먹임 지연: 원리 = tap[n] = x[n−D] + g·tap[n−D] · 펄스(1, 64표본 — sig~는 블록 경계에서 바뀜) → k번째 메아리 = g^(k−1) · 간격 D = 31.7 ms
  const DLY = 31.7 * SR / 1000
  it('AC-D1 되먹임 지연: 짝마다 다른 지연선 · 메아리 간격 31.7 ms(±1표본) · 크기 0.5^(k−1)(±1e-5) — 5개', () => {
    const { text, report } = convert('feedback-delay')
    expect(text).toMatch(/delwrite~ \$0-tap\d+ 400;/); expect(text).toMatch(/delread~ \$0-tap\d+ 31\.7;/)
    expect(report.dropped_cords).toEqual([]); expect(report.paired_cords.length).toBe(1)
    const r = render(text, 0.25, '__send imp bang;'), L = r.out[0]!
    expect(r.log).not.toMatch(/multiply defined|error/)
    const on: number[] = []; let from = 0
    for (let k = 1; k <= 5; k++) { const i = firstAt(L, (v) => Math.abs(v) > 1e-3, from); on.push(i); expect(Math.abs(L[i + 10]! - 0.5 ** (k - 1))).toBeLessThan(1e-5); from = i + 200 }
    const gaps = on.slice(1).map((v, i) => v - on[i]!)
    for (const gp of gaps) expect(Math.abs(gp - DLY)).toBeLessThanOrEqual(1)
    expect(Math.abs(on[0]! - DLY)).toBeLessThanOrEqual(64 + 1) // 첫 메아리: 펄스 시작(블록 경계 · bang은 0에) + D
  })

  it('AC-D2 기준선(옛 변환기)은 지연선 이름 겹침·31.7 버림 → 메아리 간격이 31.7 ms가 아님', () => {
    const { text } = convert('feedback-delay', { old: true })
    expect(text).toMatch(/delread4~ \$0-dl 31\.7;/)
    const r = render(text, 0.25, '__send imp bang;'), L = r.out[0]!
    const i0 = firstAt(L, (v) => Math.abs(v) > 1e-3), i1 = firstAt(L, (v) => Math.abs(v) > 1e-3, i0 + 200)
    expect(i1 === -1 || Math.abs(i1 - i0 - DLY) > 1).toBe(true)
  })

  it('AC-D3 큰 작품(tidewell FDN): 8 지연선 이름이 모두 다르고 Pd 로그에 multiply defined 없음 · 맞는 선을 버리지 않음', () => {
    const src = resolve(ROOT, 'integrations/artworks/tidewell/max/tidewell_fdn.maxpat'), before = createHash('sha256').update(readFileSync(src)).digest('hex')
    const out = join(tmp, 'tw.pd'), rep = join(tmp, 'tw.json')
    execFileSync('python3', ['-I', resolve(ROOT, 'integrations/pd-port/maxpat2pd.py'), src, '-o', out, '--report', rep, '--force'], { stdio: 'pipe' })
    const text = readFileSync(out, 'utf8'), report = JSON.parse(readFileSync(rep, 'utf8'))
    const names = [...text.matchAll(/delwrite~ (\S+) /g)].map((m) => m[1])
    expect(names.length).toBe(8); expect(new Set(names).size).toBe(8)
    expect(report.dropped_cords).toEqual([])
    expect(report.unconverted.map((u: Any) => u.max)).toEqual(['udpreceive 7405']) // gate 1 → spigot(입구 맞바꿈)까지 — AC보다 하나 더 옮김
    const r = render(text, 0.3, '__send pd-canvas loadbang;')
    expect(r.log).not.toMatch(/multiply defined/)
    // 작품 안 입구 [r tidewell_in](UDP와 같은 route)로 같은 사건을 넣으면 진짜 Pd에서 소리가 남 · 옛 변환기는 같은 입력에 무음
    const IN = '__send pd-canvas loadbang; __send tidewell_in /cw/world/playing 1; __send tidewell_in /cw/seq/tw_drip 1 0.8; __send tidewell_in /cw/seq/tw_strike 1 0.8; __send tidewell_in /cw/sound 2; __send tidewell_in /cw/surface 2;'
    const live = render(text, 2, IN), rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length)
    expect(rms(live.out[0]!)).toBeGreaterThan(1e-4); expect(live.out[0]!.some((v) => Number.isNaN(v))).toBe(false)
    const oldOut = join(tmp, 'tw-old.pd')
    execFileSync('python3', ['-I', join(OLD, 'maxpat2pd.py'), src, '-o', oldOut, '--force'], { stdio: 'pipe' })
    expect(rms(render(readFileSync(oldOut, 'utf8'), 2, IN).out[0]!)).toBe(0)
    expect(createHash('sha256').update(readFileSync(src)).digest('hex')).toBe(before)
  })

  // 11-26 독립 검토 항목 3: 지연선 이름이 캔버스 안 상자 번호($0-tap{k})라 $0을 같이 쓰는 부모·형제·깊은 하위 패치가 같은 이름을 받았다.
  // 기대(고치기 전에 적음): 네 지연선(부모 31.7 ms·0.5 · a 13·0.4 · b 21·0.3 · c/deep 7.5·0.6)이 이름 4개로 따로 · 한 입구만 치면 그 지연선만 울림(나머지 정확히 0)
  // · 메아리 간격 ±1표본 · 크기 g^(k−1) ±1e-5 · 넷을 함께 쳐도 각자 혼자 칠 때와 같음 · 로그에 multiply defined 없음. 고치기 전 판(40dd10bb)은 이 시험에서 실패해야 함.
  const UNITS = [{ imp: 'imp0', ms: 31.7, g: 0.5 }, { imp: 'imp1', ms: 13, g: 0.4 }, { imp: 'imp2', ms: 21, g: 0.3 }, { imp: 'imp3', ms: 7.5, g: 0.6 }]
  const scopes = (text: string) => {
    const reads = allBoxes(parsePatch(text)).filter((x) => x.box.cls === 'delread~')
    // delread~ 이름 ms → 어느 단위인지(지연 시간으로)
    return reads.map((x) => ({ id: `u${UNITS.findIndex((u) => String(u.ms) === x.box.atoms[4])}`, path: x.path, name: x.box.atoms[3]! }))
  }
  it('11-26 항목 3: 부모·형제·깊은 하위 패치의 지연선이 서로 다른 이름 · 진짜 Pd에서 혼선 없음 · 지연·되먹임 각자 그대로', () => {
    const { text, report } = convert('delay-scopes')
    const pr = scopes(text)
    expect(pr.map((p) => p.id).sort()).toEqual(['u0', 'u1', 'u2', 'u3'])
    expect(new Set(pr.map((p) => p.name)).size).toBe(4)
    expect(report.delay_lines.map((d: Any) => d.tapin).sort()).toEqual(['/obj-20/obj-8', '/obj-21/obj-8', '/obj-22/obj-1/obj-8', '/obj-8'])
    const probes = pr.map((p) => ({ id: p.id, path: p.path }))
    const run = (before: string) => runPatch(text, { seconds: 0.2, engine: 'native', sampleRate: SR, before, probes })
    const solo = UNITS.map((u) => run(`__send ${u.imp} bang;`))
    UNITS.forEach((u, k) => {
      const r = solo[k]!
      expect(r.log).not.toMatch(/multiply defined|error/)
      for (let j = 0; j < UNITS.length; j++) if (j !== k) expect(Math.max(...r.probes[`u${j}`]!.map(Math.abs)), `u${k} 쳤는데 u${j}가 울림`).toBe(0)
      const x = r.probes[`u${k}`]!, D = u.ms * SR / 1000, on: number[] = []
      let from = 0
      for (let m = 1; m <= 4; m++) { const i = firstAt(x, (v) => Math.abs(v) > 1e-4, from); on.push(i); expect(Math.abs(x[i + 10]! - u.g ** (m - 1)), `u${k} 메아리 ${m}`).toBeLessThan(1e-5); from = i + 200 }
      on.slice(1).forEach((v, i) => expect(Math.abs(v - on[i]! - D), `u${k} 간격`).toBeLessThanOrEqual(1))
    })
    const all = run(UNITS.map((u) => `__send ${u.imp} bang;`).join(' '))
    for (let k = 0; k < UNITS.length; k++) {
      const a = all.probes[`u${k}`]!, b = solo[k]!.probes[`u${k}`]!
      let d = 0; for (let n = 0; n < a.length; n++) d = Math.max(d, Math.abs(a[n]! - b[n]!))
      expect(d, `u${k}: 함께 칠 때 ≠ 혼자 칠 때`).toBeLessThan(1e-6)
    }
    // 시험이 결함을 잡는지: 고치기 전 변환기(40dd10bb)는 같은 fixture에서 이름이 겹치고 진짜 Pd가 multiply defined를 말함
    const PREV = join(tmp, 'prev'); execFileSync('mkdir', ['-p', PREV])
    for (const f of ['maxpat2pd.py', 'objects.json']) writeFileSync(join(PREV, f), execFileSync('git', ['-C', ROOT, 'show', `40dd10bb:integrations/pd-port/${f}`]))
    const prevOut = join(tmp, 'prev.pd'); execFileSync('python3', ['-I', join(PREV, 'maxpat2pd.py'), FIX('delay-scopes'), '-o', prevOut, '--force'], { stdio: 'pipe' })
    const prev = readFileSync(prevOut, 'utf8')
    expect(new Set(scopes(prev).map((p) => p.name)).size).toBeLessThan(4)
    expect(runPatch(prev, { seconds: 0.05, engine: 'native', sampleRate: SR, before: '__send imp1 bang;' }).log).toMatch(/multiply defined/)
  })

  // 11-26 남은 것 ②(사용자 '코드로'): delay-scopes에서 빼 두었던 선을 되살린 fixture — [p c] 안 outlet의 이웃은 [p deep]뿐(이름에 ~ 없음, [p c] outlettype 비움).
  // 기대(고치기 전에 적음): 진짜 Pd 로그에 연결 오류 없음 · imp3만 치면 c/deep 메아리(7.5 ms · 0.6)가 dac~ 오른쪽(out1)으로 나옴(±1표본 · ±1e-5) · 왼쪽(out0)은 0
  // · imp0만 치면 반대. 고치기 전 판(f6aae683)은 "signal outlet connect … nonsignal inlet"으로 선이 안 생기고 out1이 늘 0이어야 함.
  it('11-26 남은 것 ②: 다단 하위 패치의 신호 outlet이 outlet~로 — 진짜 Pd에서 선이 생기고 신호가 바깥까지 흐름', () => {
    const { text, report } = convert('delay-scopes-sig')
    expect(report.ports.find((p: Any) => p.at === '/obj-22/obj-12')).toMatchObject({ pd: 'outlet~', signal: true })
    const r3 = render(text, 0.1, '__send imp3 bang;')
    expect(r3.log).not.toMatch(/signal outlet|nonsignal|error/)
    expect(Math.max(...r3.out[0]!.map(Math.abs))).toBe(0)
    const x = r3.out[1]!, D = 7.5 * SR / 1000, on: number[] = []
    let from = 0
    for (let m = 1; m <= 4; m++) { const i = firstAt(x, (v) => Math.abs(v) > 1e-4, from); on.push(i); expect(Math.abs(x[i + 10]! - 0.6 ** (m - 1)), `메아리 ${m}`).toBeLessThan(1e-5); from = i + 200 }
    on.slice(1).forEach((v, i) => expect(Math.abs(v - on[i]! - D), '간격').toBeLessThanOrEqual(1))
    const r0 = render(text, 0.1, '__send imp0 bang;')
    expect(Math.max(...r0.out[0]!.map(Math.abs))).toBeGreaterThan(0.9); expect(Math.max(...r0.out[1]!.map(Math.abs))).toBe(0)
    // 시험이 결함을 잡는지: 고치기 전 변환기(f6aae683)는 같은 fixture에서 제어 outlet → 진짜 Pd가 연결을 거절 · 바깥은 무음
    const PREV = join(tmp, 'prev-sig'); execFileSync('mkdir', ['-p', PREV])
    for (const f of ['maxpat2pd.py', 'objects.json']) writeFileSync(join(PREV, f), execFileSync('git', ['-C', ROOT, 'show', `f6aae683:integrations/pd-port/${f}`]))
    const prevOut = join(tmp, 'prev-sig.pd'); execFileSync('python3', ['-I', join(PREV, 'maxpat2pd.py'), FIX('delay-scopes-sig'), '-o', prevOut, '--force'], { stdio: 'pipe' })
    const prev = render(readFileSync(prevOut, 'utf8'), 0.1, '__send imp3 bang;')
    expect(prev.log).toMatch(/signal outlet connect.*nonsignal inlet/)
    expect(Math.max(...prev.out[1]!.map(Math.abs))).toBe(0)
  })
})
