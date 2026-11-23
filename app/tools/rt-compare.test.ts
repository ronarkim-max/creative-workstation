/**
 * RT-VIEW-01 RT4 품질 대조 도구(rt-compare.ts) — 작게(160×90) 장 I·II를 진짜로 돌림: 진짜 Blender 사이드카 evaluate → 머리 없는 Chromium(앱과 같은 blend-gl.ts) ↔ Cycles 참조.
 * 등급: 통합(진짜 bpy · 진짜 Chromium WebGL2(소프트웨어) · 참조는 저장소 Cycles 렌더를 줄인 것 — 장면 지문이 같을 때). 화면 단추는 없음.
 * 건너뜀(통과 아님): CW_BLENDER_SIDECAR(bpy python) 또는 Chromium(CW_PW_CHROMIUM / 기본 경로)이 없을 때.
 * 확인하는 뜻: ① 두 그림이 같은 카메라로 겹침(SSIM이 우연 수준 0.02보다 큼 — 시점이 어긋나면 더 떨어짐) ② 수치·나란히 그림이 써짐
 *   ③ ART-TIME-01: 장 I → II가 두 길 모두에서 실제로 다른 그림(1 − SSIM > 0.1).
 */
import { existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { args, findChromium, run } from './rt-compare.ts'

const PY = process.env.CW_BLENDER_SIDECAR

describe('RT-VIEW-01 RT4 품질 대조 도구', () => {
  it('인자: 기본 장 I~IV · 640×360 · 저장소 밖 출력', () => {
    const a = args(['--tag', 'x'])
    expect(a.chapters).toEqual([1, 2, 3, 4]); expect([a.w, a.h]).toEqual([640, 360]); expect(a.out).toBe('/home/claude/rt-compare/x')
    expect(args(['--size', '160x90', '--chapters', '2']).chapters).toEqual([2])
  })
  it.skipIf(!PY || !findChromium())('진짜 사이드카 + Chromium: 장 I·II 실시간 ↔ Cycles 참조 수치 · 나란히 그림 · 장 사이 변화(두 길 모두)', async () => {
    const out = join(process.env.TMPDIR ?? tmpdir(), `rt-compare-test-${process.pid}`)
    try {
      const r = await run(['--chapters', '1,2', '--size', '160x90', '--out', out, '--ref', 'repo'])
      expect(r.skip).toBeUndefined()
      expect(r.results).toHaveLength(2)
      for (const c of r.results) { expect(c.skip).toBeUndefined(); expect(c.metrics!.ssim).toBeGreaterThan(0.02); expect(c.metrics!.regions).toHaveLength(9) }
      expect(existsSync(join(out, 'ch1_side.png'))).toBe(true); expect(existsSync(join(out, 'metrics.json'))).toBe(true)
      expect(r.time[0]!.cycles.dissim).toBeGreaterThan(0.1); expect(r.time[0]!.rt!.dissim).toBeGreaterThan(0.1)
    } finally { rmSync(out, { recursive: true, force: true }) }
  }, 1_800_000)
})
