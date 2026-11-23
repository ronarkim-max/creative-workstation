// SEQ-TYPES-01 · SEQ-OUT-01 진짜 bpy 측정(재현용): MIDI 클립의 음 → 시퀀서 출력(Velocity·Pitch → Blender) → 앱 안 Blender 잇기와 같은 map →
// 진짜 Blender(bpy 모듈)가 평가한 메시 면적. 앱 코드 그대로(SeqOutPlayer · mapRange · blender_sidecar.py), 사본 장면(integrations/blender-embed/examples/solarpunk-branches.blend를 임시 폴더로 복사).
//   node docs/working/evidence/SEQ-TYPES-20261119/measure.mjs <새 출력 파일.json>     (환경: CW_BPY_PYTHON = bpy가 깔린 python, 기본 python3)
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, cpSync } from 'node:fs'
import { emptyMusic, TICKS_PER_BAR } from '../../../../app/src/model/music.ts'
import { addTrack } from '../../../../app/src/model/music-edit.ts'
import { addNotes, addOut, setSeqKind } from '../../../../app/src/model/music-edit-seq.ts'
import { SeqOutPlayer } from '../../../../app/src/loop/seq-out.ts'
import { mapRange } from '../../../../app/src/loop/blend-link.ts'

const outFile = process.argv[2]
if (!outFile || existsSync(outFile)) throw Error('새 출력 파일 이름을 주세요(있는 파일은 덮어쓰지 않음).')
const PY = process.env.CW_BPY_PYTHON || 'python3'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const sidecar = here('../../../../integrations/blender_sidecar.py'), src = here('../../../../integrations/blender-embed/examples/solarpunk-branches.blend')
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')

// 작품: FM 베이스 트랙을 MIDI 클립으로 · 네 음(세기 30 · 60 · 90 · 127, 음높이 40 · 52 · 64 · 76) · 출력 둘(세기 → Blender, 음높이 → Blender)
let n = 0
const id = (p) => `${p}${++n}`
const r = addTrack(emptyMusic(3), 'bass', id)
let m = setSeqKind(r.music, r.trackId, 'clip')
const NOTES = [[0, 30, 40], [960, 60, 52], [1920, 90, 64], [2880, 127, 76]]
m = addNotes(m, r.trackId, NOTES.map(([tick, vel, pitch]) => ({ tick, dur: 480, pitch, vel })), id).music
m = addOut(m, { track: r.trackId, what: 'vel', app: 'blender', name: 'vel', min: 0, max: 1, on: true }, id).music
m = addOut(m, { track: r.trackId, what: 'pitch', app: 'blender', name: 'pitch', min: 0, max: 1, on: true }, id).music
const SPREAD = { inMin: 0, inMax: 1, outMin: 0.05, outMax: 0.95 } // 앱 안 Blender 잇기 map(노출 입력 Spread 0..1 범위 안쪽)

const tmp = mkdtempSync(join(tmpdir(), 'renat-seqbpy-'))
const file = join(tmp, 'solar-copy.blend'); cpSync(src, file)
const before = sha(src)
const child = spawn(PY, [sidecar, '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] })
const pending = new Map(); let ready, blender = ''
const boot = new Promise((res) => { ready = res })
createInterface({ input: child.stdout }).on('line', (line) => {
  if (!line.startsWith('CWJ ')) return
  const x = JSON.parse(line.slice(4))
  if (typeof x.note === 'string' && x.note.startsWith('ready')) { blender = x.note; ready(); return }
  pending.get(x.id)?.(x); pending.delete(x.id)
})
await boot
let rid = 0
const gen = { work: 'seq-bpy', seq: 1 }
const ask = (body) => new Promise((done) => { const i = ++rid; pending.set(i, done); child.stdin.write(JSON.stringify({ ...body, id: i, gen }) + '\n') })
const must = async (body) => { const x = await ask(body); if (!x.ok) throw Error(`${body.type}: ${x.error}`); return x }
const result = { blender, scene: 'solarpunk-branches.blend 사본(앱 예제)', notes: NOTES.map(([tick, vel, pitch]) => ({ tick, vel, pitch })), rows: [], sourceUnchanged: false }
try {
  await must({ type: 'open', path: file })
  const ref = { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }
  const p = new SeqOutPlayer()
  p.reset(0)
  for (const [tick] of NOTES) {
    const msgs = p.advance(m, tick)
    const vel = msgs.find((x) => x.address.endsWith(m.outs[0].id))?.args[0]
    const pitch = msgs.find((x) => x.address.endsWith(m.outs[1].id))?.args[0]
    const spread = mapRange(vel, SPREAD)
    await must({ type: 'edit', edits: [{ op: 'set-interface', ref, input: 'Spread', value: spread }] })
    const ev = await must({ type: 'evaluate', objects: ['Branches'], measures: ['area'] })
    const area = ev.measures.find((x) => x.name === 'area' && x.object === 'Branches')?.value
    result.rows.push({ tick, velOut: vel, pitchOut: pitch, spread, area })
  }
  // 같은 클립을 처음부터 다시 돌리면 같은 면적(결정적)
  const p2 = new SeqOutPlayer(); p2.reset(0)
  const again = []
  for (const [tick] of NOTES) { const v = p2.advance(m, tick).find((x) => x.address.endsWith(m.outs[0].id))?.args[0]; await must({ type: 'edit', edits: [{ op: 'set-interface', ref, input: 'Spread', value: mapRange(v, SPREAD) }] }); again.push((await must({ type: 'evaluate', objects: ['Branches'], measures: ['area'] })).measures.find((x) => x.name === 'area').value) }
  result.repeatSame = again.every((a, i) => Math.abs(a - result.rows[i].area) < 1e-9)
  result.areaRises = result.rows.every((x, i) => i === 0 || x.area > result.rows[i - 1].area)
} finally {
  child.stdin.end(); child.kill()
  result.sourceUnchanged = sha(src) === before
  rmSync(tmp, { recursive: true, force: true })
}
writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n')
console.log(JSON.stringify(result))
