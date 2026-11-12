/**
 * EXPR-MEMORY-01 (ADR-02 ②의 첫 조각 — 언어만, 권한 변화 없음): `delay(값, 초)`. 등급: unit(실제 계산).
 * 뜻(정확히 몇 칸 전 값인가 · 칸 사이 · 상한 · 깨진 값) · 해석기 = 묶은 길(비트까지) · 그것으로 사람이 쓸 수 있게 된 것(메아리·빗살·튕기는 현).
 */
import { describe, expect, it } from 'vitest'
import { EXPR_COMPILED, MAX_DELAYS, MAX_DELAY_SAMPLES, MAX_DELAY_SECONDS, delayMemOf, parseExpr, runExpr, stepProgram } from './expr.ts'
import { exprToMax } from '../loop/max-to-expr.ts'

const SR = 8000, DT = 1 / SR
function render(src: string, n: number, xAt: (i: number) => number = () => 0, compiledOn = true): Float64Array {
  const p = parseExpr(src); if (!p.ok) throw new Error(p.error)
  const vars = new Float64Array(p.names.length), out = new Float64Array(n)
  let prev = 0, px = 0
  EXPR_COMPILED.on = compiledOn
  try { for (let i = 0; i < n; i++) { const x = xAt(i), r = stepProgram(p, x, i * DT, prev, px, DT, vars); out[i] = r.value; prev = r.value; px = x } } finally { EXPR_COMPILED.on = true }
  return out
}

describe('delay(값, 초)의 뜻', () => {
  it('정확히 그만큼 전 값: 10칸 지연 = 10샘플 전의 x, 그 전에는 0 · 가장 짧게는 1칸(0초·음수·NaN도 1칸)', () => {
    const y = render(`delay(x, ${10 * DT})`, 40, (i) => i + 1)
    for (let i = 0; i < 40; i++) expect(y[i]).toBe(i < 10 ? 0 : i - 9)
    for (const s of ['0', '-1', '0 / 0']) { const z = render(`delay(x, ${s})`, 5, (i) => i + 1); expect([...z]).toEqual([0, 1, 2, 3, 4]) }
  })
  it('칸 사이는 곧은 선: 2.5칸 지연 = 2칸 전과 3칸 전의 가운데', () => {
    const y = render(`delay(x, ${2.5 * DT})`, 8, (i) => (i + 1) * 10)
    expect(y[5]).toBeCloseTo((40 + 30) / 2, 9); expect(y[2]).toBeCloseTo(10 / 2, 9)
  })
  it(`상한: 자리 ${MAX_DELAYS}개 · ${MAX_DELAY_SECONDS}초(넘는 초는 기억 끝까지만) · delay는 상태 이름으로 못 씀 · 깨진 값은 0으로 적음`, () => {
    expect(parseExpr(Array.from({ length: MAX_DELAYS }, () => 'delay(x, 0.1)').join(' + ')).ok).toBe(true)
    const over = parseExpr(Array.from({ length: MAX_DELAYS + 1 }, () => 'delay(x, 0.1)').join(' + '))
    expect(over.ok ? '' : over.error).toContain(`${MAX_DELAYS}자리까지`)
    const bad = parseExpr('delay = 1; delay'); expect(bad.ok ? '' : bad.error).toContain('정해진 이름')
    const p = parseExpr('delay(x, 99)'); if (!p.ok) throw new Error(p.error)
    expect(p.delays).toBe(1); expect(p.usesState).toBe(true)
    const vars = new Float64Array(0); stepProgram(p, 1, 0, 0, 0, DT, vars)
    const len = delayMemOf(vars).s[0]!.b.length; expect(len).toBe(MAX_DELAY_SECONDS * SR + 2); expect(len).toBeLessThanOrEqual(MAX_DELAY_SAMPLES)
    const far = render('delay(x, 99)', MAX_DELAY_SECONDS * SR + 50, (i) => i + 1); expect(far[MAX_DELAY_SECONDS * SR - 1]).toBe(0); expect(far[MAX_DELAY_SECONDS * SR]).toBe(1); expect(far[MAX_DELAY_SECONDS * SR + 7]).toBe(8) // 99초 → 정확히 2초
    const y = render('delay(log(x), 0.001)', 20, (i) => (i === 3 ? -1 : 1)); expect([...y].every((v) => v === 0)).toBe(true) // log(1)=0, log(-1)=NaN → 0으로 적힘
  })
  it('기억은 노드(상태 배열)마다 따로 · 상태 없이 부르면 0(지어내지 않음) · 식이 바뀌면(새 상태 배열) 빈 기억에서', () => {
    const p = parseExpr(`delay(x, ${DT})`); if (!p.ok) throw new Error(p.error)
    const a = new Float64Array(0), b = new Float64Array(0)
    stepProgram(p, 7, 0, 0, 0, DT, a); stepProgram(p, 9, 0, 0, 0, DT, b)
    expect(stepProgram(p, 0, DT, 0, 0, DT, a).value).toBe(7); expect(stepProgram(p, 0, DT, 0, 0, DT, b).value).toBe(9)
    expect(runExpr(`delay(x, ${DT})`, 5, 0).value).toBe(0); expect(runExpr(`delay(x, ${DT})`, 5, 0).value).toBe(0)
  })
  it('해석기 = 묶은 길, 비트까지(되먹임·바뀌는 지연 시간·조건 안의 delay 포함)', () => {
    for (const src of [
      `y = x + 0.6 * delay(y, ${37 * DT}); y`,
      `delay(sin(t * 300), 0.002 + 0.0015 * sin(t * 11)) + delay(x, 0.0101)`,
      `s = (t < 0.01 ? sin(t * 9000) : 0) + 0.498 * (delay(s, 1 / 110) + delay(s, 1 / 110 + dt)); s`,
      `x > 0.5 ? delay(x, 0.001) : delay(prev + 1, 0.0007) * 0.5`,
      `a = delay(b, 0.003) * 0.7 + x; b = delay(a, 0.005) * -0.7 + px; a + b + delay(log(x - 0.5), 0.001)`,
    ]) {
      const xs = (i: number) => ((i * 2654435761) >>> 0) / 2 ** 32
      const A = render(src, 3000, xs, false), B = render(src, 3000, xs, true)
      for (let i = 0; i < A.length; i++) if (!Object.is(A[i], B[i])) throw new Error(`${src} · 샘플 ${i}: 해석기 ${A[i]} ≠ 묶음 ${B[i]}`)
      expect(A.some((v) => v !== 0)).toBe(true)
    }
  })
})

describe('이것으로 쓸 수 있게 된 것(전에는 식으로 못 쓰던 알고리즘)', () => {
  const period = (y: Float64Array, from: number, minLag: number, maxLag: number) => { let best = -Infinity, at = 0; for (let lag = minLag; lag <= maxLag; lag++) { let c = 0; for (let i = from; i + lag < y.length; i++) c += y[i]! * y[i + lag]!; if (c > best) { best = c; at = lag } } return at }
  it('메아리: 한 번 친 소리가 0.05초(+1샘플)마다 절반씩 작아지며 되풀이', () => {
    const y = render('y = x + 0.5 * delay(y, 0.05); y', 2000, (i) => (i === 0 ? 1 : 0))
    // 되먹임은 한 바퀴 더 늦다: 줄 머리의 y를 그 줄 안에서 읽으면 앞 바퀴 값이라, 400칸 지연 + 1칸 = 401샘플마다
    expect(y[0]).toBe(1); expect(y[401]).toBe(0.5); expect(y[802]).toBe(0.25); expect(y[1203]).toBe(0.125); expect(y[400]).toBe(0); expect(y[402]).toBe(0)
  })
  it('튕기는 현(Karplus–Strong): 짧은 떨림 하나가 지연 길이의 높이(약 110Hz)로 울리고 점점 잦아든다', () => {
    const y = render('s = (t < 0.01 ? sin(t * 9000) : 0) + 0.498 * (delay(s, 1 / 110) + delay(s, 1 / 110 + dt)); s', SR * 2)
    const lag = period(y, 800, 40, 120); expect(SR / lag).toBeGreaterThan(104); expect(SR / lag).toBeLessThan(116)
    const rms = (a: number, b: number) => { let q = 0; for (let i = a; i < b; i++) q += y[i]! ** 2; return Math.sqrt(q / (b - a)) }
    expect(rms(1000, 3000)).toBeGreaterThan(0.01); expect(rms(13000, 15000)).toBeLessThan(rms(1000, 3000) * 0.8); expect(rms(13000, 15000)).toBeGreaterThan(0)
    expect([...y].every(Number.isFinite)).toBe(true)
  })
  it('조절 식(바퀴마다): 0.5초 늦게 따라오는 움직임 — 결과 바퀴 dt = 1/60이면 30바퀴 뒤', () => {
    const p = parseExpr('delay(x, 0.5)'); if (!p.ok) throw new Error(p.error)
    const vars = new Float64Array(0), out: number[] = []
    for (let i = 0; i < 90; i++) out.push(stepProgram(p, i, i / 60, 0, 0, 1 / 60, vars).value)
    expect(out[29]).toBe(0); expect(out[30]).toBe(0); expect(out[31]).toBe(1); expect(out[89]).toBe(59)
  })
  it('바퀴 간격이 들쭉날쭉해도 "초"는 초다(조절 식 — Codex 1차가 잡은 결함): x = 흐른 시간이면 delay(x, 0.5) = 흐른 시간 − 0.5', () => {
    const p = parseExpr('delay(x, 0.5)'); if (!p.ok) throw new Error(p.error)
    for (const pattern of [[1 / 60, 1 / 120, 1 / 30, 1 / 45], [1 / 60, 1 / 60, 1 / 60, 1 / 144, 1 / 144], [0.02, 0.001, 0.05]]) {
      const vars = new Float64Array(0); let clock = 0, seen = 0
      for (let i = 0; i < 600; i++) {
        const dt = pattern[i % pattern.length]!; clock += dt
        const y = stepProgram(p, clock, clock, 0, 0, dt, vars).value
        if (clock > 0.6) { expect(Math.abs(y - (clock - 0.5))).toBeLessThan(1e-9); seen++ } else if (clock < 0.45) expect(y).toBe(0)
      }
      expect(seen).toBeGreaterThan(100)
    }
  })
  it('처음 1/60초 걸음이다가 1/240초로 빨라져도 2초 지연이 2초로 남는다(기억을 늘림) · dt 0인 걸음은 시간을 안 보냄 · 처음 dt가 0이어도 뒤에 제대로 돎', () => {
    const p = parseExpr('delay(x, 2)'); if (!p.ok) throw new Error(p.error)
    const vars = new Float64Array(0); let clock = 0
    for (let i = 0; i < 30; i++) { clock += 1 / 60; stepProgram(p, clock, clock, 0, 0, 1 / 60, vars) }
    let last = 0
    for (let i = 0; i < 240 * 5; i++) { clock += 1 / 240; last = stepProgram(p, clock, clock, 0, 0, 1 / 240, vars).value; if (clock > 2.2) expect(Math.abs(last - (clock - 2))).toBeLessThan(1e-9) }
    expect(delayMemOf(vars).s[0]!.b.length).toBeGreaterThan(480)
    const frozen = stepProgram(p, 999, clock, 0, 0, 0, vars).value; expect(Math.abs(frozen - (clock - 2))).toBeLessThan(1e-9) // dt 0: 시계가 안 가니 같은 때를 읽음
    const q = parseExpr('delay(x, 0.1)'); if (!q.ok) throw new Error(q.error)
    const v2 = new Float64Array(0); let c2 = 0; stepProgram(q, 0, 0, 0, 0, 0, v2); stepProgram(q, 0, 0, 0, 0, Number.NaN, v2)
    for (let i = 0; i < 120; i++) { c2 += 1 / 60; const y = stepProgram(q, c2, c2, 0, 0, 1 / 60, v2).value; if (c2 > 0.2) expect(Math.abs(y - (c2 - 0.1))).toBeLessThan(1e-9) }
  })
  it('기억을 늘릴 때 2초 전을 사이에 낀 앞 기록을 버리지 않는다(Codex 2차 재현: 걸음 1,1,1,1,1.5,0.1,0.1,0.1 — 전에는 5.8초에 3.8이 아니라 4)', () => {
    const p = parseExpr('delay(x, 2)'); if (!p.ok) throw new Error(p.error)
    const vars = new Float64Array(0); let clock = 0; const got: [number, number][] = []
    for (const dt of [1, 1, 1, 1, 1.5, 0.1, 0.1, 0.1, 0.1, 0.1, 0.7, 0.03, 0.03, 1.2, 0.5, 0.5, 0.01]) { clock += dt; got.push([clock, stepProgram(p, clock, clock, 0, 0, dt, vars).value]) }
    for (const [at, y] of got) if (at > 3) expect(Math.abs(y - (at - 2)), `${at}초`).toBeLessThan(1e-9)
    // 무작위 걸음 4,000번(0.001~0.4초): 늘 2초 전
    let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
    const v2 = new Float64Array(0); let c2 = 0
    for (let i = 0; i < 4000; i++) { const dt = 0.001 + rnd() * rnd() * 0.4; c2 += dt; const y = stepProgram(p, c2, c2, 0, 0, dt, v2).value; if (c2 > 3) expect(Math.abs(y - (c2 - 2))).toBeLessThan(1e-9) }
  })
  it('꽉 찼지만 아직 아무것도 안 버린 기억: 그 앞은 "아직 없던 때" = 0(Codex 3차 재현: 걸음 1,0.01,0.01,0.01,0.01 — 전에는 다섯째에 0이 아니라 1)', () => {
    const p = parseExpr('delay(x, 2)'); if (!p.ok) throw new Error(p.error)
    const vars = new Float64Array(0); let clock = 0; const out: number[] = []
    for (const dt of [1, 0.01, 0.01, 0.01, 0.01, 0.01, 0.5, 0.5, 0.2]) { clock += dt; out.push(stepProgram(p, clock, clock, 0, 0, dt, vars).value) }
    expect(out.slice(0, 7)).toEqual([0, 0, 0, 0, 0, 0, 0]) // 1.55초까지: 2초 전은 아직 없던 때
    expect(out[7]).toBeCloseTo(0.05, 9) // 2.05초: 첫 기록(1초) 바로 앞 한 걸음(0→1)을 곧게 이은 자리
    expect(out[8]).toBeCloseTo(0.25, 9) // 2.25초 → 0.25초 때
  })
  it('견줄 기준(기록을 하나도 안 버리는 느린 구현)과 같다: 무작위 걸음 300가지 × 400걸음 — 0·NaN 걸음, 아주 긴·아주 짧은 걸음, 고르다가 흐트러짐, 바뀌는 지연 시간, 아무 값', () => {
    let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
    const p = parseExpr('delay(x, px)'); if (!p.ok) throw new Error(p.error) // 지연 시간도 걸음마다 바뀜(px로 넣음)
    let compared = 0, zeros = 0
    for (let run = 0; run < 300; run++) {
      const vars = new Float64Array(0), R: { T: number; v: number }[] = []
      let clock = 0, dt0 = -1
      const base = [1 / 60, 0.5, 0.004, 1, 0.1][run % 5]!, evenFor = Math.floor(rnd() * 12)
      for (let i = 0; i < 400; i++) {
        const r = rnd()
        const dt = i < evenFor ? base : r < 0.06 ? 0 : r < 0.09 ? Number.NaN : r < 0.5 ? base * (0.2 + rnd() * 2) : rnd() * rnd() * 1.7
        const x = rnd() * 2 - 1, seconds = [0.3, 2, 5, 0.0001, -1, rnd() * 2.2][Math.floor(rnd() * 6)]!
        const ok = dt > 0 && Number.isFinite(dt), step = ok ? dt : 0
        if (dt0 < 0) dt0 = step
        // 기준: 지금 = 시계 + 걸음, 읽을 때 = 지금 − 초(0~2초로), 가장 짧게는 가장 새 기록, 기록 앞은 첫 기록 한 걸음(dt0) 전의 0에서 곧게
        const now = clock + step, sec = Math.min(2, seconds > 0 ? seconds : 0), target = now - sec
        let want = 0
        if (R.length) {
          const last = R[R.length - 1]!
          if (!(target < last.T)) want = last.v
          else {
            let j = -1; for (let q = R.length - 2; q >= 0; q--) if (R[q]!.T <= target) { j = q; break }
            if (j >= 0) { const a = R[j]!, b = R[j + 1]!, span = b.T - a.T; want = b.v + (a.v - b.v) * (span > 0 ? (b.T - target) / span : 0) }
            else { const zero = R[0]!.T - dt0; want = dt0 > 0 && target > zero ? R[0]!.v * ((target - zero) / dt0) : 0 }
          }
        }
        const got = stepProgram(p, x, 0, 0, seconds, dt, vars).value
        if (Math.abs(got - want) > 1e-9) throw new Error(`묶음 ${run} 걸음 ${i}: 기준 ${want} ≠ 실제 ${got} (dt ${dt}, 초 ${seconds}, 지금 ${now})`)
        compared++; if (want === 0) zeros++
        R.push({ T: now, v: x }); clock = now
      }
    }
    expect(compared).toBe(120000); expect(zeros).toBeLessThan(compared / 2) // 0만 견준 것이 아님
  })
  it('시작 부분: 걸음 간격이 살짝 바뀌어도 첫 값이 나타나는 모양이 고른 걸음과 같다(0에서 첫 값으로 곧게)', () => {
    const p = parseExpr('delay(x, 0.0105)'); if (!p.ok) throw new Error(p.error)
    const run = (jitter: number) => { const vars = new Float64Array(0), out: number[] = []; for (let i = 0; i < 8; i++) out.push(stepProgram(p, 1, i * 0.01, 0, 0, i === 3 ? 0.01 + jitter : 0.01, vars).value); return out }
    const even = run(0), uneven = run(1e-9)
    expect(even[0]).toBe(0); expect(even[1]).toBeCloseTo(0.95, 9); expect(even[2]).toBe(1) // 1.05칸 지연: 둘째 걸음에 0과 첫 값 사이
    for (let i = 0; i < 8; i++) expect(Math.abs(even[i]! - uneven[i]!)).toBeLessThan(1e-6)
  })
  it('조건식의 안 고른 쪽 delay는 그동안 멈춰 있다(계산된 걸음의 기억 — 흐른 시간이 아님)', () => {
    const y = render(`x > 0 ? delay(t, ${2 * DT}) : -1`, 12, (i) => (i >= 4 && i < 8 ? 0 : 1))
    // 0~3번째 걸음: 계산됨(t = 0, DT, 2DT, 3DT) · 4~7: 멈춤 · 8번째: 두 걸음 전에 적은 값 = 2DT(멈춘 동안은 세지 않음)
    expect(y[3]).toBe(1 * DT); expect(y[5]).toBe(-1); expect(y[8]).toBe(2 * DT); expect(y[9]).toBe(3 * DT); expect(y[10]).toBe(8 * DT)
  })
  it('Max [expr]로 옮기기는 정직하게 거절(Max에는 다른 물체로 만들어야 함)', () => {
    const r = exprToMax('delay(x, 0.1)'); expect(r.ok ? '' : r.error).toContain('delay')
  })
})
