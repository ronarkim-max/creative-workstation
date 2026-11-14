// 조각 작업대의 자유 코드(JS-BOX-REPLAY-02): 글 고치기 · 읽고 승인(작품과 같은 세션 승인) · 고친 글로 같은 입력·같은 시간에 다시 계산해 원래 기록과 견주기.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { GraphNode } from '../model/types.ts'
import { JS_BOX } from '../model/js-box.ts'
import type { Closure } from '../loop/closure.ts'
import type { FragmentEdits } from '../loop/cut.ts'
import { replayTrajectoryLive, type FragmentTrajectory, type TrajectoryReplay } from '../loop/trajectory.ts'
import { jsBox, offlineJsBox } from './js-box.ts'
import { Sparkline } from './sparkline.tsx'

export interface JsRecompute { replay: TrajectoryReplay; report: { used: string[]; blocked: string[]; failed: { id: string; why: string }[] } }

/**
 * 고친(또는 그대로인) 자유 코드를 격리 상자에서 다시 돌려 조각을 원래 입력·시각·출발 상태로 구동한다. 승인 규칙은 작품과 같다:
 * 이 앱을 켠 동안 사람이 읽고 누른 글만 값이 나온다(안 본 글은 0 — 상자가 막음). 새 스레드에서 글을 처음부터 돌린다(내보내기와 같은 상자).
 */
export async function recomputeJs(traj: FragmentTrajectory, ruleJson: string, closure: Pick<Closure, 'sockets'>, edits: FragmentEdits, legacyState: Parameters<typeof replayTrajectoryLive>[3]['legacyState'], signal?: AbortSignal): Promise<JsRecompute> {
  const box = offlineJsBox()
  let cleanup = () => {}
  try {
    // 독립 검토(Codex 11-14): 작업대를 닫거나 새로 돌리면 바퀴 사이에서 멈추고 상자를 치운다(옛 실행이 계속 돌지 않게)
    // 3차: 기다리는 중에 멈추라고 하면 그 기다림도 바로 놓는다(상자의 settle은 어떤 경우에도 JS_BOX_STALL_MS 안에 끝나고, 놓은 뒤 finally가 상자 스레드를 끝냄)
    // 4차: 끝나면 듣던 것을 떼어 냄(끝난 실행의 듣기가 남지 않게)
    let onAbort: (() => void) | null = null
    const stopped = new Promise<never>((_, rej) => { onAbort = () => rej(new DOMException('그만둠', 'AbortError')); signal?.addEventListener('abort', onAbort, { once: true }) })
    stopped.catch(() => {})
    cleanup = () => { if (onAbort) signal?.removeEventListener('abort', onAbort) }
    const replay = await replayTrajectoryLive(traj, ruleJson, closure, { edits, legacyState, jsLive: box }, async () => { if (signal?.aborted) throw new DOMException('그만둠', 'AbortError'); await Promise.race([box.settle(), stopped]) })
    return { replay, report: box.report() }
  } finally { cleanup(); box.dispose() }
}

/**
 * 독립 검토(Codex 11-14) — 다시 계산의 결과 귀속: 마지막으로 시작한 실행의 결과만 보인다(늦게 끝난 옛 실행이 덮지 않음) ·
 * 새로 돌리거나 작업대를 닫으면 앞 실행을 멈춘다 · 실패는 지우지 않고 이유를 보인다.
 */
/** tag = 이 결과를 낸 실행의 입력 표시(작업대의 그때 글·값) — 지금 화면과 다르면 "그 뒤 고쳤어요"라고 말하려고 */
export interface RunState<T> { r: T | null; busy: boolean; error: string | null; tag?: string }
/** 화면과 떨어진 본체(시험용): 마지막 실행만 결과를 낸다 · 새 실행·치우기는 앞 실행을 멈춘다 */
export function latestRunner<T>(set: (s: RunState<T>) => void) {
  let cur: AbortController | null = null
  return {
    start(job: (signal: AbortSignal) => Promise<T>, tag?: string) {
      cur?.abort()
      const me = new AbortController(); cur = me
      const t = tag === undefined ? {} : { tag }
      set({ r: null, busy: true, error: null, ...t })
      job(me.signal).then((x) => { if (cur === me) set({ r: x, busy: false, error: null, ...t }) },
        (e: unknown) => { if (cur === me) set({ r: null, busy: false, error: e instanceof DOMException && e.name === 'AbortError' ? null : e instanceof Error ? e.message : String(e), ...t }) })
    },
    clear() { cur?.abort(); cur = null; set({ r: null, busy: false, error: null }) },
  }
}
export function useJsRecompute() {
  const [s, setS] = useState<RunState<JsRecompute>>({ r: null, busy: false, error: null })
  const run = useRef<ReturnType<typeof latestRunner<JsRecompute>> | null>(null)
  run.current ??= latestRunner<JsRecompute>(setS)
  useEffect(() => () => run.current?.clear(), [])
  return { ...s, start: (job: (signal: AbortSignal) => Promise<JsRecompute>, tag?: string) => run.current!.start(job, tag), clear: () => run.current!.clear() }
}

/** 기록과 다시 계산을 바퀴마다 견줌 — 비교할 수 있는 바퀴(기록이 숫자인 바퀴)만 센다. 기록 없음·바퀴 수 차이는 따로(같음으로 세지 않음) */
export function compareJs(recorded: readonly (number | null)[], used: readonly number[]): { pairs: number; same: number; max: number; noRecord: number; badResult: number; extra: number } {
  const n = Math.min(recorded.length, used.length)
  let pairs = 0, same = 0, max = 0, noRecord = 0, badResult = 0
  for (let k = 0; k < n; k++) {
    const a = recorded[k], b = used[k]!
    // 3차: 비교 못 하는 까닭을 나눔 — 기록이 없음 / 다시 계산한 값이 수가 아님(기록은 있음)
    if (typeof a !== 'number' || !Number.isFinite(a)) { noRecord++; continue }
    if (!Number.isFinite(b)) { badResult++; continue }
    pairs++; const d = Math.abs(a - b); if (d === 0) same++; if (d > max) max = d
  }
  return { pairs, same, max, noRecord, badResult, extra: Math.abs(recorded.length - used.length) }
}

/** 조각 안 자유 코드 한 칸: 글(고칠 수 있음) + 지금 글이 읽고 승인된 글인지 + 승인/다시 막기 */
export function BenchJsEditor({ node, text, onText }: { node: GraphNode & { js: { source: string } }; text: string; onText: (t: string) => void }) {
  useSyncExternalStore(jsBox.subscribe, jsBox.version)
  const approved = jsBox.isApproved(text), tooLong = text.length > JS_BOX.maxSource, editedText = text !== node.js.source
  return <div className="bench-js" data-testid="bench-js-node" data-js-approved={approved} data-js-edited={editedText}>
    <label>자유 코드(JS) <span className="muted">격리 상자에서만 돌아요 · 고쳐서 "돌려 보기"를 누르면 뜯을 때와 같은 입력·같은 시간으로 다시 계산해 원래 기록과 견줘요(원래 조각은 그대로)</span>
      <textarea aria-label={`${node.label} 자유 코드`} value={text} rows={5} spellCheck={false} onChange={(e) => onText(e.target.value)} /></label>
    {tooLong && <p className="muted" role="status">너무 길어요 — {JS_BOX.maxSource}자까지</p>}
    {approved
      ? <span className="muted" data-testid="bench-js-approved">읽고 승인한 글 — 다시 계산할 때 값이 나와요</span>
      : <button data-testid="bench-js-approve" disabled={tooLong} onClick={() => jsBox.approve(text)} title="이 글을 읽어 보고 누르면 이 앱을 켠 동안 이 글의 값이 쓰여요(작품의 승인과 같은 것 — 같은 글이면 작품에서도 승인된 글). 앱을 다시 열면 다시 물어요.">읽어 봤어요 — 이 글로 다시 계산해도 돼요</button>}
    {!approved && <span className="muted"> 아직 안 본 글 — 다시 계산해도 값은 0(기록 재현은 그대로 됨)</span>}
  </div>
}

const num = (v: number) => (v === 0 ? '0' : Math.abs(v) >= 100 || Math.abs(v) < 0.001 ? v.toExponential(1) : v.toFixed(3))
/** 다시 계산 결과: 자유 코드마다 기록 대 다시 계산(같은 바퀴 수·가장 큰 차) + 조각 출력이 원래와 얼마나 다른가. 재현 등급과 섞지 않는다. */
export function BenchJsRecompute({ r, busy, nodes, error, stale, fixedSockets }: { r: JsRecompute | null; busy: boolean; nodes: readonly GraphNode[]; error?: string | null; /** 결과를 낸 뒤 작업대의 글·값을 고쳤나 */ stale?: boolean; /** 고정 값으로 바꾼 잘린 입력 이름들(그 실행 때) */ fixedSockets?: readonly string[] }) {
  if (busy) return <p className="muted" role="status" data-testid="bench-js-recompute" data-state="busy">자유 코드를 상자에서 다시 계산하는 중…</p>
  if (error) return <p className="conflict" role="alert" data-testid="bench-js-recompute" data-state="failed">자유 코드로 다시 계산하지 못했어요: {error}</p>
  if (!r) return null
  const name = (id: string) => nodes.find((n) => n.id === id)?.label ?? id
  return <section className="bench-fidelity-drive" data-testid="bench-js-recompute" data-state="done" aria-label="자유 코드로 다시 계산">
    <b>자유 코드로 다시 계산</b> <span className="muted">(재현 검사 아님 — 뜯을 때 기록한 경계 입력{fixedSockets?.length ? `(고정 값으로 바꾼 ${fixedSockets.join(', ')}은 그 값)` : ''}·같은 시각·같은 간격으로, 돌려 볼 때의 글(과 고친 값·식)을 상자에서 다시 돌린 것. 글 안의 속 상태·난수·시각과 첫 바퀴의 앞 답은 기록에 없어 원래와 다를 수 있어요)</span>
    {stale && <p className="conflict" data-testid="bench-js-stale">이 결과는 돌려 볼 때의 글·값 기준이에요 — 그 뒤 고쳤어요(다시 돌려 보세요)</p>}
    {r.report.blocked.length > 0 && <p className="conflict" data-testid="bench-js-blocked">안 본 글이라 값이 0으로 계산됨: {r.report.blocked.map(name).join(', ')} — 위에서 글을 읽고 승인한 뒤 다시 돌려 보세요</p>}
    {r.report.failed.map((f) => <p key={f.id} className="conflict" role="alert">{name(f.id)}: {f.why}</p>)}
    <ul>{(r.replay.js ?? []).map((j) => {
      const c = compareJs(j.recorded, j.used), blocked = r.report.blocked.includes(j.nodeId)
      return <li key={j.nodeId} data-testid="bench-js-series" data-node={j.nodeId} data-laps={c.pairs} data-same={c.same} data-max={c.max} data-no-record={c.noRecord} data-bad-result={c.badResult} data-blocked={blocked}>
        <span>{j.label}: 비교한 {c.pairs}바퀴 중 {c.same}바퀴가 기록과 같은 값 · 가장 큰 차 {num(c.max)}{c.noRecord ? ` · 기록 없는 ${c.noRecord}바퀴는 비교 안 함` : ''}{c.badResult ? ` · 다시 계산한 값이 수가 아닌 ${c.badResult}바퀴는 비교 안 함` : ''}{c.extra ? ` · 바퀴 수가 ${c.extra}만큼 달라 비교 안 함` : ''}{blocked ? ' · 안 본 글이라 다시 계산한 값은 0(글을 돌린 결과가 아님)' : ''}{j.used.length ? ` · 다시 계산한 값 범위 ${num(Math.min(...j.used))}~${num(Math.max(...j.used))}` : ''}</span>
        <Sparkline values={j.recorded.map((v) => v ?? 0)} width={200} height={24} label={`${j.label} 기록`} /><Sparkline values={j.used} width={200} height={24} label={`${j.label} 다시 계산`} />
        <small className="muted">위 = 뜯을 때 실제로 나간 값(기록) · 아래 = 다시 계산</small>
      </li> })}</ul>
    <ul>{r.replay.outputs.map((o) => { const d = o.segments.reduce((m, s) => Math.max(m, s.maxAbs ?? 0), 0); return <li key={o.key} data-testid="bench-js-output" data-key={o.key} data-diff={d}>{o.label}: {o.divergedAt !== null ? `${o.divergedAt.toFixed(2)}초부터 원래와 달라짐 · 최대 차 ${num(d)}` : d > 0 ? `허용치 안 차이(최대 ${num(d)})` : '원래와 같음'}</li> })}</ul>
    {r.replay.warnings.filter((w) => w.includes('다시 계산함')).slice(0, 1).map((w) => <small key={w} className="muted">{w.replace(/^[^:]*: /, '')}</small>)}
  </section>
}
