/**
 * RUST-FORM-01: 3D 형태 단계(form3d.ts SurfaceForm.step)의 **고정 지문** — 구조를 바꾸기(같은 구조 JS·Rust) 전 코드로 뽑아 고정한 값(11-25, git c3019691).
 * 바뀌면 표면 계산의 뜻이 바뀐 것(CW-408 입자 지문과 같은 꼴). 조건: detail 3·4·5 · 바람(push)·숨(pulse)·입자 누르기(field)·큰 값(비정상 거르기)·끄기.
 */
import { expect, it } from 'vitest'
import { SurfaceForm, formNode, formSettings } from './form3d.ts'
import { ParticleSim } from './particles.ts'

const fnv = (u: Uint8Array) => { let h = 0x811c9dc5; for (const b of u) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h.toString(16) }
function formFingerprints(): string[] {
  const base = formSettings(formNode()), out: string[] = []
  for (const [detail, steps, push, pulse, swarm] of [[3, 200, 1.5, 0, 0], [4, 120, 2, 0.4, 1.8], [5, 40, -3, 1, 4], [4, 60, 4, -4, 8]] as const) {
    const f = new SurfaceForm(detail, 7 + detail), sim = new ParticleSim(swarm ? 600 : 10, 3)
    const s = { ...base, detail, swarmGain: swarm, tension: detail === 5 ? 40 : base.tension }
    for (let i = 0; i < steps; i++) {
      sim.step(1 / 60, { speed: 1, coupling: 0.2, noise: 0.4 }, 0.5)
      f.step(i % 7 === 3 ? 1 / 30 : 1 / 60, s, { push: push * Math.sin(i * 0.1), pulse, twist: 0.3, field: swarm ? { x: sim.x, y: sim.y, count: sim.count } : null })
    }
    out.push(`${fnv(new Uint8Array(f.d.buffer))}${fnv(new Uint8Array(f.v.buffer))}|${f.t}|${f.angle}|${f.nonFinite}`)
  }
  return out
}
it('RUST-FORM-01 3D 형태 단계 고정 지문(구조 바꾸기 전 값과 비트까지 같음)', () => {
  expect(formFingerprints()).toEqual(FORM_FINGERPRINT)
})
const FORM_FINGERPRINT = ["e1acabbb6b302e01|3.8166666666667513|3.2374112295242834|0", "ffe6dbab282088a1|2.2833333333333417|1.9367918709381085|0", "86c7bab93ea0f3a1|0.7666666666666652|0.6503096792930875|0", "2974ba66e448b77f|1.1499999999999972|0.9754645189396313|0"]
