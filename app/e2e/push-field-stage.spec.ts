/**
 * #118 3단계 — 입자 밀어내기 장을 제품 길에: 노드 추가 → 결과의 그림 입력에 연결 → Inspector에서 값 고침 → 결과 화면 그림·요약 값이 바뀜 →
 * 실행 취소·다시 실행 → 저장·다시 열기 그대로. 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo).
 *  - 기본 실행(깃발 없음): 이 VM은 WebGPU 어댑터 null → CPU 대체 길 · 이유·상한을 결과 화면 안내 줄에.
 *  - --enable-unsafe-webgpu: SwiftShader 소프트웨어 WebGPU(실제 GPU 아님) → GPU 계산·그리기 · 늦은 요약 답에 바퀴가 안 기다림 · 지난 세대 값 안 섞임 ·
 *    장치 손실 → CPU로 처음부터(글) · 노드를 지우면 GPU 자원 해제.
 * 확인 못 함: Windows 묶음 앱·실제 GPU 1만 개 p50/p95(요청표 83).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { savedProjectBytes } from './save.ts'

import { LABEL, build, openDetails, param, pushNow, result, setParam, structure, warmPixels } from './push-stage.ts'

test('#118 3단계(기본 실행 · CPU 대체): 노드 추가·연결 → 결과에 그림 · 이유·상한 글 → 값 고치면 요약이 바뀜 → 실행 취소·다시 실행 → 저장·다시 열기', async ({ page }) => {
  test.setTimeout(180_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await build(page)
  await setParam(page, 'Count', 20000) // CPU 상한(1만)을 넘겨 "그렇다고 말함"까지
  await result(page); await recordedAtLeast(page, 1)
  let p = (await pushNow(page))!
  test.skip(p.backend === 'webgpu', '이 브라우저는 WebGPU가 됨 — 대체 길 확인은 WebGPU가 없는 실행에서(아래 GPU 시험이 대신 봄)')
  expect(p.backend).toBe('cpu'); expect(p.drawn).toBe('cpu'); expect(p.ran).toBe(10000)
  const note = page.getByTestId('stage-push-note')
  await expect(note).toBeVisible()
  await expect(note).toContainText(/CPU 계산\(WebGPU 못 씀: .+\).*10,000개만 돎.*20,000개는 그대로/)
  expect(await warmPixels(page)).toBeGreaterThan(500) // 실제로 그림
  await page.screenshot({ path: 'test-results/i118-stage-cpu.png' })
  const before = p.value
  expect(before).toBeGreaterThan(0)
  // 구조에서 세기를 크게 → 반경 안 입자가 밀려남(요약 값이 줄어듦)
  await structure(page); await setParam(page, 'Strength', 40)
  await result(page); await recordedAtLeast(page, 3)
  p = (await pushNow(page))!
  expect(p.value, `세기 40 뒤 반경 안 비율 ${p.value} (전 ${before})`).toBeLessThan(before * 0.85)
  // 실행 취소 한 칸 = 세기 2 · 다시 실행 = 40
  await structure(page)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(param(page, 'Strength')).toHaveValue('2')
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect(param(page, 'Strength')).toHaveValue('40')
  // 저장 → 다시 열기: 규칙 값·연결이 그대로 → 같은 노드가 결과에 그려짐
  await setParam(page, 'Center X', 0.3)
  const bytes = await savedProjectBytes(page), text = bytes.toString('utf8')
  expect(text).toContain('"strength"'); expect(text).not.toMatch(/"pos"|Float32Array/) // 파일에는 규칙·값만(입자 상태 배열 없음)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'push.json', mimeType: 'application/json', buffer: bytes })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: LABEL, exact: true }).click()
  await expect(param(page, 'Strength')).toHaveValue('40'); await openDetails(page); await expect(param(page, 'Center X')).toHaveValue('0.3'); await expect(param(page, 'Count')).toHaveValue('20000')
  await result(page); await recordedAtLeast(page, 1)
  p = (await pushNow(page))!
  expect(p.backend).toBe('cpu'); expect(p.drawn).toBe('cpu')
  expect(await warmPixels(page)).toBeGreaterThan(500)
  expect(errors).toEqual([])
})
