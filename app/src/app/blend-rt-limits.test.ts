// RT-BLANK-01: 실시간 셰이더가 **ANGLE D3D11**(Windows PC — Chromium 기본)의 상한 안인가 — 정적으로 셈(GL 없음).
// 기준 = WebGL2가 어느 GPU에서나 보장하는 최소값(ANGLE D3D11도 이 이상): 프래그먼트 표본기 16개(MAX_TEXTURE_IMAGE_UNITS) · 프래그먼트 uniform 벡터 224 ·
// 꼭짓점 uniform 벡터 256. 셈은 선언된 것 전부(쓰이지 않아 빠지는 것까지 — 위쪽 어림). 지금 길(full)과 안전 길(RT_SAFE) 둘 다.
// 그리고 렌더러가 묶는 텍스처 칸 번호(그림자 8 + i)가 16칸 안인지.
import { describe, expect, it } from 'vitest'
import { COMPOSE_FS, DOWN_FS, FOG_FS, FXAA_FS, QUAD_VS, RT_FILM_FS, RT_OPAQUE_FS, RT_TRANS_FS, RT_VS, SHADOW_FS, SHADOW_VS, UP_FS, withRtDefines } from './blend-rt-shaders.ts'
import { FINAL_FS } from './blend-rt-tone.ts'
import { SHADOW_MAX } from './blend-rt-scene.ts'

/** 아주 작은 전처리기: #define · #ifdef · #ifndef · #if(defined()·!·&&·||·괄호) · #else · #endif — 이 셰이더들이 쓰는 것만 */
function preprocess(src: string): string {
  const defs = new Set<string>(), out: string[] = [], stack: { on: boolean; taken: boolean; parent: boolean }[] = []
  const on = () => stack.every((s) => s.on)
  const cond = (e: string) => { const js = e.replace(/defined\s*\(\s*(\w+)\s*\)/g, (_, n: string) => (defs.has(n) ? 'true' : 'false')); if (!/^[\s!&|()truefals]*$/.test(js)) throw new Error(`#if 식 모름: ${e}`); return !!new Function(`return (${js})`)() }
  for (const line of src.split('\n')) {
    const t = line.trim(), m = /^#\s*(\w+)\s*(.*)$/.exec(t)
    if (m) {
      const [, d, rest] = m as unknown as [string, string, string]
      if (d === 'ifdef' || d === 'ifndef' || d === 'if') { const v = d === 'ifdef' ? defs.has(rest.trim()) : d === 'ifndef' ? !defs.has(rest.trim()) : cond(rest); const parent = on(); stack.push({ on: v, taken: v, parent }); continue }
      if (d === 'else') { const s = stack[stack.length - 1]!; s.on = !s.taken; continue }
      if (d === 'endif') { stack.pop(); continue }
      if (!on()) continue
      if (d === 'define') { const n = rest.split(/\s+/)[0]!; defs.add(n); if (!/^\w+\s+\d+$/.test(rest.trim()) && rest.trim() !== n) out.push(line) /* 식 매크로는 남김 */; continue }
      if (d === 'error') throw new Error(`#error ${rest}`)
      out.push(line); continue
    }
    if (on()) out.push(line)
  }
  return out.join('\n')
}
const ROWS: Record<string, number> = { float: 1, int: 1, uint: 1, bool: 1, vec2: 1, vec3: 1, vec4: 1, ivec2: 1, ivec3: 1, ivec4: 1, mat2: 2, mat3: 3, mat4: 4 }
/** 선언된 uniform: 표본기 수 · 벡터 줄 수(배열 포함) */
function countUniforms(src: string): { samplers: number; vectors: number; names: string[] } {
  const code = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')
  let samplers = 0, vectors = 0; const names: string[] = []
  for (const m of code.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g)) {
    const type = m[1]!, decl = m[2]!
    for (const part of decl.split(',')) { const a = /(\w+)\s*(?:\[\s*(\d+)\s*\])?/.exec(part.trim()); if (!a) continue; const n = Number(a[2] ?? 1); names.push(a[1]!)
      if (/sampler/.test(type)) samplers += n; else { const r = ROWS[type]; if (r === undefined) throw new Error(`모르는 uniform 형 ${type}`); vectors += r * n } }
  }
  return { samplers, vectors, names }
}
const PROGRAMS: Record<string, [string, string]> = { opaque: [RT_VS, RT_OPAQUE_FS], trans: [RT_VS, RT_TRANS_FS], film: [RT_VS, RT_FILM_FS], shadow: [SHADOW_VS, SHADOW_FS], fog: [QUAD_VS, FOG_FS], compose: [QUAD_VS, COMPOSE_FS], down: [QUAD_VS, DOWN_FS], up: [QUAD_VS, UP_FS], final: [QUAD_VS, FINAL_FS], fxaa: [QUAD_VS, FXAA_FS] }
/** ANGLE D3D11 기준(= WebGL2 보장 최소) */
const D3D11 = { fragSamplers: 16, fragVectors: 224, vertVectors: 256 }

describe('RT-BLANK-01 셰이더 상한(ANGLE D3D11)', () => {
  for (const mode of [[], ['RT_SAFE']] as const) {
    for (const [name, [vs, fs]] of Object.entries(PROGRAMS)) {
      it(`${mode.length ? '안전 길' : '지금 길'} ${name}: 표본기 ≤ 16 · 프래그먼트 벡터 ≤ 224 · 꼭짓점 벡터 ≤ 256`, () => {
        const f = countUniforms(preprocess(withRtDefines(fs, mode))), v = countUniforms(preprocess(withRtDefines(vs, mode)))
        expect(f.samplers).toBeLessThanOrEqual(D3D11.fragSamplers)
        expect(f.vectors).toBeLessThanOrEqual(D3D11.fragVectors)
        expect(v.vectors).toBeLessThanOrEqual(D3D11.vertVectors)
      })
    }
  }
  it('안전 길은 P43처럼 그림자 표본기 5칸 · 표본기 3D 없음 · 지금 길은 8칸(칸 번호 8..15 = 16칸 안)', () => {
    const full = countUniforms(preprocess(RT_TRANS_FS)).names, safe = countUniforms(preprocess(withRtDefines(RT_TRANS_FS, ['RT_SAFE']))).names
    expect(full.filter((n) => /^uSh\d$/.test(n))).toHaveLength(SHADOW_MAX); expect(safe.filter((n) => /^uSh\d$/.test(n))).toHaveLength(5)
    expect(countUniforms(preprocess(withRtDefines(FINAL_FS, ['RT_SAFE']))).names).not.toContain('uLut'); expect(countUniforms(preprocess(FINAL_FS)).names).toContain('uLut')
    expect(8 + SHADOW_MAX - 1).toBeLessThanOrEqual(D3D11.fragSamplers - 1)
  })
  it('셈이 맞는지(작은 예)', () => {
    expect(countUniforms('uniform mat4 uA, uB; uniform vec4 uL[40]; uniform highp sampler2DShadow uS; uniform float uF[8];')).toEqual({ samplers: 1, vectors: 4 + 4 + 40 + 8, names: ['uA', 'uB', 'uL', 'uS', 'uF'] })
    expect(preprocess('#define A 1\n#if defined(B) || (defined(A) && !defined(C))\nx\n#else\ny\n#endif')).toBe('x')
    expect(() => preprocess(withRtDefines(FXAA_FS, ['RT_BREAK_ALL']))).toThrow(/#error/)
  })
})
