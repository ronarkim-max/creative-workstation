/**
 * ① AI가 작품을 짓기(사용자 2026-11-16 21:59) — 화면의 구조 제안 경로가 쓰는 한 묶음:
 *  - graph   = 작품 그래프 + 식 문법(sum·fold 포함) + **바깥 세계**(TD·Blender·Max·Live에서 실제로 받은 구조의 값·범위·연결 상태)
 *  - observe = 구조 검사 뒤 실제로 돌려 본 관찰(소리 RMS·그림 픽셀 변화 등) + 계약·증거 + **식 그림 셰이더/식 소리 WASM 컴파일·실행 오류**(CW-704)
 *  - parse   = Live 읽기·바깥 보내기 제안을 아는 답 검사(planWorld)
 * 같은 고치기 반복(planWithRepair) 안에서 돌고, 결과는 사람이 검토(묶음별 부분 채택 · 실행 취소 한 칸).
 */
import type { CommandState } from '../model/commands.ts'
import { describeGraph, type Observe, type PlanOutcome } from './ai-plan.ts'
import { observerFor } from './ai-observe.ts'
import { withContract, withEvidence, type EvidenceBundle } from './evidence-observer.ts'
import { codeObserver, type CompileShader } from './ai-code-observe.ts'
import { describeWorld, planWorld, type WorldInputs } from './ai-world.ts'
import { structureStores } from './td-structure.ts'
import { fitGraph, type Fit, type Omitted } from './ai-graph-fit.ts'
import { withXBuild } from './ai-xbuild-plan.ts'
import type { XReady } from './ai-xbuild.ts'
import { mcpBuiltApps, mustInstruction, withAppCheck } from './ai-xbuild-must.ts'
import type { XApp } from './ai-xbuild.ts'

/** 지금 받은 바깥 앱 구조(없으면 null — 지어내지 않음) */
export const worldNow = (): WorldInputs => ({ td: structureStores.td.get()?.structure ?? null, blender: structureStores.blender.get()?.structure ?? null, max: structureStores.max.get()?.structure ?? null, ableton: structureStores.ableton.get()?.structure ?? null })

export interface BuildRequest { graph: ReturnType<typeof describeGraph> & { world: ReturnType<typeof describeWorld>; evidence?: EvidenceBundle; omitted?: Omitted }; observe: Observe; parse: (raw: string, base: CommandState, makeId?: () => string) => PlanOutcome; /** 요청표 61: 상한을 넘어 줄였는지(whole = 전부 실음) */ fit: Fit; /** AI-XBUILD-MUST-01: 요청 글 끝에 붙일 '꼭'(요청이 부른 이어진 앱) — 없으면 '' */ must: string; /** 부름마다 그 부름의 MCP 기록 writes를 알림(MCP로 실제로 지은 앱은 짓기 단계 없이도 됨) */ noteMcp: (writes: unknown) => void }

/** focus = 고른 것(선택 노드·조절 대상 노드) — 작품이 상한을 넘으면 그 둘레만 전문으로 싣는다(요청표 61) */
/** xready(AI-XBUILD-01, 시작 화면 첫 짓기만): 어느 앱을 지을 수 있나 — 주면 AI에게 짓기 문법을 주고 답의 blender·td·max 단계를 떼어 검사 */
/** request(AI-XBUILD-MUST-01): 첫 짓기 요청 글 — 요청이 부른 이어진 앱의 단계를 '꼭'으로 적고, 빠지면 돌려 봄 문제(app-step-missing:<앱>)로 고쳐 묻기 */
export function buildRequest(base: CommandState, evidence: EvidenceBundle | null, world: WorldInputs = worldNow(), compileShader?: CompileShader, focus: readonly string[] = [], xready?: XReady, request = ''): BuildRequest {
  const fitted = fitGraph({ ...describeGraph(base.document), world: describeWorld(world), ...(evidence ? { evidence } : {}) }, focus), graph = fitted.graph
  const observe = codeObserver(base, withEvidence(base, withContract(base, observerFor(base)), evidence), compileShader)
  const parse = (raw: string, b: CommandState, makeId?: () => string) => planWorld(raw, b, world, makeId)
  if (!xready) return { graph, observe, parse, fit: fitted.fit, must: '', noteMcp: () => undefined }
  const x = withXBuild(graph, parse, xready, request)
  const byMcp = new Set<XApp>()
  return { graph: x.graph, observe: withAppCheck(observe, x.required, () => byMcp), parse: x.parse, fit: fitted.fit, must: mustInstruction(x.required), noteMcp: (w) => { for (const a of mcpBuiltApps(w)) byMcp.add(a) } }
}
