/** TRACE-01 뷰포트 계산: 눌린 점의 실제 깊이로 고르기 · 장면 카메라 투영(틀 좌표 = 사이드카 pick과 같은 뜻) · 인스턴스 원본 · 그림 차이. */
import { describe, expect, it } from 'vitest'
import type { BlendCamera, EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { cameraFrameRect, cameraLabel, pickObject, pickTri, pictureDiff, projectCamera, projectMeshes, type ScreenTri } from './blend-view.ts'

const quad = (object: string, x0: number, x1: number, y: number, z0: number, z1: number, extra: Partial<EvaluatedMesh> = {}): EvaluatedMesh => ({ object, positions: [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], indices: [0, 1, 2, 0, 2, 3], ...extra })
// 위에서 내려다보는 직교 카메라(세계 행렬 = 단위 + z 10 — 카메라는 -Z를 봄), 틀 가로 8 × 세로 6
const TOP: BlendCamera = { name: 'Top', active: true, type: 'ORTHO', matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 10, 0, 0, 0, 1], frame: [[4, 3, -1], [4, -3, -1], [-4, -3, -1], [-4, 3, -1]] }
const flat = (object: string, x0: number, x1: number, y0: number, y1: number, z: number, extra: Partial<EvaluatedMesh> = {}): EvaluatedMesh => ({ object, positions: [x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], indices: [0, 1, 2, 0, 2, 3], ...extra })

describe('TRACE-01 뷰포트 고르기', () => {
  it('큰 면과 작은 면이 겹칠 때: 면 가운데 깊이 순서가 아니라 눌린 점에서 가까운 면', () => {
    // 한 삼각형은 앞(깊이 0)에서 뒤(깊이 10)로 길게 누워 있고(가운데 깊이 ≈ 6.7), 작은 삼각형은 깊이 5에 있음. 누워 있는 면의 앞쪽 끝을 누르면 그 면이 더 가까움
    const long: ScreenTri = { object: 'Long', pts: [[0, 0], [100, 0], [100, 100]], depth: 6.67, shade: 1, z: [0, 10, 10] }
    const small: ScreenTri = { object: 'Small', pts: [[0, 0], [100, 0], [100, 100]], depth: 5, shade: 1, z: [5, 5, 5] }
    expect(pickObject([long, small], 20, 5)).toBe('Long')   // 눌린 점에서 Long 깊이 ≈ 2 < 5
    expect(pickObject([long, small], 95, 60)).toBe('Small') // 거기서는 Long 깊이 ≈ 10 > 5
    expect(pickObject([long, small], 5, 90)).toBeNull()
    expect(pickTri([{ object: 'Old', pts: [[0, 0], [10, 0], [0, 10]], depth: 1, shade: 1 }], 2, 2)?.object).toBe('Old') // z 없는 옛 삼각형
  })
  it('장면 카메라(직교): 틀 좌표가 화면에 비율 그대로 · 위에 있는 물체가 아래 것을 가림 · 인스턴스 원본', () => {
    const meshes = [flat('Floor', -4, 4, -3, 3, 0), flat('Table', -1, 1, -1, 1, 2, { sources: [{ source: 'Leg', from: 0, to: 1 }] })]
    const tris = projectCamera(meshes, TOP, 360, 240), f = cameraFrameRect(TOP, 360, 240)!
    expect(f).toEqual({ x: 20, y: 0, w: 320, h: 240 })
    const at = (x: number, y: number) => pickTri(tris, f.x + x * f.w, f.y + y * f.h)
    expect(at(0.5, 0.5)?.object).toBe('Table')
    expect(at(0.1, 0.1)?.object).toBe('Floor')
    expect([at(0.6, 0.55)?.source, at(0.4, 0.45)?.source]).toEqual(['Leg', undefined]) // 첫 삼각형(대각선 아래)만 인스턴스 범위
    expect(pickTri(tris, 5, 5)).toBeNull() // 틀 밖 띠
  })
  it('원근 카메라: 카메라 뒤의 면은 그리지 않음 · 가까운 것이 큼', () => {
    const cam: BlendCamera = { name: 'Front', active: false, type: 'PERSP', matrix: [1, 0, 0, 0, 0, 0, -1, -10, 0, 1, 0, 0, 0, 0, 0, 1], frame: [[0.5, 0.375, -1], [0.5, -0.375, -1], [-0.5, -0.375, -1], [-0.5, 0.375, -1]] } // (0,-10,0)에서 +y를 봄
    const near = projectCamera([quad('Near', -1, 1, -5, -1, 1)], cam, 400, 300), far = projectCamera([quad('Far', -1, 1, 10, -1, 1)], cam, 400, 300)
    const width = (t: ScreenTri[]) => Math.max(...t.flatMap((x) => x.pts.map((p) => p[0]))) - Math.min(...t.flatMap((x) => x.pts.map((p) => p[0])))
    expect(width(near)).toBeGreaterThan(width(far) * 3)
    expect(projectCamera([quad('Behind', -1, 1, -20, -1, 1)], cam, 400, 300)).toEqual([])
    expect(pickTri(projectCamera([quad('Hidden', -0.5, 0.5, 5, -0.5, 0.5), quad('Wall', -2, 2, 0, -2, 2)], cam, 400, 300), 200, 150)?.object).toBe('Wall')
  })
  it('그림 차이: 같으면 0 · 물체가 커지면 달라진 칸이 생김 · 같은 맞춤으로 비교', () => {
    const a = [quad('A', -1, 1, 0, -1, 1)], b = [quad('A', -2, 2, 0, -2, 2)]
    expect(pictureDiff(a, a).changedShare).toBe(0)
    const d = pictureDiff(a, b)
    expect(d.changedShare).toBeGreaterThan(0.05); expect(d.cells).toBe(72 * 48)
    expect(pictureDiff([], []).covered).toBe(0)
    expect(projectMeshes(a, 100, 100).length).toBe(2)
  })
})

describe('RT-Q4 시점 목록 카메라 이름', () => {
  it('보이는 글 = 접근성 이름 한 덩어리(장면 카메라 · 직교 표시)', () => {
    expect(cameraLabel({ name: 'Cam', active: true, type: 'PERSP' })).toBe('Cam · 장면 카메라')
    expect(cameraLabel({ name: 'Top', active: false, type: 'ORTHO' })).toBe('Top · 직교')
    expect(cameraLabel({ name: 'B', active: false, type: 'PERSP' })).toBe('B')
  })
})
