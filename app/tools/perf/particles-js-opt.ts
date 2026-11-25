/**
 * RUST-PART-01 대조군(제품 아님): Rust 판과 **같은 자료 구조·같은 값 연산**을 JS로 — 언어 차이와 구조(알고리즘·메모리) 차이를 가르기 위해.
 * Rust 판과 같게 바꾼 것: ① 칸 나누기를 미리 잡은 CSR 배열로(바퀴마다 배열 144개·push 없음) ② next·cos·sin 작업 칸을 미리 잡음(바퀴마다 할당 없음)
 * ③ 칸 감기를 표로(입자·칸마다 % 두 번 대신) ④ 감싼 거리 d − round(d)를 비교 셋으로(값이 비트까지 같은 이유는 lib.rs wrap_delta 주석) ⑤ lag 고리를 미리 잡은 칸으로.
 * 뜻은 particles.ts 그대로여야 한다 — particles-diff-jsopt 확인(tools/perf/particles-bench.ts가 같이 잼).
 */
import { ParticleSim, type SimSettings } from '../../src/loop/particles.ts'

const GRID = 12, CELLS = GRID * GRID, MAX_LAG = 8
const WRAP = Int32Array.from({ length: GRID + 6 }, (_, k) => (k - 3 + GRID * 4) % GRID)
const wrapDelta = (d: number) => (d >= 0.5 ? (d <= 1 ? d - 1 : d - Math.round(d)) : d < -0.5 ? (d >= -1 ? d + 1 : d - Math.round(d)) : d)

export class ParticleSimJsOpt extends ParticleSim {
  private readonly nx: Float32Array; private readonly cs: Float64Array; private readonly sn: Float64Array
  private readonly start = new Int32Array(CELLS + 1); private readonly fill = new Int32Array(CELLS)
  private readonly list: Int32Array; private readonly cell: Int32Array
  private readonly ring: Float32Array; private ps = 0; private pl = 0
  constructor(count: number, seed: number) {
    super(count, seed)
    this.nx = new Float32Array(count); this.cs = new Float64Array(count); this.sn = new Float64Array(count)
    this.list = new Int32Array(count); this.cell = new Int32Array(count); this.ring = new Float32Array(count * (MAX_LAG + 1))
  }
  override step(dt: number, s: Pick<SimSettings, 'speed' | 'coupling' | 'noise'> & Partial<Pick<SimSettings, 'attract' | 'lag' | 'radius'>>, force: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const f = Number.isFinite(force) ? Math.max(0, Math.min(4, force)) : 0
    const n = this.count, { x, y, a, cs, sn, start, fill, list, cell, nx } = this
    const rand = (this as unknown as { rand: () => number }).rand
    fill.fill(0)
    for (let i = 0; i < n; i++) { const c = (Math.floor(x[i]! * GRID) % GRID) * GRID + (Math.floor(y[i]! * GRID) % GRID); cell[i] = c; fill[c]!++ }
    let acc = 0
    for (let c = 0; c < CELLS; c++) { start[c] = acc; acc += fill[c]!; fill[c] = start[c]! }
    start[CELLS] = acc
    for (let i = 0; i < n; i++) list[fill[cell[i]!]!++] = i
    const lag = Math.max(0, Math.min(8, Math.round(s.lag ?? 0))), R = Math.max(1, Math.min(3, Math.round(s.radius ?? 1))), attract = s.attract ?? 0
    if (lag > 0) {
      if (this.pl === MAX_LAG + 1) { this.ps = (this.ps + 1) % (MAX_LAG + 1); this.pl-- }
      this.ring.set(a, ((this.ps + this.pl) % (MAX_LAG + 1)) * n); this.pl++
      while (this.pl > lag + 1) { this.ps = (this.ps + 1) % (MAX_LAG + 1); this.pl-- }
    } else if (this.pl) { this.pl = 0; this.ps = 0 }
    const seen = lag > 0 ? this.ring.subarray(this.ps * n, this.ps * n + n) : a
    for (let i = 0; i < n; i++) { cs[i] = Math.cos(seen[i]!); sn[i] = Math.sin(seen[i]!) }
    for (let i = 0; i < n; i++) {
      const xi = x[i]!, yi = y[i]!, ai = a[i]!, cx = (cell[i]! / GRID) | 0, cy = cell[i]! % GRID
      let sx = 0, sy = 0, px = 0, py = 0, m = 0
      for (let ox = -R; ox <= R; ox++) for (let oy = -R; oy <= R; oy++) {
        const c = WRAP[cx + ox + 3]! * GRID + WRAP[cy + oy + 3]!
        for (let k = start[c]!, e = start[c + 1]!; k < e; k++) {
          const j = list[k]!
          sx += cs[j]!; sy += sn[j]!
          if (attract !== 0 && j !== i) { px += wrapDelta(x[j]! - xi); py += wrapDelta(y[j]! - yi); m++ }
        }
      }
      const mean = Math.atan2(sy, sx)
      let d = mean - ai; d = Math.atan2(Math.sin(d), Math.cos(d))
      let turn = s.coupling * d
      if (attract !== 0 && m > 0) { let dc = Math.atan2(py, px) - ai; dc = Math.atan2(Math.sin(dc), Math.cos(dc)); turn += attract * dc }
      nx[i] = ai + turn + s.noise * (rand() - 0.5) * Math.PI
    }
    const v = s.speed * (0.15 + 0.6 * f) * 0.12
    this.lastSpeed = v
    for (let i = 0; i < n; i++) {
      a[i] = nx[i]!
      x[i] = (((x[i]! + Math.cos(a[i]!) * v * dt) % 1) + 1) % 1
      y[i] = (((y[i]! + Math.sin(a[i]!) * v * dt) % 1) + 1) % 1
    }
    this.t += dt
  }
}
