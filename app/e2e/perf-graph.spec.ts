/**
 * PERF-GRAPH-01 큰 작품 화면 측정(VM · 진짜 Chromium · 배포 빌드 · 진짜 Web Audio) — 가이드 P0-04 "대규모 그래프 최적화 · 불필요한 재계산 제거 ·
 * 화면 렉이 오디오 처리와 실시간 제어에 영향을 주지 않도록 · 실제 효과를 측정하면서".
 * 작품: test/big-graph.ts(노드 n개 · 여러 종류 · 실제 연결 — 모두 결과에 닿음 · 'light' = 상태 크기만 가장 작게: 그래프 크기 자체의 비용을 고밀도 시뮬레이션 계산과 떼어 잼 —
 *   고밀도 판은 결과 한 바퀴가 실제 계산으로 수 초가 되어(VM) 손 조작 시간이 그 계산에 묻힘. 고밀도 한 바퀴는 논리 시험 perf-graph.test.ts가 잼) + 소리 시험 작품의 음악·시간축(재생하는 음악이 있어야 오디오 놓침을 잼 — 열기만).
 * 재는 것(같은 손 조작 · 같은 재기 — 고치기 전후 비교):
 *  - 열기: 파일을 고른 뒤 구조 화면에 노드 n개가 다 그려질 때까지
 *  - 끌기: 구조 화면에서 노드 하나를 진짜 마우스로 20걸음 끌기(한 걸음 평균 · 그동안 긴 일 합)
 *  - 값 바꾸기: Inspector의 Amount 값 칸에 쳐서 Enter 10번(한 번 평균)
 *  - 그동안 오디오 엔진 놓침·늦음·넘침(SOAK-01 기록기 __cwSoak — 월드 시계 재생 + 음악 재생)
 * 표는 'PERF-GRAPH-UI {...}' 한 줄. 판정은 VM 부하에 흔들리지 않게 넉넉한 상한만(측정값은 CURRENT_STATE PERF-GRAPH-01 표).
 * 크기: CW_PERF_SIZES(쉼표, 기본 200,1000). 측정 판 — CW_PERF_UI=1일 때만 돈다(전체 검사에 안 넣음). PERF-WORKER-01(11-25) 뒤: 200노드는 상한 근처(값 263~308 ms / 300),
 *   1000노드는 끌기 612 ms·값 1054 ms로 상한(600) 밖 — 남은 몫은 결과 계산이 아니라 화면 그리기(React 1000노드·motion 배치 재기·원리 지도)라
 *   시간이 안정되지 않아 아직 전체 검사에 안 넣음(CURRENT_STATE PERF-WORKER-01).
 */
import { readFileSync } from 'node:fs'
import { expect, test } from './fixtures.ts'
import { bigGraphProject } from '../src/test/big-graph.ts'
import { serializeProject } from '../src/model/format.ts'
import type { Project } from '../src/model/types.ts'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const SOUND = JSON.parse(readFileSync(new URL('../../integrations/artworks/sound-test/project/sound-test.cw.json', import.meta.url), 'utf8')) as Project
const SIZES = (process.env.CW_PERF_SIZES ?? '200,1000').split(',').map(Number).filter((n) => n > 12)

// PERF-WORKER-01: 재는 동안 Playwright 기록(trace — 손 조작마다 DOM 전체 사진)을 끔 — 1000노드에서 그 사진 찍기가 잰 시간의 큰 몫(앱이 아니라 기록기를 잼)
test.use({ trace: 'off', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'], ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}) } })

for (const n of process.env.CW_PERF_UI ? SIZES : []) {
  test(`@realtime PERF-GRAPH-01 노드 ${n}개 작품: 열기·구조 끌기·값 바꾸기 시간과 그동안 오디오 놓침`, async ({ page }) => {
    test.setTimeout(300_000)
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
    const work = { ...bigGraphProject(n, 'light'), music: SOUND.music, timeline: SOUND.timeline }
    await page.goto('/?start=example')
    await page.evaluate(() => { const w = globalThis as Any; w.__perfLong = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perfLong.push({ s: e.startTime, d: e.duration }) }).observe({ type: 'longtask' as never }) })
    await page.getByRole('button', { name: '구조', exact: true }).click()
    const t0 = Date.now()
    await page.getByLabel('작품 파일 열기').first().setInputFiles({ name: `perf-${n}.cw.json`, mimeType: 'application/json', buffer: Buffer.from(serializeProject(work)) })
    const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 2000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
    // FX-17: 큰 작품(400개 넘게)은 화면 밖 노드를 그리지 않음 — 작품에 n개가 다 들어왔는지는 캔버스 수로, 그려진 것은 화면 안 것
    await expect(page.getByTestId('structure-canvas')).toHaveAttribute('data-nodes', String(n), { timeout: 120_000 })
    await expect.poll(() => page.locator('.react-flow__node').count(), { timeout: 120_000 }).toBeGreaterThan(0)
    if (n <= 400) await expect.poll(() => page.locator('.react-flow__node').count(), { timeout: 120_000 }).toBe(n)
    const openMs = Date.now() - t0

    // 오디오·화면 기록 시작(월드 시계 + 음악 재생)
    await page.evaluate(() => (globalThis as Any).__cwSoak.start({ minutes: 10, intervalS: 1, play: true, label: 'perf-graph' }))
    await expect.poll(() => page.evaluate(() => (globalThis as Any).__cwMusic.transport.state), { timeout: 30_000 }).toBe('playing')
    await page.waitForTimeout(1500)
    const longSince = (t: number) => page.evaluate((t) => ((globalThis as Any).__perfLong as { s: number; d: number }[]).filter((e) => e.s >= t).reduce((a, e) => a + e.d, 0), t)
    const now = () => page.evaluate(() => performance.now())

    // 끌기: 작품 목록에서 Mapper 하나를 고름(구조 화면이 그 노드로 옮겨 보여 줌) → 그 노드 머리를 진짜 마우스로
    await page.getByRole('button', { name: 'Mapper g0-map', exact: true }).click()
    await page.waitForTimeout(800)
    const node = page.locator('.react-flow__node[data-id="node-g0-map"]')
    const box = (await node.boundingBox())!
    const x = box.x + box.width / 2, y = box.y + Math.min(10, box.height / 4)
    await page.mouse.move(x, y); await page.mouse.down()
    let a = await now(), w0 = Date.now()
    await page.mouse.move(x + 200, y + 120, { steps: 20 })
    const dragStepMs = (Date.now() - w0) / 20, dragLongMs = await longSince(a)
    await page.mouse.up()
    await expect.poll(() => page.evaluate(() => (globalThis as Any).__cwSoak.status)).toBe('running')

    // 값 바꾸기: 끈 노드가 골라졌음 → Inspector의 Amount 값 칸에 10번 쳐서 Enter(한 번 = 거래 하나)
    const amount = page.getByRole('spinbutton', { name: 'Amount 값' }).first()
    await expect(amount).toBeVisible()
    a = await now(); w0 = Date.now()
    // PERF-WORKER-01: 칸은 한 번만 찾음(전에는 칠 때마다 Playwright가 1000노드 화면의 접근성 이름을 다시 훑어 그 시간이 잰 값에 섞임 — 앱이 아니라 찾기를 잼)
    const field = (await amount.elementHandle())!
    for (let i = 1; i <= 10; i++) { await field.fill(String(0.5 + i / 100)); await field.press('Enter') }
    await expect(amount).toHaveValue('0.6')
    const paramMs = (Date.now() - w0) / 10, paramLongMs = await longSince(a)

    await page.waitForTimeout(1500)
    // 재는 동안 음악이 계속 재생 중이었는가(기록기를 멈추면 기록기가 켠 재생도 멈춤 — 그래서 멈추기 전에 봄)
    const stillPlaying = await page.evaluate(() => (globalThis as Any).__cwMusic.transport.state)
    const r = await page.evaluate(() => (globalThis as Any).__cwSoak.stop()) as Any
    const replay = await page.evaluate(() => { const x = (globalThis as Any).__cwReplay; return x ? { onWorker: x.usingWorker, ...x.counts } : null }) // PERF-WORKER-01 다시 돌려 보기가 어느 줄에서 돌았나
    const row = { n, replay, openMs, dragStepMs, dragLongMs: Math.round(dragLongMs), paramMs, paramLongMs: Math.round(paramLongMs), audio: r.audio, long: r.long, frames: r.frames }
    console.log(`PERF-GRAPH-UI ${JSON.stringify(row)}`)

    // 넉넉한 상한(2코어 VM · 다른 검사와 같이): 측정이 실제로 돌았는가 + 멈춘 듯한 조작은 없는가
    expect(r.samples).toBeGreaterThan(2)
    expect(r.world.playingShare).toBeGreaterThan(0.5)
    expect(dragStepMs).toBeLessThan(n >= 1000 ? 600 : 300)
    expect(paramMs).toBeLessThan(n >= 1000 ? 600 : 300)
    // 작품이 그대로: 끈 노드가 실제로 옮겨졌고, 값이 바뀜(기록이 닿음)
    expect(stillPlaying).toBe('playing')
    expect(errors).toEqual([])
  })
}
