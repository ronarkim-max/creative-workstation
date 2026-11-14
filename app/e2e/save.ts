/**
 * 작품 "저장"이 만든 파일 내용을 읽는다(화면 시험 공용).
 *  · 브라우저 모형(평소 npm run check): 진짜 내려받기 사건을 기다려 그 파일을 읽는다.
 *  · 묶인 실제 앱(CW_PACKAGED_APP): 내려받기는 운영체제 저장 창을 띄워 Playwright가 못 누른다 → 앱이 저장하려고 만든 **바로 그 내용**(Blob)을
 *    쪽 안에서 받아 읽는다(저장 창과 디스크에 쓰는 한 걸음은 여기서 안 봄 — 사람이 실기기에서: REAL_APP_CHECKLIST). 앱 코드는 바꾸지 않는다.
 */
import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'

export const PACKAGED = !!process.env.CW_PACKAGED_APP

export async function savedProjectBytes(page: Page): Promise<Buffer> {
  const save = page.getByRole('button', { name: /^저장( •)?$/ })
  if (!PACKAGED) {
    const [download] = await Promise.all([page.waitForEvent('download'), save.click()])
    const path = await download.path(); if (!path) throw Error('저장 파일이 없어요')
    return readFile(path)
  }
  // (이 폴더의 시험은 DOM 형식 없이 문자열로 쪽 안에서 실행한다)
  await page.evaluate(`(() => {
    if (globalThis.__cwSaveHook) { globalThis.__cwSaved = null; return }
    globalThis.__cwSaveHook = true; globalThis.__cwSaved = null
    const make = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (b) => { globalThis.__cwSaved = b; return make(b) }
    const click = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () { if (this.download) return; return click.call(this) } // 저장 창을 띄우지 않음
  })()`)
  await save.click()
  await page.waitForFunction('!!globalThis.__cwSaved', undefined, { timeout: 10_000 })
  const text = await page.evaluate('globalThis.__cwSaved.text()') as string
  return Buffer.from(text, 'utf8')
}
