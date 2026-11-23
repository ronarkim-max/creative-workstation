/**
 * CW-705 "같은 유명 알고리즘을 새 발명이라 포장하지 않고, 활용 결과가 사용자가 실제로 조작할 수 있는 구조인지 확인한다" — 기록부와 코드를 맞추는 장치(2026-11-14).
 * ① 앱이 배포하는 직접 의존은 모두 기록부 1절에 있다(11-14에 QuickJS 둘이 빠져 있던 것을 찾음) ② 2b절 표의 위치 파일이 있다
 * ③ 코드 주석에서 출처를 밝힌 이름(아래 목록)은 모두 2b절(또는 2절)에 있다 — 새로 빌리면 기록부에도 적게. 사람이 고칠 자리가 실제로 있는지는 표의 칸을 사람이 본다.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = new URL('../../', import.meta.url).pathname
const ledger = readFileSync(join(ROOT, 'docs/working/BORROWING_LEDGER.md'), 'utf8')
const pkg = JSON.parse(readFileSync(join(ROOT, 'app/package.json'), 'utf8')) as { dependencies: Record<string, string> }
const src = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? src(p) : /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f) ? [p] : [] })
/** 코드가 출처로 밝힐 때 쓰는 이름(사람·기법) — 이 이름이 주석에 나오면 기록부에도 있어야 함 */
const NAMES = ['Vicsek', 'Kuramoto', 'icosphere', 'Taubin', 'Provot', 'Pratt', 'Karplus', 'Feeley', 'bytebeat', 'Rabiner', 'BSS Eval', 'GStreamer', 'FNV-1a', 'Chowning', 'mulberry32']

describe('CW-705 차용 기록부 ↔ 코드', () => {
  it('배포하는 직접 의존은 모두 기록부 1절에 이름이 있다', () => {
    const missing = Object.keys(pkg.dependencies).filter((d) => !ledger.includes(d))
    expect(missing, '기록부에 없는 의존').toEqual([])
  })
  it('2b절 표의 위치 파일이 모두 있다', () => {
    const sec = ledger.slice(ledger.indexOf('## 2b.'), ledger.indexOf('## 3.'))
    const paths = [...sec.matchAll(/`(app\/src\/[^`]+\.ts)`/g)].map((m) => m[1]!)
    expect(paths.length).toBeGreaterThan(10)
    for (const p of paths) expect(statSync(join(ROOT, p)).isFile(), p).toBe(true)
  })
  it('코드에서 출처로 밝힌 이름은 모두 기록부에 있다(코드에만 있는 차용이 없음)', () => {
    const code = src(join(ROOT, 'app/src')).map((p) => readFileSync(p, 'utf8')).join('\n')
    const used = NAMES.filter((n) => code.includes(n))
    expect(used.length).toBeGreaterThan(10) // 검사가 헛돌지 않음
    expect(used.filter((n) => !ledger.includes(n)), '기록부에 없는 출처').toEqual([])
  })
})
