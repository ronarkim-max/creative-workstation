import { describe, expect, it } from 'vitest'
import { closeSync, existsSync, realpathSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { PW_CLI, badArgs, outcomesOf, realOk, realPlan, runReal } from './check-real.ts'
import { BUSY, holdLock, type Held } from './real-lock.ts'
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
    expect(realPlan({ CW_ELECTRON_LINUX_DIR: '/el', CW_BLENDER_SIDECAR: '/py' }, all).cmd).toEqual(['/usr/bin/xvfb-run', '-a', '-s', '-screen 0 1920x1200x24', process.execPath, PW_CLI, 'test', '-c', 'playwright.blend-real.config.ts'])
    expect(realPlan({ CW_ELECTRON_LINUX_DIR: '/el', CW_BLENDER_SIDECAR: '/py', DISPLAY: ':1' }, all).cmd![0]).toBe(process.execPath) // 8차: npx를 거치면 잠금 fd가 playwright에 안 닿음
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
  it('FX-15 7차: 일부만 돌린 것(-- 이름)·안 돌림은 묶음 전체 결과(real)를 덮지 않음 — 같은 내용의 전체 통과가 하루 끝 판정에 남음', () => {
    const d = dir()
    writeFileSync(join(d, 'passed.json'), JSON.stringify({ tree: 'T', at: 'x', head: 'h', real: { ran: true, ok: true, tree: 'T', at: 'full', passed: 17 } }))
    expect(runReal({ check: d, cmd: ['x'], only: ['music-sample-real'], tree: 'T', log: () => undefined, spawn: () => { writeFileSync(join(d, 'e2e-blend-real.json'), okRep); return 0 } })).toBe(0)
    const p = passedOf(d) as Passed & { realSubset?: { subset: string[]; ok: boolean } }
    expect(p.real).toMatchObject({ at: 'full', passed: 17 }) // 전체 결과 그대로
    expect(p.realSubset).toMatchObject({ ok: true, subset: ['music-sample-real'] })
    expect(verdict(p, 'T', true).code).toBe(0)
    // 일부 실행이 실패해도 전체 결과를 덮지 않음(일부 실패는 따로 보여 줌)
    runReal({ check: d, cmd: ['x'], only: ['y'], tree: 'T', log: () => undefined, spawn: () => 1 })
    expect(passedOf(d).real).toMatchObject({ at: 'full' })
    expect(verdict(passedOf(d), 'T', true).lines.join('\n')).toMatch(/일부만 돌린 마지막 실행: 실패/)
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
})

// FX-15 6차(Codex 5차): 잠금 = 커널 잠금(flock). 파일 잠금 걷기(4·5차)는 뺌 — 그 시험도 뺌(걷기 코드가 없음)
describe('FX-15 6차 진짜 종단 잠금(flock)', () => {
  const app = new URL('..', import.meta.url).pathname
  const mod = new URL('./real-lock.ts', import.meta.url).pathname
  const fakeEnv = () => { // check:real이 '돌림'으로 판단하게 하는 가짜 환경(진짜 시험은 안 띄움 — 잠금에서 멈추거나 잠근 뒤 cmd 대신 아래 CW_* 없음으로 끝나지 않게 확인)
    const d = mkdtempSync(join(tmpdir(), 'cw-flock-')), el = join(d, 'el'); writeFileSync(join(d, 'py'), ''); mkdirSync(el); writeFileSync(join(el, 'electron'), '')
    return { d, env: { ...process.env, CW_CHECK_DIR: join(d, 'check'), CW_ELECTRON_LINUX_DIR: el, CW_BLENDER_SIDECAR: join(d, 'py'), DISPLAY: ':0', CW_REAL_LOCKED: '' } }
  }
  const run = (env: NodeJS.ProcessEnv, args: string[] = []) => new Promise<{ code: number | null; out: string }>((ok) => { const c = spawn(process.execPath, ['tools/check-real.ts', ...args], { cwd: app, env }); let o = ''; c.stdout.on('data', (b) => (o += b)); c.stderr.on('data', (b) => (o += b)); c.on('close', (code) => ok({ code, out: o })) })
  it('flock이 없으면 아무것도 안 하고 분명한 오류(종료 4) — 옛 보고서도 안 지움', async () => {
    const { d, env } = fakeEnv(); mkdirSync(join(d, 'check')); writeFileSync(join(d, 'check', 'e2e-blend-real.json'), '{}')
    const r = await run({ ...env, CW_FLOCK_BIN: '/nonexistent/flock' })
    expect(r.code, r.out).toBe(4)
    expect(r.out).toMatch(/flock\(util-linux\)이 없음/)
    expect(existsSync(join(d, 'check', 'e2e-blend-real.json'))).toBe(true)
  }, 30_000)
  it('잠금이 잡혀 있으면 check:real은 종료 3 · 옛 보고서도 passed.json도 안 건드림 · playwright 직접 실행(globalSetup)도 막힘', async () => {
    const { d, env } = fakeEnv(); const check = join(d, 'check'); mkdirSync(check); writeFileSync(join(check, 'e2e-blend-real.json'), '{"old":1}')
    const lock = join(check, 'e2e-blend-real.lock')
    const h = await holdLock(lock, process.pid); expect(typeof h).toBe('object')
    try {
      const r = await run(env)
      expect(r.code, r.out).toBe(3)
      expect(r.out).toMatch(/같은 잠금을 잡고 있어요/)
      expect(readFileSync(join(check, 'e2e-blend-real.json'), 'utf8')).toBe('{"old":1}')
      expect(existsSync(join(check, 'passed.json'))).toBe(false)
      const { default: setup } = await import('../e2e/real-lock-setup.ts')
      const prev = { ...process.env }; process.env.CW_CHECK_DIR = check; delete process.env.CW_REAL_LOCKED
      try { await expect(setup()).rejects.toThrow(/같은 잠금을 잡고 있어요/) } finally { process.env = prev }
    } finally { (h as { release(): void }).release() }
  }, 30_000)
  it('8차: 물려받은·남은 CW_REAL_LOCKED=1로는 globalSetup을 건너뛰지 못함(6차 판은 건너뜀 — Codex 6차 2 재현)', async () => {
    const { d } = fakeEnv(); const check = join(d, 'check'); mkdirSync(check)
    const h = await holdLock(join(check, 'e2e-blend-real.lock'), process.pid); expect(typeof h).toBe('object')
    const { default: setup } = await import('../e2e/real-lock-setup.ts')
    const prev = { ...process.env }; process.env.CW_CHECK_DIR = check; process.env.CW_REAL_LOCKED = '1'
    try { await expect(setup()).rejects.toThrow(/같은 잠금을 잡고 있어요/) } finally { process.env = prev; await (h as Held).release() }
  }, 30_000)
  // 직접 실행의 globalSetup: 잡으면 check:real이 막힘 · teardown은 풀지 않음(보고서 마지막 쓰기까지) · 그 playwright 프로세스가 끝나면 풀림
  it('playwright 직접 실행의 globalSetup이 잡으면 check:real이 막힘 · teardown 뒤에도 프로세스가 끝날 때까지 쥠 · 끝나면 1초 안에 풀림', async () => {
    const { d, env } = fakeEnv(); const check = join(d, 'check'), st = join(d, 'state')
    const code = `import setup from ${JSON.stringify(new URL('../e2e/real-lock-setup.ts', import.meta.url).pathname)}; import { writeFileSync } from 'node:fs';
      const td = await setup(); writeFileSync(${JSON.stringify(st)}, 'setup'); await new Promise((r) => setTimeout(r, 1200)); await td(); writeFileSync(${JSON.stringify(st)}, 'teardown'); await new Promise((r) => setTimeout(r, 1500)); process.exit(0)`
    const c = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...env, CW_CHECK_DIR: check } }); let o = ''; c.stderr.on('data', (b) => (o += b))
    const exited = new Promise((r) => c.on('exit', r))
    const until = async (want: string) => { const t = Date.now(); while (Date.now() - t < 15_000) { if (existsSync(st) && readFileSync(st, 'utf8') === want) return; await new Promise((r) => setTimeout(r, 30)) } throw new Error(`${want} 안 옴 ${o}`) }
    await until('setup')
    expect((await run(env)).code, '잡은 동안 check:real 3').toBe(3)
    await until('teardown')
    expect(await holdLock(join(check, 'e2e-blend-real.lock'), process.pid), 'teardown 뒤에도 프로세스가 살아 있으면 쥠(보고서 쓰기 몫)').toBe('busy')
    await exited
    const t = Date.now(); let h: Awaited<ReturnType<typeof holdLock>> = 'busy'
    while (h === 'busy' && Date.now() - t < 3000) { h = await holdLock(join(check, 'e2e-blend-real.lock'), process.pid); if (h === 'busy') await new Promise((r) => setTimeout(r, 50)) }
    expect(typeof h, '프로세스가 끝나면 풀림').toBe('object'); expect(Date.now() - t).toBeLessThan(1000)
    await (h as Held).release()
  }, 40_000)
  it('8차 holdLock: 보유자가 풀기 전에 끝나면 lost로 알림(잡은 프로세스는 살아 있음) · release는 종료까지 기다림(바로 다음이 잡음)', async () => {
    const d = mkdtempSync(join(tmpdir(), 'cw-flock-lost-')), lock = join(d, 'x.lock')
    const owner = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])
    try {
      const h = await holdLock(lock, owner.pid!) as Held
      expect(h.alive()).toBe(true)
      // 보유자의 tail(--pid=owner)을 밖에서 죽임 → flock이 끝남 → lost
      const find = () => readdirSync('/proc').filter((x) => /^\d+$/.test(x)).filter((x) => { try { const a = readFileSync(`/proc/${x}/cmdline`, 'utf8').split('\0'); return a[0] === 'tail' && a.includes(`--pid=${owner.pid}`) } catch { return false } })
      let tails = find(); for (let i = 0; i < 100 && !tails.length; i++) { await new Promise((r) => setTimeout(r, 20)); tails = find() } // 'ok' 뒤 exec tail까지
      expect(tails.length).toBe(1)
      process.kill(Number(tails[0]), 'SIGKILL')
      const why = await Promise.race([h.lost, new Promise<string>((r) => setTimeout(() => r('(3초 안에 알림 없음)'), 3000))])
      expect(why).toMatch(/풀기 전에 끝남.*아직 살아 있음: 잠금을 잃음/)
      expect(h.alive()).toBe(false)
      // release: 기다린 뒤 곧바로(쉬지 않고) 다음이 잡음 · 풀어서 끝난 것은 lost가 아님
      const h2 = await holdLock(lock, owner.pid!) as Held
      let lost2 = false; void h2.lost.then(() => { lost2 = true })
      await h2.release()
      const h3 = await holdLock(lock, process.pid); expect(typeof h3, 'release가 끝나면 바로 잡힘').toBe('object'); await (h3 as Held).release()
      await new Promise((r) => setTimeout(r, 100)); expect(lost2).toBe(false)
    } finally { owner.kill('SIGKILL') }
  }, 30_000)
  it('8차 inheritedLock: 같은 잠금 파일 fd를 물려받았고 그 fd로 잠겨 있으면 그 fd · 다른 실행이 쥐면 busy · 그런 fd 없으면 null', async () => {
    const d = mkdtempSync(join(tmpdir(), 'cw-flock-inh-')), lock = join(d, 'x.lock'); writeFileSync(lock, '')
    const probe = (fd3: number | null, env: NodeJS.ProcessEnv = process.env) => new Promise<string>((ok) => {
      const c = spawn(process.execPath, ['--input-type=module', '-e', `import { inheritedLock } from ${JSON.stringify(mod)}; process.stdout.write(JSON.stringify(inheritedLock(${JSON.stringify(lock)})))`], { env, stdio: ['ignore', 'pipe', 'inherit', ...(fd3 === null ? [] : [fd3])] })
      let o = ''; c.stdout!.on('data', (b) => (o += b)); c.on('close', () => ok(o)) })
    const fd = openSync(lock, 'a')
    try {
      expect(spawnSync('/usr/bin/flock', ['-n', '3'], { stdio: ['ignore', 'inherit', 'inherit', fd] }).status).toBe(0) // 이 프로세스의 fd가 쥠(check:real과 같음)
      expect(await probe(fd)).toBe('{"fd":3}')
      expect(await probe(null)).toBe('null')
      // 다른 열린 파일 설명(직접 연 fd)은 쥔 것이 아님 → busy
      const other = openSync(lock, 'a')
      try { expect(await probe(other)).toBe('"busy"') } finally { closeSync(other) }
    } finally { closeSync(fd) }
  }, 30_000)
  // 8차(Codex 6차 1·4): check:real → (xvfb-run) → playwright 까지 잠금 fd가 실제로 닿는가 · check:real node가 죽은 뒤에도 도는 playwright가 쥐는가.
  // 진짜 묶음 대신 같은 globalSetup(e2e/real-lock-setup.ts)을 쓰는 작은 설정(CW_REAL_PW_CONFIG)을 check:real의 실제 실행 경로로 띄움.
  for (const via of ['바로', 'xvfb-run'] as const) it(`8차 fd 상속(${via}): playwright가 물려받은 잠금을 쥠 · check:real을 SIGKILL해도 playwright가 끝날 때까지 잡힘 · 끝나면 풀림`, async () => {
    if (via === 'xvfb-run' && !existsSync('/usr/bin/xvfb-run')) return
    const { d, env } = fakeEnv(), check = join(d, 'check'), st = join(d, 'st.json'), go = join(d, 'go')
    const pwi = JSON.stringify(realpathSync(join(app, 'node_modules/@playwright/test/index.mjs')))
    writeFileSync(join(d, 'package.json'), '{"type":"module"}') // 앱(app/package.json)과 같은 ES 모듈로 읽게
    writeFileSync(join(d, 'gs.ts'), `import setup from ${JSON.stringify(join(app, 'e2e/real-lock-setup.ts'))}; import { inheritedLock, lockFile } from ${JSON.stringify(mod)}; import { writeFileSync } from 'node:fs'
      export default async function () { const inh = inheritedLock(lockFile()); const td = await setup(); writeFileSync(${JSON.stringify(st)}, JSON.stringify({ pid: process.pid, inherited: inh })); return td }`)
    writeFileSync(join(d, 'pw.config.ts'), `import { defineConfig } from ${pwi}; export default defineConfig({ testDir: ${JSON.stringify(d)}, testMatch: 'w.spec.ts', globalSetup: ${JSON.stringify(join(d, 'gs.ts'))}, reporter: 'line', timeout: 60000 })`)
    writeFileSync(join(d, 'w.spec.ts'), `import { test } from ${pwi}; import { existsSync } from 'node:fs'; test('w', async () => { while (!existsSync(${JSON.stringify(go)})) await new Promise((r) => setTimeout(r, 50)) })`)
    const cr = spawn(process.execPath, ['tools/check-real.ts'], { cwd: app, env: { ...env, CW_REAL_PW_CONFIG: join(d, 'pw.config.ts'), DISPLAY: via === '바로' ? ':0' : '' } })
    let o = ''; cr.stdout.on('data', (b) => (o += b)); cr.stderr.on('data', (b) => (o += b))
    const t = Date.now(); while (!existsSync(st) && Date.now() - t < 40_000) await new Promise((r) => setTimeout(r, 50))
    expect(existsSync(st), `globalSetup이 돌았음 — ${o}`).toBe(true)
    const s = JSON.parse(readFileSync(st, 'utf8')) as { pid: number; inherited: unknown }
    expect(s.inherited, `playwright 프로세스가 check:real의 잠금 fd를 물려받아 쥠(npx를 거친 6차 판은 null) — ${o}`).toEqual({ fd: 3 })
    const lock = join(check, 'e2e-blend-real.lock')
    expect(await holdLock(lock, process.pid)).toBe('busy')
    cr.kill('SIGKILL'); await new Promise((r) => cr.on('exit', r))
    await new Promise((r) => setTimeout(r, 300))
    expect(existsSync(`/proc/${s.pid}`), 'check:real이 죽어도 playwright는 돎').toBe(true)
    expect(await holdLock(lock, process.pid), 'check:real이 죽은 뒤에도 도는 playwright가 쥠').toBe('busy')
    writeFileSync(go, '')
    const t2 = Date.now(); while (existsSync(`/proc/${s.pid}`) && Date.now() - t2 < 30_000) await new Promise((r) => setTimeout(r, 50))
    const t3 = Date.now(); let h: Awaited<ReturnType<typeof holdLock>> = 'busy'
    while (h === 'busy' && Date.now() - t3 < 5000) { h = await holdLock(lock, process.pid); if (h === 'busy') await new Promise((r) => setTimeout(r, 50)) }
    expect(typeof h, 'playwright가 끝나면(xvfb-run이면 그것도 끝난 뒤) 풀림').toBe('object'); await (h as Held).release()
  }, 120_000)
  const racers = (lock: string, log: string, n: number, holdMs: number) => {
    const at = Date.now() + 1500
    const code = `import { holdLock } from ${JSON.stringify(mod)}; import { appendFileSync } from 'node:fs';
      setTimeout(async () => { const h = await holdLock(${JSON.stringify(lock)}, process.pid); if (typeof h === 'object') { appendFileSync(${JSON.stringify(log)}, 'in\\n'); setTimeout(() => { appendFileSync(${JSON.stringify(log)}, 'out\\n'); h.release(); process.stdout.write('got'); process.exit(0) }, ${holdMs}) } else { process.stdout.write(h); process.exit(0) } }, ${at} - Date.now())`
    return Promise.all(Array.from({ length: n }, () => new Promise<string>((ok) => { const c = spawn(process.execPath, ['--input-type=module', '-e', code]); let o = ''; c.stdout.on('data', (b) => (o += b)); c.stderr.on('data', (b) => (o += b)); c.on('close', () => ok(o.trim())) })))
  }
  const maxHeld = (log: string) => { let h = 0, m = 0; for (const l of readFileSync(log, 'utf8').trim().split('\n')) { h += l === 'in' ? 1 : -1; m = Math.max(m, h) } return m }
  it('프로세스 8개가 함께 잡음 → 한 순간에 하나만(겹침 0) · 모두 got 또는 busy', async () => {
    for (let round = 0; round < 3; round++) {
      const d = mkdtempSync(join(tmpdir(), 'cw-flock-race-')), lock = join(d, 'x.lock'), log = join(d, 'log')
      const out = await racers(lock, log, 8, 1500)
      expect(out.every((x) => x === 'got' || x === 'busy'), out.join(',')).toBe(true)
      expect(out.filter((x) => x === 'got').length).toBeGreaterThanOrEqual(1)
      expect(maxHeld(log)).toBe(1)
    }
  }, 60_000)
  it('잡은 프로세스가 강제 종료(SIGKILL)되면 바로 다음 실행이 잡음', async () => {
    const d = mkdtempSync(join(tmpdir(), 'cw-flock-kill-')), lock = join(d, 'x.lock')
    const holder = spawn(process.execPath, ['--input-type=module', '-e', `import { holdLock } from ${JSON.stringify(mod)}; const h = await holdLock(${JSON.stringify(lock)}, process.pid); process.stdout.write(typeof h === 'object' ? 'got' : String(h)); setInterval(() => {}, 1000)`])
    await new Promise<void>((ok) => holder.stdout.on('data', (b) => { if (String(b).includes('got')) ok() }))
    expect(await holdLock(lock, process.pid)).toBe('busy')
    holder.kill('SIGKILL')
    const t = Date.now()
    let h: Awaited<ReturnType<typeof holdLock>> = 'busy'
    while (h === 'busy' && Date.now() - t < 3000) { await new Promise((r) => setTimeout(r, 50)); h = await holdLock(lock, process.pid) }
    expect(typeof h, '강제 종료 뒤 3초 안에 잡힘').toBe('object')
    expect(Date.now() - t, '보유자 tail --pid가 0.1 s마다 봄 — 1초 안').toBeLessThan(1000)
    ;(h as { release(): void }).release()
  }, 30_000)
  it(`flock 바쁨 종료 코드 ${BUSY}는 시험·node 종료 코드와 겹치지 않음`, () => { expect([0, 1, 2, 3, 4, 130]).not.toContain(BUSY) })
})
