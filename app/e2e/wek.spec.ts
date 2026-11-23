/**
 * WEK-01 배운 대응(Wekinator식). 등급: e2e(진짜 Chromium · 진짜 결과 바퀴 · 마우스 = 시연 패드 · 장치 없음 · 사용자 PC 아님).
 * 패드를 입력으로 잇기 → 마우스 자리 예 3개 기록(자리 → 출력 목표) → 학습 → 마우스를 움직이면 결과 계산이 배운 값을 냄(값 보기 노드)
 * → 예 하나 지우고 다시 학습하면 대응이 바뀜 → 실행 취소 두 번으로 지운 예와 그 대응이 돌아옴.
 */
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const WEK = 'node-wek-e2e', PROBE = 'node-probe-e2e'
function fixture(): Buffer {
  const p = JSON.parse(readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url), 'utf8'))
  const cin = (id: string, label: string) => ({ id, label, direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' })
  p.composition.nodes[WEK] = { id: WEK, kind: 'mapper', label: '배운 대응', mock: false, effects: ['pure'], tags: ['wek'], wek: { algo: 'knn', inputs: 2, examples: [], k: 2, hidden: 6, seed: 1 },
    ports: [cin('x', '입력 1'), cin('y', '입력 2'), { id: 'out', label: '배운 값', direction: 'out', domain: 'control' }], params: [], feedthrough: [['x', 'out'], ['y', 'out']] }
  p.composition.nodes[PROBE] = { id: PROBE, kind: 'mapper', label: '값 보기(상태 식)', mock: false, effects: ['stateful'], code: { lang: 'expr', source: 'p = x; p' }, ports: [cin('in', 'x'), { id: 'out', label: 'Value', direction: 'out', domain: 'control' }], params: [], feedthrough: [['in', 'out']] }
  p.composition.nodeOrder.push(WEK, PROBE)
  p.composition.edges['edge-wek-probe'] = { id: 'edge-wek-probe', source: { nodeId: WEK, portId: 'out' }, target: { nodeId: PROBE, portId: 'in' } }
  p.composition.edgeOrder.push('edge-wek-probe')
  p.layout.nodes[WEK] = { x: 300, y: 640 }; p.layout.nodes[PROBE] = { x: 560, y: 640 }
  return Buffer.from(JSON.stringify(p))
}

test('WEK-01: 마우스 자리 예 3개 → 학습 → 움직이면 배운 값 → 예 지우고 다시 학습 → 실행 취소 @core', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'wek.v3.json', mimeType: 'application/json', buffer: fixture() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '배운 대응', exact: true }).click()
  const insp = page.getByLabel('Inspector'), wek = () => insp.getByTestId('wek'), pad = () => insp.getByTestId('wek-pad')
  const canvas = page.getByTestId('clean-result-canvas')
  const probe = (v: string) => expect(canvas).toHaveAttribute('data-state-expr', new RegExp(`${PROBE}:${v.replace('.', '\\.')}`), { timeout: 15_000 })
  // 1) 패드를 입력으로(한 번의 실행 취소 칸)
  await expect(wek()).toHaveAttribute('data-wek-pad', 'false')
  await insp.getByRole('button', { name: '시연 패드를 입력으로 잇기' }).click()
  await expect(wek()).toHaveAttribute('data-wek-pad', 'true')
  // 2) 예 3개: 마우스 자리 → 출력 목표
  const spots: [number, number, string][] = [[20, 12, '0.2'], [180, 12, '0.8'], [50, 108, '0.5']]
  for (const [x, y, v] of spots) {
    await pad().hover({ position: { x, y } })
    await insp.getByLabel('출력 목표').fill(v)
    await pad().hover({ position: { x, y } }) // 칸을 누르느라 움직였으니 다시 그 자리(패드 밖이면 마지막 자리를 씀 — 같은 자리)
    await insp.getByRole('button', { name: '예 기록', exact: true }).click()
  }
  await expect(wek()).toHaveAttribute('data-wek-n', '3')
  await expect(wek()).toHaveAttribute('data-wek-trained', 'false')
  await probe('0.000') // 학습 전에는 0(지어내지 않음)
  // 3) 학습 → 마우스 자리마다 배운 값이 결과 계산으로
  await insp.getByRole('button', { name: '학습', exact: true }).click()
  await expect(wek()).toHaveAttribute('data-wek-trained', 'true')
  await pad().hover({ position: { x: 180, y: 12 } }); await probe('0.800')
  await pad().hover({ position: { x: 20, y: 12 } }); await probe('0.200')
  await pad().hover({ position: { x: 50, y: 108 } }); await probe('0.500')
  // 4) 예 3을 지우면 학습 결과가 빠짐(0) → 다시 학습하면 그 자리는 남은 예로 대응(0.5가 아님)
  await insp.getByRole('button', { name: '예 3 지우기' }).click()
  await expect(wek()).toHaveAttribute('data-wek-trained', 'false'); await probe('0.000')
  await insp.getByRole('button', { name: '학습', exact: true }).click()
  await pad().hover({ position: { x: 50, y: 108 } })
  await expect(wek()).toHaveAttribute('data-wek-trained', 'true')
  await expect(canvas).toHaveAttribute('data-state-expr', /node-probe-e2e:0\.(?!500)\d{3}/, { timeout: 15_000 })
  // 5) 실행 취소 두 번: 다시 학습 → 예 지우기가 되돌아감 → 예 3과 그 대응(0.5)이 돌아옴
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(wek()).toHaveAttribute('data-wek-trained', 'false')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(wek()).toHaveAttribute('data-wek-n', '3'); await expect(wek()).toHaveAttribute('data-wek-trained', 'true')
  await pad().hover({ position: { x: 50, y: 108 } }); await probe('0.500')
  // 6) 키보드 대안(CW-906): 패드에 초점 → 화살표로 자리를 옮기면 같은 입력
  const before = await insp.getByTestId('wek-now').textContent()
  await pad().focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
  await expect(insp.getByTestId('wek-now')).not.toHaveText(before ?? '')
})
