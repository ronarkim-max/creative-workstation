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

describe('Q-14 작품 CLI: GUI와 같은 함수', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cw-cli-'))
  const good = join(dir, 'seed.json'), bad = join(dir, 'bad.json')
  writeFileSync(good, serializeProject(createSeedProject())); writeFileSync(bad, '{bad')
  const run = (...args: string[]) => spawnSync(process.execPath, ['tools/cw.ts', ...args], { encoding: 'utf8' })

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

  it('apply: 앱과 같은 명령으로 미리 해 보기 → 새 파일로 저장, 원래·있는 파일은 안 덮고, 틀린 명령은 아무것도 안 바꾼다', () => {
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
})
