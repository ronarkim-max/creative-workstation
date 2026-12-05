/**
 * SPEED-PAR-01(사용자 2026-11-21 14:50 "작품 만드는 시간이 너무 느리니까 … 빨리빨리 할 수 있는 방법 생각해봐 … 병렬 에이전트 적극적으로 사용해가지고"):
 * 첫 짓기를 **프로그램마다 동시에**: 본래 부름은 앱 안 노드만(parallel · 바깥 앱 단계 없음 → 빨리 끝남), 그와 함께
 * Blender·TouchDesigner·Pure Data·Max를 그 프로그램의 MCP 도구만 가진 Claude 부름 하나씩이 짓는다(데스크톱 ai-parallel.cjs).
 * - 고를 프로그램: 사람이 고른 것(PICK-APPS-01) · '알아서'면 넷 모두 — 각 부름이 요청에 그 프로그램이 필요 없으면 바로 needed:false로 끝냄.
 * - 서로 잇기: 앱이 이미 주고받는 신호 이름(sound·surface·swarm → TD·Max, cw_pitch·cw_gate·cw_area → Pd)을 모두에게 같은 규칙으로 줌.
 * - 카드: 짓는 동안 프로그램마다 한 줄 · 끝나면 '지은 것' 칸에 프로그램마다 결과 · 지은 것이 있으면 시간이 다 돼도 남음(KEEP-BUILT-01).
 * - 데스크톱에 이 부름이 없으면(옛 실행본·브라우저) 예전 한 부름 길 그대로.
 */
import { aiBuild, type AppBuilt } from './ai-build-progress.ts'
import { aiTimeLimit, CALL_MAX_MS, isLong, MIN_CALL_MS } from './ai-time-budget.ts'
import type { AppKey } from './ai-apps.tsx'
import type { XReady } from '../loop/ai-xbuild.ts'

type ExtApp = Exclude<AppKey, 'music'> // SEQ-LINK-01: 앱 안 시퀀서는 프로그램별 부름이 없음(본래 부름 몫)
/** ONE-AGENT-01(사용자 12-05 23:58 "혼자서 다 처리 … 연속성" → "그렇게해"): 'all' = 한 AI가 고른 프로그램 모두를 한 작품으로 */
type PartApp = ExtApp | 'all'
const ORDER: readonly ExtApp[] = ['blender', 'td', 'pd', 'max']
const NAME: Record<PartApp, string> = { blender: 'Blender', td: 'TouchDesigner', pd: 'Pure Data', max: 'Max', all: '한 AI' }
/** 한 AI가 모두 짓기(기본) — false면 예전처럼 프로그램마다 따로(시험·되돌리기용) */
export const ONE_AGENT = { on: true }

/** lost(PK-18): 짓는 도중 그 앱(앱 안 Blender 실행기)이 멈춰 사라진 MCP 쓰기 수 — writes(남은 쓰기)에는 안 셈 */
/** verify(DESIGN-VERIFY-01): 앱이 보이는 결과를 직접 잰 것(지금 TD) — ok 아니면 '설계대로 안 됨' */
export interface PartVerify { ok: boolean; lines: string[]; why?: string; repaired?: boolean; /** DESIGN-VERIFY-02: measured = 보이는 결과를 잼(TD) · structure = 패치 구조로만 확인(Max — 소리는 못 잼) */ kind?: 'measured' | 'structure' }
export interface PartResult { app: PartApp; status: 'done' | 'off' | 'error'; needed: boolean; summary: string; built: string[]; writes: number; why: string; lost?: number; verify?: PartVerify; rounds?: number; limitHit?: boolean; stoppedEarly?: boolean }
let cur: { apps: ExtApp[]; promise: Promise<PartResult[]>; results: PartResult[] } | null = null

/** 데스크톱 답 하나 → 결과(믿지 않는 입력: 모양이 틀리면 글만) */
function readVerify(v: unknown): PartVerify | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as { ok?: unknown; results?: unknown; why?: unknown; repaired?: unknown; kind?: unknown }
  const rs = Array.isArray(o.results) ? o.results.filter((x): x is { ok: boolean; part: string; text: string } => !!x && typeof x === 'object' && typeof (x as { part?: unknown }).part === 'string' && typeof (x as { text?: unknown }).text === 'string').slice(0, 8) : []
  return { ok: o.ok === true && rs.length > 0 && rs.length === (o.results as unknown[]).length && rs.every((x) => x.ok === true), lines: rs.map((x) => `${x.ok === true ? '✓' : '✗'} ${x.part.slice(0, 80)} — ${x.text.slice(0, 160)}`), ...(typeof o.why === 'string' ? { why: o.why.slice(0, 200) } : {}), ...(o.repaired === true ? { repaired: true } : {}), ...(o.kind === 'structure' ? { kind: 'structure' as const } : o.kind === 'measured' ? { kind: 'measured' as const } : {}) }
}
export function readPart(app: PartApp, r: { status: string; content?: string; why?: string; writes?: Record<string, number>; lost?: Record<string, number>; verify?: unknown; rounds?: unknown; limitHit?: unknown; stoppedEarly?: unknown } | null | undefined): PartResult {
  const sum = (o: Record<string, number> | undefined) => Object.values(o ?? {}).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)
  const writes = sum(r?.writes), lost = sum(r?.lost)
  if (!r || r.status !== 'done') return { app, status: r?.status === 'off' ? 'off' : 'error', needed: true, summary: '', built: [], writes, why: String(r?.why ?? '답 없음').slice(0, 200), ...(lost ? { lost } : {}) }
  // PK-18(짓는 도중 끊김): AI가 끝 답을 줬어도 그 앱이 도중에 멈춰 고친 것이 사라졌으면 '지었음'이 아님 — 남은 쓰기가 없으면 못 지음, 있으면 일부(아래 partial)
  if (lost) return { app, status: 'error', needed: true, summary: '', built: [], writes, why: `짓는 도중 앱 안 ${NAME[app]} 실행기가 멈춰 MCP로 고친 ${lost}번이 사라졌어요(다시 켠 실행기는 작품의 사본을 다시 엶 · AI의 끝 답은 믿지 않음)`, lost }
  let j: unknown = null
  try { j = JSON.parse(r.content ?? '') } catch { /* 아래 */ }
  const o = (j && typeof j === 'object' ? j : {}) as { needed?: unknown; summary?: unknown; built?: unknown }
  const built = Array.isArray(o.built) ? o.built.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 200)).slice(0, 12) : []
  const verify = readVerify(r.verify)
  const long = { ...(Number.isInteger(r.rounds) && (r.rounds as number) > 0 ? { rounds: r.rounds as number } : {}), ...(r.limitHit === true ? { limitHit: true } : {}), ...(r.stoppedEarly === true ? { stoppedEarly: true } : {}) }
  return { app, status: 'done', needed: o.needed !== false, summary: typeof o.summary === 'string' ? o.summary.slice(0, 600) : '', built, writes, why: '', ...(verify ? { verify } : {}), ...long }
}
/**
 * PC-PART-01(PC 11-22 12:05): 앱별 부름이 끝 답을 못 줘도(시간 초과·멈춤·오류) 그동안 그 앱 MCP로 **실제로 고친 것**이 있으면 '실패 — 못 지음'이 아니라
 * '일부 지음' — 고친 것은 그 앱에 남아 있고 카드의 실행 취소가 되돌린다(KEEP-BUILT-01의 앱별 판). 고친 것이 0일 때만 '못 지음'.
 */
const partial = (x: PartResult) => x.status !== 'done' && x.writes > 0
const why = (w: string) => /안에 답하지/.test(w) ? '시간 다 됨' : /사람이 멈췄/.test(w) ? '멈춤' : /실행기가 멈춰/.test(w) ? w.slice(0, 160) : `끝 답 없음(${w.slice(0, 80)})`
const partialText = (x: PartResult) => `${why(x.why)} · MCP로 ${x.writes}번 고침(남김 · 실행 취소로 되돌림)`
const vtext = (v: PartVerify) => `${v.kind === 'structure' ? (v.ok ? '패치 구조로 확인 — 설계대로 이어짐(소리는 못 잼)' : v.lines.some((l) => l.startsWith('✗')) ? '패치 구조를 읽어 보니 설계대로 안 이어짐' : '패치 구조를 다 확인 못함(설계대로인지 모름)') : v.ok ? '보이는 결과를 재 봄 — 설계대로' : v.lines.some((l) => l.startsWith('✗')) ? '보이는 결과를 재 보니 설계대로 안 나옴' : '보이는 결과를 다 재지 못함(설계대로인지 모름)'}${v.repaired ? '(한 번 고쳐 다시 잼)' : ''}: ${[...v.lines, ...(v.why ? [v.why] : [])].join(' · ') || '잴 약속 없음'}`
/** LONG-BUILD-01: 다듬기 차례 · 한도·멈춤으로 일찍 끝남 */
const longText = (x: PartResult) => [x.rounds ? `다듬기 ${x.rounds}번` : '', x.limitHit ? '사용 한도에 닿아 멈춤 — 그때까지 결과 남김' : '', x.stoppedEarly ? '다듬는 중 멈춤 — 앞 판 남김' : ''].filter(Boolean).join(' · ')
const unmet = (x: PartResult) => x.status === 'done' && x.needed && !!x.verify && !x.verify.ok
const line = (x: PartResult) => { const t = line0(x), l = longText(x); return l ? `${t} (${l})` : t }
const line0 = (x: PartResult) => unmet(x) ? `${NAME[x.app]}: ${vtext(x.verify!)}` : x.status === 'done' && x.needed && x.verify?.ok ? `${NAME[x.app]}: ${vtext(x.verify)}` : partial(x) ? `${NAME[x.app]}: 일부 지음 — ${partialText(x)}` : x.status !== 'done' ? `${NAME[x.app]}: 못 지음 — ${x.why}` : !x.needed ? `${NAME[x.app]}: 이 요청엔 안 씀` : `${NAME[x.app]}: ${x.built.length ? x.built.slice(0, 3).join(' · ') : x.summary || '지음'}`

/** 첫 짓기 시작 때(장면을 연 뒤) — 프로그램별 부름을 띄움. 띄웠으면 true(본래 부름은 앱 안만) */
export function partsStart(request: string, ap: { apps?: AppKey[] } | null, startMs: number, minutes: number = aiTimeLimit.minutes(), now: () => number = Date.now, attachments: { id: string }[] = []): boolean {
  cur = null
  const b = typeof window !== 'undefined' ? window.creativeConnections : undefined
  if (!b?.askLocalAIPart || !ap) return false
  const apps = ORDER.filter((a) => (ap.apps ?? ORDER).includes(a))
  if (!apps.length) return false
  const left = minutes * 60_000 - (now() - startMs)
  const deepMs = Math.max(MIN_CALL_MS, Math.min(CALL_MAX_MS, left))
  const totalMs = isLong(minutes) ? Math.max(deepMs, Math.min(6 * 3_600_000, Math.round(left))) : undefined // LONG-BUILD-01
  const results: PartResult[] = []
  const one = async (app: PartApp): Promise<PartResult> => {
    aiBuild.addLive(`${NAME[app]}: 짓는 중${app === 'all' ? '(한 작품으로 · 서로 값을 주고받게)' : '(동시에)'}`)
    const x = await b.askLocalAIPart!({ app, request, deepMs, ...(app === 'all' ? { apps } : {}), ...(totalMs ? { totalMs } : {}), ...(attachments.length ? { attachments } : {}) }).then((r) => readPart(app, r), (e: unknown) => readPart(app, { status: 'error', why: e instanceof Error ? e.message : String(e) }))
    results.push(x); if (x.status !== 'done' || x.needed) aiBuild.addLive(line(x))
    return x
  }
  if (ONE_AGENT.on) NAME.all = `한 AI(${apps.map((a) => NAME[a]).join('·')})`
  cur = { apps, promise: Promise.all(ONE_AGENT.on ? [one('all')] : apps.map(one)), results }
  return true
}
export const partsActive = () => cur !== null
/** 본래 부름에 실을 값: 동시 짓기면 바깥 앱 없음 + parallel */
export function partsAp<T extends { apps?: AppKey[] } | null>(ap: T): T | { apps: AppKey[]; parallel: true } { return cur ? { apps: !ap?.apps || ap.apps.includes('music') ? ['music'] : [], parallel: true } : ap } // SEQ-LINK-01: 앱 안 시퀀서는 본래 부름 몫(고르면 그대로)
/** 본래 부름의 짓기 문법: 동시 짓기면 바깥 앱 단계를 묻지 않음(꼭 넣을 앱도 없음) */
export function partsReady(x: XReady): XReady { return cur ? { blender: false, td: false, max: false, pd: false, off: ['blender', 'td', 'max', 'pd'] } : x }
/** 지은 것이 있는 프로그램 수(KEEP-BUILT-01) */
export const partsBuilt = (): number => (cur?.results ?? []).filter((x) => x.writes > 0 || (x.status === 'done' && x.needed && x.built.length > 0)).length
/** 요청에 필요 없다고 한 프로그램은 카드에 안 씀(사용자 11-21 14:31 — 안 쓰는 앱 이야기로 시끄럽지 않게) */
export const partsRows = (): AppBuilt[] => (cur?.results ?? []).filter((x) => x.status !== 'done' || x.needed).map((x): AppBuilt => unmet(x) ? { app: NAME[x.app], status: x.verify!.lines.some((l) => l.startsWith('✗')) || !x.verify!.lines.length ? 'unmet' : 'unknown', text: line(x).replace(/^[^:]+: /, '') } : partial(x) ? { app: NAME[x.app], status: 'partial', text: partialText(x) } : ({ app: NAME[x.app], status: x.status !== 'done' ? 'failed' : !x.needed ? 'skipped' : x.writes > 0 || x.built.length ? 'built' : 'unknown', text: line(x).replace(/^[^:]+: /, '') }))
export const partsSummary = (): string => (cur?.results ?? []).filter((x) => x.status === 'done' && x.needed && (x.writes > 0 || x.built.length)).map((x) => `${NAME[x.app]} ${x.built.length || x.writes}개${unmet(x) ? '(설계대로 안 됨 — 아래 확인)' : x.verify?.ok ? (x.verify.kind === 'structure' ? '(구조 확인 ✓)' : '(보이는 결과 재 봄 ✓)') : ''}`).join(' · ')

/** 본래 부름이 끝난 뒤: 프로그램별 부름이 다 끝날 때까지 기다림(카드는 '짓는 중' 그대로 · 멈추기는 모두 끊음) */
export async function partsDone(): Promise<void> { if (cur) await cur.promise }
/** 카드가 결과(띄움)로 바뀌면 프로그램마다 한 줄씩 '지은 것'에 더함 — 한 번만 */
export function partsFinish(): void {
  if (!cur || !cur.results.length) return
  const rows = partsRows()
  let done = false, off: (() => void) | null = null
  const put = (): boolean => {
    if (done) return true
    const s = aiBuild.get()
    if (s.status === 'failed') { done = true; return true }
    if (s.status !== 'applied') return false
    const mine = new Set([...rows.map((r) => r.app), ...(cur?.apps ?? []).map((a) => NAME[a])]) // ONE-AGENT-01: 한 AI 줄이 그 프로그램들의 옛 줄을 바꿈(검토 반영)
    done = true; aiBuild.set({ ...s, apps: [...(s.apps ?? []).filter((a) => !mine.has(a.app)), ...rows] })
    return true
  }
  if (!put()) off = aiBuild.subscribe(() => { if (put()) off?.() })
}
/** 시험·다음 짓기 */
export function partsReset(): void { cur = null }
