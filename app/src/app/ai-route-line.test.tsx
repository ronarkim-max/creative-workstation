// D5 / FC-10 AI 카드의 TaskRoute 덩이: 이유 · 실제 길 · 비용(추정/실측 구분) · 전환/복구 상태 · '다음 부름은 다른 길로' 단추(한 번만 · 설정 그대로).
// 등급: unit(기록 모양은 desktop/cm-task-route.cjs view()와 같음 — 데스크톱 쪽 실제 값은 desktop/cm-task-route.test.cjs).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { routeLines, otherRoute, type TaskRouteView } from './ai-route-report.ts'
import { AIRouteLine } from './ai-route-line.tsx'

const base = (o: Partial<TaskRouteView> = {}): TaskRouteView => ({
  requestedMode: 'auto', selectedRoute: 'code-mode', wanted: 'code-mode', class: 'cross-dep', policyVersion: 'd5-route-1', transactionId: 'sess_a', status: 'done',
  reasons: ['여러 엔진(app·blender·max) 사이 중간 값 의존: 한 곳에서 읽은 값으로 다른 곳을 지음 → Code Mode(값을 모델이 옮기지 않음)', '재벤치 기준(재벤치 M01 n=3): code-mode ≈21 · direct ≈81'],
  held: [], candidates: ['run_1'], estimate: { tokensK: 199.3, turns: 7.7, s: 28.6, from: '재벤치 M01 평균(n=3) — 추정' },
  metrics: { routerMs: 0.8, routerTokens: 0, toolCalls: 4, rejected: 0, unknown: 0, reads: 1, ms: 21000 }, ...o,
})
afterEach(() => { delete (window as { creativeConnections?: unknown }).creativeConnections; vi.resetModules() })

describe('D5 AI 카드 길 덩이', () => {
  it('이유·실제 길·비용(추정과 실측을 나눔 · 라우터 0토큰)·후보', () => {
    const l = routeLines(base())
    expect(l.head).toBe('AI 길: Code Mode(Auto)')
    expect(l.cost).toBe('추정 입력 ≈199k 토큰·왕복 ≈7.7·≈28.6s(재벤치 M01 평균(n=3) — 추정) · 이번 실측: 도구 4번·21.0s·토큰 수는 안 옴 · 라우터 0토큰·0.8ms')
    expect(l.state).toEqual(['미채택 후보 1개(사람 채택 대기)'])
    expect(l.why[0]).toMatch(/중간 값 의존/)
  })
  it('복구·전환·막힘 상태 글 · 다른 길', () => {
    const r = base({ selectedRoute: 'direct', wanted: 'direct', held: [{ app: 'max', n: 1 }], switch: { from: 'sess_0', fromRoute: 'code-mode', to: 'direct', kept: ['run_9'], note: '' }, candidates: [], metrics: { routerMs: 1, routerTokens: 0, toolCalls: 1, rejected: 1, unknown: 1, reads: 0 } })
    const l = routeLines(r)
    expect(l.state).toEqual(['복구 먼저: max(결과 모르는 쓰기 — 읽기 전 쓰기 거절)', '확인은 앱 단위 — 그 앱의 읽기 도구가 한 번 정상으로 답하면 풀림(바뀐 물체를 골라 읽는지는 보지 않음)', '이번 부름에 결과 모르는 쓰기 1번 — 다시 보내지 않음 · 다음 부름은 읽어 확인부터', '전환: Code Mode → Direct · 앞 부름의 미채택 후보 1개 그대로'])
    expect(otherRoute(r)).toBe('code-mode')
    const b = base({ selectedRoute: 'blocked', wanted: 'code-mode', status: 'blocked', requestedMode: 'code-mode' })
    expect(routeLines(b).head).toBe('AI 길: 막힘(사람이 Code Mode)'); expect(otherRoute(b)).toBe('direct')
    expect(otherRoute(base({ selectedRoute: 'none' }))).toBeNull()
    expect(routeLines(base({ saveFailed: true, candidates: [] })).state[0]).toMatch(/디스크에 못 씀 — 지금은 막지만 데스크톱을 다시 켜면/)
    expect(routeLines(base({ held: [{ app: 'blender', why: 'unknown-app', restored: true }, { app: 'max', why: 'restore-failed' }], candidates: [] })).state[0]).toBe('복구 먼저: blender(결과 모르는 쓰기 — 어느 앱인지 몰라 닿던 앱 모두 · 데스크톱을 다시 켜기 전 기록 — 읽기 전 쓰기 거절), max(지난 기록을 못 읽음 — 읽어 확인 먼저)')
    expect(routeLines(base({ cmHalt: true, status: 'failed', candidates: [] })).state).toEqual(['Code Mode 실행 멈춤: 결과 모르는 쓰기 — 같은 실행을 다시 보내지 않음', '도구가 모두 실패 — 실측에서 성공으로 안 셈'])
  })
  it('단추: 다음 부름 한 번만 다른 길(next — 앞 부름 id와 길) · 이유 펼치기', async () => {
    const sent: unknown[] = []
    ;(window as unknown as { creativeConnections: unknown }).creativeConnections = { codeModeSet: async (on: boolean, mode: string, next: unknown) => { sent.push({ on, mode, next }); return { on, mode, next: 'direct', env: 'off', effective: { hybrid: true, write: true } } } }
    render(<p><AIRouteLine route={base()} /></p>)
    expect(screen.getByTestId('ai-route-line').textContent).toMatch(/AI 길: Code Mode\(Auto\) · 미채택 후보 1개/)
    fireEvent.click(screen.getByRole('button', { name: '길 이유·비용' }))
    expect(screen.getByTestId('ai-route-detail').textContent).toMatch(/라우터 0토큰/)
    fireEvent.click(screen.getByTestId('ai-route-switch'))
    await waitFor(() => expect(screen.getByTestId('ai-route-line').textContent).toMatch(/다음 AI 부름 한 번은 Direct/))
    expect(sent).toEqual([{ on: true, mode: 'auto', next: { mode: 'direct', from: 'sess_a', fromRoute: 'code-mode' } }])
  })
})
