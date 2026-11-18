// TRACE-01 측정(재현용) — 진짜 Blender(bpy 모듈 또는 blender 실행 파일)로 시험 장면 다섯을 그 자리에서 만들고,
// 사이드카 trace(고르기·물체 구조·꺼 보기)와 앱의 계산(카메라 투영 고르기 · 원인 사슬 등급 · 레이어 기여)을 재서 JSON으로 낸다.
//   node measure.mjs <새 출력 파일.json>        (환경: CW_BPY_PYTHON = bpy가 깔린 python, 기본 python3)
// 장치·화면·사람 청취는 포함하지 않는다. 앱 화면 길(묶인 Electron)은 app/e2e/blend-embed-real.spec.ts 'TRACE-01'이 따로 잰다(e2e-real.json).
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { cameraFrameRect, pickTri, projectCamera, pictureDiff } from '../../../../app/src/app/blend-view.ts'
import { causeChain, coMoving } from '../../../../app/src/loop/blend-trace.ts'
import { layerContributions } from '../../../../app/src/loop/picture-contribution.ts'
import { createSeedProject } from '../../../../app/src/model/seed.ts'
import { executeTransaction } from '../../../../app/src/model/commands.ts'
import { exprPictureNode } from '../../../../app/src/loop/expr-picture.ts'

const outFile = process.argv[2]
if (!outFile || existsSync(outFile)) throw Error('새 출력 파일 이름을 주세요(있는 파일은 덮어쓰지 않음).')
const PY = process.env.CW_BPY_PYTHON || 'python3'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const sidecar = here('../../../../integrations/blender_sidecar.py'), make = here('../../../../app/e2e/assets/blend/make_trace_scenes.py')
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
const tmp = mkdtempSync(join(tmpdir(), 'renat-trace-'))
const result = { blender: '', scenes: {}, totals: {}, pictureLayers: null }
let child
try {
  execFileSync(PY, [make, tmp], { stdio: 'pipe' })
  const truth = JSON.parse(readFileSync(join(tmp, 'truth.json'), 'utf8'))
  child = spawn(PY, [sidecar, '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] })
  const pending = new Map(); let ready
  const boot = new Promise((r) => { ready = r })
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (!line.startsWith('CWJ ')) return
    const r = JSON.parse(line.slice(4))
    if (typeof r.note === 'string' && r.note.startsWith('ready')) { result.blender = r.note; ready(); return }
    pending.get(r.id)?.(r); pending.delete(r.id)
  })
  await boot
  let id = 0, seq = 0
  const ask = (body, gen) => new Promise((done) => { const rid = ++id; pending.set(rid, done); child.stdin.write(JSON.stringify({ ...body, id: rid, gen }) + '\n') })
  let picksTotal = 0, sidecarOk = 0, appOk = 0, ablated = 0, restoredAll = true
  const grades = { structure: 0, measured: 0, estimated: 0 }
  for (const [name, t] of Object.entries(truth)) {
    const file = join(tmp, t.file), before = sha(file), gen = { work: name, seq: ++seq }
    const must = async (body) => { const r = await ask(body, gen); if (!r.ok) throw Error(`${name} ${body.type}: ${r.error}`); return r }
    await must({ type: 'open', path: file })
    const scene = (await must({ type: 'read' })).scene
    const ev = await must({ type: 'evaluate', measures: ['area', 'bbox-height', 'vertex-count'] })
    const S = { objects: scene.objects.length, groups: scene.groups.map((g) => g.name), cameras: ev.cameras.map((c) => `${c.name}${c.type === 'ORTHO' ? '(직교)' : ''}`), picks: [], objectsTraced: {}, ablations: {} }
    // ① 고르기: 사이드카 광선(Blender) · 앱 뷰포트 계산(카메라 투영 + 눌린 점 깊이) 둘 다 정답표와 대조
    for (const p of t.picks) {
      const sc = (await must({ type: 'trace', what: 'pick', camera: p.camera, x: p.x, y: p.y })).pick
      const cam = ev.cameras.find((c) => c.name === p.camera), W = 360, H = 240, f = cameraFrameRect(cam, W, H)
      const tri = pickTri(projectCamera(ev.meshes, cam, W, H), f.x + p.x * f.w, f.y + p.y * f.h)
      const want = [p.expect ?? null, p.source ?? null], a = [sc.hit ? sc.object : null, sc.source ?? null], b = [tri?.object ?? null, tri?.source ?? null]
      const okA = JSON.stringify(a) === JSON.stringify(want), okB = JSON.stringify(b) === JSON.stringify(want)
      picksTotal++; if (okA) sidecarOk++; if (okB) appOk++
      S.picks.push({ camera: p.camera, why: p.why, expect: want, sidecar: a, app: b, ok: okA && okB })
    }
    // ② 물체마다 구조 줄 + 원인 사슬(등급 자동) — 꺼 보기 전
    const traces = {}
    for (const o of scene.objects) {
      const tr = (await must({ type: 'trace', what: 'object', object: o.name })).trace
      traces[o.name] = tr
      const chain = causeChain({ object: o.name, scene, trace: tr })
      S.objectsTraced[o.name] = { type: o.type, rowKinds: tr.rows.map((r) => `${r.kind}:${r.name}(${r.grade})`), chainBefore: chain.counts, estimated: chain.rows.filter((r) => r.grade === 'estimated').map((r) => `${r.from} → ${r.to}: ${r.why}`) }
    }
    // ③ 꺼 보기: GN이 있는 물체마다 전부 — 측정 줄 · 변화 없음 줄 · 끝난 뒤 장면이 처음과 같음
    for (const o of scene.objects) {
      const m = o.modifiers.find((x) => x.group); if (!m) continue
      const t0 = performance.now()
      const ab = (await must({ type: 'trace', what: 'ablate', ref: { object: o.name, modifier: m.name, group: m.group }, measures: ['area', 'bbox-height', 'vertex-count'] })).ablation
      const chain = causeChain({ object: o.name, scene, trace: traces[o.name], ablation: ab })
      ablated += ab.results.filter((r) => !r.skipped).length; restoredAll &&= ab.restored
      for (const g of Object.keys(grades)) grades[g] += chain.counts[g]
      S.ablations[o.name] = { ms: Math.round(performance.now() - t0), candidates: ab.results.length, skipped: ab.results.filter((r) => r.skipped).map((r) => `${r.id}: ${r.skipped}`), restored: ab.restored,
        changed: chain.rows.filter((r) => r.effect?.changed).map((r) => `${r.id} — ${r.effect.summary}`), unchanged: chain.rows.filter((r) => r.effect && !r.effect.changed).map((r) => r.id), chainAfter: chain.counts }
      // 원인 하나의 그림 차이(같은 시점·같은 맞춤) — 첫 '바뀐' 노드
      const first = ab.results.find((r) => r.kind === 'node-mute' && r.changed)
      if (first) { const one = (await must({ type: 'trace', what: 'ablate', ref: ab.ref, only: [first.id], withMeshes: true })).ablation.results[0]; S.ablations[o.name].pictureDiffOf = { cause: first.id, ...pictureDiff(ev.meshes, one.meshes ?? []) } }
    }
    // ④ 같이 움직임(관찰): 숫자 입력 하나를 네 값으로 움직이며 모든 물체의 대표 값을 봄 — 구조 관계 없는 물체가 따라 움직이면 추정 줄
    const host = scene.objects.find((o) => o.modifiers.some((x) => x.group)), mod = host?.modifiers.find((x) => x.group), grp = scene.groups.find((g) => g.name === mod?.group)
    const input = grp?.interface.find((f) => f.dir === 'in' && typeof f.value === 'number')
    if (host && mod && input) {
      const ref = { object: host.name, modifier: mod.name, group: grp.name }, lo = input.min ?? 0, hi = Math.min(input.max ?? 4, lo + 6), samples = []
      for (const k of [0, 1, 2, 3]) { const v = input.type === 'NodeSocketInt' ? Math.round(lo + (hi - lo) * k / 3) : lo + (hi - lo) * k / 3
        await must({ type: 'edit', edits: [{ op: 'set-interface', ref, input: input.name, value: v }] }); samples.push({ input: v, measures: (await must({ type: 'evaluate', measures: ['area', 'bbox-height', 'vertex-count'] })).measures }) }
      await must({ type: 'edit', edits: [{ op: 'set-interface', ref, input: input.name, value: input.value }] })
      S.coMoving = { driven: `${host.name}.${input.name}`, values: samples.map((s) => s.input), rows: coMoving(samples, host.name, new Set()).map((r) => `${r.to}(${r.grade}): ${r.why}`) }
    }
    S.fileUnchanged = sha(file) === before
    result.scenes[name] = S
  }
  result.totals = { scenes: Object.keys(truth).length, picks: picksTotal, sidecarCorrect: sidecarOk, appViewportCorrect: appOk, ablatedCandidates: ablated, restoredAfterEveryAblation: restoredAll, chainGradesAfterAblation: grades,
    filesUnchanged: Object.values(result.scenes).every((s) => s.fileUnchanged) }
  // ⑤ 식 그림 레이어 기여(측정): 세 장(줄무늬 바탕 · 원 더하기 · 덮기 0%) — 화면과 같은 식·같은 합성
  let d = createSeedProject()
  const run = (ops) => { const r = executeTransaction({ document: d, revision: 1 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw Error(r.error.message); d = r.state.document }
  const src = ['0.5 + 0.5 * sin(40 * u)', '1 - min(1, 4 * sqrt((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5)))', '0.9 * sin(9 * v + t)']
  run(src.map((s, i) => ({ type: 'node.add', args: { node: exprPictureNode(`pic-${i}`, s), position: { x: 0, y: 600 + i * 100 } } })))
  src.forEach((_, i) => run([{ type: 'edge.connect', args: { edge: { id: `e-${i}`, source: { nodeId: `pic-${i}`, portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } }, ...(i ? { layer: true } : { replace: true }) } }]))
  run([{ type: 'edge.layer.set', args: { edgeId: 'e-2', layer: { mode: 'over', opacity: 0 } } }])
  result.pictureLayers = layerContributions(d).map((c) => ({ layer: c.label, edge: c.edgeId, grade: c.grade, changedShare: c.changedShare, meanDiff: c.meanDiff, why: c.why }))
  writeFileSync(outFile, JSON.stringify(result, null, 1), { flag: 'wx' })
  console.log(JSON.stringify(result.totals))
} finally {
  if (child && child.exitCode === null) { child.stdin.end(); await new Promise((r) => { const t = setTimeout(() => { child.kill(); r() }, 3000); child.once('exit', () => { clearTimeout(t); r() }) }) }
  rmSync(tmp, { recursive: true, force: true })
}
