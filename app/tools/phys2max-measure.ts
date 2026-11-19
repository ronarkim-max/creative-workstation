/**
 * PHYS-TO-MAX-01 측정 — 새로 만든 Blender 장면(integrations/blender-embed/phys_scenes.py)의 Simulation Zone 물리를 읽어(gn_sim_read.py read)
 * 새 .maxpat(gen~ history 되먹임)으로 다시 짓고, 세 값을 프레임(=샘플)마다 견준다:
 *   (가) 진짜 Blender 5.3.0이 프레임을 차례로 밟아 계산한 메시 높이(gn_sim_read.py run)
 *   (나) 읽은 상태 방정식을 그대로 돌린 값(runSystem)
 *   (다) 지은 .maxpat을 다시 파싱해 gen 상자를 선 따라 돈 Max 뜻 모형(simulateGenMaxpat — RECONSTRUCTED · 실제 Max 실행 아님)
 * 받지 않아야 하는 장면 5개는 미리 적은 이유 낱말로 거절되는지 본다.
 *
 * 쓰기:
 *   node tools/phys2max-measure-entry.ts --blender /usr/local/bin/python3 [--frames 240] [--fixture-out src/loop/phys-to-max.fixture.json] [--maxpat-dir <dir>] [--out <json>]
 *   (--blender 없으면 저장된 fixture — 진짜 Blender가 이전에 읽고 계산한 값 — 로만 잰다)
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readSimPhysics, runSystem, simulateGenMaxpat, systemToMaxpat, type SimRead } from '../src/loop/phys-to-max.ts'

const HERE = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const SCENES = HERE('../../integrations/blender-embed/phys_scenes.py'), READER = HERE('../../integrations/blender-embed/gn_sim_read.py')
export const FIXTURE = HERE('../src/loop/phys-to-max.fixture.json')

/** 미리 적은 정답: 옮길 장면과 x 값들 · 거절할 장면과 이유에 있어야 할 낱말 */
export const EXPECT: Record<string, { moved: true; xs: (number | null)[] } | { moved: false; why: string }> = {
  spring: { moved: true, xs: [null] },
  fall: { moved: true, xs: [null] },
  pendulum: { moved: true, xs: [null] },
  driven: { moved: true, xs: [0, 0.3, -0.5] },
  coupled: { moved: true, xs: [null] },
  leaky: { moved: true, xs: [null] },
  routed: { moved: true, xs: [null] },
  cloth: { moved: false, why: 'Cloth 모디파이어' },
  rigid: { moved: false, why: '리지드바디' },
  per_point: { moved: false, why: '점마다 다른 물리' },
  vector_state: { moved: false, why: '벡터' },
  random_kick: { moved: false, why: '무작위' },
}

export interface Capture { blender: string; frames: number; madeBy: string; scenes: Record<string, { read: SimRead; runs: { x: number | null; values: number[] }[] }> }

/** 진짜 Blender: 장면 짓기 → 읽기 → 프레임 1..N 값 */
export function capture(py: string, N: number): Capture {
  const dir = mkdtempSync(join(tmpdir(), 'cw-phys-'))
  const opt = { encoding: 'utf8' as const, stdio: ['ignore', 'pipe', 'pipe'] as ['ignore', 'pipe', 'pipe'], timeout: 600_000, maxBuffer: 64 << 20 }
  execFileSync(py, [SCENES, dir], opt)
  const scenes: Capture['scenes'] = {}
  let blender = ''
  for (const [name, ex] of Object.entries(EXPECT)) {
    const blend = join(dir, `${name}.blend`)
    const rl = execFileSync(py, [READER, 'read', blend], opt).split('\n').find((l) => l.startsWith('CW_SIM_READ ')); if (!rl) throw new Error(`${name}: 읽기 답 없음`)
    const read = JSON.parse(rl.slice(12)) as SimRead; blender = read.blender
    const runs: { x: number | null; values: number[] }[] = []
    if (ex.moved) for (const x of ex.xs) {
      const t = execFileSync(py, [READER, 'run', blend, String(N), x === null ? '-' : String(x)], opt).split('\n').find((l) => l.startsWith('CW_SIM_RUN ')); if (!t) throw new Error(`${name}: 실행 답 없음`)
      runs.push({ x, values: (JSON.parse(t.slice(11)) as { values: number[] }).values })
    }
    scenes[name] = { read, runs }
  }
  return { blender, frames: N, madeBy: 'integrations/blender-embed/phys_scenes.py(개발 에이전트가 손으로 적은 장면) → gn_sim_read.py read/run(진짜 bpy)', scenes }
}

const diff = (a: readonly number[], b: readonly number[]) => (a.length === b.length ? a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0) : Infinity)
const peak = (a: readonly number[]) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
const r = (v: number, d = 9) => Number(v.toPrecision(d))

export function measure(cap: Capture, maxpatDir?: string) {
  const cases = Object.entries(EXPECT).map(([name, ex]) => {
    const sc = cap.scenes[name]; if (!sc) throw new Error(`${name} 기록 없음`)
    const rd = readSimPhysics(sc.read)
    if (!rd.ok) return { name, moved: false, why: rd.why, at: rd.at ?? null, asExpected: !ex.moved && rd.why.includes(ex.why) }
    const mp = systemToMaxpat(rd.sys, name)
    if (maxpatDir) { mkdirSync(maxpatDir, { recursive: true }); writeFileSync(join(maxpatDir, `${name}.maxpat`), mp.text) }
    const runs = sc.runs.map((run) => {
      const N = run.values.length, x = run.x ?? 0
      const eq = runSystem(rd.sys, N, x), mx = simulateGenMaxpat(mp.text, Array(N).fill(x))
      if (!Array.isArray(mx)) throw new Error(`${name}: ${mx.error}`)
      const pk = peak(run.values)
      return { x: run.x, frames: N, peak: r(pk, 6), blenderVsMax: r(diff(run.values, mx), 4), blenderVsMaxRel: r(diff(run.values, mx) / (pk || 1), 4), eqVsMax: diff(eq, mx), blenderVsEq: r(diff(run.values, eq), 4), head: run.values.slice(0, 6).map((v) => r(v, 7)), moves: diff(run.values, Array(N).fill(run.values[0])) > 1e-3 }
    })
    return { name, moved: true, asExpected: ex.moved, states: rd.sys.states.map((s) => s.name), uses: rd.sys.uses, blenderNodes: rd.sys.nodes, genBoxes: mp.genBoxes, equations: rd.sys.text, kept: mp.kept, lost: mp.lost, runs }
  })
  const moved = cases.filter((c) => c.moved), runs = moved.flatMap((c) => ('runs' in c ? c.runs! : []))
  return {
    task: 'PHYS-TO-MAX-01',
    reference: 'Max 쪽 값은 지은 .maxpat을 다시 파싱해 gen~ 상자를 선 따라 돈 Max 뜻 모형(simulateGenMaxpat)이다 — 실제 Max 실행에서 잰 것이 아님(RECONSTRUCTED). Blender 쪽은 진짜 Blender가 프레임을 차례로 밟아 계산한 메시 높이.',
    blender: cap.blender, frames: cap.frames, scenesMadeBy: cap.madeBy,
    summary: {
      scenes: cases.length, moved: moved.length, refused: cases.length - moved.length, asExpected: cases.filter((c) => c.asExpected).length, runs: runs.length,
      maxBlenderVsMax: Math.max(...runs.map((q) => q.blenderVsMax)), maxBlenderVsMaxRel: Math.max(...runs.map((q) => q.blenderVsMaxRel)), maxEqVsMax: Math.max(...runs.map((q) => q.eqVsMax)), allMove: runs.every((q) => q.moves),
    },
    cases,
  }
}

export function main(argv = process.argv.slice(2)) {
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const py = arg('--blender'), N = Number(arg('--frames') ?? 240)
  let cap: Capture
  if (py) { cap = capture(py, N); const fo = arg('--fixture-out'); if (fo) writeFileSync(fo, JSON.stringify(cap) + '\n') }
  else { if (!existsSync(FIXTURE)) throw new Error('fixture 없음 — --blender로 진짜 Blender를 주세요'); cap = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Capture }
  const text = JSON.stringify(measure(cap, arg('--maxpat-dir')), null, 1), out = arg('--out')
  if (out) writeFileSync(out, text + '\n'); else process.stdout.write(text + '\n')
}
