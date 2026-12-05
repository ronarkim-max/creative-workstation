import type { CreativeConnections } from './connections.ts'
/** 창(DOM)이 없는 시험 환경에서도 읽히게 globalThis로 */
const conn = (): CreativeConnections | undefined => (globalThis as { creativeConnections?: CreativeConnections }).creativeConnections
/**
 * CODE-MODE-HYBRID-01 CM-06 — 사람 채택(화면 쪽 상태). 데스크톱 cm-adopt-main.cjs가 'cw:cm-run'으로 Code Mode run·실험 요약을 보내면 여기 모으고,
 * 기존 AI 카드(ai-build-overlay.tsx의 같은 카드 꼴 — 새 패널 아님)가 보여 준다. 사람이 누른 채택·부분 채택·되돌리기·다시 돌려 보기·절차 저장/등록은
 * 'cw:cm-adopt'로 데스크톱에 — 실제 채택은 데스크톱 run 상태 기계(cm-run-tx)가 화면에 'cm-commit'을 물어 runGrouped 실행 취소 한 칸으로 넣는다.
 * AI는 이 길에 닿지 않는다(채택은 사람만).
 */

/** CM-WHY-01: 명령 검사의 영어 이유를 사람 말로(원문은 '자세히' 기록에 그대로) — P77 PC: 다른 안 후보를 이어 넣으려다 결과 입력이 이미 차 있었음 */
export function cmWhy(detail: string): string {
  const m = /input "?([^"/\s]+)"?\/"?([^"\s]+)"? is occupied by/.exec(detail)
  if (m) return `${m[1] === 'node-result' ? `결과 화면의 ${m[2] === 'image' ? '그림' : m[2] === 'audio' ? '소리' : m[2]} 입력` : `${m[1]}의 ${m[2]} 입력`}에 이미 다른 노드가 이어져 있어요(앞에서 넣은 후보일 수 있어요) — 이 후보는 그 자리를 바꾸는 다른 안이라 같이 못 넣어요. 앞에서 넣은 후보라면 Ctrl+Z로 그것을 빼고 채택하세요(직접 이은 것이면 구조에서 그 연결을 바꾸세요) · 작품 그대로`
  return detail
}

export interface CmCall { callId: string; capability: string; route?: string; effect?: string; status: string; error?: string }
export interface CmRunView {
  runId: string; intent: string; seed: number | null; state: string; codeSha: string | null
  worker: { status: string; error: string | null; logs: string[] } | null
  reason: string | null
  rolledBack: { blender: unknown; app: unknown; pd: unknown } | null
  diff: { blender: { object: string; change: string; before?: number[]; after?: number[] }[] | null; app: unknown; appSummary: string | null; pd: { changed: boolean; writes: number; state: unknown } | null } | null
  parts: ('blender' | 'app' | 'pd')[]
  wrote: { capability: string; app: string; status: string }[]
  read: string[]
  journal: CmCall[]
  derived: { fidelity: 'derived'; value: string } | null
}
export interface CmCandidate { id: string; parents: string[]; seed: number; baseRevision: string | null; planRef: string; branchRef: string | null; status: 'validated' | 'failed'; fidelity: string; reason: string | null; repro?: { codeSha: string; seed: number }; runId?: string; reproducedAs?: string }
export interface CmJob { jobId: string; intent: string; planRef: string; seeds: number[]; note: string; candidates: CmCandidate[] }
export type CmPush = { kind: 'run'; run: CmRunView | null; result?: { status?: string; state?: string; text?: string; error?: { detail?: string }; pd?: { detail?: string }; pdResync?: { status?: string; detail?: string } }; candidate?: { id: string; parents: string[]; fidelity: string; status: string } } | { kind: 'job'; job: CmJob }
export type CmAct =
  | { action: 'commit'; runId: string; parts?: ('blender' | 'app' | 'pd' | 'max' | 'td')[]; label?: string }
  /** CMO-CAPS: Ctrl+Z의 cm-ext 걸음(이 run이 채택한 Max·TD만 지움) */
  | { action: 'undo-ext'; runId: string }
  | { action: 'rollback'; runId: string }
  | { action: 'reproduce'; jobId: string; candidateId: string }
  | { action: 'procedure-save'; runId: string; name?: string }
  | { action: 'procedure-register'; procedureId: string }
export type CmActResult = { status?: string; state?: string; text?: string; error?: { code?: string; detail?: string }; procedure?: { id: string; status: string; checks: string[] }; [k: string]: unknown }

export interface CmEntry { run: CmRunView; note: string | null; /** 사람이 채택하려고 고른 부분(채택 뒤 카드가 '안 채택'을 구별해 보임) */ adopted?: string[] | undefined; candidate?: { id: string; parents: string[]; fidelity: string } | undefined; procedure?: { id: string; status: string; checks: string[] } | undefined }
interface State { runs: CmEntry[]; job: CmJob | null; busy: boolean }
let st: State = { runs: [], job: null, busy: false }
const subs = new Set<() => void>()
const pendingParts = new Map<string, string[]>()
const set = (p: Partial<State>) => { st = { ...st, ...p }; for (const f of subs) f() }

export const cmAdopt = {
  get: (): State => st,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  /** 데스크톱이 보낸 것(시험도 바로 부름) */
  push(x: CmPush): void {
    if (x.kind === 'job') { set({ job: x.job }); return }
    if (!x.run) return
    const note = x.result ? (x.result.state === 'committed' ? `작품에 넣었어요 — 실행 취소 한 칸(Ctrl+Z)${/시퀀서|트랙/.test(x.run.diff?.appSummary ?? '') ? ' · 음악 탭에서 ▶ 재생하면 움직여요(박·음이 다른 프로그램으로 나감)' : ''}${x.result.pd?.detail ? ` · ${x.result.pd.detail}` : ''}${x.result.pdResync?.status === 'failed' && x.result.pdResync.detail ? ` · ${x.result.pdResync.detail}` : ''}` : x.result.error?.detail ? `채택 안 됨: ${/stale-revision/.test(x.result.error.detail) ? '작품이 그사이 바뀌어서(다른 후보를 넣었거나 직접 고침) 덮지 않았어요 — 이 후보는 버리고, 다시 원하면 새로 지어 주세요' : cmWhy(x.result.error.detail)}` : x.result.state ? `상태: ${x.result.state}` : null) : null
    const prev = st.runs.find((e) => e.run.runId === x.run!.runId)
    const adopted = x.run.state === 'committed' ? pendingParts.get(x.run.runId) ?? prev?.adopted : prev?.adopted
    const e: CmEntry = { ...prev, run: x.run, note: note ?? prev?.note ?? null, adopted, ...(x.candidate ? { candidate: x.candidate } : {}) }
    set({ runs: [e, ...st.runs.filter((r) => r.run.runId !== x.run!.runId)].slice(0, 8) })
  },
  close(runId: string): void { set({ runs: st.runs.filter((r) => r.run.runId !== runId) }) },
  closeJob(): void { set({ job: null }) },
  async act(a: CmAct): Promise<CmActResult> {
    const c = conn()
    if (!c?.cmAdopt) return { status: 'rejected', error: { detail: '데스크톱 앱이 아니에요' } }
    set({ busy: true })
    if (a.action === 'commit') pendingParts.set(a.runId, a.parts ?? ['blender', 'app', 'pd'])
    try {
      const r = await c.cmAdopt(a)
      if ((a.action === 'procedure-save' || a.action === 'procedure-register') && r.procedure) {
        const runId = a.action === 'procedure-save' ? a.runId : st.runs.find((e) => e.procedure?.id === a.procedureId)?.run.runId
        set({ runs: st.runs.map((e) => (e.run.runId === runId ? { ...e, procedure: r.procedure } : e)) })
      }
      return r
    } catch (e) { return { status: 'rejected', error: { detail: e instanceof Error ? e.message : String(e) } } } finally { set({ busy: false }) }
  },
}

/** 데스크톱 보내기를 듣기 시작(카드가 한 번) — 끄는 함수 */
export function listenCmRuns(): () => void {
  const c = conn()
  if (!c?.onCmRun) return () => {}
  return c.onCmRun((x: Parameters<typeof cmAdopt.push>[0]) => cmAdopt.push(x))
}

export const PART_TEXT: Record<'blender' | 'app' | 'pd', string> = { app: '작품(앱 노드)', blender: '앱 안 Blender', pd: 'Pd 엔진' }
