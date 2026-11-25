/**
 * RUST-FORM-01 대조군(제품 아님): '같은 구조' 바꾸기 **전**의 3D 형태 단계(git c3019691 form3d.ts 본문 복사). 차등(form3d-diff.ts)·전후 벤치(form3d-bench.ts)용.
 */
import { SurfaceForm, vertexAt, type FormInputs, type FormSettings } from '../../src/loop/form3d.ts'
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export class SurfaceFormJsOld extends SurfaceForm {
  override step(dt: number, s: FormSettings, inp: FormInputs): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const fin = (x: number) => (Number.isFinite(x) ? x : 0)
    const push = clamp(fin(inp.push), -4, 4), pulse = clamp(fin(inp.pulse), -4, 4), twist = clamp(fin(inp.twist), -4, 4)
    const { pos, nbr, nbrStart } = this.mesh, n = this.d.length, d = this.d, v = this.v
    // 입자 누르기: 꼭짓점마다 그 자리에 있는 입자 수(이번 바퀴) — 입자 상태 → 표면 힘
    const press = new Float32Array(n)
    if (inp.field && s.swarmGain > 0) {
      const f = inp.field, k = s.swarmGain * 2400 / Math.max(1, f.count) // 입자 수가 달라도 전체 세기는 비슷하게
      for (let i = 0; i < f.count; i++) press[vertexAt(this.detail, f.x[i]!, f.y[i]!)]! += k
    }
    const steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps
    let bad = 0
    for (let st = 0; st < steps; st++) {
      const [px, py, pz] = this.pushDir(this.t)
      for (let i = 0; i < n; i++) {
        const a0 = nbrStart[i]!, a1 = nbrStart[i + 1]!
        let lap = 0; for (let k = a0; k < a1; k++) lap += d[nbr[k]!]!
        lap = lap / (a1 - a0) - d[i]!
        const dot = pos[i * 3]! * px + pos[i * 3 + 1]! * py + pos[i * 3 + 2]! * pz
        const drive = s.pushGain * push * Math.max(0, dot) ** 6 * 6 + pulse * 0.8 - press[i]! * 0.12
        let acc = s.tension * lap * 60 - s.stiffness * d[i]! * 4 - s.damping * v[i]! * 2 + drive
        if (!Number.isFinite(acc)) { acc = 0; bad++ }
        let vi = v[i]! + acc * h; if (!Number.isFinite(vi)) { vi = 0; bad++ }
        v[i] = clamp(vi, -20, 20)
      }
      for (let i = 0; i < n; i++) { let di = d[i]! + v[i]! * h; if (!Number.isFinite(di)) { di = 0; bad++ } d[i] = clamp(di, -0.6, 0.6) }
      this.t += h
    }
    this.nonFinite = bad
    this.angle += (s.spin + twist * 0.25) * dt * Math.PI * 2
  }
}
