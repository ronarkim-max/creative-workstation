/** SPEED-PAR-01 프로그램별 동시 부름(화면 쪽) — 가짜 데스크톱. 등급: unit. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { aiBuild } from './ai-build-progress.ts'
import { ONE_AGENT, partsAp, partsBuilt, partsDone, partsFinish, partsReady, partsReset, partsStart, readPart } from './ai-parallel-build.ts'

type W = { creativeConnections?: unknown }
const setBridge = (b: unknown) => { (window as unknown as W).creativeConnections = b }
// ONE-AGENT-01: 아래 시험 대부분은 프로그램마다 따로 부르는 길(남아 있음) — 기본(한 AI)은 끝 시험
beforeEach(() => { ONE_AGENT.on = false })
afterEach(() => { partsReset(); setBridge(undefined); aiBuild.close(); ONE_AGENT.on = true })

describe('SPEED-PAR-01 ai-parallel-build', () => {
  it('데스크톱에 부름이 없으면 예전 길(한 부름) 그대로', () => {
    setBridge({})
    expect(partsStart('x', {}, 0)).toBe(false)
    expect(partsAp({ apps: ['pd' as const] })).toEqual({ apps: ['pd'] })
    expect(partsReady({ blender: true, td: true, max: false, pd: true })).toEqual({ blender: true, td: true, max: false, pd: true })
  })
  it('고른 프로그램마다 동시에 하나씩(알아서면 넷) · 남은 시간을 줌 · 본래 부름은 앱 안만(parallel) · 바깥 앱 단계는 묻지 않음', async () => {
    const asked: { app: string; deepMs: number }[] = [], release: (() => void)[] = []
    setBridge({ askLocalAIPart: (q: { app: string; deepMs: number }) => { asked.push(q); return new Promise((ok) => release.push(() => ok({ status: 'done', app: q.app, content: JSON.stringify({ needed: q.app !== 'max', summary: 's', built: q.app === 'max' ? [] : [`CW_${q.app}`] }), writes: { [q.app]: q.app === 'max' ? 0 : 1 } }))) } })
    aiBuild.set({ status: 'running', ai: 'Claude', attempt: 1, phase: 'asking', startedAt: 0, request: 'x', stopping: false })
    expect(partsStart('파란 공', {}, 0, 5, () => 60_000)).toBe(true)
    expect(asked.map((a) => a.app)).toEqual(['blender', 'td', 'pd', 'max']) // 끝나기 전에 넷이 이미 떠 있음 = 동시
    expect(asked[0]!.deepMs).toBe(240_000)
    expect(partsAp({})).toEqual({ apps: ['music'], parallel: true }) // SEQ-LINK-01: 앱 안 시퀀서는 본래 부름 몫(알아서면 함께)
    expect(partsAp({ apps: ['td'] })).toEqual({ apps: [], parallel: true }) // 시퀀서를 뺐으면 본래 부름도 안 씀
    expect(partsReady({ blender: true, td: true, max: true, pd: true })).toMatchObject({ blender: false, td: false, max: false, pd: false })
    expect(aiBuild.live().filter((l) => l.includes('짓는 중(동시에)'))).toHaveLength(4)
    release.forEach((f) => f()); await partsDone()
    expect(partsBuilt()).toBe(3)
    expect(aiBuild.live().filter((l) => l.startsWith('Max:') && !l.includes('짓는 중'))).toHaveLength(0) // 필요 없다고 한 Max는 결과 줄을 안 씀
    // 카드가 결과로 바뀌면 프로그램마다 한 줄
    partsFinish()
    aiBuild.set({ status: 'applied', ai: 'Claude', calls: 1, ms: 1, summary: 's', revision: 1, problems: [], stopped: false, apps: [] })
    const s = aiBuild.get()
    expect(s.status === 'applied' && s.apps?.map((a) => [a.app, a.status])).toEqual([['Blender', 'built'], ['TouchDesigner', 'built'], ['Pure Data', 'built']])
  })
  it('사람이 고른 것만(Pd만) · 못 붙은 프로그램은 이유', async () => {
    const asked: string[] = []
    setBridge({ askLocalAIPart: async (q: { app: string }) => { asked.push(q.app); return { status: 'off', app: q.app, why: '다리 안 붙음' } } })
    expect(partsStart('x', { apps: ['pd'] }, 0)).toBe(true)
    await partsDone()
    expect(asked).toEqual(['pd']); expect(partsBuilt()).toBe(0)
    expect(readPart('td', { status: 'done', content: 'not json' })).toMatchObject({ status: 'done', built: [], needed: true })
    expect(readPart('td', null)).toMatchObject({ status: 'error' })
  })
  it('PC-PART-01: 앱별 부름이 시간 안에 끝 답을 못 줘도 MCP로 고친 것이 있으면 "일부 지음"(실패 아님) · 고친 것이 없을 때만 "실패 — 못 지음"', async () => {
    const T = 'Claude (구독 · Claude Code CLI)가 137.548초 안에 답하지 않았어요'
    const ans: Record<string, unknown> = {
      blender: { status: 'error', app: 'blender', why: T, writes: { blender: 2 } },
      td: { status: 'error', app: 'td', why: 'AI 부르기를 사람이 멈췄어요', writes: { td: 3 } },
      pd: { status: 'error', app: 'pd', why: T, writes: { pd: 0 } },
    }
    setBridge({ askLocalAIPart: async (q: { app: string }) => ans[q.app] })
    aiBuild.set({ status: 'running', ai: 'Claude', attempt: 1, phase: 'asking', startedAt: 0, request: 'x', stopping: false })
    expect(partsStart('x', { apps: ['blender', 'td', 'pd'] }, 0)).toBe(true)
    await partsDone()
    expect(partsBuilt()).toBe(2)
    expect(aiBuild.live()).toContain('Blender: 일부 지음 — 시간 다 됨 · MCP로 2번 고침(남김 · 실행 취소로 되돌림)')
    expect(aiBuild.live()).toContain('TouchDesigner: 일부 지음 — 멈춤 · MCP로 3번 고침(남김 · 실행 취소로 되돌림)')
    expect(aiBuild.live()).toContain(`Pure Data: 못 지음 — ${T}`)
    partsFinish()
    aiBuild.set({ status: 'applied', ai: 'Claude', calls: 1, ms: 1, summary: 's', revision: 1, problems: [], stopped: false, apps: [] })
    const s = aiBuild.get()
    expect(s.status === 'applied' && s.apps).toEqual([
      { app: 'Blender', status: 'partial', text: '시간 다 됨 · MCP로 2번 고침(남김 · 실행 취소로 되돌림)' },
      { app: 'TouchDesigner', status: 'partial', text: '멈춤 · MCP로 3번 고침(남김 · 실행 취소로 되돌림)' },
      { app: 'Pure Data', status: 'failed', text: `못 지음 — ${T}` },
    ])
    // 다른 까닭(시간·멈춤이 아님)은 그 까닭을 짧게
    expect(readPart('max', { status: 'error', why: 'CLI가 죽었어요', writes: { max: 1 } })).toMatchObject({ status: 'error', writes: 1 })
  })
  it('PK-18: 끝 답을 받았어도 짓는 도중 실행기가 멈춰 고친 것이 사라졌으면 지었음이 아님 — 남은 쓰기 0 = 못 지음 · 있으면 일부', () => {
    const done = { status: 'done', content: '{"needed":true,"summary":"숨 쉬는 탑","built":["탑"]}' }
    const gone = readPart('blender', { ...done, writes: { blender: 0 }, lost: { blender: 1 } })
    expect(gone).toMatchObject({ status: 'error', writes: 0, lost: 1, built: [] }); expect(gone.why).toContain('실행기가 멈춰 MCP로 고친 1번이 사라졌어요')
    const some = readPart('blender', { ...done, writes: { blender: 2 }, lost: { blender: 1 } })
    expect(some).toMatchObject({ status: 'error', writes: 2, lost: 1 })
    expect(readPart('blender', { ...done, writes: { blender: 1 } })).toMatchObject({ status: 'done', built: ['탑'] }) // 멈춤이 없으면 예전 그대로
  })
  it('LONG-BUILD-01: 1시간 이상이면 totalMs(전체) + 한 부름은 45분 안 · 다듬기 횟수·한도 멈춤을 카드 줄에 씀 · 45분이면 totalMs 없음', async () => {
    const asked: { app: string; deepMs: number; totalMs?: number }[] = []
    setBridge({ askLocalAIPart: async (q: { app: string; deepMs: number; totalMs?: number }) => { asked.push(q); return { status: 'done', app: q.app, content: JSON.stringify({ needed: true, summary: 's', built: [`CW_${q.app}`] }), writes: { [q.app]: 3 }, rounds: 4, ...(q.app === 'td' ? { limitHit: true } : {}) } } })
    aiBuild.set({ status: 'running', ai: 'Claude', attempt: 1, phase: 'asking', startedAt: 0, request: 'x', stopping: false })
    expect(partsStart('x', { apps: ['blender', 'td'] }, 0, 180, () => 60_000)).toBe(true)
    await partsDone()
    expect(asked[0]).toMatchObject({ deepMs: 2_700_000, totalMs: 3 * 3_600_000 - 60_000 })
    const lines = aiBuild.live()
    expect(lines.find((l) => l.startsWith('Blender:') && !l.includes('짓는 중'))).toContain('다듬기 4번')
    expect(lines.find((l) => l.startsWith('TouchDesigner:') && !l.includes('짓는 중'))).toContain('사용 한도에 닿아 멈춤 — 그때까지 결과 남김')
    partsReset(); asked.length = 0
    expect(partsStart('x', { apps: ['pd'] }, 0, 45, () => 0)).toBe(true); await partsDone()
    expect(asked[0]!.totalMs).toBeUndefined()
  })
  it('ONE-AGENT-01(기본): 한 AI가 고른 프로그램 모두를 한 부름으로(app all + apps) · 붙인 파일도 함께 · 카드 한 줄', async () => {
    ONE_AGENT.on = true
    const asked: Record<string, unknown>[] = []
    setBridge({ askLocalAIPart: async (q: Record<string, unknown>) => { asked.push(q); return { status: 'done', app: 'all', content: JSON.stringify({ needed: true, summary: 's', built: ['Blender: CW_x', 'TouchDesigner: n'] }), writes: { blender: 2, td: 1 } } } })
    aiBuild.set({ status: 'running', ai: 'Claude', attempt: 1, phase: 'asking', startedAt: 0, request: 'x', stopping: false })
    expect(partsStart('꽃', { apps: ['blender', 'td', 'pd'] }, 0, 45, () => 0, [{ id: 'a1' }, { id: 'a2' }])).toBe(true)
    await partsDone()
    expect(asked).toHaveLength(1)
    expect(asked[0]).toMatchObject({ app: 'all', apps: ['blender', 'td', 'pd'], attachments: [{ id: 'a1' }, { id: 'a2' }] })
    expect(aiBuild.live().some((l) => l.startsWith('한 AI(Blender·TouchDesigner·Pure Data): 짓는 중(한 작품으로'))).toBe(true)
    expect(partsBuilt()).toBe(1)
  })
})
