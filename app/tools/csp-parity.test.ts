/** 화면 시험(vite preview)의 CSP = 배포본 CSP(desktop-package.ps1 · tools/package-windows.sh) — 한쪽만 바뀌면 실패 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PACKAGED_CSP } from '../vite.config.ts'

const root = new URL('../../', import.meta.url)
describe('CSP 같음(real-app 2026-11-09)', () => {
  it('desktop-package.ps1이 넣는 CSP와 같다', () => {
    const ps1 = readFileSync(new URL('desktop-package.ps1', root), 'utf8')
    const m = /content="([^"]+)"/.exec(ps1)
    expect(m, 'desktop-package.ps1에서 CSP를 못 찾음').not.toBeNull()
    expect(m![1].replace(/''/g, "'")).toBe(PACKAGED_CSP)
  })
  it('tools/package-windows.sh도 같은 CSP를 쓴다', () => {
    const sh = readFileSync(new URL('tools/package-windows.sh', root), 'utf8')
    const m = /^csp = "([^"]+)"/m.exec(sh)
    expect(m, 'package-windows.sh에서 CSP를 못 찾음').not.toBeNull()
    expect(m![1]).toBe(PACKAGED_CSP)
  })
})
