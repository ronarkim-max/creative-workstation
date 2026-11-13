/**
 * JS-BOX-01 (ADR-02 ③ 자유 JS 상자). 등급: e2e(진짜 Chromium · 진짜 Worker 안의 QuickJS · 배포본과 같은 CSP 머리글 · 장치 없음 · 사용자 PC 아님).
 * 받은 작품 파일에 들어 있던 자유 코드는 **검증 전**: 상자 안에서는 돌아 값이 보이지만 작품으로는 0만 나간다 → 사람이 읽고 누르면 그 값이 아래 노드로 흐른다 →
 * 사람이 직접 고쳐 적용한 글은 바로 쓰임(실행 취소 한 칸) → 끝없는 반복은 세우고 앱은 계속 움직인다.
 */
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const JS = 'node-js-e2e', PROBE = 'node-probe-e2e'
function fixture(): Buffer {
  const p = JSON.parse(readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url), 'utf8'))
  const ports = [{ id: 'in', label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Value', direction: 'out', domain: 'control' }]
  p.composition.nodes[JS] = { id: JS, kind: 'mapper', label: '받은 자유 코드', mock: false, effects: ['stateful', 'reads-time', 'random'], js: { source: 'function step(x, t, dt) { return 0.25 }' }, tags: ['js-box'], ports, params: [], feedthrough: [] }
  p.composition.nodes[PROBE] = { id: PROBE, kind: 'mapper', label: '값 보기(상태 식)', mock: false, effects: ['stateful'], code: { lang: 'expr', source: 'p = x; p' }, ports, params: [], feedthrough: [['in', 'out']] }
  p.composition.nodeOrder.push(JS, PROBE)
  p.composition.edges['edge-js-probe'] = { id: 'edge-js-probe', source: { nodeId: JS, portId: 'out' }, target: { nodeId: PROBE, portId: 'in' } }
  p.composition.edgeOrder.push('edge-js-probe')
  p.layout.nodes[JS] = { x: 0, y: 640 }; p.layout.nodes[PROBE] = { x: 260, y: 640 }
  return Buffer.from(JSON.stringify(p))
}

test('JS-BOX-01: 받은 파일의 자유 코드는 검증 전(작품에는 0) → 읽고 누르면 값이 흐름 → 직접 고친 글은 바로 쓰임·실행 취소 → 끝없는 반복은 세우고 앱은 산다 @core', async ({ page }) => {
  test.setTimeout(90_000)
  const csp: string[] = []; page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()) })
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'js-box.v3.json', mimeType: 'application/json', buffer: fixture() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '받은 자유 코드', exact: true }).click()
  const box = page.getByLabel('Inspector').getByTestId('js-box'), status = box.getByTestId('js-box-status'), canvas = page.getByTestId('clean-result-canvas')
  const probe = (v: string) => expect(canvas).toHaveAttribute('data-state-expr', new RegExp(`${PROBE}:${v.replace('.', '\\.')}`), { timeout: 15_000 })
  // 1) 검증 전: 상자 안에서는 0.25가 나오지만(raw) 작품으로 나가는 값은 0
  await expect(box).toHaveAttribute('data-js-approved', 'false')
  await expect(box).toHaveAttribute('data-js-raw', '0.25', { timeout: 20_000 })
  await expect(box).toHaveAttribute('data-js-value', '0'); await expect(status).toContainText('검증 전'); await probe('0.000')
  // 2) 사람이 읽고 누름 → 값이 아래 노드로
  await box.getByTestId('js-box-approve').click()
  await expect(box).toHaveAttribute('data-js-approved', 'true'); await expect(box).toHaveAttribute('data-js-value', '0.25'); await probe('0.250'); await expect(status).toContainText('쓰는 중')
  // 3) 직접 고쳐 적용(실행 취소 한 칸) → 바로 쓰임 · 실행 취소로 돌아옴
  await box.getByLabel('자유 코드', { exact: true }).fill('let n = 0\nconst step = (x, t, dt) => 0.5')
  await box.getByRole('button', { name: '코드 적용' }).click()
  await expect(page.getByLabel('Inspector').getByTestId('js-box')).toHaveAttribute('data-js-value', '0.5', { timeout: 15_000 }); await probe('0.500')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.getByLabel('Inspector').getByLabel('자유 코드', { exact: true })).toHaveValue('function step(x, t, dt) { return 0.25 }'); await probe('0.250')
  // 4) 끝없는 반복: 세우고(값 0) 앱은 계속 움직인다
  const again = page.getByLabel('Inspector').getByTestId('js-box')
  await again.getByLabel('자유 코드', { exact: true }).fill('function step() { for (;;) {} }')
  await again.getByRole('button', { name: '코드 적용' }).click()
  await expect(page.getByLabel('Inspector').getByTestId('js-box')).toHaveAttribute('data-js-status', 'halted', { timeout: 20_000 })
  await expect(page.getByLabel('Inspector').getByTestId('js-box-status')).toContainText('너무 오래 걸려서 세웠어요'); await probe('0.000')
  const before = await recordedNow(page); await expect.poll(() => recordedNow(page), { timeout: 10_000 }).toBeGreaterThan(before + 0.5) // 결과 시계가 계속 감
  await page.getByRole('button', { name: '실행 취소', exact: true }).click(); await probe('0.250')
  expect(csp).toEqual([]) // 상자 스레드·QuickJS가 배포본 CSP 안에서 뜸(막힌 것 없음)
})
const recordedNow = async (page: import('@playwright/test').Page) => Number(await page.getByTestId('clean-result-canvas').getAttribute('data-recorded') ?? 0)
