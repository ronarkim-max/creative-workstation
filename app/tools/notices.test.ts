// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('Q-26 제3자 고지', () => {
  it('앱에 묶이는 직접 의존 패키지가 모두 라이선스 글과 함께 나온다', () => {
    const r = spawnSync(process.execPath, ['tools/notices.ts'], { encoding: 'utf8' })
    expect(r.status).toBe(0)
    const deps = Object.keys((JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> }).dependencies)
    for (const d of deps) expect(r.stdout).toMatch(new RegExp(`^${d.replace(/[/@.]/g, '\\$&')} \\S+ — `, 'm'))
    expect(r.stdout).not.toContain('확인 필요')
    // PD-LIBS-01: 앱 안 Pd(wasm)에 C로 묶인 Pure Data·libpd·cyclone·ELSE 고지도 함께
    for (const t of ['Pure Data 0.56.5', 'libpd (', 'cyclone (397dc79', 'ELSE (d55f1ae', 'Miller Puckette', 'Krzysztof Czaja', 'DO WHAT THE FUCK YOU WANT']) expect(r.stdout).toContain(t)
  })
})
