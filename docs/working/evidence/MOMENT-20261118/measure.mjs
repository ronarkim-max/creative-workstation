// MOMENT-01 측정(재현용) — 진짜 Blender(bpy 모듈, 기본 python3)로:
//   A. 순간: 〈2,400박〉 작품의 앞 48박을 실제 잇기(BlendLink)로 돌리며 여섯 박에서 순간을 잡고(그 순간 실제 3D 입력·음악 연주 값·잰 3D 값·장면 상태 지문),
//      "그 순간부터" 갈래를 저장 → 다시 열어 **새 Blender 프로세스**에서 평가한 3D 값·장면 상태 지문과, 그 박부터 그린 소리가 같은지.
//   B. 왕복: Blender 쪽 고침 19가지(bpy로 사람 대신 고쳐 새 파일로 — GUI 사람 조작 아님)를 우리 장면과 비교 → 옮길 수 있는 것은 작품 명령으로 받아
//      사이드카에 보낸 뒤 장면 상태 지문이 고친 파일과 같은지 · 실행 취소로 처음과 같은지 · 못 옮기는 것은 이유가 나오는지.
//      반대쪽(우리 → Blender): 우리 편집 6가지를 저장한 파일을 **다른 Blender 프로세스**가 열어 상태 지문이 같은지.
//   node measure.mjs <새 출력 파일.json>        (환경: CW_BPY_PYTHON = bpy가 깔린 python, 기본 python3)
// 장치·청취·화면은 포함하지 않는다.
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { gunzipSync } from 'node:zlib'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, copyFileSync } from 'node:fs'
import { parseProject, serializeProject } from '../../../../app/src/model/format.ts'
import { MUSIC_PPQ } from '../../../../app/src/model/music.ts'
import { interfaceEdits } from '../../../../app/src/model/blend.ts'
import { createDocumentStore } from '../../../../app/src/model/history.ts'
import { BlendLink, musicPerformCopy } from '../../../../app/src/loop/blend-link.ts'
import { adoptOps, changeTally, momentBranch, momentRecord, stateDiff } from '../../../../app/src/loop/blend-moment.ts'
import { MusicPlayer } from '../../../../app/src/loop/music-player.ts'
import { musicDsp } from '../../../../app/src/worklets/music-dsp.ts'
import { driveDsp } from '../../../../app/src/worklets/drive-dsp.ts'
import { masterDsp } from '../../../../app/src/worklets/master-dsp.ts'
import { rackKernel } from '../../../../app/src/worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../../../../app/src/worklets/rack-impls.ts'

const outFile = process.argv[2]
if (!outFile || existsSync(outFile)) throw Error('새 출력 파일 이름을 주세요(있는 파일은 덮어쓰지 않음).')
const PY = process.env.CW_BPY_PYTHON || 'python3'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const SIDECAR = here('../../../../integrations/blender_sidecar.py'), HUMAN = here('./human_edit.py')
const tmp = mkdtempSync(join(tmpdir(), 'renat-moment-'))
const scene = join(tmp, 'scene.blend')
writeFileSync(scene, gunzipSync(readFileSync(here('../LINK-PERFORMANCE-20261118/scene.blend.gz'))))
const parsed = parseProject(readFileSync(here('../LINK-PERFORMANCE-20261118/2400-beats.json'), 'utf8'))
if (!parsed.ok) throw Error(parsed.error.message)
const doc = parsed.document
const nodeId = Object.keys(doc.composition.nodes).find((k) => doc.composition.nodes[k].blend)
const MEASURES = ['area', 'bbox-height', 'vertex-count']
const rate = 24000, framesPerBeat = rate * 60 / doc.music.bpm
const children = []

function sidecar() {
  const child = spawn(PY, [SIDECAR, '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] }); children.push(child)
  const pending = new Map(); let ready, note = ''
  const boot = new Promise((r) => { ready = r })
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (!line.startsWith('CWJ ')) return
    const r = JSON.parse(line.slice(4))
    if (r.id === 0 && typeof r.note === 'string' && r.note.startsWith('ready')) { note = r.note; ready(); return }
    pending.get(r.id)?.(r); pending.delete(r.id)
  })
  let id = 0
  const send = (req) => new Promise((done) => { pending.set(req.id, done); child.stdin.write(JSON.stringify(req) + '\n') })
  const ask = (body, gen) => send({ ...body, id: 1_000_000 + ++id, gen })
  const must = async (body, gen) => { const r = await ask(body, gen); if (!r.ok) throw Error(`${body.type}: ${r.error}`); return r }
  return { boot: boot.then(() => note), send, ask, must }
}
const measured = (r) => Object.fromEntries(r.measures.map((m) => [`${m.object}:${m.name}`, m.value]))
const maxDiff = (a, b) => Math.max(0, ...Object.keys({ ...a, ...b }).map((k) => Math.abs((a[k] ?? NaN) - (b[k] ?? NaN))))
function renderBeat(music, tick) {
  const player = new MusicPlayer(rate, () => musicDsp(rate, 0, (h) => rackKernel(h, RACK_IMPLS), masterDsp, driveDsp))
  player.play(music, tick, 0)
  const L = new Float32Array(128), R = new Float32Array(128), out = new Float32Array(framesPerBeat)
  for (let i = 0; i < out.length; i += 128) { const n = Math.min(128, out.length - i); player.process(L, R, n, i); for (let j = 0; j < n; j++) out[i + j] = (L[j] + R[j]) * 0.5 }
  return out
}
const pcmDiff = (a, b) => { let m = 0, e = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > m) m = d; e += a[i] * a[i] } return { max: m, rms: Math.sqrt(e / a.length) } }

const result = { blender: '', scene: 'LINK-PERFORMANCE-20261118/scene.blend.gz', work: 'LINK-PERFORMANCE-20261118/2400-beats.json', moments: [], roundTrip: { fromBlender: [], toBlender: [] }, totals: {} }
try {
  // ---------------- A. 순간
  const A = sidecar(); result.blender = await A.boot
  const gen = { work: 'concert', seq: 1 }
  await A.must({ type: 'open', path: scene }, gen)
  const node = doc.composition.nodes[nodeId], links = node.blend.links, music = doc.music
  const paramOf = new Map(node.blend.exposed.map((x) => [`${x.ref.object}\u0000${x.input}`, x.param]))
  const driven = new Map(node.params.map((p) => [p.id, p.base]))
  const overrides = new Map(); let ms = 0, evaluated
  const send = async (req) => {
    if (req.type === 'edit') for (const e of req.edits) if (e.op === 'set-interface') { const p = paramOf.get(`${e.ref.object}\u0000${e.input}`); if (p) driven.set(p, e.value) }
    return A.send(req)
  }
  const driver = new BlendLink(links, { gen: () => gen, nowMs: () => ms, send, onEvaluated: () => evaluated(), onMusicParam: (t, v) => overrides.set(`${t.trackId}:${t.moduleId}:${t.param}`, { ...t, value: v }) }, { minIntervalMs: 0, musicMinIntervalMs: 0 })
  const AT = [6, 13, 21, 29, 37, 45]
  const caught = []
  for (let beat = 0; beat <= 48; beat++) {
    ms = beat * 60000 / music.bpm
    const done = new Promise((r) => { evaluated = r })
    driver.feedMusic(music, beat * MUSIC_PPQ); driver.tick()
    await Promise.race([done, new Promise((_, no) => setTimeout(() => no(Error('평가 없음 ' + beat)), 20000))])
    if (!AT.includes(beat)) continue
    const ev = await A.must({ type: 'evaluate', measures: MEASURES }, gen)
    const st = await A.must({ type: 'state' }, gen)
    const rec = momentRecord({ id: `m-${beat}`, label: `${beat}박`, tick: beat * MUSIC_PPQ, beat, inputs: new Map(driven), music: [...overrides.values()], measures: ev.measures, sceneHash: st.hash, edits: node.blend.edits.length, note: '측정 스크립트가 잡음(앱 단추와 같은 값: 잇기가 보낸 입력·음악 값 + 평가 + state)' })
    const sound = renderBeat(musicPerformCopy(music, overrides), beat * MUSIC_PPQ)
    caught.push({ rec, sound })
  }
  // 갈래 저장 → 다시 열기 → 새 Blender 프로세스
  const C = sidecar(); await C.boot
  let seq = 10
  for (const { rec, sound } of caught) {
    const br = momentBranch(doc, nodeId, rec); if (!br.ok) throw Error(br.why)
    const text = serializeProject(br.project), back = parseProject(text); if (!back.ok) throw Error(back.error.message)
    const bn = back.document.composition.nodes[nodeId]
    const g2 = { work: 'branch', seq: ++seq }
    await C.must({ type: 'open', path: scene }, g2)
    const edits = [...bn.blend.edits.map((e) => e.edit), ...interfaceEdits(bn, (pid) => bn.params.find((q) => q.id === pid).base)]
    if (edits.length) await C.must({ type: 'edit', edits }, g2)
    const ev = await C.must({ type: 'evaluate', measures: MEASURES }, g2), st = await C.must({ type: 'state' }, g2)
    const again = renderBeat(back.document.music, rec.tick), d = pcmDiff(sound, again)
    // 대조군: 그 순간 값을 굳히지 않은 원래 작품(작품 값)으로 같은 박부터 — 잡은 값이 정말 결과를 바꾸는지
    const plain = pcmDiff(sound, renderBeat(doc.music, rec.tick)).max
    const g3 = { work: 'plain', seq: ++seq }; await C.must({ type: 'open', path: scene }, g3)
    await C.must({ type: 'edit', edits: interfaceEdits(node, (pid) => node.params.find((q) => q.id === pid).base) }, g3)
    const plainMeasures = measured(await C.must({ type: 'evaluate', measures: MEASURES }, g3))
    const want = Object.fromEntries(rec.measures.map((m) => [`${m.object}:${m.name}`, m.value]))
    result.moments.push({ beat: rec.beat, inputs: rec.inputs, music: rec.music.map((m) => ({ param: `${m.trackId}·${m.moduleId}·${m.param}`, value: m.value })), measuredAtMoment: want, reopened: measured(ev),
      maxMeasureDiff: maxDiff(want, measured(ev)), sceneHashSame: st.hash === rec.sceneHash, branchBytes: text.length, skipped: br.skipped, sound: { frames: sound.length, maxSampleDiff: d.max, rms: d.rms, controlWithoutMomentMaxDiff: plain }, controlWithoutMomentMeasureDiff: maxDiff(want, plainMeasures) })
  }
  const distinct = new Set(result.moments.map((m) => JSON.stringify(m.measuredAtMoment))).size

  // ---------------- B. 왕복
  const KINDS = ['interface-value', 'node-input', 'node-input-vector', 'link-remove', 'link-add', 'location', 'rotation', 'scale', 'several',
    'node-add', 'node-remove', 'node-mute', 'node-setting', 'modifier-add', 'modifier-toggle', 'material', 'object-add', 'visibility', 'parent']
  const B = sidecar(); await B.boot // 고친 파일을 따로 여는 다른 Blender 프로세스(결과 대조)
  for (const kind of KINDS) {
    const edited = join(tmp, `edited-${kind}.blend`)
    execFileSync(PY, [HUMAN, scene, edited, kind], { stdio: 'pipe' })
    const g = { work: 'trip', seq: ++seq }
    await A.must({ type: 'open', path: scene }, g)
    const store = createDocumentStore(structuredClone(doc))
    const n0 = store.getSnapshot().document.composition.nodes[nodeId]
    await A.must({ type: 'edit', edits: interfaceEdits(n0, (pid) => n0.params.find((q) => q.id === pid).base) }, g)
    const mine = await A.must({ type: 'state' }, g), theirs = await A.must({ type: 'state', path: edited }, g)
    const ch = stateDiff(mine.state, theirs.state, n0.blend.exposed), { ops, left } = adoptOps(nodeId, ch)
    const row = { kind, changes: ch.map((c) => ({ kind: c.kind, where: c.where, adopted: !!c.adopt, why: c.why })), tally: changeTally(ch), adoptedOps: ops.length, left: left.length }
    if (ops.length) {
      const r = store.dispatch({ id: `adopt-${kind}`, label: 'Blender에서 고친 것 받아들이기', origin: 'user', ops }); if (!r.ok) throw Error(r.error.message)
      const n1 = store.getSnapshot().document.composition.nodes[nodeId]
      const send1 = [...n1.blend.edits.map((e) => e.edit), ...interfaceEdits(n1, (pid) => n1.params.find((q) => q.id === pid).base)]
      await A.must({ type: 'edit', edits: send1 }, g)
      const after = await A.must({ type: 'state' }, g)
      const evA = await A.must({ type: 'evaluate', measures: MEASURES }, g)
      const gb = { work: 'blender-side', seq: ++seq }; await B.must({ type: 'open', path: edited }, gb)
      const evB = await B.must({ type: 'evaluate', measures: MEASURES }, gb)
      row.afterAdoptSameAsBlender = after.hash === theirs.hash
      row.measureDiffVsBlender = maxDiff(measured(evA), measured(evB))
      // 실행 취소: 되돌리는 짝을 거꾸로 보내고 param 값을 돌림
      const inv = n1.blend.edits.slice(n0.blend.edits.length).map((e) => e.inverse).reverse()
      store.undo()
      const n2 = store.getSnapshot().document.composition.nodes[nodeId]
      await A.must({ type: 'edit', edits: [...(inv.length ? inv : []), ...interfaceEdits(n2, (pid) => n2.params.find((q) => q.id === pid).base)] }, g)
      row.undoSameAsBefore = (await A.must({ type: 'state' }, g)).hash === mine.hash
      row.undoDocumentSame = serializeProject(store.getSnapshot().document) === serializeProject(doc)
    } else {
      row.afterAdoptSameAsBlender = false
      row.everyLeftHasReason = left.every((c) => typeof c.why === 'string' && c.why.length > 0)
      row.sceneUntouched = (await A.must({ type: 'state' }, g)).hash === mine.hash
    }
    result.roundTrip.fromBlender.push(row)
  }
  // 우리 → Blender
  const OURS = [
    ['interface-value', [{ op: 'set-interface', ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }, input: 'Spread', value: 0.73 }]],
    ['node-input', [{ op: 'set-input', ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }, node: 'Leaf', socket: 4, value: 1.6 }]],
    ['link-remove', [{ op: 'unlink', ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }, from: { node: 'SpreadMul', socket: 'Value', dir: 'out', index: 0 }, to: { node: 'Lift', socket: 'Z', dir: 'in', index: 2 } }]],
    ['link-add', [{ op: 'link', ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }, from: { node: 'Separate XYZ', socket: 'Y', dir: 'out', index: 1 }, to: { node: 'LeafGrow', socket: 'Value', dir: 'in', index: 2 } }]],
    ['transform', [{ op: 'set-transform', object: 'Branches', what: 'location', value: [0.5, -1, 0.25] }, { op: 'set-transform', object: 'Fast', what: 'rotation', value: [0, 0.3, 0] }, { op: 'set-transform', object: 'Fast', what: 'scale', value: [0.5, 0.5, 2] }]],
    ['several', [{ op: 'set-interface', ref: { object: 'Fast', modifier: 'GeometryNodes', group: 'CW_Branches' }, input: 'Spread', value: 0.2 }, { op: 'set-input', ref: { object: 'Fast', modifier: 'GeometryNodes', group: 'CW_Branches' }, node: 'Grid', socket: 2, value: 6 }, { op: 'set-transform', object: 'Fast', what: 'location', value: [3, 1, 0] }]],
  ]
  for (const [kind, edits] of OURS) {
    const g = { work: 'ours', seq: ++seq }, saved = join(tmp, `ours-${kind}.blend`), work = join(tmp, `work-${kind}.blend`)
    copyFileSync(scene, work)
    await A.must({ type: 'open', path: work }, g)
    await A.must({ type: 'edit', edits }, g)
    const ours = await A.must({ type: 'state' }, g), evA = await A.must({ type: 'evaluate', measures: MEASURES }, g)
    await A.must({ type: 'save', path: saved }, g)
    const gb = { work: 'blender-reads', seq: ++seq }
    await B.must({ type: 'open', path: saved }, gb)
    const st = await B.must({ type: 'state' }, gb), evB = await B.must({ type: 'evaluate', measures: MEASURES }, gb)
    result.roundTrip.toBlender.push({ kind, edits: edits.length, blenderStateSame: st.hash === ours.hash, measureDiff: maxDiff(measured(evA), measured(evB)) })
  }
  const fb = result.roundTrip.fromBlender
  const sup = fb.filter((r) => r.adoptedOps > 0), uns = fb.filter((r) => r.adoptedOps === 0)
  result.totals = {
    moments: result.moments.length, momentsSameScene: result.moments.filter((m) => m.sceneHashSame).length, momentsMaxMeasureDiff: Math.max(...result.moments.map((m) => m.maxMeasureDiff)),
    momentsMaxSampleDiff: Math.max(...result.moments.map((m) => m.sound.maxSampleDiff)), distinctMomentMeasures: distinct,
    controlMinSampleDiff: Math.min(...result.moments.map((m) => m.sound.controlWithoutMomentMaxDiff)), controlMinMeasureDiff: Math.min(...result.moments.map((m) => m.controlWithoutMomentMeasureDiff)),
    fromBlenderKinds: fb.length, adoptedKinds: sup.length, adoptedSameAsBlender: sup.filter((r) => r.afterAdoptSameAsBlender).length, adoptedMaxMeasureDiff: Math.max(...sup.map((r) => r.measureDiffVsBlender)),
    undoBack: sup.filter((r) => r.undoSameAsBefore && r.undoDocumentSame).length, refusedKinds: uns.length, refusedWithReason: uns.filter((r) => r.everyLeftHasReason && r.sceneUntouched && r.changes.length > 0).length,
    toBlender: result.roundTrip.toBlender.length, toBlenderSame: result.roundTrip.toBlender.filter((r) => r.blenderStateSame && r.measureDiff === 0).length,
  }
  writeFileSync(outFile, JSON.stringify(result, null, 1))
  console.log(JSON.stringify(result.totals))
} finally {
  for (const c of children) { try { c.stdin.write('{"type":"quit"}\n'); c.stdin.end() } catch { /* */ } setTimeout(() => { try { c.kill() } catch { /* */ } }, 3000).unref() }
  rmSync(tmp, { recursive: true, force: true })
}
