/**
 * 조건 기다림(2026-11-05, 사용자 지시 "고정 대기는 조건 기반 대기로, 타임아웃·실패 진단·안정성 보장").
 * 고정 waitForTimeout 대신 "앱이 실제로 그만큼 돌았나"를 결과 캔버스의 data-recorded(결과 기록 길이, 앱 시간 초)로 본다.
 *  - 앱 시간은 프레임마다 최대 0.1초씩만 늘어서(느린 기계에서 프레임이 밀리면 덜 늘어남) 벽시계로 기다릴 때보다 뜻이 정확하다:
 *    "기록이 N초 쌓인 뒤" = 뜯기·미리보기가 실제로 N초 분량을 갖는다.
 *  - 시간 안에 안 되면 무엇을 기다렸는지 + 마지막 값 + 결과 화면 상태를 적고 실패한다(말없이 늦게 통과하지 않음).
 */
import { expect, test, type Page } from '@playwright/test'
import { virtualClock } from './fixtures.ts'

const canvasOf = (page: Page) => page.getByTestId('clean-result-canvas')
/** 이 시험에 시계가 깔렸나(@realtime 시험은 안 깔림) */
const clockOn = (_page: Page) => !test.info().tags.includes('@realtime')

async function recordedNow(page: Page): Promise<number> {
  const v = await canvasOf(page).first().getAttribute('data-recorded', { timeout: 2000 }).catch(() => null)
  return v ? Number(v) : 0
}

async function diagnose(page: Page): Promise<string> {
  const c = canvasOf(page).first()
  const attrs = await c.evaluate((el) => ({ recorded: el.dataset.recorded, blank: el.dataset.blank, external: el.dataset.external, wind: el.dataset.wind })).catch(() => 'no canvas')
  return JSON.stringify(attrs)
}

/** 결과 기록이 seconds초 이상 쌓일 때까지(앱 시간). 시작 직후 "몇 초 돌려 두기"를 바꾼 것. */
export async function recordedAtLeast(page: Page, seconds: number, timeout = Math.max(10_000, seconds * 4000)): Promise<void> {
  if (virtualClock && clockOn(page)) {
    // 제어 시계: 모자란 앱 시간만큼 프레임(16ms)을 한꺼번에 돌린다. 앱은 프레임마다 dt를 더하므로 기록의 뜻은 같다(VCLOCK-01).
    const need = seconds - await recordedNow(page)
    if (need > 0) await page.clock.runFor(Math.ceil(need * 1000) + 50)
  }
  try {
    await expect.poll(() => recordedNow(page), { intervals: [50, 100, 200], timeout }).toBeGreaterThanOrEqual(seconds)
  } catch {
    throw new Error(`결과 기록이 ${timeout / 1000}초 안에 ${seconds}초 쌓이지 않음(앱이 안 돌았거나 너무 느림). 결과 화면: ${await diagnose(page)}`)
  }
}

/** 지금부터 앱 시간이 seconds초 더 흐를 때까지. "그동안 아무것도 안 일어났나"를 볼 때 — 앱이 실제로 그만큼 돌았음을 보장. */
export async function appRuns(page: Page, seconds: number): Promise<void> {
  const start = await recordedNow(page)
  await recordedAtLeast(page, start + seconds)
}

/** 앱 타이머(setTimeout)가 ms만큼 지나게 — "그동안 숨지 않음"처럼 없음을 볼 때. 제어 시계면 빨리 감고, 아니면 그만큼 기다린다. */
export async function timersPass(page: Page, ms: number): Promise<void> {
  if (virtualClock && clockOn(page)) await page.clock.runFor(ms)
  else await page.waitForTimeout(ms)
}

/**
 * "이 글의 알림은 없다"(NOTICE-QUEUE-02): 화면에 보이는 것만이 아니라 **줄에 서 있는 것까지** 본다.
 * 알림 줄 세우기 뒤에는 잘못 나온 알림이 앞 알림 뒤에서 최대 1초(되돌리기 알림 뒤면 2.5초) 기다릴 수 있어, 보이는 것만 보면 "없음"으로 지나칠 수 있었다.
 * <html data-notice-line>(지금 알림 + 기다리는 줄의 글, 앱이 적는 읽기 전용 값)을 한 번에 읽는다.
 */
export async function expectNoNotice(page: Page, text: string): Promise<void> {
  const line = JSON.parse((await page.locator('html').getAttribute('data-notice-line')) ?? '[]') as string[]
  expect(line.filter((t) => t.includes(text)), `알림 줄(지금 + 기다림)에 "${text}"가 있음`).toEqual([])
  await expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(0)
}

