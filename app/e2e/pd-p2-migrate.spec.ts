/**
 * RUE P2 — 옛 작품(평평한 Pd 글) 열기 = 자동 이전 한 칸 + 알림 · 실행 취소 한 번이면 옛 꼴(작품 파일은 그대로 — 읽기만).
 * 등급: e2e(진짜 앱 · 진짜 작품 파일 열기 길 · 진짜 문서 저장소). 소리·구조가 같다는 뜻은 tools/pd-p2-migrate.test.ts(진짜 wasm 지문)가 본다.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from './fixtures.ts'
import { parseProject, serializeProject } from '../src/model/format.ts'

const TIDEWELL = resolve(import.meta.dirname, '../../integrations/artworks/tidewell/project/tidewell.cw.json')

test('RUE P2: 옛 Pd 작품 열기 → "새 꼴로 옮겼어요" 알림 · 실행 취소 한 칸(옛 꼴) · 그 뒤 되돌릴 것 없음', async ({ page }) => {
  test.setTimeout(120_000)
  const text = readFileSync(TIDEWELL, 'utf8')
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click() // 도구 막대(실행 취소)가 보이는 보기
  await page.getByLabel('작품 파일 열기').first().setInputFiles({ name: 'tidewell.cw.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 2000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await expect(page.getByText(/Pd 트랙 1개를 새 꼴\(\.pd 정본\)로 옮겼어요/)).toBeVisible({ timeout: 30_000 })
  const undo = page.getByRole('button', { name: '실행 취소', exact: true })
  await expect(undo).toBeEnabled() // 새로 연 작품의 기록 = 이전 한 칸뿐
  await undo.click()
  await expect(undo).toBeDisabled() // 한 칸 = 옛 꼴(바이트 같음은 단위 시험)
  // 실제 검사: 되돌린 뒤 저장하면 열었던 작품과 같은 글(옛 꼴 그대로 — 이전은 저장 전까지 파일에 닿지 않고, 되돌리면 흔적도 없음)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^저장/ }).first().click()])
  const saved = readFileSync(await download.path(), 'utf8'), parsed = parseProject(text)
  if (!parsed.ok) throw new Error('작품 읽기')
  expect(saved).toBe(serializeProject(parsed.document))
})
