/**
 * PK-14 기여·인과 검증 — **진짜 브라우저 결과 바퀴가 기록한** 궤적에 개입 실험(E2 + 시험 쪽 계산).
 * 브라우저: 작품 1을 띄워 결과 화면이 실제로 돈 바퀴(간격까지)를 PK-09 기록기가 적음 → 결과에서 3D 표면을 골라 뜯음 →
 * 라이브러리(IndexedDB)에 담긴 조각·궤적을 그대로 꺼냄. 시험 쪽(Node): 그 궤적으로 causalExperiment(빼 보기·기억 지우기·쌍) —
 * 같은 엔진 코드(src/loop)라 계산은 같고, 기록만 진짜 브라우저 것. 화면 단추로 부르는 길은 아직 없음(requests/PK-14-causal.md §3 — 총괄 소유 화면).
 * 확인: 브라우저가 기록한 그대로 다시 돌린 기준이 원래와 같음(EXACT) → 개입 결과로만 EXPERIMENT_SUPPORTED · 되먹임 고리 표시 · 몫 없음 · 궤적 불변.
 */
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { causalExperiment, causalReply } from '../src/loop/causal-intervention.ts'
import { replyProblems } from '../src/loop/selection-contract.ts'
import { hashOf, type FragmentTrajectory } from '../src/loop/trajectory.ts'
import type { Closure } from '../src/loop/closure.ts'

interface Part { ruleJson: string; closure: Closure; trajectory?: FragmentTrajectory }

test('브라우저가 기록한 3D 표면 궤적으로 "누가 출렁이게 했나"를 빼 보기 실험으로 잼(기준 EXACT → 실험 근거)', async ({ page }) => {
  // FX-15(SURVEY_B_G D2): 기본 30초 한도는 시험 몸이 실제로 하는 일(작품 1을 띄워 결과 바퀴를 앱 시간 3초 = 약 190바퀴 돌림 → 뜯기 → 저장 → Node에서 개입 실험)보다 짧았음.
  // 부하 12~14에서 3/3 시간 초과(바퀴 돌리기까지 37 s · 끝까지 47 s — 혼자 잰 단계별 시간). 판정은 그대로, 시간 한도만 일의 크기에 맞게 명시.
  test.setTimeout(150_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 3)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  // 라이브러리 저장소(IndexedDB cw-library/kv/library.v1)에서 방금 담긴 조각을 그대로 꺼냄(저장이 비동기라 생길 때까지)
  // e2e는 DOM 형식이 없어 브라우저 IndexedDB를 쓰는 만큼만 모양을 적음
  type Req<T> = { result: T; onsuccess: (() => void) | null; onerror: (() => void) | null }
  type Db = { close(): void; transaction(s: string, m: string): { objectStore(s: string): { get(k: string): Req<unknown> } } }
  const read = () => page.evaluate(() => new Promise<string | null>((resolve) => {
    const r = (globalThis as unknown as { indexedDB: { open(n: string, v: number): Req<Db> } }).indexedDB.open('cw-library', 1)
    r.onerror = () => resolve(null)
    r.onsuccess = () => { try { const q = r.result.transaction('kv', 'readonly').objectStore('kv').get('library.v1'); q.onsuccess = () => { r.result.close(); resolve(q.result === undefined ? null : typeof q.result === 'string' ? q.result : JSON.stringify(q.result)) }; q.onerror = () => resolve(null) } catch { resolve(null) } }
  }))
  let part: Part | undefined
  await expect.poll(async () => { const s = await read(); if (!s) return false; const lib = JSON.parse(s) as { items: { object?: Part }[] }; part = lib.items.map((i) => i.object).find((o) => o?.trajectory); return !!part }, { timeout: 15_000 }).toBe(true)
  const traj = part!.trajectory!, before = hashOf(traj)
  expect(traj.ticks.t.length).toBeGreaterThan(60)
  expect(traj.outputs.some((o) => o.key === 'node-form3d')).toBe(true)

  const t = traj.ticks.t, w: [number, number] = [t[Math.max(0, t.length - 60)]!, t[t.length - 1]!]
  const r = causalExperiment({ traj, ruleJson: part!.ruleJson, closure: part!.closure, target: { kind: 'output', key: 'node-form3d' } }, { window: w, params: 'none' })
  expect(r.baseline.reproduced, r.baseline.why.join(' / ')).toBe(true)
  expect(r.baseline.deterministic).toBe(true)
  const byNode = (id: string) => r.candidates.find((x) => x.id === `node:${id}`)
  for (const id of ['node-mapper', 'node-particles-sim', 'node-osc-beat']) {
    expect(byNode(id)?.verdict, id).toBe('contributes')
    expect(byNode(id)?.evidence, id).toBe('EXPERIMENT_SUPPORTED')
  }
  expect(byNode('node-osc-beat')?.inLoop).toBe(true)
  expect(r.shares).toBeNull() // 비선형 표면 — 하나로·몫으로 정하지 않음
  const reply = causalReply(r, { kind: 'object', owner: { engineId: 'app-gpu', objectPath: 'node-form3d', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true } })
  expect(replyProblems(reply)).toEqual([])
  expect(reply.ambiguous).toBeTruthy()
  expect(hashOf(traj)).toBe(before) // 실험은 사본에서 — 브라우저가 담은 궤적 그대로
})
