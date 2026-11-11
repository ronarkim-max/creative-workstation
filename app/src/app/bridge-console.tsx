import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  BRIDGE_PROGRAMS, LIMITS, PROGRAM_NAME, SCRIPT_LANGUAGE, SCRIPT_LIMIT_NOTE, SCRIPT_PROGRAMS, bridgeLogStore, logAsText, parseLogAnswer, parseRunAnswer,
  pushResult, runAsText, type BridgeProgram, type ConsoleConnections, type ConsoleStateAnswer, type RunRecord, type ScriptProgram,
} from './bridge-console-model.ts'

/**
 * SCRIPT-CONSOLE-01 — "외부 연결" 패널 안의 한 칸(새 패널을 만들지 않음, OPEN_CREATIVE_SIMPLE_INTERACTION 원칙).
 * 1단계: 프로그램마다 다리 기록(읽기만, 복사 가능). 2단계: 그 프로그램에 스크립트 실행(사람은 바로 · AI는 허락 창 또는 사람이 켠 자유 사용).
 * 밖에서 온 글은 전부 React 글자로만 그린다(HTML로 넣지 않음).
 */
const conn = (): Partial<ConsoleConnections> | undefined => window.creativeConnections as Partial<ConsoleConnections> | undefined
const POLL_MS = 2000
const LEVEL_MARK = { info: '·', warn: '!', error: '✕' } as const
const time = (t: number) => { const d = new Date(t); return Number.isFinite(d.getTime()) ? d.toLocaleTimeString() : '' }
const copy = (text: string) => { void navigator.clipboard?.writeText(text).catch(() => undefined) }

export function BridgeConsole() {
  const c = conn()
  const [open, setOpen] = useState(false)
  const [program, setProgram] = useState<BridgeProgram>('blender')
  if (!c?.bridgeLog) return null
  return <details className="bridge-console" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
    <summary>다리 기록 · 스크립트 콘솔 (Blender / TouchDesigner / Max / Live)</summary>
    <div className="control-row" role="tablist" aria-label="다리 기록 프로그램">
      {BRIDGE_PROGRAMS.map((p) => <button key={p} role="tab" aria-selected={program === p} onClick={() => setProgram(p)}>{PROGRAM_NAME[p]}</button>)}
    </div>
    {open && <BridgeLogView program={program} />}
    {open && c.consoleRun && <ScriptConsole program={program} />}
  </details>
}

function BridgeLogView({ program }: { program: BridgeProgram }) {
  useSyncExternalStore(bridgeLogStore.subscribe, bridgeLogStore.version)
  const s = bridgeLogStore.get(program)
  const [problem, setProblem] = useState('')
  const [onlyProblems, setOnlyProblems] = useState(false)
  useEffect(() => {
    const c = conn()
    if (!c?.bridgeLog) return
    let alive = true
    const poll = () => {
      void c.bridgeLog!({ program, since: bridgeLogStore.get(program).next }).then((raw) => {
        if (!alive) return
        const a = parseLogAnswer(raw, program)
        if (a) { bridgeLogStore.merge(a); setProblem('') } else setProblem('데스크톱의 기록 답 모양이 틀려 버렸어요')
      }).catch((e: unknown) => { if (alive) setProblem(`기록을 묻지 못했어요: ${e instanceof Error ? e.message : String(e)}`) })
    }
    poll(); const timer = window.setInterval(poll, POLL_MS)
    return () => { alive = false; window.clearInterval(timer) }
  }, [program])
  const last = s.last
  const lines = onlyProblems ? s.lines.filter((l) => l.level !== 'info') : s.lines
  const state = !last ? '묻는 중…' : last.status === 'not-connected' ? '연결 안 됨' : last.status === 'no-answer' ? '연결됨 · 다리가 기록 요청에 답하지 않음' : `연결됨 · 답 ${last.replyMs ?? '?'} ms`
  return <div className="bridge-log" aria-label={`${PROGRAM_NAME[program]} 다리 기록`}>
    <div className="control-row">
      <span data-testid="bridge-log-state">{PROGRAM_NAME[program]} · {state}{last?.link.session != null ? ` · 연결 ${last.link.session}번째` : ''}{last?.link.frames != null ? ` · 받은 장 ${last.link.frames}` : ''}</span>
      <label><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /> 경고·오류만</label>
      <button onClick={() => copy(logAsText(program, lines))} disabled={!lines.length}>기록 복사</button>
    </div>
    {problem && <p className="muted">{problem}</p>}
    {last && Object.keys(last.facts).length > 0 && <details><summary>다리 상태 사실(그 프로그램이 보낸 그대로)</summary>
      <pre className="bridge-facts" style={{ whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' }}>{JSON.stringify(last.facts, null, 1)}</pre></details>}
    <ol className="bridge-log-lines" aria-label="기록 줄" style={{ fontFamily: 'var(--mono, monospace)', fontSize: 12, maxHeight: 220, overflow: 'auto', margin: 0, paddingLeft: 0, listStyle: 'none', userSelect: 'text' }}>
      {lines.length === 0 && <li className="muted">아직 기록이 없어요</li>}
      {lines.map((l) => <li key={l.seq} data-level={l.level} data-src={l.src}>
        <span className="muted">{time(l.t)} {l.src === 'bridge' ? '다리' : '앱'} {LEVEL_MARK[l.level]} </span>{l.text}
      </li>)}
    </ol>
  </div>
}

function ScriptConsole({ program }: { program: BridgeProgram }) {
  const c = conn()
  const [code, setCode] = useState<Record<ScriptProgram, string>>({ blender: '', td: '', max: '' })
  const [limit, setLimit] = useState(20)
  const [results, setResults] = useState<RunRecord[]>([])
  const [state, setState] = useState<ConsoleStateAnswer | null>(null)
  const [ask, setAsk] = useState(''), [aiCode, setAiCode] = useState<{ program: ScriptProgram; code: string; model: string } | null>(null)
  const [busy, setBusy] = useState(''), [note, setNote] = useState('')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    if (!c?.consoleState) return
    const poll = () => { void c.consoleState!({}).then((s) => { if (alive.current) setState(s) }).catch(() => undefined) }
    poll(); const timer = window.setInterval(poll, POLL_MS)
    return () => { alive.current = false; window.clearInterval(timer) }
  }, [c])
  if (!SCRIPT_PROGRAMS.includes(program as ScriptProgram)) return <p className="muted">{PROGRAM_NAME[program]}에는 아직 스크립트 콘솔이 없어요(기록만) — Max 다리 패치(7424)에서는 Max JS를 쓸 수 있어요.</p>
  const p = program as ScriptProgram
  const run = async (text: string, by: 'person' | 'ai') => {
    if (!c?.consoleRun || !text.trim()) return
    setBusy(by === 'person' ? '실행 중…' : 'AI 스크립트 실행 중…'); setNote('')
    try {
      const a = parseRunAnswer(await c.consoleRun({ program: p, code: text, by, limit }))
      if (!a) setNote('데스크톱의 실행 답 모양이 틀려 버렸어요 — 실행됐는지 모름')
      else setResults((r) => pushResult(r, { answer: a, code: text }))
    } catch (e) { setNote(`실행을 보내지 못했어요: ${e instanceof Error ? e.message : String(e)}`) } finally { if (alive.current) setBusy('') }
  }
  const askAI = async () => {
    if (!c?.consoleAskAI || !ask.trim()) return
    setBusy('AI가 쓰는 중…'); setNote(''); setAiCode(null)
    try {
      const a = await c.consoleAskAI({ program: p, instruction: ask })
      if (a.status !== 'written' || typeof a.code !== 'string') { setNote(`AI가 스크립트를 쓰지 못했어요(${a.status}${a.detail ? `: ${a.detail}` : ''})`); return }
      const written = { program: p, code: a.code.slice(0, LIMITS.code), model: String(a.model ?? '') }
      setAiCode(written)
      if (state?.aiFree) { setBusy(''); await run(written.code, 'ai') } // 사람이 켠 자유 사용 중: 쓴 것을 바로(허락 창 없음, 기록에 남음)
    } catch (e) { setNote(`AI에게 묻지 못했어요: ${e instanceof Error ? e.message : String(e)}`) } finally { if (alive.current) setBusy('') }
  }
  const toggleFree = async (on: boolean) => {
    if (!c?.consoleAiFree) return
    const r = await c.consoleAiFree({ on }).catch(() => null)
    if (r) { setState((s) => (s ? { ...s, aiFree: r.aiFree } : s)); if (on && !r.aiFree) setNote(`켜지 않았어요${r.detail ? ` — ${r.detail}` : ''}`) }
  }
  const stop = async () => {
    const r = await c?.consoleStop?.({}).catch(() => null)
    if (r) setNote(`멈추기: 기다리던 ${r.dropped}개를 뺐고, 도는 ${r.stopping}개에 멈추라고 알렸어요${p === 'max' ? ' (Max [js]는 도는 중에 멈출 수 없어요)' : ''}`)
  }
  const shown = results.filter((r) => r.answer.program === p)
  return <div className="script-console" aria-label={`${PROGRAM_NAME[p]} 스크립트 콘솔`}>
    <p role="note" className="console-warning"><strong>되돌리기 안 됨</strong> — 앱은 스크립트가 {PROGRAM_NAME[p]}에서 무엇을 바꾸는지 다 알 수 없어요. 시험 사본(새 프로젝트·공장 장면·빈 패치)에서 먼저 해 보세요. {SCRIPT_LIMIT_NOTE[p]}</p>
    {state && !state.open && <p className="muted">이번 실행의 비밀 값(link-token)이 없어 콘솔이 닫혀 있어요.</p>}
    <label className="console-code">{PROGRAM_NAME[p]} 스크립트 · {SCRIPT_LANGUAGE[p]}
      <textarea aria-label={`${PROGRAM_NAME[p]} 스크립트`} spellCheck={false} rows={6} style={{ width: '100%', fontFamily: 'var(--mono, monospace)' }}
        value={code[p]} onChange={(e) => { const v = e.target.value; setCode((x) => ({ ...x, [p]: v })) }} /></label>
    <div className="control-row">
      <label>시간 한도(초) <input type="number" min={1} max={600} value={limit} aria-label="시간 한도(초)" onChange={(e) => setLimit(Math.min(600, Math.max(1, Math.round(Number(e.target.value) || 20))))} style={{ width: 64 }} /></label>
      <button disabled={!!busy || !code[p].trim()} onClick={() => { void run(code[p], 'person') }}>실행 (되돌리기 안 됨)</button>
      <button disabled={!state || (!state.running.length && !state.waiting)} onClick={() => { void stop() }}>멈추기</button>
      <span aria-live="polite" className="muted">{busy}{state && (state.running.length || state.waiting) ? ` 도는 것 ${state.running.length} · 기다리는 것 ${state.waiting}` : ''}</span>
    </div>
    {c?.consoleAskAI && <div className="console-ai">
      <div className="control-row">
        <label><input type="checkbox" checked={!!state?.aiFree} onChange={(e) => { void toggleFree(e.target.checked) }} /> AI 콘솔 자유 사용</label>
        <small className="muted">{state?.aiFree ? '켜짐 — AI가 쓴 스크립트를 허락 없이 바로 실행해요. 모든 실행은 아래 결과와 다리 기록에 남아요. 언제든 끄거나 멈추기.' : '꺼짐 — AI가 쓴 스크립트는 그 글자 그대로를 허락 창에서 사람이 허락할 때만 한 번 실행해요. 켜는 것도 허락 창에서 사람만.'}</small>
      </div>
      <div className="control-row">
        <input aria-label="AI에게 시킬 일" placeholder={`AI에게: ${PROGRAM_NAME[p]}에서 할 일`} value={ask} onChange={(e) => setAsk(e.target.value)} style={{ flex: 1 }} />
        <button disabled={!!busy || !ask.trim()} onClick={() => { void askAI() }}>{state?.aiFree ? 'AI가 쓰고 바로 실행' : 'AI에게 쓰게 하기'}</button>
      </div>
      {aiCode && aiCode.program === p && <div className="ai-script" aria-label="AI가 쓴 스크립트">
        <pre style={{ whiteSpace: 'pre-wrap', maxHeight: 200, overflow: 'auto' }}>{aiCode.code}</pre>
        <div className="control-row">
          <small className="muted">AI({aiCode.model || '로컬 모델'})가 쓴 글 — 아직 실행 안 됨{state?.aiFree ? '(자유 사용 중이면 이미 실행됨 — 아래 결과)' : ''}</small>
          {!state?.aiFree && <button disabled={!!busy} onClick={() => { void run(aiCode.code, 'ai') }}>이 글자 그대로 실행 허락…</button>}
          <button onClick={() => setCode((x) => ({ ...x, [p]: aiCode.code }))}>내 칸으로 옮겨 고치기</button>
        </div>
      </div>}
    </div>}
    {note && <p className="muted" aria-live="polite">{note}</p>}
    <ol className="console-results" aria-label="실행 결과" style={{ listStyle: 'none', paddingLeft: 0 }}>
      {shown.map(({ answer: r, code: text }) => <li key={r.id} data-status={r.status} data-result={r.result ?? ''}>
        <div className="control-row">
          <span>{r.by === 'person' ? '사람' : r.how === 'ai-free' ? 'AI · 자유 사용' : r.how === 'ai-approved' ? 'AI · 사람 허락' : 'AI'} · {r.status === 'ran' ? `실행됨 · ${r.result}` : r.status}{r.ms != null ? ` · ${r.ms} ms` : ''}</span>
          <button onClick={() => copy(runAsText(r, text))}>복사</button>
        </div>
        {r.detail && <p className="muted">{r.detail}</p>}
        {r.out && <pre aria-label="출력" style={{ whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' }}>{r.out}</pre>}
        {r.err && <pre aria-label="오류" style={{ whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' }}>{r.err}</pre>}
        {r.value !== undefined && <pre aria-label="값">{r.value}</pre>}
        {!!r.cut && <small className="muted">길어서 {r.cut}자를 잘랐어요</small>}
      </li>)}
    </ol>
  </div>
}
