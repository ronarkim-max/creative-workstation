// RUE P2 — 옛 작품 Pd 트랙 자동 이전 + 되돌림(PD 계획 §8 P2 수용 기준) · D1-T08(기존 작품 회귀 없음).
// 등급: 진짜 wasm(앱 커널) · 기준 = 1차 wasm(d7077321)으로 만든 예제 지문(tools/fixtures/d1-examples-r1.json) · 진짜 작품 열기(parseProject)·문서 저장소(Undo).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { examplePdTracks, FIXTURE, snapshot, ART } from './pd-d1-examples.ts'
import { flatToSource, migratePdStore, pdMigrate } from '../src/model/pd-migrate.ts'
import { pdEngineText } from '../src/model/pd-defs-run.ts'
import { parseProject, serializeProject } from '../src/model/format.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { pdMigrateOnOpen } from '../src/app/pd-migrate-open.ts'
import { pdProblems } from '../src/model/music-pd.ts'
import { pdStoreProblems } from '../src/model/pd-defs.ts'
import { pdRuntimeV1 } from '../src/model/pd-runtime-v1.ts'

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
      .toBe('#N canvas 0 50 450 300 12;\n#X obj 10 10 expr min(1 \\, max(0 \\, $f1));\n#X obj 10 40 print m, f 12;\n#X connect 0 0 1 0;\n')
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
