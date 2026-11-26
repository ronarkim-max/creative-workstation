import { describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { badArgs, outcomesOf, realOk, realPlan, runReal, takeLock } from './check-real.ts'
import { verdict, type Passed } from './passed.ts'

describe('FX-14 check:real — 진짜 종단 묶음을 돌릴지', () => {
  const all = (p: string) => ['/el/electron', '/py', '/usr/bin/xvfb-run'].includes(p)
  it('환경변수가 없으면 돌리지 않고 무엇이 없는지 모두 말함(건너뜀으로 세지 않음)', () => {
    const p = realPlan({}, all)
    expect(p.run).toBe(false)
    expect(p.why.join(' ')).toMatch(/CW_ELECTRON_LINUX_DIR 없음/)
    expect(p.why.join(' ')).toMatch(/CW_BLENDER_SIDECAR 없음/)
  })
  it('경로가 틀리면 그 이유 · 화면이 없으면 그 이유', () => {
    expect(realPlan({ CW_ELECTRON_LINUX_DIR: '/nope', CW_BLENDER_SIDECAR: '/py' }, all).why).toEqual(['CW_ELECTRON_LINUX_DIR=/nope 안에 electron 실행 파일이 없음'])
    expect(realPlan({ CW_ELECTRON_LINUX_DIR: '/el', CW_BLENDER_SIDECAR: '/py' }, (p) => p !== '/usr/bin/xvfb-run' && all(p)).why).toEqual(['화면 없음(DISPLAY도 xvfb-run도 없음)'])
  })
  it('다 있으면 묶음 설정 그대로(xvfb-run 안에서 · DISPLAY가 있으면 바로)', () => {
    expect(realPlan({ CW_ELECTRON_LINUX_DIR: '/el', CW_BLENDER_SIDECAR: '/py' }, all).cmd).toEqual(['/usr/bin/xvfb-run', '-a', '-s', '-screen 0 1920x1200x24', 'npx', 'playwright', 'test', '-c', 'playwright.blend-real.config.ts'])
    expect(realPlan({ CW_ELECTRON_LINUX_DIR: '/el', CW_BLENDER_SIDECAR: '/py', DISPLAY: ':1' }, all).cmd![0]).toBe('npx')
  })
  it('보고서를 시험마다 마지막 시도로 나눔: 최종 실패 · 재시도 통과 · 건너뜀 · 통과(중첩 묶음까지)', () => {
    const t = (...st: string[]) => ({ results: st.map((status) => ({ status })) })
    const rep = { suites: [{ specs: [{ title: 'a', file: 'x.spec.ts', tests: [t('passed')] }], suites: [{ specs: [
      { title: 'b', file: 'y.spec.ts', tests: [t('failed')] }, { title: 'c', file: 'y.spec.ts', tests: [t('timedOut')] },
      { title: 'd', file: 'y.spec.ts', tests: [t('skipped')] }, { title: 'e', file: 'y.spec.ts', tests: [t('failed', 'passed')] }, { title: 'f', file: 'y.spec.ts', tests: [t('passed', 'failed')] }] }] }] }
    expect(outcomesOf(rep)).toEqual({ passed: 1, failed: ['y.spec.ts › b', 'y.spec.ts › c', 'y.spec.ts › f'], flaky: ['y.spec.ts › e'], skipped: ['y.spec.ts › d'] })
  })
  it('ok는 표시와 일관: 재시도 통과·건너뜀·실패·종료 코드·한 개도 안 돎 가운데 하나라도 있으면 통과 아님', () => {
    const o = { passed: 3, failed: [] as string[], flaky: [] as string[], skipped: [] as string[] }
    expect(realOk(0, o)).toBe(true)
    expect(realOk(0, { ...o, flaky: ['x'] })).toBe(false)
    expect(realOk(0, { ...o, skipped: ['x'] })).toBe(false)
    expect(realOk(0, { ...o, failed: ['x'] })).toBe(false)
    expect(realOk(1, o)).toBe(false)
    expect(realOk(0, { ...o, passed: 0 })).toBe(false)
  })
  it('-- 뒤에는 시험 이름 거르개만(보고서를 안 쓰는 --list 같은 선택지는 거절)', () => {
    expect(badArgs(['open-blend-near-real', 'blend-all-real'])).toEqual([])
    expect(badArgs(['--list', 'x', '-g'])).toEqual(['--list', '-g'])
  })

})

// FX-15 3차(Codex 2차 남은 위험): 실행 경로 자체 — 보고서 지움 · JSON 깨짐 · 잠금 · --day. spawn만 가짜(보고서를 쓰는 흉내)
describe('FX-15 check:real 실행 경로 — 옛 성공이 남지 않음', () => {
  const okRep = JSON.stringify({ suites: [{ specs: [{ title: 'a', file: 'x.spec.ts', tests: [{ results: [{ status: 'passed' }] }] }] }] })
  const dir = () => mkdtempSync(join(tmpdir(), 'cw-real-'))
  const passedOf = (d: string) => JSON.parse(readFileSync(join(d, 'passed.json'), 'utf8')) as Passed
  const run = (d: string, write: string | null, status = 0, log: string[] = []) => runReal({ check: d, cmd: ['x'], only: [], tree: 'T', log: (s) => log.push(s), spawn: () => { if (write !== null) writeFileSync(join(d, 'e2e-blend-real.json'), write); return status } })
  it('통과 보고서 → ok · 그 뒤 하루 끝 검사(--day)는 이 내용에서 0', () => {
    const d = dir()
    writeFileSync(join(d, 'passed.json'), JSON.stringify({ tree: 'T', at: 'x', head: 'h' }))
    expect(run(d, okRep)).toBe(0)
    const p = passedOf(d)
    expect(p.real).toMatchObject({ ran: true, ok: true, tree: 'T', passed: 1 })
    expect(p.tree).toBe('T') // 전체 검사 기록은 그대로
    expect(verdict(p, 'T', true).code).toBe(0)
    expect(verdict(p, 'T2', true).code).toBe(1) // 내용이 바뀌면 아님
  })
  it('옛 보고서는 돌리기 전에 지움 — 이번에 안 생기면 실패(옛 통과 보고서로 통과하지 않음)', () => {
    const d = dir()
    writeFileSync(join(d, 'e2e-blend-real.json'), okRep) // 지난번 통과 보고서
    expect(run(d, null)).toBe(1)
    expect(existsSync(join(d, 'e2e-blend-real.json'))).toBe(false)
    expect(passedOf(d).real).toMatchObject({ ran: true, ok: false, failed: 1 })
    expect((passedOf(d).real as unknown as { failedTests: string[] }).failedTests).toEqual(['이번 실행의 결과 파일(.check/e2e-blend-real.json)이 생기지 않음'])
  })
  it('보고서 JSON이 깨지면 실패로 적음 — 같은 내용의 예전 real 성공을 덮어 --day가 1', () => {
    const d = dir(), log: string[] = []
    writeFileSync(join(d, 'passed.json'), JSON.stringify({ tree: 'T', at: 'x', head: 'h', real: { ran: true, ok: true, tree: 'T', at: 'old', passed: 16 } }))
    expect(verdict(passedOf(d), 'T', true).code).toBe(0) // 예전 성공
    expect(run(d, '{"suites": [', 0, log)).toBe(1) // 잘린 JSON(종료 0이어도)
    const r = passedOf(d).real as unknown as { ok: boolean; failedTests: string[] }
    expect(r.ok).toBe(false)
    expect(r.failedTests[0]).toMatch(/JSON 깨짐/)
    expect(verdict(passedOf(d), 'T', true).code).toBe(1)
    expect(verdict(passedOf(d), 'T', false).code).toBe(0) // 기본(check만)의 답은 그대로
    expect(log.join('\n')).toMatch(/실패/)
  })
  it('passed.json이 깨져 있어도 real을 실패/통과 그대로 적고 이유를 남김', () => {
    const d = dir()
    writeFileSync(join(d, 'passed.json'), '{ broken')
    expect(run(d, okRep)).toBe(0)
    const p = passedOf(d) as Passed & { broken?: string }
    expect(p.broken).toMatch(/깨져/)
    expect(p.tree).toBeUndefined() // 깨진 기록의 전체 통과를 살려 내지 않음
    expect(verdict(p, 'T', false).code).toBe(1)
  })
  it('같은 보고서 경로를 두 실행이 함께 쓰지 않음(잠금) — 살아 있는 잠금이면 3 · 끊긴 잠금은 걷어 냄 · 끝나면 풂', () => {
    const d = dir(), lock = join(d, 'e2e-blend-real.lock')
    const rel = takeLock(lock)! // 이 프로세스(살아 있음)가 잡음 = 다른 check:real이 도는 중
    expect(rel).not.toBeNull()
    expect(takeLock(lock, 4343, () => true)).toBeNull()
    let spawned = false
    writeFileSync(join(d, 'passed.json'), JSON.stringify({ tree: 'T', real: { ran: true, ok: true, tree: 'T', at: 'old' } }))
    expect(runReal({ check: d, cmd: ['x'], only: [], tree: 'T', log: () => undefined, spawn: () => { spawned = true; return 0 } })).toBe(3)
    expect(spawned).toBe(false) // 돌리지도 · 기록하지도 않음
    expect(passedOf(d).real).toMatchObject({ at: 'old' })
    rel(); expect(existsSync(lock)).toBe(false)
    writeFileSync(lock, '999999999\n') // 끊긴 실행이 남긴 잠금(그 프로세스 없음)
    expect(run(d, okRep)).toBe(0)
    expect(existsSync(lock)).toBe(false)
  })
})
