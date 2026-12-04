// D1-T08 · 2차 검토 N2: 예제 작품 Pd 트랙 전부(평평한 글) — 지금 wasm이 1차 wasm(기준 fixture)과 같은 구조·오류·소리.
// 등급: 진짜 wasm(앱 처리기와 같은 커널) · 기준 = 1차 wasm 출력을 적은 fixture(tools/pd-d1-examples.ts로 만듦).
// N2 회귀: 평평한 글의 쉼표를 메시지 나눔으로 읽던 판(d4848fe3)은 demo-02 [expr min(1, max(0, …))]가 깨졌다 — 그 판을 주면(D1_BAD_WASM) 이 시험이 잡는지도 봄.
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdEngine } from '../src/worklets/pd-kernel.ts'
import { FIXTURE, examplePdTracks, snapshot } from './pd-d1-examples.ts'

const WASM = readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))
const ref = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, ReturnType<typeof snapshot>>

describe('D1-T08 예제 작품 Pd 트랙이 1차 wasm과 같음', () => {
  const tracks = examplePdTracks()
  it('예제마다 기준이 있음(새 예제가 생기면 기준도)', () => {
    expect(tracks.length).toBeGreaterThanOrEqual(5)
    expect(tracks.map((t) => `${t.art}#${t.track}`).sort()).toEqual(Object.keys(ref).sort())
  })
  it('기준 지문이 무음이 아님(3차 검토 P3 — 그 트랙이 듣는 [r]에 값을 넣어 소리를 냄)', () => { for (const [k, v] of Object.entries(ref)) expect(v.peak, k).toBeGreaterThan(0.01) })
  for (const t of tracks) it(`${t.art} ${t.track}`, () => { expect(snapshot(WASM, t.patch)).toEqual(ref[`${t.art}#${t.track}`]) })
  // 12-04: demo-02가 [expr]를 바닐라 상자로 바꿈(사용자 승인 데모 갱신) → 이 회귀 시험은 그 전 demo-02 Pd 글(adfcc255)을 고정 입력으로 씀(시험 뜻 그대로)
  const COMMA = readFileSync(resolve(import.meta.dirname, 'fixtures/d1-comma-expr.pd.txt'), 'utf8')
  it('옛 demo-02 글의 [expr min(1, max(0, …))]가 만들어짐(쉼표 = 상자 안 원자)', () => {
    const s = snapshot(WASM, COMMA)
    expect(s.objects.find(([x]) => x.startsWith('expr min('))).toEqual(['expr min(1 \\, max(0 \\, (\\$f1 - 60) / 37))', 1])
    expect(s.errors).toEqual([])
  })
  it.skipIf(!process.env.D1_BAD_WASM || !existsSync(process.env.D1_BAD_WASM ?? ''))('(자기 점검) 쉼표를 나누던 판은 옛 demo-02 글에서 다름', () => {
    expect(snapshot(readFileSync(process.env.D1_BAD_WASM!), COMMA)).not.toEqual(snapshot(WASM, COMMA))
  })
})

describe('평평한 글의 끝 `, f N` = 상자 폭(Pd 파일 읽기와 같음 · 상자 글은 그대로)', () => {
  it('[print m, f 12] → 상자 글 "print m" · 출력 m', () => {
    const e = pdEngine(new (globalThis as any).WebAssembly.Module(WASM), 48000)
    e.fudi('obj 10 10 r go; obj 10 40 print m, f 12; connect 0 0 1 0;')
    const g = JSON.parse(e.graph()) as { objects: { text: string; ok: number }[] }
    expect(g.objects.map((o) => [o.text, o.ok])).toEqual([['r go', 1], ['print m', 1]])
    e.fudi('__send go 7;'); e.render(64)
    expect(e.log()).toMatch(/m: 7/)
  })
})
