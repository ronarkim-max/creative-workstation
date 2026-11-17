/**
 * EXPR-WASM-01: 배포본 보안 설정(CSP)은 세 곳(화면 시험 서버 · Windows 묶기 · Mac 묶기)에서 글자까지 같고, script-src에는 'self'와 'wasm-unsafe-eval'만 있다.
 * 'unsafe-eval'·'unsafe-inline'(스크립트)·바깥 주소가 끼어들면 실패 — 한 줄 승인(사용자 2026-11-13)이 말없이 넓어지지 않게.
 */
import { describe, expect, it } from 'vitest'
import { PACKAGED_CSP } from '../vite.config.ts'
import { readFileSync } from 'node:fs'

const win = readFileSync(new URL('../../tools/package-windows.sh', import.meta.url), 'utf8'), mac = readFileSync(new URL('../../tools/package-mac.sh', import.meta.url), 'utf8')

describe('배포본 CSP', () => {
  it("세 곳이 같다 · script-src = 'self' 'wasm-unsafe-eval' 뿐 · connect-src 'none' 그대로", () => {
    const inScript = (src: string) => /^csp = "([^"]+)"/m.exec(src)?.[1]
    expect(inScript(win)).toBe(PACKAGED_CSP); expect(inScript(mac)).toBe(PACKAGED_CSP)
    const parts = Object.fromEntries(PACKAGED_CSP.split(';').map((d) => { const [k, ...v] = d.trim().split(/\s+/); return [k, v] }))
    expect(parts['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'"])
    expect(parts['connect-src']).toEqual(["'none'"]); expect(parts['default-src']).toEqual(["'self'"]); expect(parts['object-src']).toEqual(["'none'"])
    expect(PACKAGED_CSP).not.toMatch(/'unsafe-eval'|https?:|\*/)
    // REF-ATTACH-01(#111): 사람이 고른 영상을 이 페이지가 만든 blob: 주소로만 재생해 프레임을 읽음 — 바깥 주소는 여전히 안 됨
    expect(parts['media-src']).toEqual(["'self'", 'blob:'])
  })
})
