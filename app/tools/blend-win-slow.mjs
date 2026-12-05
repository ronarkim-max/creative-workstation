// BLEND-EMBED-01(#112) Windows 실기기 보충 — "3D 계산이 늦어져도 오디오가 계속 도는지"를 묶인 blender.exe에서 **진짜 무거운 평가**로 잰다
// (Linux e2e의 +1500ms 잠 껍데기 대신: GN Grid 점 수를 올려 평가 자체를 느리게 함). 그리고 1차 실측에서 본 것 —
// 재생(잇기) 중에 '최종 렌더'를 눌러도 렌더가 안 시작됨 — 을 횟수로 다시 잰다. 조작·프로필·안전은 blend-win-run.mjs와 같음.
// 쓰기: node blend-win-slow.mjs --pw <playwright-core> --exe <Renat Table.exe> --work <새 시험 폴더>
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); if (i < 0 || !process.argv[i + 1]) throw new Error(`--${k} 필요`); return process.argv[i + 1] }
const PW = arg('pw'), EXE = arg('exe'), WORK = arg('work')
const { _electron } = createRequire(import.meta.url)(PW)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const mask = (s) => String(s).replace(/([A-Za-z]:\\Users\\)[^\\"']+/gi, '$1<user>')
for (const d of ['profile', 'library', 'out']) mkdirSync(join(WORK, d), { recursive: true })
const out = { kind: 'blend-win-slow', started: new Date().toISOString() }
const save = () => writeFileSync(join(WORK, 'blend-win-slow.json'), JSON.stringify(out, null, 1))
async function poll(fn, ok, timeout = 30_000, every = 200) { const t = Date.now(); let v; for (;;) { try { v = await fn() } catch { v = undefined } if (ok(v)) return v; if (Date.now() - t > timeout) return v; await sleep(every) } }
let app
try {
  app = await _electron.launch({ executablePath: EXE, args: [`--user-data-dir=${join(WORK, 'profile')}`, '--autoplay-policy=no-user-gesture-required'], env: { ...process.env, CW_DEVICE_LOG: join(WORK, 'out'), CW_WIN_KIT_LIBRARY: join(WORK, 'library') }, timeout: 90_000 })
  const page = await app.firstWindow(); page.setDefaultTimeout(20_000)
  if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() } // 시험 장면 입구(사용자 목록에 없음) · 장면 파일은 환경 변수 CW_TEST_BLEND(test-gn-scene.blend 경로)로 줌
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1440, 900); w.show(); w.focus() })
  const stage = page.locator('section.blend-stage'), gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  const probe = () => page.evaluate(() => { const g = globalThis, t = g.__cwMusic.transport, v = g.__cwBlendLink.now(), r = t.report ?? {}
    return { state: t.state, applied: t.applied.length, missed: t.missed.length, rMissed: r.missed ?? -1, rLate: r.late ?? -1, rOverflow: r.overflow ?? -1, stats: v.stats, running: v.running, now: performance.now() } })
  // 평가 시간 글은 결과 화면(뷰포트)에만 있음 — 구조 보기에서는 못 읽을 수 있어 null(그때는 값 하나 바꾼 뒤 다시 ready까지의 벽시계로 봄)
  const evalMs = async () => { const t = await stage.getByRole('status').first().innerText({ timeout: 1500 }).catch(() => '') || await gn.innerText({ timeout: 1500 }).catch(() => ''); const m = /실제 평가 ([\d.]+)ms/.exec(t); return m ? Number(m[1]) : null }
  await page.getByRole('button', { name: '내장 Blender 시험 장면' }).click()
  await poll(() => stage.getAttribute('data-blend-state'), (v) => v === 'ready', 180_000)
  const vp = page.getByTestId('blend-viewport'), box = await vp.boundingBox()
  for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.4, 0.6], [0.6, 0.4], [0.5, 0.6], [0.5, 0.4]]) { await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); if (await stage.getByText('고른 물체: Branches').isVisible().catch(() => false)) break }
  await stage.getByRole('button', { name: '세부 수정' }).click()
  await poll(() => gn.getAttribute('data-blend-group'), (v) => v === 'CW_Branches', 30_000)
  out.spinbuttons = await gn.getByRole('spinbutton').evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.value}`))
  out.evalMsLight = await evalMs(); save()
  const musicBtn = page.getByRole('button', { name: '음악', exact: true }), music = page.getByRole('region', { name: '음악 편집' })
  const play = async () => { await musicBtn.click(); await music.getByRole('button', { name: '재생' }).click(); await poll(async () => (await probe()).stats?.musicSent ?? 0, (v) => v > 3, 30_000); await music.getByRole('button', { name: '음악 편집 닫기' }).click() }
  const stop = async () => { await musicBtn.click(); await music.getByRole('button', { name: '정지' }).click(); await poll(async () => (await probe()).running, (v) => v === false, 15_000); await music.getByRole('button', { name: '음악 편집 닫기' }).click() }

  // A) 재생(잇기) 중 '최종 렌더' 누르기 8번 — 렌더가 시작·완료되는가
  const renders = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes', 'renders')
  const count = () => existsSync(renders) ? readdirSync(renders).length : 0
  await play()
  const btn = gn.getByRole('button', { name: /^(최종 렌더|렌더 중)/ }), tries = []
  for (let i = 0; i < 8; i++) {
    const n0 = count(); let clicked = 'ok'
    const disabledAtClick = await btn.isDisabled().catch(() => null)
    try { await btn.click({ timeout: 3000 }) } catch (e) { clicked = /Timeout/.test(e.message) ? 'timeout(단추가 꺼져 있음)' : mask(e.message).slice(0, 80) }
    const res = await poll(async () => ({ files: count(), label: await btn.innerText().catch(() => ''), alert: await gn.getByRole('alert').innerText().catch(() => '') }), (v) => v && (v.files > n0 || /못 받았/.test(v.alert)), 8000)
    tries.push({ disabledAtClick, clicked, started: /렌더 중/.test(res?.label ?? '') || (res?.files ?? 0) > n0, finished: (res?.files ?? 0) > n0, alert: res?.alert ?? '' })
    await sleep(700)
  }
  const pA = await probe()
  out.renderWhilePlaying = { tries, started: tries.filter((t) => t.started).length, finished: tries.filter((t) => t.finished).length, audio: { state: pA.state, missed: pA.missed, rMissed: pA.rMissed, rLate: pA.rLate, rOverflow: pA.rOverflow } }; save()
  await stop()
  await poll(() => stage.getAttribute('data-blend-state'), (v) => v === 'ready', 60_000)
  // 멈춘 뒤에는 렌더가 되는가(대조)
  { const n0 = count(), t = Date.now(); await btn.click({ timeout: 10_000 }).catch(() => {}); const ok = await poll(() => count(), (v) => v > n0, 120_000, 300); out.renderAfterStop = { finished: ok > n0, wallMs: Date.now() - t }; save() }

  // B) 진짜 무거운 평가: Grid 점 수를 올림 → 평가 ms가 700 이상이 될 때까지
  const setNum = async (name, v) => { const el = gn.getByRole('spinbutton', { name }); const seq = await stage.getAttribute('data-blend-eval'); await el.fill(String(v)); await el.press('Enter'); await poll(() => stage.getAttribute('data-blend-eval'), (x) => x && x !== seq, 300_000, 300); await poll(() => stage.getAttribute('data-blend-state'), (x) => x === 'ready', 300_000, 300) }
  const names = out.spinbuttons.map((s) => s.split('=')[0]), gx = names.find((n) => /Grid.*Vertices X/.test(n)), gy = names.find((n) => /Grid.*Vertices Y/.test(n))
  out.heavy = { inputs: [gx ?? null, gy ?? null], steps: [] }
  if (gx && gy) {
    for (const n of [24, 48, 96, 160, 240]) {
      await setNum(gx, n); const t = Date.now(); await setNum(gy, n)
      const ms = await evalMs(), roundMs = Date.now() - t; out.heavy.steps.push({ grid: n, evalMs: ms, roundWallMs: roundMs, state: await stage.getAttribute('data-blend-state') }); save()
      if ((ms ?? 0) >= 700 || roundMs >= 1200) break
    }
    await play()
    const s0 = await probe(), t0 = Date.now(), track = []
    while (Date.now() - t0 < 15_000) { const p = await probe(); track.push({ now: p.now, seq: p.stats.lastAppliedSeq, rtt: p.stats.lastRttMs }); await sleep(200) }
    const s1 = await probe(), gaps = track.slice(1).map((t, i) => t.now - track[i].now)
    out.heavy.play15s = { evalMs: await evalMs(), stateAfter: s1.state, applied: s1.applied - s0.applied, missed: s1.missed - s0.missed, rMissed: s1.rMissed, rLate: s1.rLate, rOverflow: s1.rOverflow, replies: s1.stats.replies - s0.stats.replies, coalesced: s1.stats.coalesced - s0.stats.coalesced,
      maxRttMs: Math.max(...track.map((t) => t.rtt ?? 0)), staleDropped: s1.stats.staleDropped, lateTimedOut: s1.stats.lateTimedOut, errors: s1.stats.errors, uiMaxGapMs: Math.round(Math.max(...gaps)), seqMonotonic: track.every((t, i) => i === 0 || t.seq >= track[i - 1].seq) }
    save()
    await stop()
  }
} catch (e) { out.aborted = mask(e.stack ?? e.message).slice(0, 1200); console.log('ABORT', out.aborted) } finally {
  try { await app?.close() } catch { /* 이미 닫힘 */ }
  out.finished = new Date().toISOString(); save(); console.log('DONE')
}
