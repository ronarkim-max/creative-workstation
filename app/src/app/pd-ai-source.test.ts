/**
 * D1 검토 E6(명세 00 "사람 · AI · MCP · Code Mode 동일한 구조 편집"): 평평한 글만 아는 AI·MCP·다리·Code Mode 길이 .pd 정본 트랙을 D1 변경 연산으로 고침.
 * 등급: unit(진짜 Pd wasm을 메인 스레드에서 — probe · 데스크톱·처리기 없음). 평평한 글 덮기 보호(D1-GUARD)는 그대로.
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { musicOrEmpty } from '../model/timeline.ts'
import { addTrack } from '../model/music-edit.ts'
import { graphToFudi, type PdGraph } from '../model/music-pd.ts'
import { parsePd, pdRootView } from '../model/pd-record.ts'
import { withSource, type PdStore } from '../model/pd-defs.ts'
import { setMusicStore } from './music-store.ts'
import { answerAsk, applyFudi, probeGraph } from './pd-bridge.ts'
import { aiPdApply, aiPdProbeText, aiPdText } from './pd-ai-source.ts'
import { withPdCandidate } from './cm-candidates.ts'

const SRC = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#X obj 10 40 t b b, f 12;',
  '#N canvas 0 50 450 300 fx 0;', '#X obj 10 10 inlet;', '#X obj 10 40 print inner;', '#X connect 0 0 1 0;', '#X restore 10 70 pd fx;',
  '#X floatatom 100 10 8 0 100 0 - - - 0;', '#X text 100 100 주석 한글 keep;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', ''].join('\n')
const W = withSource({ patch: '', fx: true } as PdStore, SRC)
if (!W.ok) throw new Error(W.why)
const STORE = W.store

describe('D1 E6 — 평평한 글 도구가 정본을 고침(같은 변경 연산)', () => {
  it('맨 위 보기: 하위 패치 = obj x y pd 이름 · 주석·숫자 상자 그대로 · 선', () => {
    expect(aiPdText(STORE)).toBe('obj 10 10 r go;\nobj 10 40 t b b , f 12;\nobj 10 70 pd fx;\nfloatatom 100 10 8 0 100 0 - - - 0;\ntext 100 100 U+C8FCU+C11D U+D55CU+AE00 keep;\nconnect 0 0 1 0;\nconnect 1 0 2 0;')
  })
  it('더하기(끝에)·선 → 정본 레코드 둘만 늘고 하위 패치·주석·폭·숫자 상자 설정 바이트 그대로', () => {
    const v = aiPdText(STORE), r = aiPdApply(STORE, v, `${v}\nobj 10 130 print top;\nconnect 1 1 5 0;`)
    if (!r.ok) throw new Error(r.why)
    expect(r.store.source).toContain('#N canvas 0 50 450 300 fx 0;\n#X obj 10 10 inlet;\n#X obj 10 40 print inner;\n#X connect 0 0 1 0;\n#X restore 10 70 pd fx;')
    expect(r.store.source).toContain('#X obj 10 40 t b b, f 12;'); expect(r.store.source).toContain('#X floatatom 100 10 8 0 100 0 - - - 0;'); expect(r.store.source).toContain('#X text 100 100 주석 한글 keep;')
    const d = parsePd(r.store.source!)
    expect(d.nodes.find((n) => n.nodeId === '5')!.text).toBe('print top')
    expect(d.edges.some((e) => e.from === '1' && e.outlet === 1 && e.to === '5')).toBe(true)
    expect((r.store as { fx?: boolean }).fx).toBe(true) // P1-io 칸 그대로
  })
  it('구조에서 다시 지은 글(graphToFudi — 폭·숫자 상자 설정 잃음)을 돌려줘도 정본은 바뀌지 않음 · 글·자리·하위 패치 이름 바꾸기 · 지우기(번호 당김)', async () => {
    const g = (await probeGraph(STORE.patch))!
    const canon = graphToFudi(g)
    const same = aiPdApply(STORE, aiPdText(STORE), canon)
    if (!same.ok) throw new Error(same.why)
    expect(same.store.source).toBe(SRC) // 잃은 것을 바뀐 것으로 치지 않음
    const v = aiPdText(STORE)
    const ed = aiPdApply(STORE, v, v.replace('obj 10 10 r go;', 'obj 20 15 r start;').replace('obj 10 70 pd fx;', 'obj 10 70 pd effects;'))
    if (!ed.ok) throw new Error(ed.why)
    expect(ed.store.source).toContain('#X obj 20 15 r start;'); expect(ed.store.source).toContain('#X restore 10 70 pd effects;')
    const del = aiPdApply(STORE, v, 'obj 10 10 r go;\nobj 10 70 pd fx;\nfloatatom 100 10 8 0 100 0 - - - 0;\ntext 100 100 U+C8FCU+C11D U+D55CU+AE00 keep;') // [t b b] 지움
    if (!del.ok) throw new Error(del.why)
    const dd = parsePd(del.store.source!)
    expect(dd.nodes.filter((n) => n.canvasId === '').map((n) => n.cls)).toEqual(['r', 'pd', 'floatatom', 'text'])
    expect(dd.edges.filter((e) => e.canvasId === '')).toEqual([])
    expect(del.store.source).toContain('#X obj 10 40 print inner;') // 하위 패치 안 그대로
  })
  it('못 옮기는 것은 이유와 함께 거절: 가운데 끼우기 · clear · 그새 바뀐 정본', () => {
    const v = aiPdText(STORE)
    expect(aiPdApply(STORE, v, v.replace('obj 10 70 pd fx;', 'obj 0 0 osc~;\nobj 10 70 pd fx;'))).toMatchObject({ ok: false, why: expect.stringMatching(/가운데/) })
    expect(aiPdApply(STORE, v, 'clear;\nobj 1 1 osc~;')).toMatchObject({ ok: false, why: expect.stringMatching(/clear/) })
    expect(aiPdApply(STORE, 'obj 1 1 x;', `${v}\nobj 1 1 y;`)).toMatchObject({ ok: false, why: expect.stringMatching(/그새/) })
  })
  it('구조 묻기(probe): 정본 트랙이면 차이를 넣어 본 실행 글을 진짜 Pd에 — 하위 패치 입출구까지', async () => {
    const v = aiPdText(STORE), t = `${v}\nconnect 0 0 2 0;`
    const g = JSON.parse(JSON.stringify(await probeGraph(aiPdProbeText(STORE, t)))) as PdGraph
    expect(g.connections).toContainEqual([0, 0, 2, 0]) // [pd fx] 입구 0(안쪽 [inlet]) — 평평한 보기 글만이면 입구가 없어 못 이음
    expect(g.objects.find((o) => o.i === 2)!.in).toBe(1)
  })
})

describe('D1 E6 — 다리(pd-bridge)·Code Mode 후보 길', () => {
  const setup = () => {
    const store = createDocumentStore(aiCanvasProject()); setMusicStore(store)
    const m0 = musicOrEmpty(store.getSnapshot().document)
    let k = 0; const { music, trackId } = addTrack(m0, 'empty', (p) => `${p}e6${++k}`, 'Pd 정본')
    const r = store.dispatch({ id: 'put', label: 'put', origin: 'user', ops: [{ type: 'music.set', args: { music: { ...music, tracks: music.tracks.map((t) => (t.id === trackId ? { ...t, pd: STORE as NonNullable<typeof t.pd> } : t)) } } }] })
    if (!r.ok) throw new Error(r.error.message)
    const pd = () => musicOrEmpty(store.getSnapshot().document).tracks.find((t) => t.id === trackId)!.pd as PdStore
    return { store, trackId, pd }
  }
  it('AI 거래(get → set CAS): 정본에 한 칸 · 실행 취소로 바이트 그대로 · 표시(mark) → revert도 정본째', async () => {
    const s = setup()
    const got = await answerAsk({ op: 'patch' }) as { patch: string; view?: string }
    expect(got.view).toBe('pd-root'); expect(got.patch).toBe(aiPdText(STORE))
    const mk = await answerAsk({ op: 'mark' }) as { mark: number }
    const r = await answerAsk({ op: 'set', patch: `${got.patch}\nobj 10 160 print ai;`, expect: got.patch, label: 'AI 거래' })
    expect(r).toMatchObject({ ok: true })
    expect(s.pd().source).toContain('#X obj 10 160 print ai;'); expect(s.pd().source).toContain('#X restore 10 70 pd fx;')
    expect((await answerAsk({ op: 'set', patch: got.patch, expect: got.patch })).ok).toBe(false) // CAS: 그새 바뀜
    expect((await answerAsk({ op: 'revert', mark: mk.mark })).ok).toBe(true)
    expect(s.pd().source).toBe(SRC)
    s.store.undo(); expect(s.pd().source).toContain('print ai') // revert 한 칸
    s.store.undo(); expect(s.pd().source).toBe(SRC) // set 한 칸
  })
  it('Pd MCP 문장 흐름(applyFudi): 정본 트랙에 상자·선 더하기 = 정본 편집 한 칸', async () => {
    const s = setup()
    expect(await applyFudi(['obj 10 200 print mcp', 'connect 0 0 5 0'], 'pd-mcp')).toBeNull()
    const d = parsePd(s.pd().source!)
    expect(d.nodes.find((n) => n.nodeId === '5')!.text).toBe('print mcp')
    expect(d.edges.some((e) => e.from === '0' && e.to === '5')).toBe(true)
    expect(s.pd().source).toContain('#X restore 10 70 pd fx;')
  })
  it('Code Mode 후보(withPdCandidate): 맨 위 글 후보 → 정본 편집 · CAS · .pd 전체 후보 = 정본 교체(명시적)', () => {
    const s = setup(), m = musicOrEmpty(s.store.getSnapshot().document), v = pdRootView(SRC)
    const c = withPdCandidate(m, { patch: `${v}\nobj 1 1 print cm;`, expect: v, track: s.trackId })
    if ('error' in c) throw new Error(c.error)
    expect((c.music.tracks.find((t) => t.id === s.trackId)!.pd as PdStore).source).toContain('#X obj 1 1 print cm;')
    expect(withPdCandidate(m, { patch: v, expect: 'old', track: s.trackId })).toMatchObject({ error: expect.stringMatching(/stale/) })
    const full = withPdCandidate(m, { patch: '#N canvas 0 50 450 300 12;\n#X obj 1 1 osc~ 99;\n', expect: v, track: s.trackId })
    if ('error' in full) throw new Error(full.error)
    expect((full.music.tracks.find((t) => t.id === s.trackId)!.pd as PdStore).source).toBe('#N canvas 0 50 450 300 12;\n#X obj 1 1 osc~ 99;\n')
  })
})
