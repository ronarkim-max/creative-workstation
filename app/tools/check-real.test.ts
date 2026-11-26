import { describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { badArgs, outcomesOf, realOk, realPlan, runReal, STALE_MS, takeLock } from './check-real.ts'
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
    writeFileSync(lock, '999999999:dead-run') // 끊긴 실행이 남긴 잠금(그 프로세스 없음)
    expect(run(d, okRep)).toBe(0)
    expect(existsSync(lock)).toBe(false)
  })

  it('FX-15 4차: 빈 잠금·쓰는 중 잠금은 죽은 잠금이 아님(Codex 3차 — 3차 판은 Number("")=0을 죽은 프로세스로 보고 지웠음) · 오래된 빈 잠금만 걷음', () => {
    const d = dir(), lock = join(d, 'e2e-blend-real.lock'), dead = () => false
    writeFileSync(lock, '') // 남이 막 만들고 아직 안 쓴 잠금
    expect(takeLock(lock, 1, dead)).toBeNull()
    expect(existsSync(lock)).toBe(true) // 지우지 않음
    writeFileSync(lock, '12') // 쓰는 중(패가 덜 씀)
    expect(takeLock(lock, 1, dead)).toBeNull()
    const later = () => Date.now() + STALE_MS + 1000 // 오래됨 = 끊긴 실행
    const rel = takeLock(lock, 1, dead, later)
    expect(rel).not.toBeNull()
    expect(readFileSync(lock, 'utf8')).toMatch(/^1:/) // 내 패가 다 쓰인 채로 붙음
    rel!(); expect(existsSync(lock)).toBe(false)
  })
})

// 경쟁: 프로세스 여럿이 같은 순간 잡기 — 한 번에 하나만(빈 잠금 · 끊긴 잠금 걷기 경쟁 포함)
describe('FX-15 4차 check:real 잠금 경쟁(프로세스 8개 · 잡으면 2초 쥠 · 겹침을 기록으로 셈)', () => {
  const race = (lock: string, n: number) => {
    const at = Date.now() + 1500, mod = new URL('./check-real.ts', import.meta.url).pathname
    const code = `import { takeLock } from ${JSON.stringify(mod)}; import { appendFileSync } from 'node:fs';
      const go = () => { const r = takeLock(${JSON.stringify(lock)}); if (r) { appendFileSync(${JSON.stringify(lock + '.log')}, 'in ' + process.pid + ' ' + Date.now() + '\\n'); setTimeout(() => { appendFileSync(${JSON.stringify(lock + '.log')}, 'out ' + process.pid + ' ' + Date.now() + '\\n'); r(); process.stdout.write('got') }, 2000) } else process.stdout.write('no') }
      setTimeout(go, ${at} - Date.now())`
    return Promise.all(Array.from({ length: n }, () => new Promise<string>((ok) => { const c = spawn(process.execPath, ['--input-type=module', '-e', code]); let o = ''; c.stdout.on('data', (b) => (o += b)); c.stderr.on('data', (b) => (o += b)); c.on('close', () => ok(o.trim())) })))
  }
  const overlapFree = (log: string) => { let held = 0, max = 0; for (const l of log.trim().split('\n')) { held += l.startsWith('in ') ? 1 : -1; max = Math.max(max, held) } return max }
  it('빈 자리에서 8개가 함께 잡음 → 한 순간에 하나만(겹침 0)', async () => {
    const d = mkdtempSync(join(tmpdir(), 'cw-race-')), lock = join(d, 'x.lock')
    const out = await race(lock, 8)
    expect(out.filter((x) => x === 'got').length, out.join(',')).toBeGreaterThanOrEqual(1) // 늦게 뜬 프로세스는 푼 뒤 잡을 수 있음 — 판정은 겹침
    expect(out.every((x) => x === 'got' || x === 'no'), out.join(',')).toBe(true)
    expect(overlapFree(readFileSync(lock + '.log', 'utf8'))).toBe(1)
    expect(existsSync(lock)).toBe(false) // 푼 뒤 남지 않음
  }, 30_000)
  it('끊긴 잠금(죽은 프로세스 패)을 8개가 함께 걷음 → 한 순간에 하나만(남이 새로 잡은 것을 지우지 않음 — 3차 판은 같은 경쟁에서 10판 중 6판 겹침)', async () => {
    const d = mkdtempSync(join(tmpdir(), 'cw-race-')), lock = join(d, 'x.lock')
    writeFileSync(lock, '999999999:dead-run')
    const out = await race(lock, 8)
    expect(out.every((x) => x === 'got' || x === 'no'), out.join(',')).toBe(true)
    expect(out.filter((x) => x === 'got').length, out.join(',')).toBeGreaterThanOrEqual(1)
    expect(overlapFree(readFileSync(lock + '.log', 'utf8'))).toBe(1)
  }, 30_000)
  it('FX-15 5차: 죽은 .reclaim·죽은 잠금을 걷는 사이 남이 새로 잡아도 그 새 것을 지우지 않음(Codex 4차 — 4차 판은 다시 읽기와 지우기 사이 틈)', () => {
    const d = mkdtempSync(join(tmpdir(), 'cw-reclaim-')), lock = join(d, 'x.lock'), rc = `${lock}.reclaim`
    const alive = (p: number) => p === 7 // 7번 프로세스만 살아 있음
    // ① 죽은 .reclaim: 걷는 사이(확인 뒤 · 지우기 전)에 다른 실행(7번)이 그것을 걷고 새 .reclaim을 잡음
    writeFileSync(lock, '999999998:dead'); writeFileSync(rc, '999999999:dead-reclaim')
    const r1 = takeLock(lock, 1, alive, Date.now, { beforeRemove: (f) => { if (f === rc) writeFileSync(rc, '7:live-reclaim') } })
    expect(r1).toBeNull()
    expect(readFileSync(rc, 'utf8'), '살아 있는 .reclaim이 그대로').toBe('7:live-reclaim')
    // ② 죽은 본 잠금: 걷는 사이에 다른 실행(7번)이 그것을 걷고 새로 잡음
    rmSync(rc)
    writeFileSync(lock, '999999998:dead')
    const r2 = takeLock(lock, 1, alive, Date.now, { beforeRemove: (f) => { if (f === lock) writeFileSync(lock, '7:live-owner') } })
    expect(readFileSync(lock, 'utf8'), '살아 있는 본 잠금이 그대로').toBe('7:live-owner')
    expect(r2).toBeNull()
    expect(existsSync(rc)).toBe(false) // 걷기 잠금은 풀림
  })
})

describe('FX-15 5차 check:real 죽은 .reclaim 경쟁(프로세스 8개)', () => {
  it('죽은 본 잠금 + 죽은 .reclaim을 8개가 함께 걷음 → 한 순간에 하나만', async () => {
    const d = mkdtempSync(join(tmpdir(), 'cw-race-')), lock = join(d, 'x.lock'), log = lock + '.log'
    writeFileSync(lock, '999999998:dead-run'); writeFileSync(`${lock}.reclaim`, '999999999:dead-reclaim')
    const at = Date.now() + 1500, mod = new URL('./check-real.ts', import.meta.url).pathname
    // 한 번에 못 잡으면(걷기만 하고 null) 조금 뒤 다시 — 겹침은 기록(in/out)으로 셈
    const code = `import { takeLock } from ${JSON.stringify(mod)}; import { appendFileSync } from 'node:fs';
      const go = (k) => { const r = takeLock(${JSON.stringify(lock)}); if (r) { appendFileSync(${JSON.stringify(log)}, 'in\\n'); setTimeout(() => { appendFileSync(${JSON.stringify(log)}, 'out\\n'); r(); process.stdout.write('got') }, 1500) } else if (k < 3) setTimeout(() => go(k + 1), 30); else process.stdout.write('no') }
      setTimeout(() => go(0), ${at} - Date.now())`
    const out = await Promise.all(Array.from({ length: 8 }, () => new Promise<string>((ok) => { const c = spawn(process.execPath, ['--input-type=module', '-e', code]); let o = ''; c.stdout.on('data', (b) => (o += b)); c.stderr.on('data', (b) => (o += b)); c.on('close', () => ok(o.trim())) })))
    expect(out.every((x) => x === 'got' || x === 'no'), out.join(',')).toBe(true)
    expect(out.filter((x) => x === 'got').length, out.join(',')).toBeGreaterThanOrEqual(1)
    let h = 0, mx = 0; for (const l of readFileSync(log, 'utf8').trim().split('\n')) { h += l === 'in' ? 1 : -1; mx = Math.max(mx, h) }
    expect(mx).toBe(1)
  }, 40_000)
})
