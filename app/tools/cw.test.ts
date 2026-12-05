// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../src/model/seed.ts'
import { parseProject, serializeProject } from '../src/model/session.ts'
import { executeTransaction } from '../src/model/commands.ts'
import { plan } from '../src/loop/plan.ts'
import { generationProof } from '../src/loop/generation-proof.ts'
import { firstArtworkProject } from '../src/loop/artwork.ts'
import { describeGraph } from '../src/loop/ai-plan.ts'

describe('Q-14 작품 CLI: GUI와 같은 함수', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cw-cli-'))
  const good = join(dir, 'seed.json'), bad = join(dir, 'bad.json')
  writeFileSync(good, serializeProject(createSeedProject())); writeFileSync(bad, '{bad')
  const run = (...args: string[]) => spawnSync(process.execPath, ['tools/cw.ts', ...args], { encoding: 'utf8' })

  it('origin --json은 앱의 generationProof와 똑같다(CW-607 — 제3자가 저장 파일만으로 가림)', () => {
    const out = execFileSync(process.execPath, ['tools/cw.ts', 'origin', good, '--json'], { encoding: 'utf8' })
    expect(JSON.parse(out)).toEqual(JSON.parse(JSON.stringify(generationProof(createSeedProject()))))
  })
  it('plan --json은 앱 안의 plan()과 똑같다', () => {
    const out = execFileSync(process.execPath, ['tools/cw.ts', 'plan', good, '--json'], { encoding: 'utf8' })
    expect(JSON.parse(out)).toEqual(plan(createSeedProject()))
  })
  it('열 수 없는 작품은 끝 코드 1, 사용법 틀리면 2, 검사는 노드·연결 수', () => {
    expect(run('check', bad).status).toBe(1)
    expect(run('nope').status).toBe(2)
    const ok = run('check', good, '--json')
    expect(ok.status).toBe(0)
    expect(JSON.parse(ok.stdout)).toEqual({ ok: true, nodes: 5, edges: 5 })
  })

  it('apply: 앱과 같은 명령으로 미리 해 보기 → 새 파일로 저장, 원래·있는 파일은 안 덮고, 틀린 명령은 아무것도 안 바꾼다', { timeout: 60_000 }, () => {
    const tx = join(dir, 'tx.json'), badTx = join(dir, 'bad-tx.json'), out = join(dir, 'out.json')
    const ops = [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.1 } }, { type: 'edge.disconnect', args: { edgeId: 'edge-audio-result' } }]
    writeFileSync(tx, JSON.stringify({ label: 'CLI 시험', ops }))
    writeFileSync(badTx, JSON.stringify({ ops: [ops[0], { type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 9 } }] }))
    const before = readFileSync(good, 'utf8')
    const dry = run('apply', good, tx, '--json')
    expect(dry.status).toBe(0)
    expect(JSON.parse(dry.stdout)).toMatchObject({ ok: true, dryRun: true, ops: ['param.set', 'edge.disconnect'] })
    expect(existsSync(out)).toBe(false)
    expect(run('apply', good, badTx, '--json').status).toBe(1) // 범위 밖 → 전체 거절
    expect(run('apply', good, tx, '--out', good).status).toBe(2) // 원래 파일에 쓰기 거절
    expect(run('apply', good, tx, '--out', out).status).toBe(0)
    expect(run('apply', good, tx, '--out', out).status).toBe(2) // 있는 파일 덮기 거절
    expect(readFileSync(good, 'utf8')).toBe(before)
    // 새 파일 = 앱 안 executeTransaction 결과와 같고, plan에서 끊긴 소리는 반영 안 됨
    const app = executeTransaction({ document: createSeedProject(), revision: 0 }, { id: 'cli', label: 'CLI 시험', origin: 'user', ops: ops as never })
    const written = parseProject(readFileSync(out, 'utf8'))
    expect(written.ok && app.ok && serializeProject(written.document) === serializeProject(app.state.document)).toBe(true)
    expect(JSON.parse(run('plan', out, '--json').stdout).nodes.find((n: { id: string }) => n.id === 'node-audio-fm').executors).toEqual([])
  })

  it('capabilities: 앱의 모든 명령을 설명과 함께(앱과 같은 출처), 사용 예 그대로 apply 가능', () => {
    const r = run('capabilities', '--json')
    expect(r.status).toBe(0)
    const caps = JSON.parse(r.stdout) as { ops: Record<string, { args: string; does: string }>; executors: Record<string, string> }
    expect(Object.keys(caps.ops).sort()).toEqual(['blend.edit', 'blend.keep', 'blend.links', 'blend.moments', 'blend.traces', 'edge.connect', 'edge.disconnect', 'edge.layer.set', 'link.blenderToTd.set', 'link.mix.set', 'link.route.add', 'link.route.remove', 'link.route.update', 'music.set', 'node.add', 'node.code.set', 'node.js.set', 'node.move', 'node.remove', 'node.rename', 'node.wek.set', 'param.set', 'timeline.set', 'timing.set'])
    expect(caps.executors['web-audio']).toBe('실제 소리(Web Audio)')
  })
  it('CW-700 capabilities: 더할 수 있는 노드(화면과 같은 목록)·effect·단위 · TD/Blender/Max는 CLI에서 "모름"(있다고 가정하지 않음)', async () => {
    const caps = JSON.parse(run('capabilities', '--json').stdout) as { nodeKinds: { kind: string; state: string[] }[]; external: Record<string, string>; effects: string[]; units: string[]; undo: string }
    const { CATALOG } = await import('../src/loop/templates.ts')
    expect(caps.nodeKinds.map((k) => k.kind)).toEqual(CATALOG.map(([k]) => k))
    expect(caps.nodeKinds.find((k) => k.kind === 'sim')!.state).toEqual(['particles'])
    expect([caps.external.touchdesigner, caps.external.blender, caps.external.max]).toEqual(['unknown', 'unknown', 'unknown'])
    expect(caps.effects).toContain('external-read'); expect(caps.units).toContain('Hz')
    expect(caps.undo).toContain('되돌려지지 않을 수 있음')
  })

  it('PD-02 describe/propose: AI가 보는 그래프+관찰은 앱과 같은 함수, 결과에 안 닿는 답은 끝 코드 1·쓰지 않음, 닿는 답은 새 파일로', { timeout: 60_000 }, () => {
    const w1 = join(dir, 'w1.json'); writeFileSync(w1, serializeProject(firstArtworkProject()))
    const d = run('describe', w1, '--json')
    expect(d.status).toBe(0)
    const view = JSON.parse(d.stdout)
    expect(view.graph).toEqual(JSON.parse(JSON.stringify(describeGraph(firstArtworkProject()))))
    expect(view.observed.map((o: { what: string }) => o.what).sort()).toEqual(['3D 표면 출렁임', '발진기 질서도', '소리 변조 지수', '입자 정렬도'])
    const law = 'prev >= 1 ? 0 : prev * 0.97 + x * 0.05'
    const lost = join(dir, 'lost.json'), good2 = join(dir, 'good.json'), out = join(dir, 'w2.json')
    writeFileSync(lost, JSON.stringify({ steps: [{ add: 'expr', as: 'a', code: law }] }))
    writeFileSync(good2, JSON.stringify({ steps: [{ add: 'expr', as: 'a', code: law }, { connect: { from: 'node-particles-sim.coherence', to: '$a.in' } }, { connect: { from: '$a.out', to: 'node-audio-fm.mod', replace: true } }] }))
    const r1 = run('propose', w1, lost, '--out', out, '--json')
    expect(r1.status).toBe(1)
    expect(JSON.parse(r1.stdout).problems.join()).toMatch(/닿지 않아요/)
    expect(existsSync(out)).toBe(false)
    const r2 = run('propose', w1, good2, '--out', out, '--json')
    expect(r2.status).toBe(0)
    expect(JSON.parse(r2.stdout).ok).toBe(true)
    const saved = parseProject(readFileSync(out, 'utf8'))
    expect(saved.ok && Object.values(saved.document.composition.nodes).some((n) => n.code?.source === law)).toBe(true)
    expect(readFileSync(w1, 'utf8')).toBe(serializeProject(firstArtworkProject())) // 원래 파일 그대로
  })
})

