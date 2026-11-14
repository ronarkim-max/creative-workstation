/**
 * CW-309 "50회 반복 수정·작품 전환·Undo 후 자원이 누수되지 않고 패닉·오디오 폭음/영상 결손이 제어된다" — 앱 전체에서 50번.
 * 등급: e2e(진짜 Chromium · 진짜 앱 · 소리는 켠 채(Web Audio 실제 그래프 · 스피커 출력은 이 기계에 없음)). 재는 것은 브라우저가 알려 주는 수(CDP Memory.getDOMCounters ·
 * 강제 GC 뒤 JS 힙) — 10번째(데워진 뒤)와 50번째를 견준다. 사용자 PC의 장시간 사용은 아님(CW-1002·실기기).
 * 확인하는 뜻: 작품 전환·값 수정·실행 취소를 50번 되풀이해도 ① 화면 오류 0 ② 이벤트 리스너·DOM 노드·문서 수가 늘지 않음(누수면 반복마다 늘어남)
 * ③ JS 힙이 계속 불어나지 않음 ④ 끝난 뒤에도 결과가 돌고(앱 시간이 쌓임) 그림이 비지 않고 소리 상태가 정상.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast, timersPass } from './wait.ts'

const WORKS = ['예제로 시작', '입자 → 소리 예제로 시작', '작품 1로 시작']
async function command(page: Page, label: string) {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill(label)
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
}

test('CW-309: 작품 전환·값 수정·실행 취소 50번 — 화면 오류 0 · 리스너/DOM/힙이 불어나지 않음 · 끝난 뒤에도 그림·소리 정상', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP 계수기는 Chromium에서만')
  test.setTimeout(300_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const cdp = await page.context().newCDPSession(page)
  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage')
    const dom = await cdp.send('Memory.getDOMCounters'), heap = await cdp.send('Runtime.getHeapUsage')
    return { listeners: dom.jsEventListeners, nodes: dom.nodes, documents: dom.documents, heapMB: heap.usedSize / 1e6 }
  }
  await page.goto('/?start=example'); await recordedAtLeast(page, 0.5)
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const canvas = page.getByTestId('clean-result-canvas'), meter = page.getByTestId('audio-plug-meter')
  let warm: Awaited<ReturnType<typeof measure>> | null = null
  for (let i = 0; i < 50; i++) {
    await command(page, WORKS[i % 3]!) // 작품 전환
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await command(page, '변환 · 식(글로 쓴 규칙)') // 값 수정(노드 추가 = 기록 한 칸)
    const undo = page.getByRole('button', { name: '실행 취소', exact: true })
    if (await undo.isEnabled()) { await undo.click(); const redo = page.getByRole('button', { name: '다시 실행', exact: true }); if (i % 2 && await redo.isEnabled()) { await redo.click(); await undo.click() } }
    await page.getByRole('button', { name: '결과', exact: true }).click()
    await timersPass(page, 300) // 결과 바퀴가 몇 번 돌게(기록 길이는 상한이 있어 오래 돌면 더 늘지 않음 — 그래서 시간으로 돌림)
    if (i === 9) warm = await measure()
  }
  const end = await measure()
  test.info().annotations.push({ type: 'cw-309', description: `10번째 ${JSON.stringify(warm)} → 50번째 ${JSON.stringify(end)}` })
  console.log(`[cw-309] 10번째 ${JSON.stringify(warm)} → 50번째 ${JSON.stringify(end)}`)
  expect(errors).toEqual([])
  expect(end.documents).toBeLessThanOrEqual(warm!.documents)
  expect(end.listeners, '이벤트 리스너가 반복마다 쌓이면 안 됨').toBeLessThanOrEqual(warm!.listeners + 40)
  expect(end.nodes, 'DOM 노드가 반복마다 쌓이면 안 됨').toBeLessThanOrEqual(Math.round(warm!.nodes * 1.15) + 200)
  expect(end.heapMB, 'JS 힙이 40번 더 도는 동안 계속 불어나면 안 됨').toBeLessThan(warm!.heapMB * 1.5 + 20)
  // 끝난 뒤에도 정상: 결과가 돌고(앱 시간이 쌓임) · 그림이 비지 않고 · 소리 상태가 정상 값
  const wind0 = await canvas.getAttribute('data-wind'); await timersPass(page, 800)
  await expect.poll(() => canvas.getAttribute('data-wind'), { timeout: 10_000 }).not.toBe(wind0) // 결과 바퀴가 여전히 돈다(바람 값이 움직임)
  await expect(canvas).toHaveCount(1); await expect(canvas).not.toHaveAttribute('data-blank', 'true')
  await expect(meter).toHaveAttribute('data-audio-state', /^(sounding|silent)$/)
})
