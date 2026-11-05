/**
 * 조건 기다림(2026-11-05, 사용자 지시 "고정 대기는 조건 기반 대기로, 타임아웃·실패 진단·안정성 보장").
 * 고정 waitForTimeout 대신 "앱이 실제로 그만큼 돌았나"를 결과 캔버스의 data-recorded(결과 기록 길이, 앱 시간 초)로 본다.
 *  - 앱 시간은 프레임마다 최대 0.1초씩만 늘어서(느린 기계에서 프레임이 밀리면 덜 늘어남) 벽시계로 기다릴 때보다 뜻이 정확하다:
 *    "기록이 N초 쌓인 뒤" = 뜯기·미리보기가 실제로 N초 분량을 갖는다.
 *  - 시간 안에 안 되면 무엇을 기다렸는지 + 마지막 값 + 결과 화면 상태를 적고 실패한다(말없이 늦게 통과하지 않음).
 */
import { expect, type Page } from '@playwright/test'

const canvasOf = (page: Page) => page.getByTestId('clean-result-canvas')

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
