/** RUST-FORM-01 시험 도구 공용: form3d-cli 입력 덩어리 만들기(form3d-diff.ts·form3d-bench.ts) */
import { SurfaceForm, icosphere, vertexAt, type FormSettings } from '../../src/loop/form3d.ts'
const LON = 72, LAT = 36
export interface FCase { detail: number; seed: number; steps: number; dt: number; s: FormSettings; push: number; pulse: number; twist: number; field: number; pseed: number; pushWave: boolean }
export interface StepIn { dt: number; push: number; pulse: number; twist: number; x: Float32Array | null; y: Float32Array | null }
/** CLI 입력 덩어리(form3d-cli.rs 머리말과 같은 꼴) */
export function blob(c: FCase, ins: StepIn[], mode = 0, steps = ins.length): Buffer {
  const m = icosphere(c.detail), n = m.pos.length / 3, f = new SurfaceForm(c.detail, c.seed)
  const wander = (f as unknown as { wander: number[] }).wander
  // 자리 찾기 표: vertexAt(detail, x, y)와 같은 값 — 칸 가운데로 물어 채움(표 자체는 form3d.ts vertexLookup 그대로)
  const lookup = new Int32Array(LON * LAT)
  for (let a = 0; a < LON; a++) for (let b = 0; b < LAT; b++) lookup[a * LAT + b] = vertexAtProbe(c.detail, a, b)
  const parts: Buffer[] = []
  const u32 = (v: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b }, i32 = (v: number) => { const b = Buffer.alloc(4); b.writeInt32LE(v); return b }, f64 = (v: number) => { const b = Buffer.alloc(8); b.writeDoubleLE(v); return b }
  const maxf = Math.max(1, ...ins.map((s) => s.x?.length ?? 0))
  parts.push(u32(n), u32(m.nbr.length), u32(steps), u32(maxf), u32(mode), Buffer.from(m.pos.buffer.slice(m.pos.byteOffset, m.pos.byteOffset + m.pos.byteLength)), Buffer.from(Int32Array.from(m.nbr).buffer), Buffer.from(Int32Array.from(m.nbrStart).buffer), Buffer.from(lookup.buffer), ...wander.map(f64))
  for (const s of ins) {
    parts.push(f64(s.dt), ...[c.s.tension, c.s.stiffness, c.s.damping, c.s.pushGain, c.s.swarmGain, c.s.spin, s.push, s.pulse, s.twist].map(f64), i32(s.x ? s.x.length : -1))
    if (s.x) parts.push(Buffer.from(s.x.buffer), Buffer.from(s.y!.buffer))
  }
  return Buffer.concat(parts)
}
/** 표 칸 (a, b)의 값 = vertexAt에 그 칸 안의 점을 물은 것(같은 칸이면 같은 값 — 식이 floor(x·LON)·floor(y·LAT)이므로 칸 가운데) */
const vertexAtProbe = (detail: number, a: number, b: number) => vertexAt(detail, (a + 0.5) / LON, (b + 0.5) / LAT)
