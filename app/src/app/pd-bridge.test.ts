/**
 * PD-LITE-01 화면 쪽 Pd 다리 — 설치한 Pd MCP가 보낸 FUDI가 작품의 Pd 트랙 패치로(실행 취소 한 칸) · AI 부름 표시(mark)와 되돌리기(revert) · 구조 읽기(graph).
 * 등급: unit(진짜 Pd wasm을 메인 스레드에서 돌림 · 데스크톱·처리기 없음).
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { musicOrEmpty } from '../model/timeline.ts'
import type { PdGraph } from '../model/music-pd.ts'
import { setMusicStore } from './music-store.ts'
import { answerAsk, applyFudi, nextPatch, PD_PATCH_COMPACT } from './pd-bridge.ts'

const tracks = (s: ReturnType<typeof createDocumentStore>) => musicOrEmpty(s.getSnapshot().document).tracks

describe('PD-LITE-01 화면 Pd 다리', () => {
  it('Pd 트랙이 없으면 AI용 Pd 트랙을 만들고, 받은 문장을 패치에 이어 붙임 · 실행 취소 한 번씩', async () => {
    const store = createDocumentStore(aiCanvasProject()); setMusicStore(store)
    expect(await applyFudi(['obj 10 10 osc~ 440', 'obj 10 40 dac~'], 'pd-mcp')).toBeNull()
    let t = tracks(store).find((x) => x.pd)!
    expect(t.name).toBe('Pd · AI')
    expect(t.pd!.patch).toBe('obj 10 10 osc~ 440;\nobj 10 40 dac~;\n')
    expect(await applyFudi(['connect 0 0 1 0', '__dsp 1'], 'pd-mcp')).toBeNull()
    // 검토 1차 6: 실시간 __send를 못 보냈거나 버렸으면 반환값으로 알림(삼키지 않음) — 여기는 소리 처리기가 없음
    expect(await applyFudi(['__send x hello', '__send x +1e999'], 'pd-mcp')).toMatch(/버렸어요.*·.*못 보냈어요/)
    t = tracks(store).find((x) => x.pd)!
    expect(t.pd!.patch.endsWith('connect 0 0 1 0;\n')).toBe(true)
    const g = JSON.parse((await answerAsk({ op: 'graph' })).graph as string) as PdGraph
    expect(g.objects.map((o) => o.text)).toEqual(['osc~ 440', 'dac~']); expect(g.connections).toEqual([[0, 0, 1, 0]])
    store.undo() // connect 한 칸
    expect(tracks(store).find((x) => x.pd)!.pd!.patch).toBe('obj 10 10 osc~ 440;\nobj 10 40 dac~;\n')
  })
  it('clear가 오면 앱 안 Pd에 돌려 본 구조로 정본 글을 다시 씀 · __send는 수 하나 = 예전 길, 그 밖 = 원자(RUE P1-msg — PD-SEND-NUM 풂) · 못 받는 것만 버리고 셈 · 큰 글도 정리', async () => {
    const r = await nextPatch('obj 1 1 osc~ 3;\n', ['clear', 'obj 5 5 noise~', '__send freq 220', '__send x hello', '__send x', '__send x symbol a\\,b', '__send x 1 two .5', '__send x $1', '__send x 한', '__send x +1e999', '__send 한 5', '__send y 1e999'])
    expect(r.patch).toBe('obj 5 5 noise~;')
    expect(r.sends).toEqual([{ name: 'freq', v: 220 }, { name: 'x', atoms: ['hello'] }, { name: 'x', atoms: [] }, { name: 'x', atoms: ['symbol', 'a,b'] }, { name: 'x', atoms: [1, 'two', 0.5] }])
    expect(r.dropped).toBe(5) // $ 인자 · ASCII 밖 · 무한 수(새 길 · 예전 수 길 둘 다) · 이름 검사(예전 수 길도 — 검토 1차 6)
    // 붙였다 뗐다 2000번 → 글은 PD_PATCH_COMPACT를 넘고, 정리하면 실제 남은 구조(상자 둘·연결 없음)만
    const churn = ['obj 10 10 osc~ 440', 'obj 10 40 dac~', ...Array.from({ length: 2000 }, () => ['connect 0 0 1 0', 'disconnect 0 0 1 0']).flat()]
    expect(churn.join(';\n').length).toBeGreaterThan(PD_PATCH_COMPACT)
    const big = await nextPatch('', churn)
    expect(big.patch).toBe('obj 10 10 osc~ 440;\nobj 10 40 dac~;')
  })
  it('AI 부름: mark = 지금 상자 수 · revert = 부름 전 패치로(새로 만든 트랙이면 빈 패치)', async () => {
    const store = createDocumentStore(aiCanvasProject()); setMusicStore(store)
    await applyFudi(['obj 10 10 osc~ 440', 'obj 10 40 dac~'], 'pd-mcp')
    const m = await answerAsk({ op: 'mark' })
    expect(m.ok).toBe(true); expect(m.objects).toBe(2)
    await applyFudi(['obj 30 30 phasor~ 2', 'connect 2 0 1 1'], 'pd-mcp')
    expect((await answerAsk({ op: 'revert', mark: m.mark as number })).ok).toBe(true)
    expect(tracks(store).find((x) => x.pd)!.pd!.patch).toBe('obj 10 10 osc~ 440;\nobj 10 40 dac~;\n')
    expect((await answerAsk({ op: 'revert', mark: 999 })).ok).toBe(false)
    expect((await answerAsk({ op: 'nope' })).ok).toBe(false)
  })
  it('11-19 PC: 빈 작품에서 mark만 하면 트랙을 만들지 않음 · 문장이 오면 그때 만들고 revert는 그 트랙째 뺌', async () => {
    const store = createDocumentStore(aiCanvasProject()); setMusicStore(store)
    const before = store.getSnapshot().document
    const m = await answerAsk({ op: 'mark' })
    expect(m).toMatchObject({ ok: true, track: null, objects: 0 })
    expect(tracks(store).some((x) => x.pd)).toBe(false)
    expect(store.getSnapshot().document).toBe(before) // 작품 그대로(한 칸도 안 생김)
    expect((await answerAsk({ op: 'revert', mark: m.mark as number })).ok).toBe(true) // 되돌릴 것 없음
    const m2 = await answerAsk({ op: 'mark' })
    expect(await applyFudi(['obj 10 10 osc~ 440'], 'pd-mcp')).toBeNull()
    expect(tracks(store).filter((x) => x.pd).length).toBe(1)
    expect((await answerAsk({ op: 'revert', mark: m2.mark as number })).ok).toBe(true)
    expect(tracks(store).some((x) => x.pd)).toBe(false)
  })
  it('PD-INTEG 거래 질문: patch = 지금 글 · probe = 글을 앱 안 Pd에 돌린 구조 · set = 한 번에(실행 취소 한 칸) · 그새 글이 바뀌면 안 덮음(CAS) · 나쁜 글 거절', async () => {
    const store = createDocumentStore(aiCanvasProject()); setMusicStore(store)
    expect(await answerAsk({ op: 'patch' })).toEqual({ ok: true, track: null, patch: '' })
    const pr = await answerAsk({ op: 'probe', patch: 'obj 1 1 osc~ 2;\nobj 1 9 dac~;\nconnect 0 0 1 0;' })
    expect((JSON.parse(pr.graph as string) as PdGraph).connections).toEqual([[0, 0, 1, 0]])
    const s1 = await answerAsk({ op: 'set', patch: 'obj 1 1 osc~ 2;', expect: '', label: 'Pd · AI 거래' })
    expect(s1.ok).toBe(true)
    expect(tracks(store).find((x) => x.pd)!.pd!.patch).toBe('obj 1 1 osc~ 2;')
    expect((await answerAsk({ op: 'set', patch: 'obj 1 1 f;', expect: 'something else' })).error).toMatch(/사람이 그새/)
    expect((await answerAsk({ op: 'set', patch: 'rm -rf;', expect: 'obj 1 1 osc~ 2;' })).ok).toBe(false)
    expect(await answerAsk({ op: 'patch' })).toMatchObject({ ok: true, patch: 'obj 1 1 osc~ 2;' })
    store.undo() // 거래 한 칸
    expect(tracks(store).find((x) => x.pd)!.pd!.patch).toBe('')
  })
})
