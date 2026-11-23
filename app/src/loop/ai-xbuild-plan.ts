/**
 * AI-XBUILD-01: 기존 구조 제안 길(planWorld → planFromAI 검사)에 세 프로그램 짓기 단계를 끼운다 — ai-plan.ts는 건드리지 않음.
 * 답의 blender·td·max 단계를 떼어(ai-xbuild.ts) 모양을 검사하고, 나머지(앱 안 노드)는 그대로 planWorld가 검사한다.
 * 짓기 단계가 틀리면 그 이유가 문제로 돌아가 고쳐 묻기(planWithRepair)에 실린다. 실행은 app/ai-xbuild-run.ts(작품에 넣을 때).
 */
import type { CommandState } from '../model/commands.ts'
import type { PlanOutcome } from './ai-plan.ts'
import { describeXBuild, hasXBuild, splitXBuild, XAPP_NAMES, type XApp, type XBuild, type XProblem, type XReady } from './ai-xbuild.ts'
import { requiredApps, runMaxSends, type SentToMax } from './ai-xbuild-must.ts'

export type { XApp }
/** 짓는 동안 바로 넣은 것을 '앱 안 몫'으로 돌려주는 고리(app/ai-live-work.ts가 검) — 없거나 바로 넣은 것이 없으면 null */
let liveRest: ((rest: string) => PlanOutcome | null) | null = null
export const setLiveRest = (f: typeof liveRest): void => { liveRest = f }

export type XPlanOutcome = PlanOutcome & { xbuild?: XBuild; xskipped?: XProblem[]; sentMax?: SentToMax[]; sendNotes?: string[] }

/**
 * request(첫 짓기 요청 글): 요청이 부른 이어진 앱 = graph.build.required(AI에게 '꼭') — 빠졌는지는 돌려 봄(ai-xbuild-must withAppCheck)이 봄.
 * AI-XBUILD-MUST-01: Max가 이어져 있으면 Max로 보내기(send)는 제안으로 두지 않고 그물 보내기 노드로 같은 한 칸에(사용자 결정 11-18 21:58 첫 짓기는 바로).
 */
export function withXBuild<G extends object>(graph: G, parse: (raw: string, b: CommandState, makeId?: () => string) => PlanOutcome, ready: XReady, request = ''): { graph: G & { build: ReturnType<typeof describeXBuild> }; parse: (raw: string, b: CommandState, makeId?: () => string) => XPlanOutcome; required: XApp[] } {
  const required = requiredApps(request, ready)
  const sendsNow = (o: PlanOutcome, raw: string, b: CommandState, makeId?: () => string): XPlanOutcome => (o.ok && ready.max ? runMaxSends(o, raw, b, makeId) : o)
  return {
    required,
    graph: { ...graph, build: describeXBuild(ready, required) },
    parse: (raw, b, makeId) => {
      const x = splitXBuild(raw)
      if (!x.found) return sendsNow(parse(raw, b, makeId), raw, b, makeId)
      if (x.problems.length) return { ok: false, problems: x.problems.map((p) => `${XAPP_NAMES[p.app]} 짓기: ${p.text}`), failures: x.problems.map((p) => ({ code: 'bad-shape' as const, text: `${XAPP_NAMES[p.app]} 짓기: ${p.text}` })) }
      const restSteps = (JSON.parse(x.rest) as { steps: unknown[] }).steps
      // AI-MUSIC-KEEP-01: 앱 안 단계가 없어도, 짓는 동안 이미 바로 넣은 것(app_apply_steps·app_music)이 있으면 그것이 앱 안 몫(다시 묻지 않음)
      const lo = restSteps.length ? null : liveRest?.(x.rest) ?? null
      if (!restSteps.length && !lo) return { ok: false, problems: ['앱 안 노드도 하나 이상 지어 주세요 — 소리·그림이 Result에 닿아야 들리고 보이고, TD·Max로 보낼 신호도 앱 안 노드가 냄'], failures: [{ code: 'bad-shape', text: '앱 안 단계가 없어요' }] }
      const o = lo ?? sendsNow(parse(x.rest, b, makeId), x.rest, b, makeId)
      if (!o.ok) return o
      // 이어지지 않은 앱의 단계는 짓지 않고 이유를 남김(나머지는 지음 — 거절이 아님)
      const spec: XBuild = { ...x.spec }, xskipped: XProblem[] = []
      for (const app of ['blender', 'td', 'max', 'pd'] as const) if (spec[app] && !(ready[app] ?? true)) { xskipped.push({ app, text: `${XAPP_NAMES[app]}가 이어지지 않아 이 부분은 짓지 못해요` }); spec[app] = null }
      const parts = (['blender', 'td', 'max', 'pd'] as const).filter((a) => spec[a]).map((a) => XAPP_NAMES[a])
      return { ...o, summary: `${o.summary}${parts.length ? ` · 함께 지을 앱: ${parts.join('·')}` : ''}`, ...(hasXBuild(spec) ? { xbuild: spec } : {}), ...(xskipped.length ? { xskipped } : {}) }
    },
  }
}
