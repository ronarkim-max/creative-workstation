import { useEffect, useMemo, useState } from 'react'
import type { Project } from '../model/types.ts'
import type { TraceRecorder } from '../loop/trace.ts'
import { describeSelection, objectMotion, rulesFor, type ObjectSelection } from '../loop/object.ts'
import { downsample } from '../loop/capture.ts'
import { Sparkline } from './loop-ui.tsx'
import { objectDiff, type PickedItem, type Version } from '../loop/branch.ts'

/** 버전에서 고른 것만 원래 작품으로(값만). 원래 작품에서도 그새 바뀐 값이면 확인을 한 번 더 받는다. */
export type BringResult = { status: 'applied'; message: string } | { status: 'confirm'; message: string } | { status: 'error'; message: string }

const paramText = (project: Project, id: string) => {
  const n = project.composition.nodes[id]
  if (!n) return ''
  return n.params.slice(0, 3).map((p) => `${p.label} ${Math.round(p.base * 100) / 100}`).join(' · ')
}

/**
 * 고른 물체 패널: 실제로 움직인 모습 + 만드는 규칙 + 같이 움직이는 것(사람이 고름) → 뜯기.
 */
export function ObjectPanel({ project, selection, recorder, onTear, onClear, onShowNode, version, onBring }: {
  project: Project
  selection: ObjectSelection
  recorder: TraceRecorder
  onTear: (includedIds: string[]) => void
  onClear: () => void
  onShowNode: (id: string) => void
  /** 지금 버전을 보고 있으면: 그 버전과 "원래 작품으로 이것만 가져오기" */
  version?: Version
  onBring?: (picks: PickedItem[], confirm: boolean) => BringResult
}) {
  const rules = useMemo(() => rulesFor(project, selection), [project, selection])
  const [included, setIncluded] = useState<string[]>([])
  const [tick, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 500); return () => clearInterval(t) }, [])
  const preview = useMemo(() => downsample(objectMotion(recorder.window(10).frames, selection, project).speed, 48), [recorder, selection, project, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => setIncluded((l) => l.includes(id) ? l.filter((x) => x !== id) : [...l, id])
  const live = included.filter((id) => rules.connected.some((c) => c.nodeId === id))
  return <aside className="object-panel" aria-label="고른 물체" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>고른 것 · {describeSelection(selection)}</strong><button aria-label="고르기 지우기" title="지우기 (Esc)" onClick={onClear}>×</button></header>
    <section>
      <h3>실제로 움직인 모습 <span className="muted">방금 10초</span></h3>
      {preview.length > 1 ? <Sparkline values={preview} width={240} height={34} label="고른 물체의 빠르기" /> : <p className="muted">아직 기록이 없어요.</p>}
    </section>
    <section>
      <h3>이 움직임을 만드는 규칙 <span className="muted">실제 구조에서 거슬러 찾음</span></h3>
      <ul className="object-rules">{rules.ruleNodes.map((id) => <li key={id}><button className="link" onClick={() => onShowNode(id)} title="구조에서 보기">{project.composition.nodes[id]?.label}</button><span className="muted">{paramText(project, id)}</span></li>)}</ul>
    </section>
    <section>
      <h3>같이 움직이는 것 <span className="muted">넣을 것만 골라요</span></h3>
      {rules.connected.length === 0 ? <p className="muted">같은 신호로 움직이는 다른 것이 없어요.</p> :
        <ul className="object-connected">{rules.connected.map((c) => <li key={c.nodeId}><label><input type="checkbox" checked={live.includes(c.nodeId)} onChange={() => toggle(c.nodeId)} />{c.label}</label><span className="muted">{c.via}에서 같이 받음</span></li>)}</ul>}
    </section>
    {version && onBring && <BringSection version={version} producers={rules.producers} included={live} project={project} onBring={onBring} />}
    <footer><button className="primary" onClick={() => onTear(live)} title="뜯어서 라이브러리에 넣기 (C)">뜯기{live.length ? ` · ${live.length}개 같이` : ''}</button></footer>
  </aside>
}

/** 말로 고르기: 지금은 글로 입력하는 규칙 기반(실제 AI·음성 인식 아님). */
export function SpeakPick({ onSpeak }: { onSpeak: (text: string) => boolean }) {
  const [text, setText] = useState('')
  const [miss, setMiss] = useState(false)
  return <form className="speak-pick" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; const ok = onSpeak(text); setMiss(!ok); if (ok) setText('') }}>
    <input aria-label="말로 고르기" placeholder="말로 고르기 · 예: 느린 입자, 정육면체" value={text} onChange={(e) => { setText(e.target.value); setMiss(false) }} aria-invalid={miss || undefined} title="규칙 기반 · 실제 AI 아님 · 음성 입력은 다음 단계" />
    {miss && <span className="speak-miss" role="status">못 알아들었어요. 고르지 않았어요.</span>}
  </form>
}

const num = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3))
const KIND = { param: '값', 'node-add': '노드 더함', 'node-remove': '노드 뺌', 'edge-add': '연결 더함', 'edge-remove': '연결 뺌' } as const
function BringSection({ version, producers, included, project, onBring }: { version: Version; producers: string[]; included: string[]; project: Project; onBring: (picks: PickedItem[], confirm: boolean) => BringResult }) {
  // project가 바뀔 때(이 버전에서 고칠 때) 다시 센다
  const scope = [...producers, '|', ...included].join('\u0000')
  const items = useMemo(() => { const [p, i] = scope.split('\u0000|\u0000'); return objectDiff(version, p ? p.split('\u0000').filter(Boolean) : [], i ? i.split('\u0000').filter(Boolean) : []) }, [version, scope, project]) // eslint-disable-line react-hooks/exhaustive-deps
  const [off, setOff] = useState<string[]>([])
  const [result, setResult] = useState<BringResult | null>(null)
  const picked = items.filter((c) => !off.includes(c.key))
  const bring = (confirm: boolean) => setResult(onBring(picked, confirm))
  return <section className="object-bring" aria-label="원래 작품으로 이것만 가져오기">
    <h3>원래 작품으로 이것만 가져오기 <span className="muted">이 버전에서 바꾼 것 중 이 물체를 만드는 것만</span></h3>
    {items.length === 0 ? <p className="muted">이 물체를 만드는 규칙에서는 이 버전이 바꾼 것이 없어요.</p> : <>
      <ul className="object-connected">{items.map((c) => <li key={c.key} data-kind={c.kind}><label><input type="checkbox" checked={!off.includes(c.key)} onChange={(e) => { setResult(null); setOff((l) => e.target.checked ? l.filter((x) => x !== c.key) : [...l, c.key]) }} />{c.label}</label>
        <span className="muted">{c.kind === 'param' ? `${num(c.change.before)} → ${num(c.change.after)}` : KIND[c.kind]}</span></li>)}</ul>
      <button disabled={!picked.length} onClick={() => bring(false)}>원래 작품으로 가져오기 ({picked.length}개)</button>
      {result?.status === 'confirm' && <button onClick={() => bring(true)}>그래도 가져오기</button>}
      {result && <p className="muted" role="status">{result.message}</p>}
      <small className="muted">값·노드·연결을 고른 것만 한 번에. 원래 작품에서 실행 취소 1번으로 되돌려요.</small>
    </>}
  </section>
}
