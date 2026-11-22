/**
 * PERF-LINK-01: 3D 뷰포트가 GPU에 **바뀐 메시만** 올리는가(진짜 작품 측정: 재생 중 화면 스레드를 붙잡은 것은 WebGL bufferData — 바뀌지 않은 물체까지 매번 다시 올림).
 * 가짜 WebGL2(부른 것만 셈 — 진짜 그리기 아님). 등급: unit. 진짜 Electron·소프트웨어 GL 숫자는 e2e/artwork-tidewell-real.spec.ts(perf.gl).
 */
import { describe, expect, it } from 'vitest'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { createRenderer, emissionOf, glStats } from './blend-gl.ts'

function fakeCanvas() {
  const calls: { name: string; bytes: number }[] = []
  let ids = 0
  const gl = new Proxy({} as Record<string, unknown>, {
    get(_t, k: string) {
      if (/^[A-Z_0-9]+$/.test(k)) return k
      if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => true
      if (k.startsWith('create') || k === 'getUniformLocation') return () => ({ id: ++ids })
      return (...a: unknown[]) => { const d = a.find((x) => ArrayBuffer.isView(x)) as ArrayBufferView | undefined; calls.push({ name: k, bytes: d?.byteLength ?? (typeof a[1] === 'number' && k === 'bufferData' ? a[1] : 0) }) }
    },
  })
  const canvas = { width: 100, height: 100, getContext: () => gl } as unknown as HTMLCanvasElement
  return { canvas, calls }
}
const mesh = (object: string, n: number, z = 0): EvaluatedMesh => {
  const positions = new Float32Array(n * 9), indices = new Uint32Array(n * 3)
  for (let t = 0; t < n; t++) { positions.set([t, 0, z, t + 1, 0, z, t, 1, z], t * 9); indices.set([t * 3, t * 3 + 1, t * 3 + 2], t * 3) }
  return { object, positions, indices, normals: new Float32Array(n * 9).fill(1) }
}
const meshBytes = (c: { name: string; bytes: number }[]) => c.filter((x) => x.name === 'bufferData' || x.name === 'bufferSubData').reduce((a, x) => a + x.bytes, 0)

describe('PERF-LINK-01 뷰포트 GPU 올리기 — 바뀐 것만', () => {
  it('같은 메시 객체는 다시 안 올림 · 바뀐 물체만 · 버퍼에 들어가면 새로 안 잡음 · 삼각형이 같으면 그것은 안 올림 · 없어진 물체는 지움', () => {
    const { canvas, calls } = fakeCanvas()
    const r = createRenderer(canvas)!
    const rock = mesh('Rock', 1000), crystal = mesh('Crystal', 10)
    r.setMeshes([crystal, rock])
    const first = meshBytes(calls), u0 = glStats.uploads
    expect(r.triangles).toBe(1010)
    // 잇기 한 바퀴: Crystal만 새 메시(더 큼) · Rock은 같은 객체
    calls.length = 0
    r.setMeshes([mesh('Crystal', 12), rock])
    expect(glStats.uploads - u0).toBe(1)
    expect(meshBytes(calls)).toBeLessThan(first * 0.12) // Rock(8만 4천 바이트)은 안 올림 — 격자(약 5 KB)와 Crystal뿐
    expect(calls.filter((c) => c.name === 'deleteBuffer')).toHaveLength(3 + 1) // 모자란 Crystal 버퍼 3 + 격자 1
    // 다음 바퀴: Crystal이 조금 작아짐 → 1.5배로 잡은 버퍼에 들어감(bufferData로 새로 안 잡음)
    calls.length = 0
    r.setMeshes([mesh('Crystal', 11), rock])
    expect(calls.filter((c) => c.name === 'bufferData').map((c) => c.bytes)).toHaveLength(1) // 격자만
    expect(calls.filter((c) => c.name === 'bufferSubData')).toHaveLength(3)
    // 수면처럼 점만 출렁임(같은 삼각형) → 점·법선만 올리고 삼각형은 안 올림
    const w0 = mesh('Water', 50); r.setMeshes([w0, rock]); calls.length = 0
    r.setMeshes([mesh('Water', 50, 0.3), rock])
    expect(calls.filter((c) => c.name === 'bufferSubData').map((c) => c.bytes)).toEqual([50 * 36, 50 * 36])
    // Crystal은 사라졌음 → 그 버퍼를 지움(앞 바퀴에서) · 물체 없으면 그릴 것 없음
    r.setMeshes([]); expect(r.triangles).toBe(0)
    r.dispose()
  })
})
describe('RT-Q2 점마다 방출(사이드카 vertexEmission)', () => {
  it('점 수 × 3과 맞을 때만 Float32Array(배열·형식 배열) · 길이 틀림·base64 글(데스크톱이 안 푼 것)·없음 = null', () => {
    const m = (v: unknown) => ({ object: 'C', positions: new Float32Array(6), indices: new Uint32Array(3), vertexEmission: v }) as unknown as EvaluatedMesh
    expect(Array.from(emissionOf(m([0.1, 0.2, 0.3, 0, 0, 0]), 6)!)).toEqual([0.1, 0.2, 0.3, 0, 0, 0].map((x) => Math.fround(x)))
    const f = new Float32Array(6); expect(emissionOf(m(f), 6)).toBe(f)
    expect(emissionOf(m([1, 2, 3]), 6)).toBeNull(); expect(emissionOf(m('AAAA'), 6)).toBeNull(); expect(emissionOf(m(undefined), 6)).toBeNull()
  })
})
