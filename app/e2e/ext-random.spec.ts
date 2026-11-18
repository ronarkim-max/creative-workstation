/**
 * EXT-RANDOM-01(사용자 결정 2026-11-16 21:59 — 요청표 49): 시작 카드 '구조부터 랜덤 생성'·'추천 받기'가 MOCK 씨앗 대신
 * 받아 둔 외부 앱 실제 구조(가짜 TD·Blender 구조) + 앱 안 실제 계산 노드로 무작위 잇기 그물을 짓는다.
 * 외부 노드·연결이 생기고 → 받은 값이 법칙·맵퍼대로 우리 다리 자리로 보내지고 → 실행 취소 한 번이면 빈 작품.
 * 앱이 없으면 앱 안 실제 노드만(MOCK 0).
 * 등급: e2e-fake(진짜 프로그램 아님 — 가짜 데스크톱 다리).
 */
import { expect, test } from './fixtures.ts'
test.use({ outsideBlender: true }) // BLEND-ALL-01: 이 파일은 따로 설치한 Blender 다리 길을 본다(기본 꺼짐 — 사람이 켠 것과 같게)

const MOCK_LABELS = ['Sensor/Noise', 'Particle Motion', 'Audio FM', 'Mapper']

test('외부 앱 구조로 랜덤 생성: TD·Blender 실제 구조로 받기 → 법칙 → 우리 자리로 보내기 · 값이 흐름 · MOCK 없음 · 실행 취소 한 번', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const rec = (k: string) => (x: unknown) => { w.__calls.push([k, x]); return Promise.resolve({ status: 'sent' }) }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      tdWatch: (x: unknown) => { w.__calls.push(['tdwatch', x]); return Promise.resolve({ status: 'sent', count: 1 }) }, onTdValues: on('tv'), tdSet: rec('td'),
      blenderSet: rec('blender'),
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
    })
  })
  await page.goto('/?seed=1') // seed 1 + 이 구조 = 이어진 줄: Blender 값 받기 → 법칙 → 0..1을 TD 범위로 → TD /cw_probe/tree_ctrl(같은 구조 = ext-random.fixture)
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const c = (name: string, value: number, range?: [number, number]) => ({ name, label: name, value, mode: 'constant', ...(range ? { range } : {}) })
  const op = (path: string, family: string, pars: unknown[], chans?: string[]) => ({ path, name: path.split('/').pop(), type: family.toLowerCase(), family, x: 0, y: 0, inputs: [], refs: [], pars, ...(chans ? { chans } : {}) })
  await send('ts', { v: 1, root: '/', ops: [op('/project1/noise1', 'CHOP', [], ['chan1', 'chan2']), op('/cw_probe/tree_ctrl', 'CHOP', [c('const0value', 0.2), c('const1value', 0.7)]), op('/project1/sculpt', 'SOP', [c('radius', 3)])] })
  await send('bs', { v: 1, root: '/', ops: [op('/objects/Cube', 'OBJ', [c('location_z', 2), c('rotation_z', 1)]), op('/objects/CW_Tree', 'OBJ', [c('growth', 0.4, [0, 1]), c('spread', 3, [0, 10])])] })
  const card = page.getByRole('region', { name: '시작' })
  await card.getByRole('button', { name: '구조부터 랜덤 생성' }).click()
  await expect(card).toContainText('MOCK 노드 없음')
  await expect(card).toContainText(/Blender/)
  await expect(card).toContainText('취향으로 거르지 않아요')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, Record<string, unknown>][] }).__calls)
  // 받은 Blender 값이 법칙·맵퍼를 지나 TD 우리 자리로 — 사람 원본(sculpt·Cube)에는 쓰지 않음
  await expect.poll(async () => (await calls()).some(([k, x]) => k === 'td' && x.path === '/cw_probe/tree_ctrl'), { timeout: 10_000 }).toBe(true)
  const sent = (await calls()).filter(([k]) => k === 'td' || k === 'blender')
  expect(sent.every(([, x]) => String(x.path).startsWith('/cw_probe/') || String(x.path).includes('CW_'))).toBe(true)
  // 단위 맞춤: TD 자리 범위(0~1) 안의 값만 보냄
  expect(sent.filter(([k]) => k === 'td').every(([, x]) => typeof x.value === 'number' && x.value >= 0 && x.value <= 1)).toBe(true)
  await page.screenshot({ path: 'test-results/ext-random-apps.png' })
  await card.getByRole('button', { name: '이걸로 시작' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const outline = page.getByRole('complementary', { name: '작품 구성' })
  await expect(outline).toContainText('Blender에서 받기')
  await expect(outline).toContainText('TouchDesigner로 보내기: tree_ctrl')
  await expect(outline).toContainText('0..1 → TouchDesigner 범위')
  for (const m of MOCK_LABELS) await expect(outline).not.toContainText(m)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(outline).not.toContainText('Blender에서 받기')
  await expect(outline).not.toContainText('tree_ctrl')
  await expect(outline).toContainText('Result')
})

test('이어진 앱이 없으면: 앱 안 실제 계산 노드만으로 짓고 그렇다고 말함 · MOCK 없음 · 추천도 같은 생성기(실제 AI 아님)', async ({ page }) => {
  await page.goto('/?seed=9')
  const card = page.getByRole('region', { name: '시작' })
  await card.getByRole('button', { name: '구조부터 랜덤 생성' }).click()
  await expect(card).toContainText('이어진 외부 앱이 없어 앱 안 실제 계산만')
  await expect(page.getByTestId('clean-result-canvas')).not.toHaveAttribute('data-blank', 'true')
  await card.getByRole('button', { name: '추천 받기' }).click()
  await expect(card).toContainText('실제 AI 아님')
  await expect(card).toContainText('MOCK 노드 없음')
  await card.getByRole('button', { name: '이걸로 시작' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const outline = page.getByRole('complementary', { name: '작품 구성' })
  await expect(outline).toContainText('식 그림')
  for (const m of MOCK_LABELS) await expect(outline).not.toContainText(m)
  await expect(outline).not.toContainText('에서 받기')
})
