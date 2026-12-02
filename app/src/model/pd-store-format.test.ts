/**
 * D1 저장 꼴 왕복(등급: unit — 파일 형식 format.ts 진짜 직렬화·읽기). 1차 독립 검토 E2 + 합치기 권고(P1-io 칸과 함께).
 */
import { describe, expect, it } from 'vitest'
import { createSeedProject } from './seed.ts'
import { parseProject, serializeProject } from './format.ts'
import { addTrack } from './music-edit.ts'
import { importDef, withSource, type PdStore } from './pd-defs.ts'
import { PD_RUNTIME_V } from './pd-record.ts'
import type { Project } from './types.ts'

const SRC = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 adc~ 1 2;', '#N canvas 0 50 450 300 inner 0;', '#X obj 10 10 inlet~;', '#X obj 10 40 outlet~;', '#X connect 0 0 1 0;', '#X restore 10 40 pd inner;', '#X obj 10 70 dac~ 1 2 3;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X text 10 100 주석 한글;', ''].join('\n')
function proj(pd: PdStore): { p: Project; id: string } {
  const p = createSeedProject(); let k = 0
  let m = addTrack(p.music, 'empty', (x: string) => `${x}fm${++k}`).music
  m = addTrack(m, 'empty', (x: string) => `${x}fm${++k}`).music
  const id = m.tracks.at(-1)!.id, other = m.tracks.at(-2)!.id
  return { p: { ...p, music: { ...m, tracks: m.tracks.map((t) => (t.id === id ? { ...t, pd: { ...pd, ins: [{ track: other, ch: 0 }, { track: other, ch: 1 }], outs: 3, fx: true } } : t)) } } as Project, id }
}
const pdOf = (doc: Project, id: string) => doc.music!.tracks.find((t) => t.id === id)!.pd as PdStore & { ins?: unknown; outs?: number; fx?: boolean }

describe('D1 저장 꼴 · 파일 왕복', () => {
  const im = importDef([], 'voice', '#N canvas 0 0 10 10 12;\n#X obj 1 1 inlet;\n', '/ext/voice.pd')
  if (!im.ok) throw new Error(im.why)
  const w = withSource({ patch: '', defs: im.defs, use: { voice: 1 } }, SRC)
  if (!w.ok) throw new Error(w.why)
  it('정본·정의(sha)·판 고정·실행 글 판 + P1-io 입력·출력·효과 표지가 저장·읽기에서 그대로', () => {
    const { p, id } = proj(w.store)
    const r = parseProject(serializeProject(p))
    expect(r.ok).toBe(true)
    const pd = pdOf((r as { ok: true; document: Project }).document, id)
    expect(pd.source).toBe(SRC); expect(pd.rt).toBe(PD_RUNTIME_V); expect(pd.use).toEqual({ voice: 1 }); expect(pd.defs![0]!.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(pd.outs).toBe(3); expect(pd.fx).toBe(true); expect(pd.ins).toHaveLength(2)
    expect(pd.patch).toBe(w.store.patch)
  })
  it('E2: 옛 판(rt 없음 = 판 1) 실행 글로 저장된 작품도 열림 — patch는 그대로(뜻이 몰래 바뀌지 않음)', () => {
    const v1 = 'obj 10 10 adc~ 1 2;\nobj 10 40 pd inner;\n__send pd-inner obj 10 10 inlet~;\n__send pd-inner obj 10 40 outlet~;\n__send pd-inner connect 0 0 1 0;\nobj 10 70 dac~ 1 2 3;\ntext 10 100 U+C8FCU+C11D U+D55CU+AE00;\nconnect 0 0 1 0;\nconnect 1 0 2 0;'
    const { p, id } = proj({ patch: v1, source: SRC, defs: im.defs, use: { voice: 1 } })
    const r = parseProject(serializeProject(p))
    expect(r.ok ? '' : JSON.stringify((r as { error: unknown }).error).slice(0, 200)).toBe('')
    expect(pdOf((r as { ok: true; document: Project }).document, id).patch).toBe(v1)
  })
  it('지금 판(rt = 2)인데 patch가 정본의 실행 글과 다르면(누가 몰래 고침) 그 작품은 거절(이유)', () => {
    const { p, id } = proj(w.store)
    const j = JSON.parse(serializeProject(p)) as { music: { tracks: { id: string; pd: { patch: string } }[] } }
    const t = j.music.tracks.find((x) => x.id === id)!; t.pd.patch = t.pd.patch.replace('dac~ 1 2 3', 'dac~ 1 2')
    const r = parseProject(JSON.stringify(j))
    expect(r.ok).toBe(false)
    expect(JSON.stringify((r as { error: unknown }).error)).toMatch(/실행 글과 달라요/)
  })
})
