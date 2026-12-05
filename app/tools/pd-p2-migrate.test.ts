// RUE P2 — 옛 작품 Pd 트랙 자동 이전 + 되돌림(PD 계획 §8 P2 수용 기준) · D1-T08(기존 작품 회귀 없음).
// 등급: 진짜 wasm(앱 커널) · 기준 = 1차 wasm(d7077321)으로 만든 예제 지문(tools/fixtures/d1-examples-r1.json) · 진짜 작품 열기(parseProject)·문서 저장소(Undo).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { examplePdTracks, FIXTURE, snapshot, ART } from './pd-d1-examples.ts'
import { flatToSource, migratePdStore, pdMigrate, PD_MIGRATE_LOADBANG } from '../src/model/pd-migrate.ts'
import { pdEngineText } from '../src/model/pd-defs-run.ts'
import { parseProject, serializeProject } from '../src/model/format.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { pdMigrateOnOpen } from '../src/app/pd-migrate-open.ts'
import { pdProblems } from '../src/model/music-pd.ts'
import { pdStoreProblems, withSource } from '../src/model/pd-defs.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { addTrack } from '../src/model/music-edit.ts'
import { pdRuntimeV1 } from '../src/model/pd-runtime-v1.ts'
import { pdEngine } from '../src/worklets/pd-kernel.ts'

const WASM = readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))
const ref = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, ReturnType<typeof snapshot>>

describe('예제 작품 Pd 트랙 전부: 옮긴 뒤 엔진 = 1차 wasm 기준(구조·오류·소리 지문)', () => {
  for (const t of examplePdTracks()) it(`${t.art} ${t.track}`, () => {
    const r = migratePdStore({ patch: t.patch })!
    expect(r.next, r.why).not.toBeNull()
    expect([...pdProblems(r.next!, 'pd'), ...pdStoreProblems(r.next!, 'pd')]).toEqual([])
    const s = snapshot(WASM, pdEngineText(r.next!)), k = `${t.art}#${t.track}`
    expect({ ...s, objects: s.objects.map(([x, ok]) => [x.replace(/\s+/g, ' '), ok]) }).toEqual({ ...ref[k]!, objects: ref[k]!.objects.map(([x, ok]) => [x.replace(/\s+/g, ' '), ok]) })
  })
})

describe('쉼표·폭·못 옮기는 문장', () => {
  it('상자 안 쉼표 = \\, · 끝 , f N = 폭 · 선 그대로', () => {
    expect(flatToSource('obj 10 10 expr min(1, max(0, $f1)); obj 10 40 print m, f 12; connect 0 0 1 0;').text)
      .toBe('#N canvas 0 50 450 300 12;\n#X obj 10 10 expr min(1 \\, max(0 \\, \\$f1));\n#X obj 10 40 print m, f 12;\n#X connect 0 0 1 0;\n')
  })
  it('disconnect·coords가 있는 평평한 글은 옮기지 않음(그대로 · 이유)', () => {
    const r = migratePdStore({ patch: 'obj 10 10 osc~ 1; obj 10 40 dac~; connect 0 0 1 0; disconnect 0 0 1 0;' })!
    expect(r.next).toBeNull(); expect(r.why).toMatch(/disconnect/)
  })
  it('옛 실행 글 판 1(rt 없음) → 지금 판(정본 그대로) · 이미 새 꼴이면 아무것도 안 함', () => {
    const src = '#N canvas 0 50 450 300 12;\n#X obj 10 10 r go;\n#N canvas 0 50 450 300 inner 0;\n#X obj 10 10 inlet;\n#X restore 10 40 pd inner;\n#X connect 0 0 1 0;\n'
    const r = migratePdStore({ patch: pdRuntimeV1(src).text, source: src })!
    expect(r.from).toBe('rt1'); expect(r.next!.source).toBe(src); expect(r.next!.rt).toBe(2)
    expect(migratePdStore(r.next!)).toBeNull()
  })
})

describe('작품을 열 때 자동 이전: 한 거래 · Ctrl+Z 한 번에 옛 꼴(바이트 같음) · 다시 열어도 한 번만', () => {
  it('tidewell(Pd 트랙 1)', () => {
    const text = readFileSync(resolve(ART, 'tidewell/project/tidewell.cw.json'), 'utf8')
    const p = parseProject(text); if (!p.ok) throw new Error(JSON.stringify(p.error))
    const before = serializeProject(p.document)
    const store = createDocumentStore(p.document), notes: string[] = []
    expect(pdMigrateOnOpen(store, (t) => notes.push(t))).toBe(1)
    const doc = store.getSnapshot().document
    const t = doc.music!.tracks.find((x) => x.pd)!
    expect(t.pd!.source).toMatch(/^#N canvas/); expect(t.pd!.rt).toBe(2)
    expect(notes[0]).toMatch(/새 꼴\(\.pd 정본\)로 옮겼어요 — 소리·구조 같음 · 실행 취소 한 번이면 옛 꼴/)
    expect(parseProject(serializeProject(doc)).ok, '옮긴 작품도 저장·다시 열기 됨').toBe(true)
    expect(pdMigrate(doc.music!).done, '두 번째는 할 것 없음').toEqual([])
    store.undo()
    expect(serializeProject(store.getSnapshot().document), 'Ctrl+Z 한 번 = 옛 꼴 그대로').toBe(before)
  })
})

// RUE P2 검토 P2-2: 옮기기 전(평평한 길)과 옮긴 뒤(정본 길)가 **같은 엔진에서 같은 일을 하는지** — 구조 대조가 못 보는 뜻(달러 해석·적재 사건)
describe('옮기기 전후 뜻 같음(진짜 wasm · 같은 입력 보냄)', () => {
  const MOD = new (globalThis as any).WebAssembly.Module(WASM)
  const run = (text: string, sends: string[]) => {
    const e = pdEngine(MOD, 48000); e.fudi(text); e.fudi('__dsp 1;'); e.render(64); let log = e.log()
    for (const m of sends) { e.fudi(m); e.render(64); log += e.log() }
    return { log, objs: JSON.parse(e.graph()).objects.map((o: { text: string }) => o.text) as string[] }
  }
  const same = (flat: string, sends: string[]) => {
    const r = migratePdStore({ patch: flat })!; expect(r.next, r.why).not.toBeNull()
    const a = run(flat, sends), b = run(pdEngineText(r.next!), sends)
    expect(b.log).toBe(a.log); expect(b.objs).toEqual(a.objs); return a
  }
  it('[msg $1 5]에 3을 보냄 · [msg symbol $1] — 맨 $는 살아 있는 달러로 남음(고치기 전: $1 범위 밖 오류 + 0 5)', () => {
    const a = same('obj 10 10 r go; msg 10 40 $1 5; obj 10 70 print m; connect 0 0 1 0; connect 1 0 2 0;', ['__send go 3;'])
    expect(a.log).toMatch(/m: 3 5/)
    same('obj 10 10 r go; msg 10 40 symbol $1; obj 10 70 print s; connect 0 0 1 0; connect 1 0 2 0;', ['__send go abc;'])
  })
  it('[f $0]·[r $0-x] — $0가 상자 글에서 굳지 않고(\\$0 보존) 같은 일', () => {
    const r = migratePdStore({ patch: 'obj 10 10 r $0-x; obj 10 40 print z; connect 0 0 1 0;' })!
    expect(r.next!.source).toContain('\\$0-x')
    same('obj 10 10 r $0-x; obj 10 40 print z; connect 0 0 1 0;', ['__send 1003-x 1;'])
  })
  it('[loadbang]·[loadmess]·[init]이 (하위 패치 안에도) 있으면 옮기지 않고 이유(안전 기본값 PD_MIGRATE_LOADBANG=keep) · 알림에 이유', () => {
    expect(PD_MIGRATE_LOADBANG).toBe('keep')
    for (const flat of ['obj 10 10 loadbang; obj 10 40 print lb; connect 0 0 1 0;', 'obj 10 10 loadmess 5; obj 10 40 print lb; connect 0 0 1 0;']) {
      const r = migratePdStore({ patch: flat })!; expect(r.next).toBeNull(); expect(r.why).toMatch(/loadbang/)
    }
    const a = run('obj 10 10 loadbang; obj 10 40 print lb; connect 0 0 1 0;', []), b = run(pdEngineText((withSource({ patch: '' } as never, '#N canvas 0 50 450 300 12;\n#X obj 10 10 loadbang;\n#X obj 10 40 print lb;\n#X connect 0 0 1 0;\n') as { ok: true; store: never }).store), [])
    expect(a.log).not.toMatch(/lb: bang/); expect(b.log, '이 차이가 옮기지 않는 이유').toMatch(/lb: bang/)
    const notes: string[] = [], p = createSeedProject(), t = addTrack(p.music!, 'empty', (x: string) => `${x}lb`).music
    const doc = { ...p, music: { ...t, tracks: t.tracks.map((x, i) => (i === t.tracks.length - 1 ? { ...x, pd: { patch: 'obj 10 10 loadbang; obj 10 40 print lb; connect 0 0 1 0;' } } : x)) } }
    const store = createDocumentStore(doc); expect(pdMigrateOnOpen(store, (m) => notes.push(m))).toBe(0)
    expect(notes.join(' ')).toMatch(/loadbang/)
    expect(store.getSnapshot().canUndo, '옮긴 것이 없으니 되돌릴 칸도 없음').toBe(false)
  })
})
