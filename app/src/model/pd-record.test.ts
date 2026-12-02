/**
 * D1 모델 층 시험(등급: unit — 순수 모델. 실행 의미 비교는 tools/pd-d1-engine.test.ts 진짜 엔진).
 * 수용 기준 ID는 명세 docs/working/spec/D1-D9_APPROVED_20261202.html D1 4절 그대로.
 */
import { describe, expect, it } from 'vitest'
import { PD_RUNTIME_V, cloneSpec, cloneTarget, parsePd, pdAddBox, pdAddSubpatch, pdConnect, pdDisconnect, pdMove, pdRemove, pdRuntime, pdSetText, pdShape, pdToFile, printPd } from './pd-record.ts'
import { editDef, importDef, pdRuntimeStale, pdStoreProblems, sha256Hex, swapDef, withSource, type PdStore } from './pd-defs.ts'
import { pdProblems, PD_DEFAULT_PATCH } from './music-pd.ts'
import { createDocumentStore } from './history.ts'
import { createSeedProject } from './seed.ts'
import { emptyMusic, type MusicSection } from './music.ts'
import { addTrack } from './music-edit.ts'

/** 3단 중첩 + 주석(UTF-8) + 좌표·GOP + 이스케이프 + $0/$1 + 배열 + block~/switch~ + `, f` 폭 + declare + 데이터 구조 */
export const NESTED = [
  '#N canvas 0 50 640 480 12;',
  '#X declare -path lib;',
  '#X obj 20 20 r go;',
  '#X msg 20 50 \\$1 15 \\, 0 100 \\; cw_x 3;',
  '#X text 200 20 주석 · 한글 comment;',
  '#N canvas 10 60 450 300 outer 0;',
  '#X obj 10 10 inlet;',
  '#X obj 10 40 t b b, f 12;',
  '#N canvas 20 70 450 300 middle 0;',
  '#X obj 10 10 inlet;',
  '#X obj 10 40 block~ 128;',
  '#N canvas 30 80 450 300 inner 0;',
  '#X obj 10 10 inlet;',
  '#X obj 10 40 f \\$0;',
  '#X obj 10 70 outlet;',
  '#X connect 0 0 1 0;',
  '#X connect 1 0 2 0;',
  '#X restore 10 70 pd inner;',
  '#X obj 10 100 outlet;',
  '#X connect 0 0 2 0;',
  '#X connect 2 0 3 0;',
  '#X restore 10 70 pd middle;',
  '#X obj 10 100 outlet;',
  '#X connect 0 0 1 0;',
  '#X connect 1 0 2 0;',
  '#X connect 2 0 3 0;',
  '#X coords 0 -1 1 1 85 60 1 100 100;',
  '#X restore 20 100 pd outer;',
  '#N canvas 0 50 450 250 (subpatch) 0;',
  '#X array tab1 4 float 3;',
  '#A 0 0.1 0.2 0.3 0.4;',
  '#X coords 0 1 4 -1 200 140 1 0 0;',
  '#X restore 300 100 graph;',
  '#X obj 20 140 print out;',
  '#X obj 20 170 switch~;',
  '#X connect 0 0 3 0;',
  '#X connect 3 0 5 0;',
  '#X scalar foo 1 2;',
  '',
].join('\n')

describe('D1 손실 없는 .pd 레코드', () => {
  it('D1-T01 3단 이상 중첩 패치: 미수정 왕복이 바이트까지 같고 계층·연결이 같다', () => {
    const d = parsePd(NESTED)
    expect(printPd(d)).toBe(NESTED)
    expect(d.problems).toEqual([])
    const ids = d.canvases.map((c) => `${c.canvasId}<${c.parentId ?? '-'}:${c.kind}:${c.name}`).sort()
    expect(ids).toEqual(['3/2/2<3/2:subpatch:inner', '3/2<3:subpatch:middle', '3<:subpatch:outer', '4<:graph:', '<-:root:'].sort())
    // 맨 위 번호: r go 0 · msg 1 · text 2 · [pd outer] 3(restore 때 번호) · graph 4 · print 5 · switch~ 6
    expect(d.nodes.filter((n) => n.canvasId === '').map((n) => `${n.index}:${n.kind}:${n.cls}`)).toEqual(['0:obj:r', '1:msg:msg', '2:text:text', '3:subpatch:pd', '4:graph:graph', '5:obj:print', '6:obj:switch~'])
    expect(d.edges.filter((e) => e.canvasId === '3/2/2').map((e) => `${e.from}>${e.to}`)).toEqual(['3/2/2/0>3/2/2/1', '3/2/2/1>3/2/2/2'])
    expect(d.nodes.find((n) => n.nodeId === '3/2/2/1')!.text).toBe('f \\$0')
    expect(d.nodes.find((n) => n.nodeId === '3/1')!.text).toBe('t b b') // `, f 12` 폭은 글에서 빠지고 레코드에는 남음
    expect(d.canvases.find((c) => c.canvasId === '3')!.gop).toBe(true)
    // 편집 뒤에도(안쪽 한 상자 글만) 계층·연결이 같고, 바꾼 레코드 밖 바이트는 그대로
    const e = pdSetText(NESTED, '3/2/2/1', 'f \\$1')
    expect(e.ok).toBe(true)
    const t = (e as { text: string }).text, d2 = parsePd(t)
    expect({ ...pdShape(d2), nodes: pdShape(d2).nodes.filter((n) => n.id !== '3/2/2/1') }).toEqual({ ...pdShape(d), nodes: pdShape(d).nodes.filter((n) => n.id !== '3/2/2/1') })
    const span = d.nodes.find((n) => n.nodeId === '3/2/2/1')!.sourceSpan
    expect(t.slice(0, span[0])).toBe(NESTED.slice(0, span[0]))
    expect(t.slice(t.length - (NESTED.length - span[1]))).toBe(NESTED.slice(span[1]))
  })

  it('D1-T01 앱 평평한 글(기본 패치)도 바이트 왕복 · 번호·선 = 예전 pdObjects/pdConnects와 같음', () => {
    const d = parsePd(PD_DEFAULT_PATCH)
    expect(printPd(d)).toBe(PD_DEFAULT_PATCH)
    expect(d.file).toBe(false)
    expect(pdRuntime(PD_DEFAULT_PATCH).text).toBe(PD_DEFAULT_PATCH) // 평평한 글은 실행 글 = 원문 바이트
    expect(d.nodes.length).toBe(3 + 11 * 8)
  })

  it('D1-T06 미지원 레코드는 원문 그대로 보존 · 이유 표시 · 그 캔버스는 안전한 편집만', () => {
    const d = parsePd(NESTED)
    const root = d.canvases.find((c) => c.canvasId === '')!
    expect(root.preserved.map((p) => p.text)).toEqual(['#X declare -path lib', '#X scalar foo 1 2'])
    expect(root.preserved.every((p) => p.why.length > 5)).toBe(true)
    expect(root.safeOnly).toBe(true)
    const rm = pdRemove(NESTED, '5')
    expect(rm.ok).toBe(false)
    expect((rm as { why: string }).why).toMatch(/원문만 보존/)
    // 안전한 편집(글·자리·선)은 됨 — 보존 레코드 바이트는 그대로
    const mv = pdMove(NESTED, '5', 40, 150) as { ok: true; text: string }
    expect(mv.ok).toBe(true)
    expect(mv.text).toContain('#X declare -path lib;')
    expect(mv.text).toContain('#X scalar foo 1 2;')
    const unk = parsePd('#N canvas 0 50 450 300 12;\n#X obj 10 10 nosuchext~ 3;\n#X frobnicate 1 2;\n#N struct s float x;\n')
    expect(unk.canvases[0]!.preserved.map((p) => p.why)).toEqual([expect.stringMatching(/모르는 레코드/), expect.stringMatching(/데이터 구조 struct/)])
    expect(printPd(unk)).toBe(unk.text)
    // 실행 글에는 보존 레코드를 넣지 않고 그렇다고 적음
    const rt = pdRuntime(NESTED)
    expect(rt.notes.join('\n')).toMatch(/declare/)
    expect(rt.text).not.toMatch(/#X declare|#X scalar/)
    expect(rt.text).toMatch(/#X text 0 0 \(scalar/) // scalar는 Pd에서 상자 번호에 듦 → 같은 자리 주석(번호 유지)
  })

  it('편집 연산: 상자·선·하위 패치 더하기·지우기(번호 당김) — 바꾸지 않은 레코드 바이트 보존', () => {
    const base = '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 440;\n#X obj 10 40 *~ 0.1;\n#X obj 10 70 dac~;\n#X connect 0 0 1 0;\n#X connect 1 0 2 0;\n#X connect 1 0 2 1;\n'
    const a = pdAddSubpatch(base, '', 'fx', 100, 40) as { ok: true; text: string }
    expect(a.ok).toBe(true)
    const da = parsePd(a.text)
    expect(da.nodes.find((n) => n.nodeId === '3')!.kind).toBe('subpatch')
    expect(a.text.startsWith(base.slice(0, base.indexOf('#X connect')))).toBe(true)
    const b = pdAddBox(a.text, '3', 'obj', 10, 10, 'inlet~') as { ok: true; text: string }
    const c = pdAddBox(b.text, '3', 'obj', 10, 40, 'outlet~') as { ok: true; text: string }
    const k = pdConnect(c.text, '3', 0, 0, 1, 0) as { ok: true; text: string }
    expect(parsePd(k.text).edges.filter((e) => e.canvasId === '3').map((e) => `${e.from}>${e.to}`)).toEqual(['3/0>3/1'])
    expect(pdConnect(k.text, '3', 0, 0, 1, 0).ok).toBe(false) // 같은 선 둘 금지
    const r = pdRemove(k.text, '0') as { ok: true; text: string } // osc~ 지우면 뒤 번호 당김
    const dr = parsePd(r.text)
    expect(dr.edges.filter((e) => e.canvasId === '').map((e) => `${e.from}:${e.outlet}>${e.to}:${e.inlet}`)).toEqual(['0:0>1:0', '0:0>1:1'])
    expect(dr.nodes.find((n) => n.nodeId === '2')!.kind).toBe('subpatch') // [pd fx]도 3 → 2
    expect(pdDisconnect(r.text, '', 0, 0, 1, 1).ok).toBe(true)
    // 평평한 앱 글에 하위 패치를 처음 만들면 .pd 꼴로 바뀜(명시적)
    const flat = 'obj 10 10 osc~ 220;\nobj 10 40 dac~;\nconnect 0 0 1 0;'
    expect(pdToFile(flat)).toBe('#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 220;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n')
    const s = pdAddSubpatch(flat, '', 'sub', 0, 0) as { ok: true; text: string }
    expect(parsePd(s.text).file).toBe(true)
  })

  it('실행 글 판 2: .pd 레코드 그대로(__pdx 1 … __pdx 0) — 머리 캔버스만 빼고 · 별칭 없음 · 배열 #A 그대로 · 주석 한글은 U+XXXX', () => {
    const rt = pdRuntime(NESTED)
    const lines = rt.text.split('\n')
    expect(lines[0]).toBe('__pdx 1;'); expect(lines.at(-1)).toBe('__pdx 0;')
    expect(rt.text).not.toContain('#N canvas 0 50 640 480 12;') // 맨 위 머리 = pd-canvas
    expect(rt.text).toContain('#N canvas 10 60 450 300 outer 0;')
    expect(rt.text).toContain('#X restore 20 100 pd outer;')
    expect(rt.text).toContain('#X obj 10 40 t b b , f 12;') // 쉼표 = Pd처럼 폭(엔진이 나눔)
    expect(rt.text).toContain('#X obj 10 40 f \\$0;')
    expect(rt.text).toContain('#A 0 0.1 0.2 0.3 0.4;')
    expect(rt.text).toContain('U+C8FC')
    expect(rt.text).not.toMatch(/__send|cw-sub|rename/)
    expect(pdProblems({ patch: rt.text, source: NESTED }, 'pd')).toEqual([])
    expect(pdStoreProblems({ patch: rt.text, source: NESTED, rt: PD_RUNTIME_V }, 'pd')).toEqual([])
  })
})

describe('D1 abstraction · clone 정의', () => {
  const VOICE = '#N canvas 0 50 450 300 12;\n#X obj 10 10 inlet;\n#X obj 10 40 osc~ \\$1;\n#X obj 10 70 outlet~;\n#X connect 1 0 2 0;\n'
  it('D1-T04 abstraction 편집: 외부 원본 글·SHA 불변 · 작품 사본 새 판 · 참조 교체는 명시적', () => {
    const original = VOICE, keep = sha256Hex(original)
    expect(keep).toBe(sha256Hex(VOICE))
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad') // FIPS 180-2 예
    const im = importDef([], 'voice', original, 'C:/pd/lib/voice.pd')
    if (!im.ok) throw new Error(im.why)
    const ed = editDef(im.defs, 'voice', 1, VOICE.replace('osc~ \\$1', 'phasor~ \\$1'))
    if (!ed.ok) throw new Error(ed.why)
    expect(ed.def.version).toBe(2)
    expect(ed.def.origin!.sha256).toBe(keep) // 원본 지문은 들일 때 그대로
    expect(ed.def.sha256).not.toBe(keep)
    expect(original).toBe(VOICE); expect(sha256Hex(original)).toBe(keep) // 원본 글 자체는 그대로
    // 판 고정: 판 1을 쓰는 동안은 판 2를 만들어도 바뀌지 않음 — 교체는 swapDef
    const src = '#N canvas 0 50 450 300 12;\n#X obj 10 10 voice 440;\n#X obj 10 40 dac~;\n#X connect 0 0 1 0;\n'
    const st0 = withSource({ patch: '', defs: ed.defs, use: { voice: 1 } }, src) as { ok: true; store: PdStore }
    expect(parsePd(src, st0.store.use).nodes[0]!.definitionRef).toBe('voice@1')
    const sw = swapDef(st0.store, 'voice', 2) as { ok: true; store: PdStore }
    expect(sw.store.use).toEqual({ voice: 2 })
    expect(parsePd(src, sw.store.use).nodes[0]!.definitionRef).toBe('voice@2')
    expect(pdStoreProblems(sw.store, 'pd')).toEqual([])
    // sha가 글과 다르면(누가 몰래 고침) 검사가 잡음
    expect(pdStoreProblems({ ...sw.store, defs: sw.store.defs!.map((d) => (d.version === 1 ? { ...d, text: d.text + ' ' } : d)) }, 'pd').join()).toMatch(/sha256/)
  })

  it('clone: 정의 하나 + 복제 인스턴스 · 인자($1 = 복제 번호, -s 시작, -x 없음) · 주소(첫 원자)', () => {
    expect(cloneSpec(['-s', '1', 'voice', '3', '100'])!.instances).toEqual([['1', '100'], ['2', '100'], ['3', '100']])
    expect(cloneSpec(['voice', '2'])!.instances).toEqual([['0'], ['1']])
    expect(cloneSpec(['-x', 'voice', '2', 'a'])!.instances).toEqual([['a'], ['a']])
    const s = cloneSpec(['-s', '1', 'voice', '3'])!
    expect(cloneTarget(s, ['2', '440'])).toEqual([2]); expect(cloneTarget(s, ['0', '1'])).toEqual([]); expect(cloneTarget(s, ['all', '1'])).toEqual([1, 2, 3]); expect(cloneTarget(s, ['next', '1'])).toBeNull()
    const d = parsePd('#N canvas 0 50 450 300 12;\n#X obj 10 10 clone -s 1 voice 3 100;\n', { voice: 2 })
    expect(d.nodes[0]).toMatchObject({ kind: 'clone', definitionRef: 'voice@2', instanceArgs: [['1', '100'], ['2', '100'], ['3', '100']], supportStatus: { level: 'supported' } }) // RUE P2: 정의가 고정돼 있으면 앱 안 Pd가 지음
    expect(parsePd('#N canvas 0 50 450 300 12;\n#X obj 10 10 clone -s 1 voice 3 100;\n', {}).nodes[0]!.supportStatus).toMatchObject({ level: 'runtime-blocked', why: expect.stringMatching(/작품에 없음/) })
  })
})

describe('D1 작품 명령 · Undo', () => {
  const base = addTrack(emptyMusic(), 'empty', (() => { let k = 0; return () => `t${++k}` })(), 'Pd').music
  const music = (pd: PdStore): MusicSection => ({ ...base, tracks: base.tracks.map((t) => ({ ...t, pd })) })
  it('D1-T07 하위 패치 생성 · 연결 · 소스 편집 · 버전 교체가 각각 Ctrl+Z 한 칸', () => {
    const p = createSeedProject()
    const store = createDocumentStore(p)
    const flat = 'obj 10 10 osc~ 220;\nobj 10 40 dac~;\nconnect 0 0 1 0;'
    let pd: PdStore = { patch: flat }
    const put = (next: PdStore, label: string) => {
      const r = store.dispatch({ id: `t${label}`, label, origin: 'user', ops: [{ type: 'music.set', args: { music: music(next) } }] })
      if (!r.ok) throw new Error(JSON.stringify(r.error))
      pd = next
    }
    const step = (f: (s: string) => { ok: true; text: string } | { ok: false; why: string }, label: string) => {
      const e = f(pd.source ?? pd.patch); if (!e.ok) throw new Error(e.why)
      const w = withSource(pd, e.text); if (!w.ok) throw new Error(w.why)
      put(w.store, label)
    }
    put(pd, 'start')
    const n0 = store.getHistory().past.length
    step((s) => pdAddSubpatch(s, '', 'fx', 100, 40), 'sub')
    step((s) => pdAddBox(s, '2', 'obj', 10, 10, 'inlet~'), 'box')
    step((s) => pdAddBox(s, '2', 'obj', 10, 40, 'outlet~'), 'outlet')
    step((s) => pdConnect(s, '2', 0, 0, 1, 0), 'wire')
    const im = importDef([], 'voice', '#N canvas 0 50 450 300 12;\n#X obj 1 1 inlet;\n', 'lib/voice.pd') as { ok: true; defs: PdStore['defs'] & object }
    const ed = editDef(im.defs, 'voice', 1, '#N canvas 0 50 450 300 12;\n#X obj 1 1 inlet;\n#X obj 1 30 outlet;\n') as { ok: true; defs: PdStore['defs'] & object }
    put({ ...pd, defs: ed.defs, use: { voice: 1 } }, 'defs')
    const sw = swapDef(pd, 'voice', 2) as { ok: true; store: PdStore }
    put(sw.store, 'swap')
    expect(store.getHistory().past.length - n0).toBe(6) // 여섯 행동 = 여섯 칸
    const tr = () => (store.getSnapshot().document.music!.tracks[0]!.pd as PdStore)
    expect(tr().use).toEqual({ voice: 2 })
    expect(store.undo().ok).toBe(true); expect(tr().use).toEqual({ voice: 1 }) // 버전 교체 한 칸
    expect(store.undo().ok).toBe(true); expect(tr().defs).toBeUndefined()
    expect(store.undo().ok).toBe(true); expect(parsePd(tr().source!).edges.filter((e) => e.canvasId === '2')).toEqual([]) // 연결 한 칸
    expect(store.undo().ok).toBe(true); expect(store.undo().ok).toBe(true)
    expect(store.undo().ok).toBe(true); expect(tr().source).toBeUndefined(); expect(tr().patch).toBe(flat) // 하위 패치 생성 한 칸 → 원래 평평한 글 바이트 그대로
  })

  it('정본 하나: source가 있으면(지금 판) patch는 그 실행 글이어야 함 · __send·__pdx는 실행 글에서만 · D1 검토 E2 옛 판 실행 글은 그대로 열림', () => {
    const src = '#N canvas 0 50 450 300 12;\n#X obj 1 1 osc~ 2;\n'
    expect(pdStoreProblems({ patch: 'obj 1 1 osc~;', source: src, rt: PD_RUNTIME_V }, 'pd').join()).toMatch(/실행 글과 달라요/)
    expect(pdProblems({ patch: '__pdx 1;\n#X obj 1 1 osc~;\n__pdx 0;' }, 'pd').join()).toMatch(/source\)과 함께만/)
    expect(pdProblems({ patch: '__pdx 1;\n#X menusave;\n__pdx 0;', source: src }, 'pd').join()).toMatch(/둘 수 없는 레코드/)
    expect(pdProblems({ patch: '__pdx 1;\n#N struct s float x;\n__pdx 0;', source: src }, 'pd').join()).toMatch(/#N은 canvas만/)
    // 옛 판(rt 없음 = 판 1): 그 판이 만든 글 그대로 받음 + 다시 만들기 알림
    const old = { patch: 'obj 1 1 osc~ 2;', source: src }
    expect(pdStoreProblems(old, 'pd')).toEqual([])
    const st = pdRuntimeStale(old)!
    expect([st.from, st.to]).toEqual([1, PD_RUNTIME_V])
    expect(st.next.patch).toBe(pdRuntime(src).text); expect(st.next.rt).toBe(PD_RUNTIME_V); expect(st.next.source).toBe(src) // 정본은 그대로
    expect(pdRuntimeStale(st.next)).toBeNull()
    expect(pdProblems({ patch: '__send pd-x obj 1 1 osc~;' }, 'pd').join()).toMatch(/source\)과 함께만/)
    expect(pdProblems({ patch: '__send pd dsp 0;', source: '' }, 'pd').join()).toMatch(/__send/)
  })
})

describe('D1 원본 보호 — 평평한 글만 아는 옛 길', () => {
  it('정본이 있는 트랙: 같은 글이면 정본을 이어 붙이고(잃음 없음), 다른 평평한 글로 덮으면 거절(이유)', () => {
    const store = createDocumentStore(createSeedProject())
    const base = addTrack(emptyMusic(), 'empty', (() => { let k = 0; return () => `u${++k}` })(), 'Pd').music
    const src = '#N canvas 0 50 450 300 12;\n#N canvas 0 50 450 300 fx 0;\n#X obj 1 1 inlet~;\n#X restore 10 10 pd fx;\n#X text 1 40 keep me;\n'
    const w = withSource({ patch: '' }, src) as { ok: true; store: PdStore }
    const set = (pd: PdStore, id: string) => store.dispatch({ id, label: id, origin: 'ai', ops: [{ type: 'music.set', args: { music: { ...base, tracks: base.tracks.map((t) => ({ ...t, pd })) } } }] })
    expect(set(w.store, 'a').ok).toBe(true)
    // 하위 패치가 있는 정본: 그 실행 글(__send)을 { patch }만으로 다시 넣으면 거절(정본 없이 실행 글만 남지 않게)
    const n = set({ patch: w.store.patch }, 'b'); expect(n.ok).toBe(false); expect(!n.ok && n.error.message).toMatch(/\.pd 정본\(source\)과 함께만/)
    expect((store.getSnapshot().document.music!.tracks[0]!.pd as PdStore).source).toBe(src)
    // 하위 패치 없는 정본(주석·좌표만): 같은 글이면 정본을 이어 붙임 · 다른 글이면 거절
    const flatSrc = '#N canvas 0 50 450 300 12;\n#X obj 10 10 osc~ 220;\n#X text 1 40 keep me;\n#X obj 10 40 dac~;\n#X connect 0 0 2 0;\n'
    const f = withSource({ patch: '' }, flatSrc) as { ok: true; store: PdStore }
    expect(set(f.store, 'c').ok).toBe(true)
    const d2 = set({ patch: f.store.patch }, 'd'); expect(d2.ok).toBe(false) // 판 2 실행 글은 .pd 레코드라 정본 없이 못 넣음(정본이 사라지지 않음)
    expect((store.getSnapshot().document.music!.tracks[0]!.pd as PdStore).source).toBe(flatSrc)
    const r = set({ patch: 'obj 1 1 osc~;' }, 'e')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error.message).toMatch(/\.pd 정본/)
  })
})

describe('D1 하위 패치 안 이름 찾기(앱 ↔ Pd 잇기)', () => {
  it('[s cw_out_…] · [r cw_td_…] · 월드 레인 [r 이름]이 하위 패치 안에 있어도 보임(Pd 이름은 패치 전체에 하나)', async () => {
    const { pdSendNames } = await import('../loop/pd-out.ts'), { pdTdNames } = await import('../loop/td-back.ts'), { pdLaneNames } = await import('./world-lanes.ts')
    const src = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 s cw_out_top;', '#N canvas 0 50 450 300 deep 0;', '#X obj 10 10 r cw_td_bright;', '#X obj 10 40 s cw_out_inner;', '#X obj 10 70 r sweep;', '#X connect 0 0 1 0;', '#X restore 10 40 pd deep;', ''].join('\n')
    const rt = pdRuntime(src).text
    expect(pdSendNames(rt).sort()).toEqual(['cw_out_inner', 'cw_out_top'])
    expect([...pdTdNames(rt)]).toEqual(['bright'])
    expect(pdLaneNames(rt)).toContain('sweep')
  })
})
