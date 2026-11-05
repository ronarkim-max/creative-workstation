// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../src/model/seed.ts'
import { serializeProject } from '../src/model/session.ts'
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
})
