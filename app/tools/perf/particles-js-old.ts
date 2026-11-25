/**
 * RUST-PART-01 대조군(제품 아님): Q-RUST-2('코드로', 11-25)로 particles.ts를 Rust 판과 같은 구조로 바꾸기 **전**의 JS 단계를 그대로 둔 것(git 3413dfea의 particles.ts 본문 복사).
 * 쓰임: ① 새 JS 판이 옛 판과 비트까지 같은지 차등(tools/perf/particles-diff.ts) ② 전·후 벤치(tools/perf/particles-bench.ts).
 */
import { ParticleSim, type SimSettings } from '../../src/loop/particles.ts'

const GRID = 12

export class ParticleSimJsOld extends ParticleSim {
  private oldPast: Float32Array[] = []
  override step(dt: number, s: Pick<SimSettings, 'speed' | 'coupling' | 'noise'> & Partial<Pick<SimSettings, 'attract' | 'lag' | 'radius'>>, force: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const f = Number.isFinite(force) ? Math.max(0, Math.min(4, force)) : 0
    const n = this.count, { x, y, a } = this
    const rand = (this as unknown as { rand: () => number }).rand
    // 칸 나누기
    const buckets: number[][] = Array.from({ length: GRID * GRID }, () => [])
    for (let i = 0; i < n; i++) buckets[(Math.floor(x[i]! * GRID) % GRID) * GRID + (Math.floor(y[i]! * GRID) % GRID)]!.push(i)
    const next = new Float32Array(n)
    // CW-408(실측 병목: 2000개에서 바퀴당 6~8ms): 이웃마다 cos/sin을 다시 계산하던 것을 입자마다 한 번으로. 같은 입력·같은 함수라 결과는 비트까지 같다(시험).
    // CW-801 관계 규칙: lag(이웃의 lag단계 전 방향에 맞춤) · radius(이웃 칸 반경) · attract(+ 이웃 무게중심 쪽으로, − 멀어짐). 기본(0·0·1)이면 예전 계산 그대로(비트 동일 시험)
    const lag = Math.max(0, Math.min(8, Math.round(s.lag ?? 0))), R = Math.max(1, Math.min(3, Math.round(s.radius ?? 1))), attract = s.attract ?? 0
    if (lag > 0) { this.oldPast.push(Float32Array.from(a)); while (this.oldPast.length > lag + 1) this.oldPast.shift() } else if (this.oldPast.length) this.oldPast = []
    const seen = lag > 0 ? this.oldPast[0]! : a
    const cs = new Float64Array(n), sn = new Float64Array(n)
    for (let i = 0; i < n; i++) { cs[i] = Math.cos(seen[i]!); sn[i] = Math.sin(seen[i]!) }
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(x[i]! * GRID) % GRID, cy = Math.floor(y[i]! * GRID) % GRID
      let sx = 0, sy = 0, px = 0, py = 0, m = 0
      for (let ox = -R; ox <= R; ox++) for (let oy = -R; oy <= R; oy++) {
        for (const j of buckets[((cx + ox + GRID * 4) % GRID) * GRID + ((cy + oy + GRID * 4) % GRID)]!) {
          sx += cs[j]!; sy += sn[j]!
          if (attract !== 0 && j !== i) { let dx = x[j]! - x[i]!, dy = y[j]! - y[i]!; dx -= Math.round(dx); dy -= Math.round(dy); px += dx; py += dy; m++ }
        }
      }
      const mean = Math.atan2(sy, sx)
      let d = mean - a[i]!; d = Math.atan2(Math.sin(d), Math.cos(d))
      let turn = s.coupling * d
      if (attract !== 0 && m > 0) { let dc = Math.atan2(py, px) - a[i]!; dc = Math.atan2(Math.sin(dc), Math.cos(dc)); turn += attract * dc }
      next[i] = a[i]! + turn + s.noise * (rand() - 0.5) * Math.PI
    }
    const v = s.speed * (0.15 + 0.6 * f) * 0.12 // 화면 너비/초 — 모든 입자가 같은 빠르기(방향만 다름)
    this.lastSpeed = v
    for (let i = 0; i < n; i++) {
      a[i] = next[i]!
      x[i] = (((x[i]! + Math.cos(a[i]!) * v * dt) % 1) + 1) % 1
      y[i] = (((y[i]! + Math.sin(a[i]!) * v * dt) % 1) + 1) % 1
    }
    this.t += dt

  }
}
