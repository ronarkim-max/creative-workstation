/**
 * Ableton Live · Max 9 연결(2026-11-07) 화면: 가짜 데스크톱(window.creativeConnections)이 Ableton·Max 구조와 실시간 값을 보내면
 * 구조 화면에 각 프로그램의 실제 구조 탭이 생기고, 값 한 칸을 바꾸면 그 프로그램에 "바꾸기 전 값을 기대"하며 보내고, 실행 취소로 되돌린다.
 * 등급: e2e-fake(진짜 프로그램 아님 — 진짜는 REAL_APP_CHECKLIST).
 */
import { expect, test } from './fixtures.ts'

test('Ableton·Max 실제 구조 탭: 트랙·장치·파라미터 / 패치 물체가 보이고 실시간 값이 흐르며, 값을 바꾸면 기대값과 함께 보내고 실행 취소는 반대로', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'),
      abletonSet: (x: unknown) => { w.__calls.push(['ableton', x]); return Promise.resolve({ status: 'applied' }) },
      abletonClip: (x: unknown) => { w.__calls.push(['clip', x]); return Promise.resolve({ status: 'applied' }) },
      abletonNote: (x: unknown) => { w.__calls.push(['note', x]); return Promise.resolve({ status: 'sent' }) },
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      maxSet: (x: unknown) => { w.__calls.push(['max', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=work1') // 첫 작품(실제 3D 표면이 있는 작품)
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, label: string, value: number | boolean) => ({ name, label, value, mode: 'constant' })
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [
    { path: '/live', name: 'Live Set', type: 'song', family: 'SONG', x: 0, y: 0, inputs: [], refs: [], pars: [par('tempo', 'Tempo (BPM)', 120), par('is_playing', '재생 중', false)] },
    { path: '/live/t0/d0', name: 'Operator', type: 'Operator', family: 'DEVICE', x: 200, y: 0, inputs: [], refs: [], pars: [par('p1', 'Filter Freq', 0.6)] },
    { path: '/live/t0', name: 'Bass', type: 'midi', family: 'TRACK', x: 400, y: 0, inputs: ['/live/t0/d0'], refs: [], pars: [par('volume', '볼륨', 0.85), par('mute', '뮤트', false)] },
    { path: '/live/master', name: 'Master', type: 'master', family: 'TRACK', x: 600, y: 0, inputs: ['/live/t0'], refs: [], pars: [par('volume', '볼륨', 0.85)] },
  ] })
  await send('av', [120, 8.5, 1, 0.6, 0.3])
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [
    { path: '/max/freq', name: 'flonum', type: 'flonum', family: 'BOX', x: 90, y: -1040, inputs: [], refs: [], pars: [par('value', '값', 220)] },
    { path: '/max/o5', name: 'cycle~', type: 'cycle', family: 'BOX', x: 90, y: -1200, inputs: ['/max/freq'], refs: [], pars: [] },
  ] })
  await send('mv', [0.25, 220])
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const tabs = page.getByRole('navigation', { name: '구조 고르기' })
  await tabs.getByRole('button', { name: 'Ableton 실제 구조' }).click()
  await expect(page.getByTestId('bridge-live-ableton')).toContainText('템포 120.0 · 곡 위치(박) 8.500 · 재생 중 1.000 · 마스터 세기 0.600')
  await expect(page.locator('.td-op', { hasText: 'Operator' })).toBeVisible()
  await page.locator('.react-flow__node', { hasText: 'Operator' }).click()
  const field = page.getByLabel('Filter Freq 값')
  await field.fill('0.9'); await field.press('Enter')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: unknown[] }).__calls)
  await expect.poll(calls).toContainEqual(['ableton', { path: '/live/t0/d0', par: 'p1', value: 0.9, confirm: true, expect: 0.6 }])
  await page.screenshot({ path: 'test-results/bridges-ableton.png' })
  const undo = page.getByRole('button', { name: '실행 취소' })
  await expect(undo).toHaveAttribute('title', /Ableton/)
  await undo.click()
  await expect.poll(calls).toContainEqual(['ableton', { path: '/live/t0/d0', par: 'p1', value: 0.6, confirm: true, expect: 0.9 }])
  // PD-08A A2: 지금 작품 4마디 → Live MIDI 트랙(Bass)의 빈 칸에 새 클립
  const clip = page.getByRole('region', { name: '작품 → Live 클립' })
  await expect(clip.getByLabel('클립 넣을 곳')).toHaveValue('/live/t0/c0')
  await clip.getByRole('button', { name: '지금 작품 4마디 → 새 MIDI 클립' }).click()
  await expect(clip.getByRole('status')).toContainText('Bass에 새 클립(4마디')
  const sent = (await calls()).find((c) => (c as [string])[0] === 'clip') as [string, { path: string; length: number; notes: { pitch: number; start: number }[] }]
  expect(sent[1].path).toBe('/live/t0/c0'); expect(sent[1].length).toBe(16); expect(sent[1].notes.length).toBeGreaterThan(3)
  await clip.getByRole('button', { name: '노트 하나 들어 보기' }).click()
  await expect.poll(calls).toContainEqual(['note', { pitch: 60, velocity: 100, duration: 300 }])
  // Max
  await tabs.getByRole('button', { name: 'Max 실제 구조' }).click()
  await expect(page.getByTestId('bridge-live-max')).toContainText('소리 세기 0.250')
  await page.locator('.react-flow__node', { hasText: 'flonum' }).click()
  const f = page.getByLabel('값 값'); await f.fill('330'); await f.press('Enter')
  await expect.poll(calls).toContainEqual(['max', { path: '/max/freq', par: 'value', value: 330, confirm: true, expect: 220 }])
  await page.screenshot({ path: 'test-results/bridges-max.png' })
  // EXT-TEAR-ANY(R3): Max 상자·Live 장치 단계도 라이브러리로 뜯어 보관한다(전에는 "뜯기는 아직 TD·Blender만") — 꽂기는 아직이라고 말함
  await page.getByRole('button', { name: '라이브러리로 뜯기' }).click()
  await expect(page.getByText(/뜯었어요 · .*flonum.* · 보관·비교만\(꽂기는 아직\)/)).toBeVisible()
  await tabs.getByRole('button', { name: 'Ableton 실제 구조' }).click()
  await page.locator('.react-flow__node', { hasText: 'Operator' }).click()
  await page.getByRole('button', { name: '라이브러리로 뜯기' }).click()
  await expect(page.getByText(/뜯었어요 · .*Operator.* · 보관·비교만/)).toBeVisible()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await expect(drawer.getByTestId('library-ext-keep')).toHaveCount(2)
  await expect(drawer.getByTestId('library-ext-keep').first()).toContainText('보관·비교만 — 꽂기는 아직')
  await expect(drawer.getByRole('button', { name: /에 꽂기$/ })).toHaveCount(0) // 꽂기 단추를 보였다가 거절하지 않는다
})

test('PD-08A S1 Live 클립 → 작품 리듬: 클립을 읽기만 해서 "Live 리듬" 노드 · 측정/해석/모름을 나눠 보여 주고 · 3D Push에 잇고 · 같은 리듬으로 새 Live 클립 · 실행 취소', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'),
      abletonSet: () => Promise.resolve({ status: 'applied' }),
      abletonReadClip: (x: unknown) => { w.__calls.push(['read', x]); return Promise.resolve({ status: 'applied', path: '/live/t0/c0', clip: { name: 'Hesitant', length: 4, tempo: 100, notes: [
        { pitch: 36, start: 0, duration: 0.25, velocity: 120, probability: 1, mute: false },
        { pitch: 38, start: 1.04, duration: 0.25, velocity: 100, probability: 1, mute: false },
        { pitch: 36, start: 1.5, duration: 0.25, velocity: 90, probability: 1, mute: false },
        { pitch: 38, start: 2.96, duration: 0.25, velocity: 110, probability: 1, mute: false },
      ] } }) },
      abletonClip: (x: unknown) => { w.__calls.push(['clip', x]); return Promise.resolve({ status: 'applied' }) },
      abletonNote: () => Promise.resolve({ status: 'sent' }),
    })
  })
  await page.goto('/?start=work1')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, label: string, value: number | boolean) => ({ name, label, value, mode: 'constant' })
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [
    { path: '/live', name: 'Live Set', type: 'song', family: 'SONG', x: 0, y: 0, inputs: [], refs: [], pars: [par('tempo', 'Tempo (BPM)', 100)] },
    { path: '/live/t0', name: 'Drums', type: 'midi', family: 'TRACK', x: 400, y: 0, inputs: [], refs: [], pars: [par('volume', '볼륨', 0.85)] },
    { path: '/live/t0/c0', name: 'Hesitant', type: 'clip', family: 'CLIP', x: 600, y: -60, inputs: [], refs: ['/live/t0'], pars: [par('length', '길이(박)', 4)] },
  ] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Ableton 실제 구조' }).click()
  const box = page.getByRole('region', { name: 'Live 클립 → 작품 리듬' })
  await box.getByRole('button', { name: '리듬 가져오기(읽기만)' }).click()
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: unknown[] }).__calls)
  await expect.poll(calls).toContainEqual(['read', { path: '/live/t0/c0' }])
  const status = box.getByRole('status')
  await expect(status).toContainText('측정(Live 원본): 타격 4번')
  await expect(status).toContainText('해석(박자 칸 박당 4')
  await expect(status).toContainText('가장 밀림 24.0ms')
  await expect(status).toContainText('모름:')
  await box.getByLabel('리듬에서 이을 성질').selectOption('push')
  await box.getByLabel('리듬을 이을 곳').selectOption({ label: '3D 형태 (실제 표면 계산) · Push' })
  await box.getByRole('button', { name: '잇기' }).click()
  await expect(status).toContainText('이었어요: 밀림·당김')
  await box.getByRole('button', { name: '이 리듬 그대로 → 새 Live 클립' }).click()
  await expect.poll(async () => ((await calls()) as [string, { path: string; length: number; notes: { start: number }[] }][]).find((c) => c[0] === 'clip')?.[1]?.notes.map((n) => n.start)).toEqual([0, 1.04, 1.5, 2.96])
  await expect(status).toContainText('원래 리듬(타격 4번) 그대로')
  await page.screenshot({ path: 'test-results/bridges-live-groove.png' })
  // 우리 구조 탭에 노드가 보이고, 실행 취소 두 번이면 잇기·노드 모두 빠진다
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '우리 구조' }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'Live 리듬: Hesitant' })).toBeVisible()
  const undo = page.getByRole('button', { name: '실행 취소' })
  await undo.click(); await undo.click()
  await expect(page.locator('.react-flow__node', { hasText: 'Live 리듬: Hesitant' })).toHaveCount(0)
})

test('PD-08A A3 Live 값 → 작품 입력: Live 노브를 작품 입력 노드로 · Live가 보내는 값이 화면에 흐르고 3D Push에 이어짐 · 다시 붙으면 목록을 다시 보냄 · 실행 취소', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'), onAbletonWatch: on('aw'),
      abletonSet: () => Promise.resolve({ status: 'applied' }),
      abletonWatch: (x: { targets: unknown[]; rev: number }) => { w.__calls.push(['watch', x]); return Promise.resolve({ status: 'applied', rev: x.rev, ranges: x.targets.map(() => ({ lo: 0, hi: 1, onOff: false })) }) },
    })
  })
  await page.goto('/?start=work1')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, label: string, value: number | boolean) => ({ name, label, value, mode: 'constant' })
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [
    { path: '/live', name: 'Live Set', type: 'song', family: 'SONG', x: 0, y: 0, inputs: [], refs: [], pars: [par('tempo', 'Tempo (BPM)', 120)] },
    { path: '/live/t0/d0', name: 'Operator', type: 'Operator', family: 'DEVICE', x: 200, y: 0, inputs: [], refs: [], pars: [par('p1', 'Filter Freq', 0.6)] },
    { path: '/live/t0', name: 'Bass', type: 'midi', family: 'TRACK', x: 400, y: 0, inputs: ['/live/t0/d0'], refs: [], pars: [par('volume', '볼륨', 0.85)] },
  ] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Ableton 실제 구조' }).click()
  const box = page.getByRole('region', { name: 'Live 값 → 작품 입력' })
  await box.getByLabel('작품 입력으로 쓸 Live 값').selectOption({ label: 'Operator · Filter Freq' })
  await box.getByRole('button', { name: '작품 입력으로' }).click()
  await expect(box.getByRole('status')).toContainText('작품 입력으로 넣었어요 — Live 범위 0~1')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { targets: { path: string; par: string }[]; rev: number }][] }).__calls)
  await expect.poll(async () => (await calls()).filter((c) => c[0] === 'watch').length).toBeGreaterThanOrEqual(2) // 넣을 때 + 목록 맞추기
  const rev = (await calls()).at(-1)![1].rev
  await send('aw', { rev, values: [0.75] })
  await expect(box.getByRole('list', { name: '받는 Live 값' })).toContainText('Live 값: Operator · Filter Freq: 0.75 → 0.750')
  await box.getByLabel('Live 값을 이을 곳').selectOption({ label: '3D 형태 (실제 표면 계산) · Push' })
  await box.getByRole('button', { name: '잇기' }).click()
  await expect(box.getByRole('status')).toContainText('이었어요')
  // PD-12: 받은 그대로 최근 10초 → 기록 노드(작품 재료)
  await page.waitForTimeout(150); await send('aw', { rev, values: [0.25] })
  await page.waitForTimeout(150); await send('aw', { rev, values: [0.5] })
  await box.getByRole('button', { name: '최근 10초 기록 잡기: Live 값: Operator · Filter Freq' }).click()
  await expect(box.getByRole('status')).toContainText('작품 재료로 남겼어요 — 기록(받은 그대로): 값 3개')
  await page.screenshot({ path: 'test-results/bridges-live-input.png' })
  // 다시 붙으면 같은 목록을 새 판으로 다시 보냄
  const before = (await calls()).length
  await send('ast', 'waiting'); await send('ast', 'connected')
  await expect.poll(async () => (await calls()).length).toBeGreaterThan(before)
  expect((await calls()).at(-1)![1].targets).toEqual([{ path: '/live/t0/d0', par: 'p1' }])
  const undo = page.getByRole('button', { name: '실행 취소' })
  await undo.click(); await undo.click(); await undo.click()
  await expect(box.getByRole('list', { name: '받는 Live 값' })).toHaveCount(0)
})

test('PD-08A A2 작품 소리 → Live 오디오 클립: 진짜 Web Audio(화면과 같은 소리 엔진)로 4마디 WAV를 그려 앱 폴더에 남기고 그 id로 오디오 트랙 빈 칸에', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'),
      abletonSet: () => Promise.resolve({ status: 'applied' }), abletonClip: () => Promise.resolve({ status: 'applied' }),
      saveRender: (x: { name: string; wav: Uint8Array }) => {
        const b = x.wav, d = new DataView(b.buffer, b.byteOffset, b.byteLength); let sum = 0; const n = (b.byteLength - 44) / 2
        for (let i = 0; i < n; i++) { const v = d.getInt16(44 + i * 2, true) / 32767; sum += v * v }
        w.__calls.push(['save', { bytes: b.byteLength, head: String.fromCharCode(...b.slice(0, 4)), rate: d.getUint32(24, true), rms: Math.sqrt(sum / n) }])
        return Promise.resolve({ status: 'saved', id: '20261107-230000-CW-abcd.wav', path: 'C:\\Users\\User\\Documents\\Creative-Workstation\\renders\\20261107-230000-CW-abcd.wav', bytes: b.byteLength })
      },
      abletonAudioClip: (x: unknown) => { w.__calls.push(['audio', x]); return Promise.resolve({ status: 'applied' }) },
    })
  })
  await page.goto('/?start=work1')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, label: string, value: number | boolean) => ({ name, label, value, mode: 'constant' })
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [
    { path: '/live', name: 'Live Set', type: 'song', family: 'SONG', x: 0, y: 0, inputs: [], refs: [], pars: [par('tempo', 'Tempo (BPM)', 120)] },
    { path: '/live/t0', name: 'Bass', type: 'midi', family: 'TRACK', x: 400, y: 0, inputs: [], refs: [], pars: [] },
    { path: '/live/t1', name: 'Audio', type: 'audio', family: 'TRACK', x: 400, y: -140, inputs: [], refs: [], pars: [] },
  ] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Ableton 실제 구조' }).click()
  const box = page.getByRole('region', { name: '작품 → Live 클립' })
  await expect(box.getByLabel('소리 파일(오디오) 넣을 곳')).toHaveValue('/live/t1/c0')
  await box.getByRole('button', { name: '지금 작품 소리 4마디 → 새 오디오 클립' }).click()
  await expect(box.getByRole('status')).toContainText('Audio에 새 오디오 클립(4마디 · 8.00초', { timeout: 30000 })
  const calls = await page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  const save = calls.find((c) => c[0] === 'save')![1]
  expect(save.head).toBe('RIFF'); expect(save.rate).toBe(48000); expect(save.bytes).toBe(44 + 8 * 48000 * 2)
  expect(save.rms as number).toBeGreaterThan(0.001) // 진짜 소리(무음 아님)
  expect(calls.find((c) => c[0] === 'audio')![1]).toEqual({ path: '/live/t1/c0', render: '20261107-230000-CW-abcd.wav', name: 'CW · 작품 소리' })
})

test('PD-08A A2 Arrangement: 작품 4마디를 Live 곡 줄의 고른 마디부터 새 MIDI 클립으로(빈 자리만 — Live가 거절하면 이유를 보임)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    let n = 0
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'),
      abletonSet: () => Promise.resolve({ status: 'applied' }), abletonClip: () => Promise.resolve({ status: 'applied' }),
      abletonArrangementClip: (x: unknown) => { w.__calls.push(['arr', x]); return Promise.resolve(n++ === 0 ? { status: 'rejected', detail: 'overlaps the arrangement clip "Intro" at 0..16; not overwritten' } : { status: 'applied' }) },
    })
  })
  await page.goto('/?start=work1')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [
    { path: '/live', name: 'Live Set', type: 'song', family: 'SONG', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'tempo', label: 'Tempo', value: 120, mode: 'constant' }] },
    { path: '/live/t0', name: 'Bass', type: 'midi', family: 'TRACK', x: 400, y: 0, inputs: [], refs: [], pars: [] },
  ] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Ableton 실제 구조' }).click()
  const box = page.getByRole('region', { name: '작품 → Live 클립' })
  await box.getByRole('button', { name: '4마디 → Arrangement(빈 자리만)' }).click()
  await expect(box.getByRole('status')).toContainText('못 만들었어요: overlaps the arrangement clip "Intro"')
  await box.getByLabel('Arrangement 시작 마디').fill('5')
  await box.getByRole('button', { name: '4마디 → Arrangement(빈 자리만)' }).click()
  await expect(box.getByRole('status')).toContainText('Bass Arrangement 5마디부터 새 클립')
  const calls = await page.evaluate(() => (globalThis as unknown as { __calls: [string, { track: string; start: number; length: number }][] }).__calls)
  expect(calls.map((c) => [c[1].track, c[1].start, c[1].length])).toEqual([['/live/t0', 0, 16], ['/live/t0', 16, 16]])
})

test('PD-08A A6 Max 계산 → 우리 식: 패치의 실제 상자 사슬(숫자 → * 0.5 → mtof)을 우리 식 노드로 · 모르는 상자(cycle~)는 이유와 함께 거절 · 실행 취소', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; creativeConnections: unknown }
    w.__cb = {}
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'), maxSet: () => Promise.resolve({ status: 'applied' }),
      maxNewPatch: (x: unknown) => { (w as unknown as { __np: unknown[] }).__np = [...((w as unknown as { __np?: unknown[] }).__np ?? []), x]; return Promise.resolve({ status: 'opened', path: 'C:/Users/u/Documents/Creative-Workstation/max-rules/x.maxpat' }) } })
  })
  await page.goto('/?start=work1')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const b = (path: string, name: string, type: string, inputs: string[]) => ({ path, name, type, family: 'BOX', x: 0, y: 0, inputs, refs: [], pars: [] })
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [b('/max/n', 'flonum', 'flonum', []), b('/max/h', '* 0.5', 'box', ['/max/n']), b('/max/f', 'mtof', 'mtof', ['/max/h']), b('/max/o', 'cycle~', 'cycle', ['/max/f'])] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Max 실제 구조' }).click()
  const box = page.getByRole('region', { name: 'Max 계산 → 우리 식' })
  await box.getByLabel('옮길 Max 상자').selectOption({ label: 'cycle~' })
  await box.getByRole('button', { name: '그 계산을 우리 식 노드로' }).click()
  await expect(box.getByRole('status')).toContainText('못 옮겨요: cycle~: 이 상자는 옮길 줄 몰라요')
  await box.getByLabel('옮길 Max 상자').selectOption({ label: 'mtof' })
  await box.getByRole('button', { name: '그 계산을 우리 식 노드로' }).click()
  await expect(box.getByRole('status')).toContainText('우리 식으로 옮겼어요(Max 원본은 그대로): (440 * pow(2, ((x * 0.5) - 69) / 12)) · 입력 x = flonum')
  // 반대로: 그 식을 새 Max 패치 창으로(사용자 패치는 그대로)
  await box.getByLabel('Max로 보낼 우리 식').selectOption({ label: 'Max 계산: * 0.5 → mtof' })
  await box.getByRole('button', { name: '그 식을 새 Max 패치로' }).click()
  await expect(box.getByRole('status')).toContainText('새 Max 패치 파일을 만들고 Max로 열었어요(원래 패치는 그대로): [expr (440. * pow(2., ((($f1 * 0.5) - 69.) / 12.)))] — C:/Users/u/Documents/Creative-Workstation/max-rules/x.maxpat')
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '우리 구조' }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'Max 계산: * 0.5 → mtof' })).toBeVisible()
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: 'Max 계산: * 0.5 → mtof' })).toHaveCount(0)
})

test('PD-08A A5 첫 조각: "결과 시계를 Live 재생 위치에 맞추기"를 켜고 Live가 재생 중이면 결과 시계가 곡 위치로 뛰어 맞춤(Link 아님)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; creativeConnections: unknown }
    w.__cb = {}
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({ askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'), abletonSet: () => Promise.resolve({ status: 'applied' }) })
  })
  await page.goto('/?start=work1')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [{ path: '/live', name: 'Live Set', type: 'song', family: 'SONG', x: 0, y: 0, inputs: [], refs: [], pars: [] }] })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: 'Ableton 실제 구조' }).click()
  await page.getByRole('checkbox', { name: '결과 시계를 Live 재생 위치에 맞추기' }).check()
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  const canvas = page.getByTestId('clean-result-canvas')
  await expect(canvas).not.toHaveAttribute('data-clock-jumps', /\d/)
  await send('av', [120, 64, 1, 0.5]) // 64박 · 120 BPM = 32초
  await expect(canvas).toHaveAttribute('data-clock-jumps', /^[1-9]/)
})
