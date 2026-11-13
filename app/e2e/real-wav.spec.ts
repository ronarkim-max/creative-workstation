/**
 * REAL-WAV-01 (사용자 2026-11-13 15:24: "실제 앱에서 WAV를 저장하고, 저장된 파일을 다시 읽어서 자유 JS 승인 전후에 200Hz와 약 400Hz가 나오는지 확인 · 스피커 재생 없이 파일을 분석").
 * 등급: **묶인 실제 앱**(진짜 Electron · 진짜 main.cjs의 saveRender가 진짜 파일을 씀 · 진짜 7423 포트) + **가짜 Live**(진짜 cw_live.js·cw_max_net.js를 가짜 LiveAPI 위에서 — 사용자의 Live·세트 아님).
 * 화면에서 "지금 작품 소리 4마디 → 새 오디오 클립"을 누르면 앱이 문서/Creative-Workstation/renders에 WAV를 남긴다. 그 **파일을 디스크에서 다시 읽어** 높이를 잰다(소리를 틀지 않음).
 * 브라우저 모형(평소 npm run check)에서는 돌지 않는다(playwright.config.ts testIgnore) — 거기에는 진짜 파일 저장이 없다.
 */
import { readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const require = createRequire(import.meta.url)
const { fakeLive, loadNet, loadJs } = require('./fake-live.cjs') as { fakeLive(): { o: Record<string, Record<string, unknown>>; calls: unknown[][]; LiveAPI: new (cb: unknown, path: string) => { call(fn: string, ...a: unknown[]): unknown } }; loadNet(port: number, js: object, handlers: Map<string, (x: unknown) => void>): void; loadJs(file: string, js: object, handlers: Map<string, (x: unknown) => void>, extra: object): { tasks: ReturnType<typeof setInterval>[] } }

const JS = 'node-js-wav', VOICE = '1fa2e8ac-4fae-42a4-a322-7d8f230a758e'
function fixture(): Buffer { // js-box-wav.spec와 같은 작품: 자유 코드(늘 0.5)가 식 소리의 높이를 정함(200 + 400·x Hz)
  const p = JSON.parse(readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url), 'utf8')), c = p.composition
  for (const id of ['edge-audio-result', 'c6a3d919-8276-4164-8c2b-9fb822977442']) { delete c.edges[id]; c.edgeOrder = c.edgeOrder.filter((e: string) => e !== id) }
  c.nodes[VOICE].code.source = 'ph = (ph + (200 + 400 * x) * dt) % 1; sin(2 * pi * ph) * 0.8'
  c.nodes[JS] = { id: JS, kind: 'mapper', label: '높이 정하는 자유 코드', mock: false, effects: ['stateful', 'reads-time', 'random'], js: { source: 'let n = 0\nfunction step(x, t, dt) { n++; return 0.5 }' }, tags: ['js-box'], params: [], feedthrough: [],
    ports: [{ id: 'in', label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Value', direction: 'out', domain: 'control' }] }
  c.nodeOrder.push(JS); p.layout.nodes[JS] = { x: 0, y: 640 }
  c.edges['edge-js-voice'] = { id: 'edge-js-voice', source: { nodeId: JS, portId: 'out' }, target: { nodeId: VOICE, portId: 'in' } }; c.edgeOrder.push('edge-js-voice')
  return Buffer.from(JSON.stringify(p))
}
/** 저장된 WAV 파일(16비트 1채널)을 읽어: 머리글 사실 + 구간마다 0 지나기 빈도(Hz)와 세기 */
function analyse(path: string) {
  const b = readFileSync(path), rate = b.readUInt32LE(24), n = (b.length - 44) / 2, s = new Float64Array(n)
  for (let i = 0; i < n; i++) s[i] = b.readInt16LE(44 + i * 2) / 32767
  const hz = (from: number, to: number) => { let c = 0; const a = Math.round(from * rate), z = Math.min(n, Math.round(to * rate)); for (let i = a + 1; i < z; i++) if ((s[i - 1]! < 0) !== (s[i]! < 0)) c++; return c / 2 / ((z - a) / rate) }
  let q = 0; for (const v of s) q += v * v
  return { riff: b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), rate, channels: b.readUInt16LE(22), bits: b.readUInt16LE(34), seconds: n / rate, rms: Math.sqrt(q / n), all: hz(0.5, n / rate), parts: [0.5, 2.5, 4.5, 6.5].map((t) => Math.round(hz(t, t + 1.5))) }
}

test('REAL-WAV-01: 실제 앱이 저장한 WAV 파일을 다시 읽으면 — 자유 코드를 안 본 때 200Hz, 읽고 누른 뒤 약 400Hz(파일 분석 · 소리 재생 없음)', async ({ page }) => {
  test.setTimeout(180_000)
  const live = fakeLive(), handlers = new Map<string, (x: unknown) => void>(), jsObj: { bang?: () => void } = {}
  // 가짜 세트: 둘째 트랙을 빈 칸 둘 있는 오디오 트랙으로(내보내기 두 번) · create_audio_clip은 그 칸에 클립이 생긴 것으로
  Object.assign(live.o['live_set tracks 1']!, { name: 'Audio', has_audio_input: 1, clip_slots: 2 })
  live.o['live_set tracks 1 clip_slots 0'] = { has_clip: 0 }; live.o['live_set tracks 1 clip_slots 1'] = { has_clip: 0 }
  const Base = live.LiveAPI
  function LiveAPI(this: { call(fn: string, ...a: unknown[]): unknown }, cb: unknown, path: string) { Base.call(this, cb, path); const call = this.call; this.call = (fn, ...a) => { if (fn === 'create_audio_clip') { live.calls.push([path, fn, ...a]); live.o[path]!.has_clip = 1; live.o[`${path} clip`] = { name: '', length: 16, is_playing: 0, is_midi_clip: 0 }; return null } return call(fn, ...a) } }
  const made: string[] = []
  // 가짜 Live는 진짜 장치처럼 그 앱이 켤 때 만든 비밀 값(HOME/Documents/Creative-Workstation/link-token)을 읽어 인사한다 — 이 시험 프로세스의 HOME을 잠깐 그 앱의 HOME으로
  const myHome = process.env.HOME
  let tasks: ReturnType<typeof setInterval>[] = []
  try {
    await page.goto('/?start=work1')
    await recordedAtLeast(page, 0.5)
    await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'real-wav.v3.json', mimeType: 'application/json', buffer: fixture() })
    const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
    await page.getByRole('button', { name: '구조', exact: true }).click()
    // 앱은 켜질 때부터 7423에서 기다린다 — 가짜 Live가 붙어 세트 구조를 보내면 "Ableton 실제 구조" 탭이 생긴다
    expect(process.env.CW_PACKAGED_HOME, '묶인 앱의 HOME').toBeTruthy(); process.env.HOME = process.env.CW_PACKAGED_HOME
    tasks = loadJs('cw_live.js', jsObj, handlers, { LiveAPI }).tasks; loadNet(7423, jsObj, handlers); handlers.get('port')!(7423); jsObj.bang!()
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Ableton 실제 구조' }).click({ timeout: 30_000 })
    const box = page.getByRole('region', { name: '작품 → Live 클립' }), status = box.getByRole('status')
    const exportOnce = async (slot: string) => {
      await expect(box.getByLabel('소리 파일(오디오) 넣을 곳')).toHaveValue(slot, { timeout: 30_000 })
      await box.getByRole('button', { name: '지금 작품 소리 4마디 → 새 오디오 클립' }).click()
      await expect(status).toContainText(/파일: |파일은 남겼지만/, { timeout: 60_000 })
      const note = await status.innerText(), path = /((?:\/|[A-Za-z]:\\)[^\s)]*renders[\\/][^\s)]+\.wav)/.exec(note)?.[1]
      expect(path, `알림에서 파일 자리를 읽음: ${note}`).toBeTruthy(); made.push(path!)
      return { note, path: path!, wav: analyse(path!) }
    }
    // 1) 안 본 글: 저장된 파일은 200Hz
    const before = await exportOnce('/live/t1/c0')
    console.log('REAL-WAV before', JSON.stringify({ ...before.wav, note: before.note }))
    expect(before.wav).toMatchObject({ riff: 'RIFFWAVE', rate: 48000, channels: 1, bits: 16 }); expect(before.wav.seconds).toBeCloseTo(8, 3); expect(before.wav.rms).toBeGreaterThan(0.005)
    expect(before.wav.all).toBeGreaterThan(198); expect(before.wav.all).toBeLessThan(202)
    for (const hz of before.wav.parts) { expect(hz).toBeGreaterThan(197); expect(hz).toBeLessThan(203) }
    expect(before.note).toContain('안 본 자유 코드 1개는 0으로')
    expect(before.note).toContain('Audio에 새 오디오 클립') // 가짜 Live가 그 파일로 클립을 만들었다고 답함
    expect(live.calls.some((c) => c[1] === 'create_audio_clip' && c[2] === before.path)).toBe(true) // Live에 넘어간 것도 그 파일
    // 2) 읽고 누름
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '우리 구조', exact: true }).click()
    await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '높이 정하는 자유 코드', exact: true }).click()
    await page.getByLabel('Inspector').getByTestId('js-box-approve').click()
    await expect(page.getByLabel('Inspector').getByTestId('js-box')).toHaveAttribute('data-js-approved', 'true')
    await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Ableton 실제 구조' }).click()
    // 3) 다시 저장한 파일은 약 400Hz(처음 두 바퀴 약 0.07초는 값이 아직 안 와 200Hz — 0.5초 뒤부터 잼)
    const after = await exportOnce('/live/t1/c1')
    console.log('REAL-WAV after', JSON.stringify({ ...after.wav, note: after.note }))
    expect(after.path).not.toBe(before.path) // 새 파일(앞 파일을 덮지 않음)
    expect(after.wav.all).toBeGreaterThan(398); expect(after.wav.all).toBeLessThan(402)
    for (const hz of after.wav.parts) { expect(hz).toBeGreaterThan(397); expect(hz).toBeLessThan(403) }
    expect(after.note).toContain('자유 코드 1개 들어감')
    expect(analyse(before.path).all).toBeLessThan(202) // 앞 파일은 그대로 200Hz
  } finally {
    for (const t of tasks) clearInterval(t)
    if (myHome === undefined) delete process.env.HOME; else process.env.HOME = myHome
    handlers.get('close')?.(undefined)
    for (const p of made) rmSync(p, { force: true }) // 이 시험이 만든 파일만 지움
  }
})
