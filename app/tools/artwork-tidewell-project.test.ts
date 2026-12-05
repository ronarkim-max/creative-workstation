/**
 * ART-TIDEWELL-01 통합 — **작품 파일**(integrations/artworks/tidewell/project/tidewell.cw.json) 시험. 등급: unit(진짜 앱 명령·진짜 작품 검사·진짜 앱 음악 엔진 + libpd wasm · Blender 없음).
 * Blender가 든 진짜 종단은 e2e/artwork-tidewell-real.spec.ts(Electron + bpy).
 *  (a) E8 재현: 빌드 글(build_project.ts — 앱 Op만)을 다시 돌리면 저장소의 작품 파일과 바이트까지 같음 · 열기(parse) → 저장(serialize)도 같음
 *  (b) 작품 안에 든 것: 장면 노드(노출 입력 · 사본 이름 = sha256) · 잇기 3줄(범위) · 72 BPM 시간축 · Pd 성장 레인 · TD 밝기 → 법칙 → Max 보내기 · 실행 취소 5칸이면 빈 작품
 *  (c) 고리 5 Pd(이 작업에서 고친 길): 작품의 재생용 음악(loop/play-music.ts — 실시간·WAV가 같은 식)에 레인이 실리고 진짜 Tidewell Pd 패치 소리를 바꿈
 *  (d) 전체 WAV: CW_TIDEWELL_OUT=<폴더> + CW_TIDEWELL_AREA=<area_track.ts 결과>면 64마디 전체를 앱 엔진으로 — Pd [r cw_area]에 **진짜 Blender 평가 면적**(박마다 잰 값)을 넣어
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { playMusicOf } from '../src/loop/play-music.ts'
import { mapRange } from '../src/loop/blend-link.ts'
import { parseProject, serializeProject } from '../src/model/session.ts'
import { meshStep } from '../src/loop/mesh.ts'
import { TICKS_PER_BAR } from '../src/model/music.ts'
import type { Project } from '../src/model/types.ts'
import { wav32 } from '../../integrations/artworks/tidewell/tools/pd_render.ts'
import { AREA_RANGE, BLANKS, buildTidewellProject, MUSIC_FILE, OUT_FILE, SCENE_READ, sha256, type SceneRead } from '../../integrations/artworks/tidewell/project/build_project.ts'

const mod = new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm')))
const scene = JSON.parse(readFileSync(SCENE_READ, 'utf8')) as SceneRead
const fileText = readFileSync(OUT_FILE, 'utf8')
const work = (() => { const r = parseProject(fileText); if (!r.ok) throw new Error('작품 파일을 못 엶'); return r.document })()
const rms = (x: Float32Array) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / Math.max(1, x.length)) }

describe('ART-TIDEWELL-01 작품 파일(Renat Table 프로젝트)', () => {
  it('(a) E8: 빌드 글을 다시 돌리면 저장소의 작품 파일과 바이트까지 같음 · 장면 읽기 지문 = tidewell.blend · 열기 → 저장도 같음', () => {
    expect(scene.file.sha256).toBe(sha256(readFileSync(resolve('../integrations/artworks/tidewell/blender/tidewell.blend'))))
    const r = buildTidewellProject(scene, JSON.parse(readFileSync(MUSIC_FILE, 'utf8')))
    expect(sha256(r.json)).toBe(sha256(fileText))
    expect(serializeProject(work)).toBe(fileText)
  })
  it('(b) 작품 안: 장면 노드 · 잇기 3줄 · 72 BPM · Pd 성장 레인 · TD 밝기 → 법칙 → Max', () => {
    const blend = Object.values(work.composition.nodes).find((n) => n.blend)!
    expect(blend.blend!.asset.copy).toBe(`${scene.file.sha256}.blend`)
    expect(blend.blend!.exposed.map((x) => `${x.ref.object}.${x.input}`)).toEqual(['Crystal.Growth', 'Crystal.Branching', 'Crystal.Dissolve', 'Crystal.Seed', 'Brine.Ripple', 'Cavern.Roughness', 'Cavern.Seed'])
    const l = blend.blend!.links!
    expect(l.inputs.map((x) => [x.input, x.map.outMin, x.map.outMax])).toEqual([['Growth', 0.05, 0.95]])
    expect(l.outputs.map((x) => [x.target.moduleId === 'pd' ? `pd:${x.target.param}` : x.target.param, x.map.inMin, x.map.inMax])).toEqual([['pd:cw_area', AREA_RANGE.inMin, AREA_RANGE.inMax], ['index', AREA_RANGE.inMin, AREA_RANGE.inMax]])
    expect(work.timeline!.tempo).toEqual([{ atBeat: 0, bpm: 72 }])
    expect(work.timeline!.lanes!.map((x) => [x.node.startsWith('pd:'), x.param, x.points.length])).toEqual([[true, 'cw_growth', 7]])
    expect(work.music!.bars).toBe(64); expect(work.music!.tracks).toHaveLength(5)
    // 고리 4 그물: TD 밝기 0.25 → (0.25-0)/(0.5-0) = 0.5 → 0.3 + 0.6·0.5 = 0.6 → Max FDN 크기
    const out = meshStep(work, new Map([['node-tw-td-bright', 0.25]]), 0)
    expect(out.map((o) => [o.binding.program, 'path' in o.binding ? o.binding.path : '', Math.round(o.value * 1e9) / 1e9])).toEqual([['max', '/max/tw_fdn_size', 0.6]])
    expect(BLANKS.length).toBeGreaterThan(0)
  })
  it('(c) 고리 5 Pd: 재생용 음악에 레인이 실리고(실시간·WAV 같은 식) 진짜 Tidewell 패치의 소리를 바꿈 — 레인을 쉬게 하면 다름', () => {
    setPdModule(mod)
    const pm = playMusicOf(work)
    expect(pm.pdLanes).toHaveLength(1)
    expect(pm.pdLanes![0]!.track).toBe(work.music!.tracks.find((t) => t.pd)!.id)
    const range = { from: 132 * 3840, to: 132 * 3840 + TICKS_PER_BAR } // 장 III 안(레인 값 ≈ 0.92)
    const on = renderMusic(pm, { sampleRate: 48000, range })
    const offWork: Project = { ...work, timeline: { ...work.timeline!, lanes: work.timeline!.lanes!.map((x) => ({ ...x, off: true as const })) } }
    const offPm = playMusicOf(offWork); expect(offPm.pdLanes).toBeUndefined()
    const off = renderMusic(offPm, { sampleRate: 48000, range })
    expect(on.stats.missed).toBe(0)
    let d = 0; for (let i = 0; i < on.L.length; i++) d += (on.L[i]! - off.L[i]!) ** 2
    const diff = Math.sqrt(d / on.L.length) / Math.max(1e-9, rms(on.L))
    expect(diff, '레인 → Pd [r cw_growth]가 결정 공명 배음비를 바꿈').toBeGreaterThan(0.01)
    setPdModule(null)
  }, 300_000)
  it('(d) 전체 WAV(CW_TIDEWELL_OUT + CW_TIDEWELL_AREA 있을 때): 작품 그대로 + Pd [r cw_area] = 진짜 Blender 평가 면적(박마다 잰 값 → 작품 잇기 범위)', () => {
    const out = process.env.CW_TIDEWELL_OUT, areaFile = process.env.CW_TIDEWELL_AREA
    if (!out || !areaFile) return
    setPdModule(mod)
    const track = (JSON.parse(readFileSync(areaFile, 'utf8')) as { samples: { beat: number; area: number }[] }).samples
    const link = Object.values(work.composition.nodes).find((n) => n.blend)!.blend!.links!.outputs.find((o) => o.target.moduleId === 'pd')!
    const areaAt = (beat: number) => { if (beat <= track[0]!.beat) return track[0]!.area; for (let i = 1; i < track.length; i++) if (beat <= track[i]!.beat) { const a = track[i - 1]!, b = track[i]!; return a.area + ((b.area - a.area) * (beat - a.beat)) / (b.beat - a.beat) } return track.at(-1)!.area }
    const t0 = Date.now()
    const r = renderMusic(playMusicOf(work), { sampleRate: 48000, tail: 8, pdSends: (tick) => ({ [link.target.param]: mapRange(areaAt(tick / 3840), link.map) }) })
    const ms = Date.now() - t0
    expect(r.stats.missed).toBe(0)
    const wav = wav32(r.L, r.R, 48000)
    writeFileSync(resolve(out, 'tidewell-project-mix.wav'), wav)
    writeFileSync(resolve(out, 'tidewell-project-mix.json'), JSON.stringify({ seconds: r.frames / 48000, renderMs: ms, missed: r.stats.missed, applied: r.stats.applied, clipped: r.stats.clipped, sha256: sha256(wav), areaSamples: track.length }, null, 1))
    setPdModule(null)
  }, 1_800_000)
})
