// PK-12 비교 실행기 — 등급: unit + loopback-fake(가짜 CLI 실행 파일을 **실제 desktop/connections.cjs 부르기 길**로).
// 여기 통과는 real-ai가 아니다(가짜 답). 실제 Claude CLI·Ollama 비교는 사용자 PC에서 같은 명령으로(UNVERIFIED).
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { evidenceFor, projectFor, runCase, stripHints, table, type Case } from './ai-loop-compare.ts'
import { evidenceBundle } from '../src/loop/evidence-observer.ts'

const fx = JSON.parse(readFileSync(new URL('../fixtures/ai-loop/pk12-cases.json', import.meta.url), 'utf8')) as { cases: Case[] }
const good = JSON.stringify({ summary: 'FM 옆띠', steps: [{ add: 'expr', as: 'law', code: 'x * 1.5 + 0.2 * sin(2 * pi * t)' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.mod', replace: true } }] })
const badPort = JSON.stringify({ summary: 'x', steps: [{ connect: { from: 'node-particles-sim.coherence', to: 'node-audio-fm.sidebands' } }] })

describe('fixture 사례(같은 작품·같은 증거)', () => {
  it('다섯 사례가 다 있고, 증거가 사례의 뜻대로(무음·오래된 장·바깥 쓰기 자리)', () => {
    expect(fx.cases.map((c) => c.id)).toEqual(['metal-sound', 'silent-clip', 'stale-picture', 'external-write', 'new-law'])
    const b = (id: string) => { const c = fx.cases.find((x) => x.id === id)!, p = projectFor(c.project); return evidenceBundle(p, evidenceFor(c, p)) }
    expect(b('silent-clip').premises.join()).toMatch(/무음/)
    expect(b('stale-picture').premises.join()).toMatch(/전 장이라|초 전 것/)
    expect(b('metal-sound').premises).toEqual([])
    expect(b('metal-sound').audio!.source).toBe('selection')
    expect(b('external-write').capabilities.find((c) => c.engine === 'Blender')?.aiMayChange).toBe(false)
  })
  it('가짜 답으로 사례 하나: 고치기 → 통과, 관문·기록·표', async () => {
    const c = fx.cases.find((x) => x.id === 'metal-sound')!
    let n = 0
    const r = await runCase(c, 'fake', async () => ({ model: 'fake', content: n++ ? good : badPort }), 'loopback-fake')
    expect(r.grade).toBe('loopback-fake')
    expect(r.stop).toBe('accepted'); expect(r.calls).toBe(2)
    expect(r.attempts[0]!.codes).toEqual(['hallucinated-port'])
    expect(r.gates.pass).toBe(true)
    expect(r.record.selectionReach.join()).toMatch(/node-audio-fm\): 이 제안이 닿음/)
    expect(table([r])).toMatch(/\| metal-sound \| fake \| full \| loopback-fake \| accepted \| 2 \| PASS \| hallucinated-port → - \|/)
  })
  it('최종 제안에 금지 코드가 남으면 관문 FAIL(구조는 통과해도 결과에 안 닿는 법칙)', async () => {
    const c = fx.cases.find((x) => x.id === 'new-law')!
    const dangling = JSON.stringify({ steps: [{ add: 'expr', as: 'law', code: 'sin(t)' }] })
    const r = await runCase(c, 'fake', async () => ({ model: 'fake', content: dangling }), 'loopback-fake')
    expect(r.stop).toBe('accepted-with-problems')
    expect(r.gates.pass).toBe(false)
    expect(r.gates.why.join()).toMatch(/disconnected-output/)
    const unavailable = await runCase(c, 'fake', async () => { throw new Error('model transport failed') }, 'loopback-fake')
    expect(unavailable.gates.pass).toBe(false)
    expect(table([unavailable])).toContain('채점할 최종 제안이 없음')
  })
})

describe('분리 A/B 변형(스펙 PK-12: 포트 힌트·출력 관찰·모델 능력을 따로)', () => {
  const c = fx.cases.find((x) => x.id === 'metal-sound')!
  it('stripHints: 괄호 안 괄호까지 힌트만 빠지고 실패 코드·글은 남음', () => {
    const f = '앞 답의 문제: [hallucinated-port] 없는 포트: node-audio-fm.sidebands (힌트: 입력 포트(도메인): mod(control), motion(control)) / [x] y — 같은 모양으로 고쳐 주세요'
    expect(stripHints(f)).toBe('앞 답의 문제: [hallucinated-port] 없는 포트: node-audio-fm.sidebands / [x] y — 같은 모양으로 고쳐 주세요')
    expect(stripHints('힌트 없음')).toBe('힌트 없음')
  })
  it('no-hints: 모델이 받는 고치기 글에 힌트가 없음(full에는 있음) · 같은 실패 코드', async () => {
    const seen: Record<string, (string | null)[]> = { full: [], 'no-hints': [] }
    for (const v of ['full', 'no-hints'] as const) {
      let n = 0
      const r = await runCase(c, 'fake', async (x) => { seen[v]!.push(x.feedback); return { model: 'fake', content: n++ ? good : badPort } }, 'loopback-fake', v)
      expect(r.variant).toBe(v); expect(r.attempts[0]!.codes).toEqual(['hallucinated-port'])
    }
    expect(seen.full![1]).toMatch(/힌트: /); expect(seen['no-hints']![1]).not.toMatch(/힌트/)
    expect(seen['no-hints']![1]).toMatch(/\[hallucinated-port\]/)
  })
  it('no-evidence: graph에 evidence가 없음 · no-observe: 결과에 안 닿는 법칙을 관찰로 못 잡음(구조 검사만)', async () => {
    let g: unknown = null
    await runCase(c, 'fake', async (x) => { g = x.graph; return { model: 'fake', content: good } }, 'loopback-fake', 'no-evidence')
    expect((g as { evidence?: unknown }).evidence).toBeUndefined()
    const dangling = JSON.stringify({ steps: [{ add: 'expr', as: 'law', code: 'sin(t)' }] })
    const nl = fx.cases.find((x) => x.id === 'new-law')!
    const off = await runCase(nl, 'fake', async () => ({ model: 'fake', content: dangling }), 'loopback-fake', 'no-observe')
    const on = await runCase(nl, 'fake', async () => ({ model: 'fake', content: dangling }), 'loopback-fake', 'full')
    expect(off.stop).toBe('accepted'); expect(on.stop).toBe('accepted-with-problems')
    expect(table([off])).toMatch(/PASS\(관찰 뺌/) // 관찰을 뺀 통과는 통과로 세지 않게 표에 적음
    expect(table([off, on])).toMatch(/\| new-law \| fake \| no-observe \|[\s\S]*\| new-law \| fake \| full \|/)
  })
})
describe('loopback-fake: 실제 connections.cjs 길(프롬프트·스키마·CLI 실행) + 가짜 CLI', () => {
  it('첫 답 지어낸 포트 → 고치기 글을 받은 둘째 답 통과 · 프롬프트에 graph.evidence(잰 PCM)가 실림 · 기록 파일 등급 loopback-fake', { timeout: 60000 }, () => {
    if (process.platform === 'win32') return // 가짜 실행 파일은 셸 스크립트(이 시험은 Linux CI) — Windows 실기기는 UNVERIFIED
    const dir = mkdtempSync(join(tmpdir(), 'pk12-cli-')), seen = join(dir, 'prompts.log'), bin = join(dir, 'fake-claude')
    writeFileSync(bin, `#!/usr/bin/env node
let s=''; process.stdin.on('data',d=>s+=d); process.stdin.on('end',()=>{ require('fs').appendFileSync(${JSON.stringify(seen)}, s.length+'\\n'+(s.includes('"evidence"')?'EVIDENCE ':'')+(s.includes('"peaksHz"')?'PCM ':'')+(s.includes('"problemsWithYourLastAnswer":')?'FEEDBACK':'')+(process.env.ANTHROPIC_API_KEY?' PAIDKEY':'')+'\\n');
 process.stdout.write(s.includes('"problemsWithYourLastAnswer":') ? ${JSON.stringify(good)} : ${JSON.stringify(badPort)}) })
`)
    chmodSync(bin, 0o755)
    const out = join(dir, 'out')
    const r = spawnSync(process.execPath, [resolve(__dirname, 'ai-loop-compare.ts'), '--fake-cli', bin, '--models', 'cli:claude', '--cases', 'metal-sound', '--out', out], { encoding: 'utf8', timeout: 55000, env: { ...process.env, ANTHROPIC_API_KEY: 'should-be-removed' } })
    expect(r.status, r.stderr).toBe(0)
    const file = readdirSync(out).find((f) => f.endsWith('-FAKE.json'))!
    const rep = JSON.parse(readFileSync(join(out, file), 'utf8')).reports[0]
    expect(rep).toMatchObject({ id: 'metal-sound', model: 'cli:claude', grade: 'loopback-fake', stop: 'accepted', calls: 2 })
    expect(rep.attempts[0].codes).toEqual(['hallucinated-port'])
    const log = readFileSync(seen, 'utf8')
    expect(log).toMatch(/EVIDENCE PCM \n/) // 첫 요청: 증거·잰 PCM, 고치기 글 없음
    expect(log).toMatch(/EVIDENCE PCM FEEDBACK/) // 둘째: 고치기 글
    expect(log).not.toMatch(/PAIDKEY/) // NO-PAID-API-01: 종량제 키는 CLI에 안 넘어감(같은 connections.cjs 길)
  })
})
