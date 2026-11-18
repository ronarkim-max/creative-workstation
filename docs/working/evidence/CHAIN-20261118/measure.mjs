// CHAIN-01 측정(재현용) — 진짜 Blender(bpy 모듈)로 시험 장면 여섯을 그 자리에서 만들고, 작품 여섯(음악 + 잇기)마다 결과 하나를 골라
// 경계를 넘는 원인 사슬을 지은 뒤(app/src/loop/cross-chain.ts) 고리마다 꺼 보고 잰다. 정답(사슬의 고리·차례·꺼 봤을 때 바뀌는가)은 아래 WORKS에 **재기 전에** 적었다.
//   node measure.mjs <새 출력 파일.json>        (환경: CW_BPY_PYTHON = bpy가 깔린 python, 기본 python3)
// 소리는 앱의 오디오 DSP로 한 마디를 그려(내보내기와 같은 renderMusic) 비교한다. 장치·스피커·사람 청취는 포함하지 않는다.
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { parseProject } from '../../../../app/src/model/format.ts'
import { crossChain, measureChain, inputKey } from '../../../../app/src/loop/cross-chain.ts'
import { renderMusic } from '../../../../app/src/loop/music-render.ts'
import { pixelAt } from '../../../../app/src/app/blend-view.ts'

const outFile = process.argv[2]
if (!outFile || existsSync(outFile)) throw Error('새 출력 파일 이름을 주세요(있는 파일은 덮어쓰지 않음).')
const PY = process.env.CW_BPY_PYTHON || 'python3'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const sidecar = here('../../../../integrations/blender_sidecar.py'), make = here('../../../../app/e2e/assets/blend/make_chain_scenes.py')
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')

// 음악: LINK-PERFORMANCE 〈2,400박〉의 음악(킥 t3 · 햇 t22 · FM 베이스 t40/m39)을 그대로 씀
const p = parseProject(readFileSync(here('../LINK-PERFORMANCE-20261118/2400-beats.json'), 'utf8'))
if (!p.ok) throw Error(p.error.message)
const MUSIC = p.document.music
const muted = (m, id) => ({ ...m, tracks: m.tracks.map((t) => (t.id === id ? { ...t, mute: true } : t)) })
const ref = (object, group) => ({ object, modifier: 'GeometryNodes', group })
const step = (id, trackId, input, r, map) => ({ id, source: { kind: 'step-envelope', trackId }, ref: r, input, map })
const N = (o, n) => `node:${o}.GeometryNodes:${n}`, I = (o, n) => `input:${o}.GeometryNodes:${n}`, M = (o) => `modifier:${o}.GeometryNodes`
const LEAF = ref('Leaf', 'CW_Leaf'), STONE = ref('Stone', 'CW_Stone')
const indexOut = (group) => ({ id: 'leaf-index', measure: 'area', object: 'Leaf', target: { trackId: 't40', moduleId: 'm39', param: 'index' }, map: { inMin: 0, inMax: 200, outMin: 0, outMax: 12 } })
const ratioOut = { id: 'stone-ratio', measure: 'bbox-height', object: 'Stone', target: { trackId: 't40', moduleId: 'm39', param: 'ratio' }, map: { inMin: 0, inMax: 3, outMin: 1, outMax: 4 } }
const growMap = { inMin: 0, inMax: 1, outMin: 0.2, outMax: 2 }, unit = { inMin: 0, inMax: 1, outMin: 0, outMax: 1 }, half = { inMin: 0, inMax: 1, outMin: 0, outMax: 0.5 }
const SOUND = { kind: 'sound', trackId: 't40', moduleId: 'm39', param: 'index' }

// ------------------------------------------------------------------ 정답(재기 전에 적음)
// hops: 사슬에 있어야 할 고리 전부(그 밖은 없어야 함) · toward: 몇 고리의 '결과 쪽 다음 고리' · changed: 꺼 봤을 때 결과가 바뀌어야 하는가(skip = 건너뛰어야 함)
// estimated: 꺼 보기 전 추정이어야 하는 고리 · boundaries: 경계를 넘는 고리 수
const WORKS = [
  { name: 'single', scene: 'chain-single', music: MUSIC, target: SOUND, beat: 0,
    links: { inputs: [step('kick-grow', 't3', 'Grow', LEAF, growMap), step('hat-lift', 't22', 'Lift', STONE, unit)], outputs: [indexOut(), ratioOut] },
    why: '소리 하나(FM 지수) ← Leaf 면적 ← 킥. Stone·ratio·Bias(잇기 없음)는 사슬 밖',
    hops: ['sound:t40.m39.index', 'link-out:leaf-index', 'measure:Leaf.area', M('Leaf'), N('Leaf', 'Gain'), N('Leaf', 'Base'), N('Leaf', 'Scale'), I('Leaf', 'Grow'), 'link-in:kick-grow', 'track:t3', 'step:t3:0'],
    toward: { 'step:t3:0': 'track:t3', 'track:t3': 'link-in:kick-grow', 'link-in:kick-grow': I('Leaf', 'Grow'), [I('Leaf', 'Grow')]: N('Leaf', 'Gain'), [N('Leaf', 'Gain')]: N('Leaf', 'Base'),
      [N('Leaf', 'Base')]: N('Leaf', 'Scale'), [N('Leaf', 'Scale')]: M('Leaf'), [M('Leaf')]: 'measure:Leaf.area', 'measure:Leaf.area': 'link-out:leaf-index', 'link-out:leaf-index': 'sound:t40.m39.index' },
    changed: { 'link-out:leaf-index': true, [N('Leaf', 'Gain')]: true, [N('Leaf', 'Base')]: true, [N('Leaf', 'Scale')]: true, [I('Leaf', 'Grow')]: true, 'link-in:kick-grow': true, 'track:t3': true, 'step:t3:0': true },
    estimated: [], boundaries: 2 },
  { name: 'two', scene: 'chain-two', music: MUSIC, target: { kind: 'mesh', object: 'Leaf', measure: 'area' }, beat: 0,
    links: { inputs: [step('kick-grow', 't3', 'Grow', ref('Leaf', 'CW_Two'), growMap), step('hat-width', 't22', 'Width', ref('Leaf', 'CW_Two'), unit), step('kick-lift', 't3', 'Lift', STONE, unit)], outputs: [indexOut()] },
    why: '메시 하나(Leaf 면적) ← 두 입력이 Mix에서 만남(킥·햇). Idle(출력에 안 닿음)·Stone·소리 쪽 잇기는 사슬 밖',
    hops: ['measure:Leaf.area', M('Leaf'), N('Leaf', 'Gain'), N('Leaf', 'Base'), N('Leaf', 'WBase'), N('Leaf', 'Mix'), N('Leaf', 'Scale'), I('Leaf', 'Grow'), I('Leaf', 'Width'), 'link-in:kick-grow', 'link-in:hat-width', 'track:t3', 'track:t22', 'step:t3:0', 'step:t22:14'],
    toward: { [N('Leaf', 'Base')]: N('Leaf', 'Mix'), [N('Leaf', 'Mix')]: N('Leaf', 'Scale'), [I('Leaf', 'Width')]: N('Leaf', 'WBase'), 'step:t22:14': 'track:t22', 'track:t22': 'link-in:hat-width' },
    changed: { [N('Leaf', 'Gain')]: true, [N('Leaf', 'Base')]: true, [N('Leaf', 'WBase')]: true, [N('Leaf', 'Mix')]: true, [N('Leaf', 'Scale')]: true, [I('Leaf', 'Grow')]: true, [I('Leaf', 'Width')]: true,
      'link-in:kick-grow': true, 'link-in:hat-width': true, 'track:t3': true, 'track:t22': true, 'step:t3:0': true, 'step:t22:14': true },
    estimated: [], boundaries: 2 },
  { name: 'dead', scene: 'chain-dead', music: MUSIC, target: SOUND, beat: 0,
    links: { inputs: [step('kick-grow', 't3', 'Grow', ref('Leaf', 'CW_Dead'), growMap), step('hat-ghost', 't22', 'Ghost', ref('Leaf', 'CW_Dead'), unit)], outputs: [indexOut()] },
    why: '잇기는 있지만 출력까지 길이 없는 입력(Ghost) — 추정으로 들어가고, 꺼 보면 변화 없음',
    hops: ['sound:t40.m39.index', 'link-out:leaf-index', 'measure:Leaf.area', M('Leaf'), N('Leaf', 'Gain'), N('Leaf', 'Base'), N('Leaf', 'Scale'), I('Leaf', 'Grow'), 'link-in:kick-grow', 'track:t3', 'step:t3:0',
      I('Leaf', 'Ghost'), 'link-in:hat-ghost', 'track:t22', 'step:t22:14'],
    toward: { [I('Leaf', 'Ghost')]: M('Leaf') },
    changed: { 'link-out:leaf-index': true, [N('Leaf', 'Gain')]: true, [N('Leaf', 'Base')]: true, [N('Leaf', 'Scale')]: true, [I('Leaf', 'Grow')]: true, 'link-in:kick-grow': true, 'track:t3': true, 'step:t3:0': true,
      [I('Leaf', 'Ghost')]: false, 'link-in:hat-ghost': false, 'track:t22': false, 'step:t22:14': false },
    estimated: [I('Leaf', 'Ghost'), 'link-in:hat-ghost', 'track:t22', 'step:t22:14'], boundaries: 3 },
  { name: 'muted', scene: 'chain-muted', music: muted(MUSIC, 't3'), target: { kind: 'mesh', object: 'Leaf', measure: 'area' }, beat: 0,
    links: { inputs: [step('kick-grow', 't3', 'Grow', LEAF, growMap), step('hat-lift', 't22', 'Lift', STONE, unit)], outputs: [indexOut(), ratioOut] },
    why: '뮤트된 킥 — 친 칸이 없고 트랙 고리는 건너뜀. 잇기를 끊으면 입력이 작품 값(0.5)으로 돌아가 바뀜',
    hops: ['measure:Leaf.area', M('Leaf'), N('Leaf', 'Gain'), N('Leaf', 'Base'), N('Leaf', 'Scale'), I('Leaf', 'Grow'), 'link-in:kick-grow', 'track:t3'],
    toward: {},
    changed: { [N('Leaf', 'Gain')]: true, [N('Leaf', 'Base')]: true, [N('Leaf', 'Scale')]: true, [I('Leaf', 'Grow')]: true, 'link-in:kick-grow': true, 'track:t3': 'skip' },
    estimated: [], boundaries: 1 },
  { name: 'pixel', scene: 'chain-pixel', music: MUSIC, target: 'pixel', beat: 0,
    links: { inputs: [step('kick-a', 't3', 'Lift', ref('PanelA', 'CW_Move'), half), step('hat-b', 't22', 'Lift', ref('PanelB', 'CW_Move'), half)], outputs: [] },
    why: '화면 점(판 B 가운데) ← B 메시 ← 햇. 같은 그룹을 쓰는 판 A와 킥은 사슬 밖 · Gain(×1)은 꺼도 그 점이 그대로',
    hops: ['picture:PIXEL', 'mesh:PanelB', M('PanelB'), N('PanelB', 'Gain'), N('PanelB', 'Move'), I('PanelB', 'Lift'), 'link-in:hat-b', 'track:t22', 'step:t22:14'],
    toward: { 'mesh:PanelB': 'picture:PIXEL', [N('PanelB', 'Move')]: M('PanelB') },
    changed: { [N('PanelB', 'Gain')]: false, [N('PanelB', 'Move')]: true, [I('PanelB', 'Lift')]: true, 'link-in:hat-b': true, 'track:t22': true, 'step:t22:14': true },
    estimated: [], boundaries: 2 },
  { name: 'tower', scene: 'chain-tower', music: MUSIC, target: { kind: 'mesh', object: 'Tower', measure: 'bbox-height' }, beat: 0, values: { lfo: 0.8 },
    links: { inputs: [step('kick-height', 't3', 'Height', ref('Tower', 'CW_Tower'), unit), { id: 'lfo-sway', source: { kind: 'value', label: 'lfo' }, ref: ref('Tower', 'CW_Tower'), input: 'Sway', map: unit }], outputs: [] },
    why: '높이 하나 ← 킥과 바깥 값(LFO)이 Sum에서 만남. 바깥 값 고리는 꺼 볼 칸이 없고 잇기 끊기로만 잰다',
    hops: ['measure:Tower.bbox-height', M('Tower'), N('Tower', 'Sum'), N('Tower', 'Base'), N('Tower', 'Scale'), I('Tower', 'Height'), I('Tower', 'Sway'), 'link-in:kick-height', 'link-in:lfo-sway', 'track:t3', 'step:t3:0', 'value:lfo'],
    toward: { 'value:lfo': 'link-in:lfo-sway', [I('Tower', 'Sway')]: N('Tower', 'Sum') },
    changed: { [N('Tower', 'Sum')]: true, [N('Tower', 'Base')]: true, [N('Tower', 'Scale')]: true, [I('Tower', 'Height')]: true, [I('Tower', 'Sway')]: true, 'link-in:kick-height': true, 'link-in:lfo-sway': true, 'track:t3': true, 'step:t3:0': true },
    estimated: [], boundaries: 2 },
]

const tmp = mkdtempSync(join(tmpdir(), 'renat-chain-'))
const result = { blender: '', works: {}, totals: {} }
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
  const T = { works: 0, hopsExpected: 0, hopsFound: 0, extraHops: 0, towardChecked: 0, towardOk: 0, ablatable: 0, measured: 0, changedOk: 0, changedChecked: 0, skippedOk: 0, estimatedOk: 0, estimatedChecked: 0, boundariesOk: 0, filesUnchanged: true, ms: 0 }
  for (const w of WORKS) {
    const t0 = Date.now(), file = join(tmp, truth[w.scene].file), before = sha(file), gen = { work: w.name, seq: ++seq }
    const must = async (body) => { const r = await ask(body, gen); if (!r.ok) throw Error(`${w.name} ${body.type}: ${r.error}`); return r }
    await must({ type: 'open', path: file })
    const scene = (await must({ type: 'read' })).scene
    const values = new Map(Object.entries(w.values ?? {}))
    const refOf = new Map(w.links.inputs.map((l) => [inputKey(l.ref.object, l.input), l.ref]))
    const resting = new Map()
    for (const l of w.links.inputs) { const g = scene.groups.find((x) => x.name === l.ref.group); resting.set(inputKey(l.ref.object, l.input), Number(g?.interface.find((f) => f.name === l.input && f.dir === 'in')?.value ?? 0)) }
    const setAll = async (vals) => { const edits = [...vals].map(([k, v]) => ({ op: 'set-interface', ref: refOf.get(k), input: k.split('\u0000')[1], value: v })); if (edits.length) await must({ type: 'edit', edits }) }
    let cams = []
    const probe = {
      values,
      restingValue: (o, i) => resting.get(inputKey(o, i)) ?? 0,
      async evaluate(vals) { await setAll(vals); const r = await must({ type: 'evaluate', measures: ['area', 'bbox-height', 'vertex-count'] }); cams = r.cameras ?? cams; return { measures: r.measures, meshes: r.meshes } },
      async ablate(vals, gref, cid, withMeshes) {
        await setAll(vals)
        const r = await must({ type: 'trace', what: 'ablate', ref: gref, measures: ['area', 'bbox-height', 'vertex-count'], only: [cid], withMeshes: true })
        const one = r.ablation.results[0]
        if (!r.ablation.restored) T.filesUnchanged = false
        return one ? { measures: one.measures ?? [], meshes: one.meshes, ...(one.skipped ? { skipped: one.skipped } : {}) } : null
      },
      renderSound: (m, bar) => renderMusic(m, { sampleRate: 24000, bars: 1, fromBar: bar }).L,
      pixelAt: (meshes, camera, x, y) => pixelAt(meshes, cams.find((c) => c.name === camera), x, y),
    }
    let target = w.target
    if (target === 'pixel') {
      const px = truth[w.scene].pixel
      const ev = await probe.evaluate(new Map())
      const seen = pixelAt(ev.meshes, cams.find((c) => c.name === px.camera), px.x, px.y).object
      target = { kind: 'pixel', camera: px.camera, x: px.x, y: px.y, object: seen }
      w.pixelSeen = { expect: px.expect, seen }
    }
    const pixId = target.kind === 'pixel' ? `picture:${target.camera}@${target.x.toFixed(3)},${target.y.toFixed(3)}` : null
    const fix = (s) => (pixId ? s.replace('picture:PIXEL', pixId) : s)
    const chain = crossChain({ target, music: w.music, scene, links: w.links, beat: w.beat })
    const pre = Object.fromEntries(chain.hops.map((h) => [h.id, h.grade]))
    const mres = await measureChain(chain, { music: w.music, links: w.links, probe })
    const ids = chain.hops.map((h) => h.id), want = w.hops.map(fix)
    const missing = want.filter((x) => !ids.includes(x)), extra = ids.filter((x) => !want.includes(x))
    const towardBad = Object.entries(w.toward).map(([k, v]) => [fix(k), fix(v)]).filter(([k, v]) => chain.hops.find((h) => h.id === k)?.toward !== v)
    const changedBad = [], skipBad = []
    for (const [k, v] of Object.entries(w.changed)) {
      const h = chain.hops.find((x) => x.id === fix(k))
      if (v === 'skip') { if (!h?.skipped || h.effect) skipBad.push(k); else T.skippedOk++; continue }
      T.changedChecked++
      if (h?.effect?.changed === v && h.grade === 'measured') T.changedOk++; else changedBad.push({ hop: k, want: v, got: h?.effect?.changed ?? null, skipped: h?.skipped ?? null })
    }
    const estBad = chain.hops.filter((h) => (pre[h.id] === 'estimated') !== w.estimated.includes(h.id)).map((h) => h.id)
    T.works++; T.hopsExpected += want.length; T.hopsFound += want.length - missing.length; T.extraHops += extra.length
    T.towardChecked += Object.keys(w.toward).length; T.towardOk += Object.keys(w.toward).length - towardBad.length
    T.estimatedChecked += chain.hops.length; T.estimatedOk += chain.hops.length - estBad.length
    T.ablatable += chain.hops.filter((h) => h.ablate).length; T.measured += mres.ablated
    if (chain.boundaries === w.boundaries) T.boundariesOk++
    if (sha(file) !== before) T.filesUnchanged = false
    const ms = Date.now() - t0; T.ms += ms
    result.works[w.name] = {
      why: w.why, scene: w.scene, target: chain.target, beat: w.beat, ms, base: mres.base, boundaries: chain.boundaries, boundariesWant: w.boundaries,
      ...(w.pixelSeen ? { pixelSeen: w.pixelSeen } : {}),
      hops: chain.hops.map((h) => ({ id: h.id, side: h.side, crosses: h.crosses ?? null, toward: h.toward, before: pre[h.id], grade: h.grade, changed: h.effect?.changed ?? null, effect: h.effect?.summary ?? null, skipped: h.skipped ?? null })),
      notes: chain.notes, answer: { missing, extra, towardBad, changedBad, skipBad, estimatedBad: estBad },
      ok: !missing.length && !extra.length && !towardBad.length && !changedBad.length && !skipBad.length && !estBad.length && chain.boundaries === w.boundaries,
    }
  }
  result.totals = { ...T, worksOk: Object.values(result.works).filter((x) => x.ok).length }
} finally {
  child?.kill()
  rmSync(tmp, { recursive: true, force: true })
}
writeFileSync(outFile, JSON.stringify(result, null, 1))
console.log(JSON.stringify(result.totals))
for (const [k, v] of Object.entries(result.works)) console.log(k, v.ok ? 'OK' : 'NG', JSON.stringify(v.answer))
