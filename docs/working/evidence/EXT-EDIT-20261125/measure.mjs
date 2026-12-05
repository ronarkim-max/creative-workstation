// EXT-EDIT-IN-01 측정(재현용) — 진짜 Blender(bpy 모듈, 기본 python3)로 "Blender에서 직접 고친 .blend 받아들이기"를 종류마다:
//   바탕 장면(human_edit.py prepare) → 고친 파일(human_edit.py <kind>) → 앱과 같은 길(사이드카 state 둘 → stateDiff → adoptResolve(사이드카 invert partial)
//   → 작품 명령 한 칸 → 사이드카 edit) → 장면 상태 지문이 고친 파일과 같은지 · 다른 Blender 프로세스로 연 고친 파일과 3D 값 차 · 실행 취소 뒤 처음과 같은지.
//   못 옮기는 종류는 줄마다 이유가 있는지 · 장면이 안 바뀌었는지.
//   node measure.mjs <새 출력 파일.json>        (환경: CW_BPY_PYTHON = bpy가 깔린 python, 기본 python3)
// GUI 사람 조작이 아니다(bpy가 대신 — human_edit.py 머리말). 장치·화면은 포함하지 않는다.
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { gunzipSync } from 'node:zlib'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { parseProject, serializeProject } from '../../../../app/src/model/format.ts'
import { interfaceEdits } from '../../../../app/src/model/blend.ts'
import { createDocumentStore } from '../../../../app/src/model/history.ts'
import { adoptResolve, changeTally, stateDiff } from '../../../../app/src/loop/blend-edit-in.ts'

const outFile = process.argv[2]
if (!outFile || existsSync(outFile)) throw Error('새 출력 파일 이름을 주세요(있는 파일은 덮어쓰지 않음).')
const PY = process.env.CW_BPY_PYTHON || 'python3'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const SIDECAR = here('../../../../integrations/blender_sidecar.py'), HUMAN = here('./human_edit.py')
const tmp = mkdtempSync(join(tmpdir(), 'renat-extedit-'))
const raw = join(tmp, 'scene.blend'), scene = join(tmp, 'base.blend')
writeFileSync(raw, gunzipSync(readFileSync(here('../LINK-PERFORMANCE-20261118/scene.blend.gz'))))
execFileSync(PY, [HUMAN, raw, scene, 'prepare'], { stdio: 'pipe' })
const parsed = parseProject(readFileSync(here('../LINK-PERFORMANCE-20261118/2400-beats.json'), 'utf8'))
if (!parsed.ok) throw Error(parsed.error.message)
const doc = parsed.document
const nodeId = Object.keys(doc.composition.nodes).find((k) => doc.composition.nodes[k].blend)
const MEASURES = ['area', 'bbox-height', 'vertex-count']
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
  const ask = (body, gen) => new Promise((done) => { const req = { ...body, id: 1_000_000 + ++id, gen }; pending.set(req.id, done); child.stdin.write(JSON.stringify(req) + '\n') })
  const must = async (body, gen) => { const r = await ask(body, gen); if (!r.ok) throw Error(`${body.type}: ${r.error}`); return r }
  return { boot: boot.then(() => note), ask, must }
}
const measured = (r) => Object.fromEntries(r.measures.map((m) => [`${m.object}:${m.name}`, m.value]))
const maxDiff = (a, b) => Math.max(0, ...Object.keys({ ...a, ...b }).map((k) => Math.abs((a[k] ?? NaN) - (b[k] ?? NaN))))

const ADOPT = ['gn-node-add-link', 'gn-node-remove', 'gn-node-mute', 'gn-node-setting', 'gn-node-move', 'modifier-add', 'modifier-prop', 'modifier-remove', 'modifier-order', 'modifier-toggle',
  'material-swap', 'mat-node-input', 'mat-node-add-link', 'mat-node-setting', 'object-add-cube', 'object-add-empty', 'object-remove-added', 'visibility', 'parent', 'keys-location', 'keys-material', 'several']
const REFUSE = ['mesh-edit', 'object-add-edited-mesh', 'object-remove-original', 'material-new', 'gn-zone-add', 'driver', 'light-add']
const result = { blender: '', scene: 'LINK-PERFORMANCE-20261118/scene.blend.gz + human_edit.py prepare', work: 'LINK-PERFORMANCE-20261118/2400-beats.json', rows: [], totals: {} }
try {
  const A = sidecar(), B = sidecar(); result.blender = await A.boot; await B.boot
  let seq = 0
  for (const kind of [...ADOPT, ...REFUSE]) {
    const edited = join(tmp, `edited-${kind}.blend`)
    execFileSync(PY, [HUMAN, scene, edited, kind], { stdio: 'pipe' })
    const g = { work: 'extedit', seq: ++seq }
    await A.must({ type: 'open', path: scene }, g)
    const store = createDocumentStore(structuredClone(doc))
    const n0 = store.getSnapshot().document.composition.nodes[nodeId]
    await A.must({ type: 'edit', edits: interfaceEdits(n0, (pid) => n0.params.find((q) => q.id === pid).base) }, g)
    const mine = await A.must({ type: 'state' }, g), theirs = await A.must({ type: 'state', path: edited }, g)
    const ch = stateDiff(mine.state, theirs.state, n0.blend.exposed)
    const res = await adoptResolve(nodeId, ch, async (edits) => { const r = await A.ask({ type: 'invert', edits, partial: true }, g); return r.ok ? { ok: true, inverses: r.inverses, errors: r.errors } : { ok: false, why: r.error } })
    if (!res.ok) throw Error(`${kind}: ${res.why}`)
    const row = { kind, expected: ADOPT.includes(kind) ? 'adopt' : 'refuse', changes: res.changes.map((c) => ({ kind: c.kind, where: c.where, adopted: !!c.adopt, why: c.why })), tally: changeTally(res.changes), adoptedOps: res.ops.length, left: res.changes.filter((c) => !c.adopt).length }
    if (res.ops.length) {
      const r = store.dispatch({ id: `adopt-${kind}`, label: 'Blender에서 고친 것 받아들이기', origin: 'user', ops: res.ops }); if (!r.ok) throw Error(`${kind}: ${r.error.message}`)
      const n1 = store.getSnapshot().document.composition.nodes[nodeId]
      const fresh = n1.blend.edits.slice(n0.blend.edits.length)
      await A.must({ type: 'edit', edits: [...fresh.map((e) => e.edit), ...interfaceEdits(n1, (pid) => n1.params.find((q) => q.id === pid).base)] }, g)
      const after = await A.must({ type: 'state' }, g), evA = await A.must({ type: 'evaluate', measures: MEASURES }, g)
      const gb = { work: 'blender-side', seq: ++seq }; await B.must({ type: 'open', path: edited }, gb)
      const evB = await B.must({ type: 'evaluate', measures: MEASURES }, gb)
      row.afterAdoptSameAsBlender = after.hash === theirs.hash
      if (!row.afterAdoptSameAsBlender) row.stillDifferent = stateDiff(after.state, theirs.state, n0.blend.exposed).map((c) => `${c.kind} ${c.where}`)
      row.measureDiffVsBlender = maxDiff(measured(evA), measured(evB))
      store.undo()
      const n2 = store.getSnapshot().document.composition.nodes[nodeId]
      await A.must({ type: 'edit', edits: [...fresh.map((e) => e.inverse).reverse(), ...interfaceEdits(n2, (pid) => n2.params.find((q) => q.id === pid).base)] }, g)
      row.undoSameAsBefore = (await A.must({ type: 'state' }, g)).hash === mine.hash
      row.undoDocumentSame = serializeProject(store.getSnapshot().document) === serializeProject(doc)
    }
    row.everyLeftHasReason = res.changes.filter((c) => !c.adopt).every((c) => typeof c.why === 'string' && c.why.length > 0)
    if (!res.ops.length) row.sceneUntouched = (await A.must({ type: 'state' }, g)).hash === mine.hash
    result.rows.push(row)
    console.log(kind, row.adoptedOps, row.left, row.afterAdoptSameAsBlender ?? '-', row.undoSameAsBefore ?? '-', (row.stillDifferent ?? []).join(' | '), res.changes.filter((c) => !c.adopt).map((c) => `${c.kind}: ${c.why}`).join(' | '))
  }
  const ad = result.rows.filter((r) => r.expected === 'adopt'), rf = result.rows.filter((r) => r.expected === 'refuse')
  result.totals = {
    kinds: result.rows.length, adoptKinds: ad.length, adoptedFully: ad.filter((r) => r.left === 0 && r.afterAdoptSameAsBlender).length,
    adoptedMaxMeasureDiff: Math.max(...ad.filter((r) => r.adoptedOps).map((r) => r.measureDiffVsBlender)), undoBack: ad.filter((r) => r.undoSameAsBefore && r.undoDocumentSame).length,
    refuseKinds: rf.length, refusedWithReason: rf.filter((r) => r.left > 0 && r.everyLeftHasReason && (r.adoptedOps === 0 ? r.sceneUntouched : r.undoSameAsBefore)).length,
  }
  writeFileSync(outFile, JSON.stringify(result, null, 1))
  console.log(JSON.stringify(result.totals))
} finally {
  for (const c of children) { try { c.stdin.write('{"type":"quit"}\n'); c.stdin.end() } catch { /* */ } setTimeout(() => { try { c.kill() } catch { /* */ } }, 3000).unref() }
  rmSync(tmp, { recursive: true, force: true })
}
