/**
 * REF-ATTACH-01(#111) 갈래 C — 수용 조건 2·4를 **진짜 파일 · 진짜 분석기**로: 같은 프롬프트 · 같은 파일 이름(e2e/assets/ref/{a,b}/), 내용만 다름 →
 * 진짜 Chromium 해독(사진 픽셀 · 영상 프레임·소리 · Max 선) → 근거 → 계획(앱이 근거 값·식을 넣음) → 관련 노드 값·식이 달라짐 · 관계없는 구조는 같음 ·
 * 채택 → 사람이 직접 고침 → Undo → 저장·다시 열기(출처 꼬리표 남음). AI 자리는 **가짜**(근거 id만 고름 — 실제 AI 아님; 실제 모델 종단은 tools/ref-real-run.ts). 등급: e2e-real-decode + fake-planner.
 */
import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
async function bundle() {
  const b = await rolldown({ input: here('../src/app/ref-plan-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}
const file = (tag: string, name: string, kind: string, mime: string, format?: string) => ({ b64: readFileSync(here(`./assets/ref/${tag}/${name}`)).toString('base64'), name, kind, mime, ...(format ? { format } : {}) })
const set = (tag: string) => [file(tag, 'photo.png', 'image', 'image/png'), file(tag, 'clip.webm', 'video', 'video/webm'), file(tag, 'patch.maxpat', 'project', 'application/json', 'max')]
type Node = { id: string; label: string; params: Record<string, number>; code: string | null; tags: string[] }
type Draft = { ok: true; applied: string; lines: string[]; uses: { evidence: string; node: string }[]; nodes: Node[]; edges: string[]; edit: { before: number; edited: number; undone: number; reopenedHue: number | null; reopenedTags: string[] }; refs: { id: string; state: string }[]; analyzed: unknown[] } | { ok: false; problems: string[] }

test('#111 C: 같은 프롬프트 · 같은 이름 — 사진·영상 구간·Max 연결만 바꾸면 초안의 관련 노드 값·식이 달라짐(진짜 해독) · 채택 → 고침 → Undo → 저장·다시 열기', async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript({ content: await bundle() })
  await page.goto('/')
  const draft = (tag: string) => page.evaluate((files) => (globalThis as unknown as { __refPlan: { draft: (f: unknown) => Promise<unknown> } }).__refPlan.draft(files), set(tag)) as Promise<Draft>
  const A = await draft('a'), B = await draft('b')
  expect(A.ok, A.ok ? '' : A.problems.join(' · ')).toBe(true); expect(B.ok, B.ok ? '' : B.problems.join(' · ')).toBe(true)
  if (!A.ok || !B.ok) return
  // 진짜 분석기가 읽은 근거 두 벌을 PC 실제 모델 종단(tools/ref-real-run.ts)의 입력으로 남김 — CW_REF_DUMP=<폴더>일 때만(평소 시험은 아무것도 쓰지 않음)
  const dump = process.env.CW_REF_DUMP
  if (dump) { mkdirSync(dump, { recursive: true }); for (const [tag, d] of [['a', A], ['b', B]] as const) writeFileSync(`${dump}/refs-${tag}.json`, JSON.stringify({ about: `#111 e2e/assets/ref/${tag}/ — 진짜 Chromium 해독 · 진짜 분석기(ref-analyze) 출력`, prompt: '사진의 색감은 입자에, 영상 4~10초의 떨림은 리듬에, Max 패치의 변조 구조는 소리에 써줘', refs: d.analyzed }, null, 2) + '\n') }
  expect(A.refs.map((r) => r.state)).toEqual(['ok', 'ok', 'partial']) // Max는 의존·모르는 것 notRead → partial(그래도 근거 씀)
  // 근거 id: 영상은 사람이 적은 구간(4~10초)의 근거 · 세 지시 모두 씀
  expect(A.uses.map((u) => u.evidence)).toEqual(['image-1:palette', 'video-1:period:ask4-10', 'project-1:modulation'])
  expect(B.uses.map((u) => u.evidence)).toEqual(A.uses.map((u) => u.evidence)) // 같은 프롬프트 = 같은 근거 자리 — 다른 것은 내용(숫자)뿐
  const node = (d: Extract<Draft, { ok: true }>, label: string) => d.nodes.find((x) => x.label === label)!
  // 사진 색감 → 입자: 따뜻한(a) vs 차가운(b)
  const hueA = node(A, '참고 색 입자').params.hue!, hueB = node(B, '참고 색 입자').params.hue!
  expect(hueA < 60 || hueA > 300).toBe(true); expect(hueB).toBeGreaterThan(160); expect(hueB).toBeLessThan(260)
  // 영상 4~10초 떨림 → 리듬: 주기 0.5초(2Hz) vs 1.0초(1Hz)
  const cA = node(A, '떨림 박').params.center!, cB = node(B, '떨림 박').params.center!
  expect(cA).toBeGreaterThan(1.6); expect(cA).toBeLessThan(2.5); expect(cB).toBeGreaterThan(0.85); expect(cB).toBeLessThan(1.2)
  // Max 변조 구조 → 소리: 세기(링) 변조(곱) vs 주파수 변조(위상 안에 발진기)
  const vA = node(A, '변조 소리').code!, vB = node(B, '변조 소리').code!
  expect(vA).toMatch(/^sin\(2 \* pi \* 220 \* t\) \* sin\(2 \* pi \* 2 \* t\)$/)
  expect(vB).toMatch(/^sin\(2 \* pi \* 440 \* t \+ [\d.]+ \* sin\(2 \* pi \* 3 \* t\)\)$/)
  // 관계없는 구조(노드 종류·연결 모양)는 같음 — 다른 것은 근거가 닿은 곳
  const shape = (d: Extract<Draft, { ok: true }>) => d.edges.map((e) => e.replace(/id\d+/g, 'N'))
  expect(shape(A)).toEqual(shape(B))
  // 미리보기 '무엇이 어디에'
  expect(A.lines[0]).toMatch(/^사진 1 · 주된 색 hsl\(.+\) → 입자 색 → 참고 색 입자\.hue \(실제로 잼\)$/)
  expect(A.lines.some((l) => /^영상 1 0:04–0:10 · 주기 0\.\d+초 → 박 [\d.]+Hz → 떨림 박\.center \(실제로 잼\)$/.test(l))).toBe(true)
  expect(A.lines.some((l) => /^프로젝트 1 · 변조 사슬 2겹 → 식 소리 .+ → 변조 소리\.code \(원본 구조\)$/.test(l))).toBe(true)
  expect(A.lines.some((l) => /^일부만 · 프로젝트 1\(patch\.maxpat\)/.test(l))).toBe(true)
  // 수용 조건 4: 채택 → 사람이 고침 → Undo → 저장·다시 열기(출처 꼬리표 · 원본 이름 없음)
  expect(A.applied).toBe('applied')
  expect(A.edit.edited).toBe(123); expect(A.edit.undone).toBeCloseTo(A.edit.before, 6); expect(A.edit.reopenedHue).toBeCloseTo(A.edit.before, 6)
  expect(A.edit.reopenedTags.find((t) => t.startsWith('참고:image-1:palette'))).toBeTruthy()
  expect(A.edit.reopenedTags.join(' ')).not.toMatch(/photo\.png|\/|\\/)
})
