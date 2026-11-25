/**
 * PD-LIBS-01 시험(등급: unit — 진짜 엔진: 앱이 쓰는 app/src/worklets/pd/pd-lite.wasm을 Node에서, 오디오 장치 없음).
 * 사용자 11-25 14:55 "Cyclone·ELSE를 앱 안 Pd에 함께 빌드" → 함께 지은 물체가 앱 안 Pd에서 실제로 만들어지고 뜻대로 소리·값을 내는지 잰다.
 * (a) 묶음 목록(engine/puredata-lite/libs — 빌드가 만든 manifest를 저장소에 둔 libs-objects.json)의 모든 <lib>/<이름> 상자가 만들어짐(ok 1)
 * (b) 이름 규칙: [line~]·[clip~]은 여전히 vanilla, [cyclone/line~]은 cyclone · 앞 이름 없는 [cycle~]도 cyclone
 * (c) 대표 측정(dsptest 분석): cycle~ 440 = 440Hz 사인 · line~ 경사 중간값 · scale 63.5→0.5 · zl len · coll(파일 없이) · counter · saw~ 220Hz · lowpass~ −3dB · selector~ 선택
 * PD_LIBS_SERVE=<libs를 넣어 지은 pd-serve>를 주면 (c)를 네이티브에서도 재고 wasm과 같은지 본다.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const NATIVE = process.env.PD_LIBS_SERVE && existsSync(process.env.PD_LIBS_SERVE) ? process.env.PD_LIBS_SERVE : ''
if (NATIVE) process.env.PD_SERVE = NATIVE // engine.ts가 읽기 전에(아래 동적 import)
const { runPatch } = await import('./pd-dsptest/engine.ts')
const { dominant, spectrum, stats, transfer, cutoff3db } = await import('./pd-dsptest/analysis.ts')
const { pdEngine } = await import('../src/worklets/pd-kernel.ts')

const L = (...s: string[]) => s.map((x) => `${x};`).join('\n') + '\n'
const toDac = (from: number, dac: number) => [`connect ${from} 0 ${dac} 0`, `connect ${from} 0 ${dac} 1`]
/** 제어 물체 하나: [r v] → <obj> → [sig~] → dac. before로 메시지를 보내고 출력 DC를 잰다 */
const ctl = (obj: string) => L('obj 10 10 r v', `obj 10 40 ${obj}`, 'obj 10 70 sig~', 'obj 10 100 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', ...toDac(2, 3))
const dcOf = (x: Float32Array) => stats(x.subarray(x.length >> 1)).dc

export const LIB_MEASURES: { name: string; patch: string; seconds: number; before?: string; probes?: { id: string; path: string }[]; measure: (r: ReturnType<typeof runPatch>) => Record<string, number>; expect: (m: Record<string, number>) => void }[] = [
  { name: 'cyclone/cycle~ 440 → 440Hz 사인(진폭 1)', seconds: 1, patch: L('obj 10 10 cyclone/cycle~ 440', 'obj 10 70 dac~', ...toDac(0, 1)),
    measure: (r) => { const d = dominant(spectrum(r.out[0]!, r.sampleRate, 16384))!; return { hz: d.hz, amp: d.amp, peak: stats(r.out[0]!).peak } },
    expect: (m) => { expect(Math.abs(m.hz! - 440)).toBeLessThan(1); expect(Math.abs(m.peak! - 1)).toBeLessThan(0.01) } },
  { name: '앞 이름 없는 cycle~ 220 도 cyclone(vanilla에 없는 이름)', seconds: 1, patch: L('obj 10 10 cycle~ 220', 'obj 10 70 dac~', ...toDac(0, 1)),
    measure: (r) => ({ hz: dominant(spectrum(r.out[0]!, r.sampleRate, 16384))!.hz }), expect: (m) => expect(Math.abs(m.hz! - 220)).toBeLessThan(1) },
  { name: 'cyclone/line~ "0, 1 100" → 50ms에 0.5 · 150ms에 1', seconds: 0.2, before: '__send v 0;\n__send v 1 100;', patch: L('obj 10 10 r v', 'obj 10 40 cyclone/line~', 'obj 10 70 dac~', 'connect 0 0 1 0', ...toDac(1, 2)),
    measure: (r) => ({ at50: r.out[0]![2400]!, at150: r.out[0]![7200]! }), expect: (m) => { expect(Math.abs(m.at50! - 0.5)).toBeLessThan(0.01); expect(m.at150).toBeCloseTo(1, 5) } },
  { name: 'cyclone/scale 0 127 0 1 : 63.5 → 0.5', seconds: 0.05, before: '__send v 63.5;', patch: ctl('cyclone/scale 0 127 0 1'),
    measure: (r) => ({ dc: dcOf(r.out[0]!) }), expect: (m) => expect(m.dc).toBeCloseTo(0.5, 5) },
  { name: 'cyclone/zl len : 목록 1 2 3 4 → 4', seconds: 0.05, before: '__send v list 1 2 3 4;', patch: ctl('cyclone/zl len'),
    measure: (r) => ({ dc: dcOf(r.out[0]!) }), expect: (m) => expect(m.dc).toBe(4) },
  { name: 'cyclone/zl.rev → 목록 뒤집기 첫 값(unpack)', seconds: 0.05, before: '__send v list 1 2 3;',
    patch: L('obj 10 10 r v', 'obj 10 40 cyclone/zl.rev', 'obj 10 70 unpack f f f', 'obj 10 100 sig~', 'obj 10 130 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', ...toDac(3, 4)),
    measure: (r) => ({ dc: dcOf(r.out[0]!) }), expect: (m) => expect(m.dc).toBe(3) },
  { name: 'cyclone/coll(파일 없이): store 7 0.25 → 7 → 0.25', seconds: 0.05, before: '__send v store 7 0.25;\n__send v 7;', patch: ctl('cyclone/coll'),
    measure: (r) => ({ dc: dcOf(r.out[0]!) }), expect: (m) => expect(m.dc).toBeCloseTo(0.25, 6) },
  { name: 'cyclone/counter 0 10 : bang 3번 → 2', seconds: 0.05, before: '__send v bang;\n__send v bang;\n__send v bang;', patch: ctl('cyclone/counter 0 10'),
    measure: (r) => ({ dc: dcOf(r.out[0]!) }), expect: (m) => expect(m.dc).toBe(2) },
  { name: 'cyclone/selector~ 2 2 : 둘째 입력(700Hz) 선택', seconds: 1,
    patch: L('obj 10 10 osc~ 300', 'obj 90 10 osc~ 700', 'obj 10 40 cyclone/selector~ 2 2', 'obj 10 70 dac~', 'connect 0 0 2 1', 'connect 1 0 2 2', ...toDac(2, 3)),
    measure: (r) => ({ hz: dominant(spectrum(r.out[0]!, r.sampleRate, 16384))!.hz }), expect: (m) => expect(Math.abs(m.hz! - 700)).toBeLessThan(1) },
  { name: 'else/saw~ 220 → 주 성분 220Hz + 배음(2배 ≈ 1/2)', seconds: 1, patch: L('obj 10 10 else/saw~ 220', 'obj 10 40 *~ 0.5', 'obj 10 70 dac~', 'connect 0 0 1 0', ...toDac(1, 2)),
    measure: (r) => { const sp = spectrum(r.out[0]!, r.sampleRate, 16384), d = dominant(sp)!; const k2 = Math.round(440 / sp.binHz); let a2 = 0; for (let k = k2 - 3; k <= k2 + 3; k++) a2 = Math.max(a2, sp.mag[k]!); return { hz: d.hz, ratio2: a2 / d.amp } },
    expect: (m) => { expect(Math.abs(m.hz! - 220)).toBeLessThan(1); expect(Math.abs(m.ratio2! - 0.5)).toBeLessThan(0.1) } },
  { name: 'else/lowpass~ 1000 (잡음) → −3dB ≈ 1kHz', seconds: 2, probes: [{ id: 'in', path: '0' }],
    patch: L('obj 10 10 noise~', 'obj 10 40 else/lowpass~ 1000', 'obj 10 70 *~ 0.5', 'obj 10 100 dac~', 'connect 0 0 1 0', 'connect 1 0 2 0', ...toDac(2, 3)),
    measure: (r) => ({ fc: cutoff3db(transfer(r.probes.in!, r.out[0]!, r.sampleRate, 8192), 50) }), expect: (m) => expect(Math.abs(m.fc! - 1000)).toBeLessThan(250) },
]

const manifestPath = resolve(import.meta.dirname, '../../engine/puredata-lite/libs/libs-objects.json')
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))) as object

describe('PD-LIBS-01 cyclone·ELSE in 앱 안 Pd(wasm)', () => {
  it('(a) 묶은 모든 클래스가 <lib>/<이름>으로 만들어짐', () => {
    const libs = JSON.parse(readFileSync(manifestPath, 'utf8')) as { libs: Record<string, { classes: string[] }> }
    const names = Object.entries(libs.libs).flatMap(([l, v]) => v.classes.map((c) => `${l}/${c}`))
    expect(names.length).toBeGreaterThan(500)
    const e = pdEngine(mod, 48000)
    expect(e.ok).toBe(true)
    e.fudi(names.map((n, i) => `obj 10 ${i} ${n};`).join('\n'))
    const g = JSON.parse(e.graph()) as { objects: { ok: number; text: string }[] }
    expect(g.objects.length).toBe(names.length)
    expect(g.objects.filter((o) => !o.ok).map((o) => o.text)).toEqual([])
  })
  it('(b) vanilla 이름은 덮지 않음 · lib/이름과 앞 이름 없는 이름', () => {
    const e = pdEngine(mod, 48000)
    e.fudi(['line~', 'cyclone/line~', 'clip~ 0 1', 'cyclone/clip~ 0 1', 'snapshot~', 'cyclone/snapshot~', 'cycle~ 440', 'else/adsr~', 'nosuch_lib_object'].map((t, i) => `obj 10 ${i * 20} ${t};`).join('\n'))
    const g = JSON.parse(e.graph()) as { objects: { ok: number; text: string; in: number; out: number }[] }
    expect(g.objects.map((o) => o.ok)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 0])
    // vanilla line~: 입구 2·출구 1 / cyclone line~: 출구 2(끝 bang) — Pd 0.56.5·cyclone 397dc79 소스
    expect([g.objects[0]!.out, g.objects[1]!.out]).toEqual([1, 2])
  })
  for (const t of LIB_MEASURES) {
    it(`(c) ${t.name}`, () => {
      const r = runPatch(t.patch, { seconds: t.seconds, before: t.before, probes: t.probes, engine: 'wasm' })
      const m = t.measure(r)
      console.log(`[wasm] ${t.name}: ${JSON.stringify(m)}`)
      t.expect(m)
      if (NATIVE) {
        const n = runPatch(t.patch, { seconds: t.seconds, before: t.before, probes: t.probes, engine: 'native' })
        const mn = t.measure(n)
        console.log(`[native] ${t.name}: ${JSON.stringify(mn)}`)
        t.expect(mn)
        for (const k of Object.keys(m)) expect(Math.abs(mn[k]! - m[k]!)).toBeLessThan(1e-3)
      }
    })
  }
})
