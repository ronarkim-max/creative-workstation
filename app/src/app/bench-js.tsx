// 조각 작업대의 자유 코드(JS-BOX-REPLAY-02): 글 고치기 · 읽고 승인(작품과 같은 세션 승인) · 고친 글로 같은 입력·같은 시간에 다시 계산해 원래 기록과 견주기.
import { useSyncExternalStore } from 'react'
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
export async function recomputeJs(traj: FragmentTrajectory, ruleJson: string, closure: Pick<Closure, 'sockets'>, edits: FragmentEdits, legacyState: Parameters<typeof replayTrajectoryLive>[3]['legacyState']): Promise<JsRecompute> {
  const box = offlineJsBox()
  try {
    const replay = await replayTrajectoryLive(traj, ruleJson, closure, { edits, legacyState, jsLive: box }, () => box.settle())
    return { replay, report: box.report() }
  } finally { box.dispose() }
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
export function BenchJsRecompute({ r, busy, nodes }: { r: JsRecompute | null; busy: boolean; nodes: readonly GraphNode[] }) {
  if (busy) return <p className="muted" role="status" data-testid="bench-js-recompute" data-state="busy">자유 코드를 상자에서 다시 계산하는 중…</p>
  if (!r) return null
  const name = (id: string) => nodes.find((n) => n.id === id)?.label ?? id
  return <section className="bench-fidelity-drive" data-testid="bench-js-recompute" data-state="done" aria-label="자유 코드로 다시 계산">
    <b>자유 코드로 다시 계산</b> <span className="muted">(재현 검사 아님 — 같은 입력·같은 시각·같은 출발 상태에서 지금 글을 상자에서 다시 돌린 것)</span>
    {r.report.blocked.length > 0 && <p className="conflict" data-testid="bench-js-blocked">안 본 글이라 값이 0으로 계산됨: {r.report.blocked.map(name).join(', ')} — 위에서 글을 읽고 승인한 뒤 다시 돌려 보세요</p>}
    {r.report.failed.map((f) => <p key={f.id} className="conflict" role="alert">{name(f.id)}: {f.why}</p>)}
    <ul>{(r.replay.js ?? []).map((j) => {
      const n = Math.min(j.recorded.length, j.used.length)
      let same = 0, max = 0
      for (let k = 0; k < n; k++) { const d = Math.abs((j.recorded[k] ?? 0) - j.used[k]!); if (d === 0) same++; max = Math.max(max, d) }
      return <li key={j.nodeId} data-testid="bench-js-series" data-node={j.nodeId} data-laps={n} data-same={same} data-max={max}>
        <span>{j.label}: {n}바퀴 중 {same}바퀴가 기록과 같은 값 · 가장 큰 차 {num(max)} · 다시 계산한 값 범위 {num(Math.min(...j.used))}~{num(Math.max(...j.used))}</span>
        <Sparkline values={j.recorded.map((v) => v ?? 0)} width={200} height={24} label={`${j.label} 기록`} /><Sparkline values={j.used} width={200} height={24} label={`${j.label} 다시 계산`} />
        <small className="muted">위 = 뜯을 때 실제로 나간 값(기록) · 아래 = 다시 계산</small>
      </li> })}</ul>
    <ul>{r.replay.outputs.map((o) => { const d = o.segments.reduce((m, s) => Math.max(m, s.maxAbs ?? 0), 0); return <li key={o.key} data-testid="bench-js-output" data-key={o.key} data-diff={d}>{o.label}: {o.divergedAt !== null ? `${o.divergedAt.toFixed(2)}초부터 원래와 달라짐 · 최대 차 ${num(d)}` : d > 0 ? `허용치 안 차이(최대 ${num(d)})` : '원래와 같음'}</li> })}</ul>
    {r.replay.warnings.filter((w) => w.includes('다시 계산함')).slice(0, 1).map((w) => <small key={w} className="muted">{w.replace(/^[^:]*: /, '')}</small>)}
  </section>
}
