/**
 * ART-TIDEWELL-01 통합: 이 작품 파일(tidewell.cw.json)의 고리 1(물방울 박 → Growth)을 64마디 내내 따라가며 **진짜 Blender가 평가한 Crystal 면적**을 잰다.
 * 박 위치마다 앱이 재생 중 하는 것과 같은 계산을 한다: 월드 시간 → 장면 프레임(사이드카 frame — Dissolve·빛·카메라 키가 따라감) ·
 * 잇기 입력(loop/blend-link.ts stepEnvelope + mapRange — 작품의 blend.links 그대로) → set-interface Growth → evaluate Crystal area.
 * 결과(박 · Growth · 면적 · 프레임)를 JSON으로 — WAV 렌더(tools/render_project.ts)가 이 실제 평가값을 Pd [r cw_area]에 넣는다.
 * 한계(정직하게): 실시간 잇기는 평가가 끝나는 대로(약 1~3초마다) 값을 넣고, 여기서는 고른 박 간격(기본 2박)마다 잰다 — 같은 식·다른 표본 간격.
 * 쓰는 법: CW_BLENDER_SIDECAR=<bpy python> node area_track.ts <작품.json> <tidewell.blend> <출력.json> [박 간격=2]
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { mapRange, stepEnvelope } from '../../../../app/src/loop/blend-link.ts'
import type { Project } from '../../../../app/src/model/types.ts'

const HERE = dirname(fileURLToPath(import.meta.url))

export interface AreaSample { beat: number; seconds: number; frame: number; growth: number; area: number; ms: number }

export async function areaTrack(python: string, project: Project, blend: string, stepBeats = 2): Promise<{ samples: AreaSample[]; ms: number }> {
  const node = Object.values(project.composition.nodes).find((n) => n.blend?.links)
  const link = node?.blend?.links?.inputs[0]
  if (!node?.blend || !link || link.source.kind !== 'step-envelope') throw new Error('작품에 박 → GN 잇기가 없음')
  const music = project.music!, bpm = project.timeline?.tempo[0]?.bpm ?? music.bpm
  const car = spawn(python, [resolve(HERE, '../../../blender_sidecar.py'), '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] })
  const waiting = new Map<number, (r: Record<string, unknown>) => void>()
  createInterface({ input: car.stdout! }).on('line', (l) => { if (!l.startsWith('CWJ ')) return; const r = JSON.parse(l.slice(4)) as { id: number }; waiting.get(r.id)?.(r as Record<string, unknown>); waiting.delete(r.id) })
  let id = 0
  const ask = (body: Record<string, unknown>) => new Promise<Record<string, unknown>>((done) => { const n = ++id; waiting.set(n, done); car.stdin!.write(JSON.stringify({ ...body, id: n, gen: { work: 'tw-area', seq: n } }) + '\n') })
  const t0 = Date.now()
  const o = await ask({ type: 'open', path: blend }); if (!o.ok) throw new Error(`열기 실패: ${String(o.error)}`)
  // 작품 편집 기록(이 작품은 0개 — 있으면 같은 순서로)
  if (node.blend.edits.length) { const e = await ask({ type: 'edit', edits: node.blend.edits.map((x) => x.edit) }); if (!e.ok) throw new Error('편집 기록 실패') }
  const src = link.source, samples: AreaSample[] = []
  const end = (music.bars ?? 64) * 4
  for (let beat = 0.25; beat < end; beat += stepBeats) {
    const s0 = Date.now(), seconds = (beat * 60) / bpm
    const f = await ask({ type: 'frame', seconds }); if (!f.ok) throw new Error(`frame 실패: ${String(f.error)}`)
    const growth = mapRange(stepEnvelope(music, src.trackId, Math.round(beat * 3840), src.decayTicks), link.map)
    const e = await ask({ type: 'edit', edits: [{ op: 'set-interface', ref: link.ref, input: link.input, value: growth }] }); if (!e.ok) throw new Error(`edit 실패: ${String(e.error)}`)
    const v = await ask({ type: 'evaluate', objects: ['Crystal'], measures: ['area'] }); if (!v.ok) throw new Error(`evaluate 실패: ${String(v.error)}`)
    const area = ((v.measures as { name: string; object: string; value: number }[]).find((m) => m.name === 'area' && m.object === 'Crystal'))!.value
    samples.push({ beat, seconds, frame: f.frame as number, growth, area, ms: Date.now() - s0 })
  }
  car.stdin!.end(); await new Promise((r) => car.once('exit', r))
  return { samples, ms: Date.now() - t0 }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const py = process.env.CW_BLENDER_SIDECAR; if (!py) throw new Error('CW_BLENDER_SIDECAR(bpy가 깔린 python)가 필요')
  const [proj, blend, out, step] = process.argv.slice(2)
  const r = await areaTrack(py, JSON.parse(readFileSync(proj!, 'utf8')) as Project, resolve(blend!), step ? Number(step) : 2)
  writeFileSync(out!, JSON.stringify(r, null, 1))
  const a = r.samples.map((s) => s.area)
  console.log(JSON.stringify({ samples: r.samples.length, ms: r.ms, areaMin: Math.min(...a), areaMax: Math.max(...a), meanEvalMs: Math.round(r.samples.reduce((x, s) => x + s.ms, 0) / r.samples.length) }))
}
