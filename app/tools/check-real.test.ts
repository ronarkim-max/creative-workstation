import { describe, expect, it } from 'vitest'
import { badArgs, outcomesOf, realOk, realPlan } from './check-real.ts'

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
