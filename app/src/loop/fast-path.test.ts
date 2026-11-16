/**
 * CW-401 Fast Path(RT-01 D 승인 DL-068): 노브 끌기·센서 값은 AI 호출·코드 컴파일 없이 작고 정해진 경로로 결과에 닿는다.
 * 실제 앱 경로 그대로 시험: 노브 = store.beginGesture → updateGesture(끄는 동안 매번) → commitGesture(놓을 때 한 번).
 * 결과 화면 바퀴는 그 미리보기 문서를 읽어 controlAt/fmVoices/입자 단계를 계산한다. 등급 unit(브라우저·장치 없음 — 실제 지터는 CW-403/404 사용자 PC).
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM, ParticleSim, simSettings } from './particles.ts'
import { controlAt } from './control-graph.ts'
import { fmVoices } from './fm.ts'

const pct = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]! }
const tx = (base: number) => ({ id: 'k', label: 'k', origin: 'user' as const, ops: [{ type: 'param.set' as const, args: { nodeId: SIM, paramId: 'coupling', base } }] })

describe('CW-401 노브 끌기 폭주(burst)', () => {
  it('2000번 연속 갱신: 마지막 값이 결과에 닿고, 실행 취소 기록은 한 개, 한 번 갱신 + 한 바퀴 계산의 p95를 잰다', () => {
    const store = createDocumentStore(simExampleProject())
    expect(store.beginGesture('param-sim-coupling').ok).toBe(true)
    const sim = new ParticleSim(300, 11), costs: number[] = [], ticks: number[] = []
    let t = 0
    for (let i = 0; i < 2000; i++) {
      const v = (i % 100) / 100
      const a = performance.now()
      const r = store.updateGesture(tx(v))
      const b = performance.now()
      expect(r.ok).toBe(true)
      // 결과 화면 한 바퀴(같은 계산): 미리보기 문서 → 입자 force → 정렬도 → FM
      const doc = store.getSnapshot().document
      t += 1 / 60
      sim.step(1 / 60, simSettings(doc.composition.nodes[SIM]!), controlAt(doc, SIM, 'force', t))
      fmVoices(doc, t, () => 1, undefined, new Map([[SIM, sim.coherence()]]))
      costs.push(b - a); ticks.push(performance.now() - b)
    }
    expect(store.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base).toBe(0.99)
    expect(store.commitGesture().ok).toBe(true)
    expect(store.getHistory().past.length).toBe(1)
    const p95 = pct(costs, 0.95), tickP95 = pct(ticks, 0.95)
    // 기록용(증거 묶음에 옮김). 기준선 아님 — 이 컨테이너 CPU.
    console.info(`[CW-401] updateGesture p50 ${pct(costs, 0.5).toFixed(3)}ms p95 ${p95.toFixed(3)}ms · 바퀴 계산 p95 ${tickP95.toFixed(3)}ms (n=2000)`)
    // 한 바퀴(16.7ms) 안에 갱신+계산이 들어가야 끄는 동안 값이 쌓이지 않음 — 넉넉한 상한(느린 CI 고려)
    expect(p95 + tickP95).toBeLessThan(16.7)
  })
  it('숫자가 아닌 값(NaN·∞)은 거절되고 앞 미리보기가 그대로 — 소리·입자로 새지 않음', () => {
    const store = createDocumentStore(simExampleProject())
    store.beginGesture('g')
    store.updateGesture(tx(0.3))
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) expect(store.updateGesture(tx(bad)).ok).toBe(false)
    expect(store.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base).toBe(0.3)
  })
  it('끌기 중 취소하면 원래 값으로, 기록 없음', () => {
    const store = createDocumentStore(simExampleProject())
    store.beginGesture('g')
    for (let i = 0; i < 50; i++) store.updateGesture(tx(i / 50))
    store.cancelGesture()
    expect(store.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base).toBe(0.1)
    expect(store.getHistory().past.length).toBe(0)
  })
})

describe('CW-401 실시간 경로에 AI·코드 컴파일이 없다(정적 검사)', () => {
  // 결과 화면 바퀴와 소리 엔진이 가져오는 파일 전부(따라가며) — AI·네트워크·동적 코드 실행이 없어야 함
  const SOURCES = import.meta.glob(['../**/*.ts', '../**/*.tsx', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  for (const k of Object.keys(SOURCES)) if (k.startsWith('./')) SOURCES[`../loop/${k.slice(2)}`] = SOURCES[k]! // 같은 폴더 파일은 ./로 잡힘
  const norm = (p: string) => { const out: string[] = []; for (const part of p.split('/')) { if (part === '..' && out.length && out[out.length - 1] !== '..') out.pop(); else if (part !== '.') out.push(part) } return out.join('/') }
  const dir = (p: string) => p.slice(0, p.lastIndexOf('/'))
  const reach = (start: string) => {
    const seen = new Set<string>(), todo = [start]
    while (todo.length) {
      const f = todo.pop()!
      if (seen.has(f)) continue
      const text = SOURCES[f]
      if (text === undefined) throw new Error(`못 찾음: ${f}`)
      seen.add(f)
      for (const m of text.matchAll(/^import\s+(?!type\b)[^'"]*['"](\.[^'"]+)['"]/gm)) { if (m[1]!.endsWith('.css')) continue; todo.push(norm(`${dir(f)}/${m[1]!}`)) } // 모양 파일(.css)은 코드가 없어 따라갈 것 없음
    }
    return seen
  }
  it('result-stage · audio-engine에서 닿는 모든 파일: AI 경로·fetch·eval·new Function 없음', () => {
    const files = new Set([...reach('../app/result-stage.tsx'), ...reach('../app/audio-engine.ts')])
    expect(files.size).toBeGreaterThan(5)
    const bad: string[] = []
    for (const f of files) {
      const rel = f.slice(3), text = SOURCES[f]!
      if (/(^|\/)(ai-|local-ai)/.test(rel)) bad.push(`${rel}: AI 파일`)
      if (/\bfetch\s*\(|\beval\s*\(|new Function\s*\(|\bimport\s*\(/.test(text)) bad.push(`${rel}: 네트워크·동적 코드`)
    }
    expect(bad).toEqual([])
  })
})
