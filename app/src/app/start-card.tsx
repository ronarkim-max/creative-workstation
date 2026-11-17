/**
 * 시작 카드(loop-ui.tsx에서 나눔 — 파일 크기 상한 · EXTERNAL-BASE-01 2026-11-16).
 * 사용자에게 보이는 예제는 외부 앱이 실제로 계산하는 것뿐(세계수 · 네 프로그램 그물). 예전 앱 안 예제는 시험 전용 입구(test-scenes.ts).
 */
import { useState } from 'react'
import { testScenesOn } from './test-scenes.ts'
import type { AnalyzedRef } from '../loop/ref-evidence.ts'
import { refGate, refTitle, statusText, usableRefs } from '../loop/ref-attach.ts'
import { RefAttachBox, useRefAttach } from './ref-attach-ui.tsx'

/** 처음 켜면 보이는 시작 카드: 구조부터 랜덤 생성 / 추천(규칙 기반, 실제 AI 아님) / 다시 굴리기 / 일부만 다시. */
export function StartCard({ blank = false, candidate, workName, parts, onRandom, onRecommend, onReroll, onExample, onSimExample, onFirstArtwork, onAINew, aiName, onFour, onTree, onClose }: {
  /** 아직 아무것도 시작하지 않음: 가운데에 요청만 띄우고 닫을 수 없다. */
  blank?: boolean
  candidate: { title: string; why: string } | null
  /** 지금 작품 이름(후보가 없을 때 — real-app 2026-11-07: '작품 1'로 시작해도 '예제 작품'이라고 했음) */
  workName?: string
  parts: readonly { id: string; label: string }[]
  onRandom: () => void
  onRecommend: () => void
  onReroll: (parts: string[]) => void
  onExample: () => void
  /** CW-306 바람 → 실제 입자 → 소리 예제 */
  onSimExample?: () => void
  /** PD-00 첫 작품: 바람 → 입자 → 3D 표면 → 발진기 → 소리가 한 작품 */
  onFirstArtwork?: () => void
  /** 빈 작품에서 AI가 처음부터 짓기(구조 제안 → 돌려 봄 → 사람이 적용). 연결된 AI가 없으면 없음 */
  /** REF-ATTACH-01(#111): 글 + 붙인 참고 자료(읽은 것만 — 빠진 자료는 사람이 확인한 뒤) · 자료가 없으면 refs는 빈 배열(글만 경로 그대로) */
  onAINew?: (request: string, refs: AnalyzedRef[]) => void
  aiName?: string
  /** FOUR-01: 지금 이어진 Live·Max·TD·Blender의 실제 구조로 한 작품(연결 다리가 있을 때만) */
  onFour?: () => void
  onTree?: () => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [ask, setAsk] = useState('')
  const refs = useRefAttach()
  const [confirm, setConfirm] = useState(false)
  const gate = refGate(refs.list)
  const [spanning, setSpanning] = useState(false)
  const go = () => {
    if (!onAINew || !ask.trim() || gate.wait || spanning) return
    if (gate.excluded.length && !confirm) { setConfirm(true); return } // 빠지는 자료를 먼저 보여 줌(수용 조건 3)
    setConfirm(false)
    const request = ask.trim()
    if (!usableRefs(refs.list).length) { onAINew(request, []); return }
    // 프롬프트에 적은 구간(예: 영상 4~10초)이 있으면 그 자료만 구간으로 다시 읽고 나서 보냄
    setSpanning(true)
    void refs.forPrompt(request).then((r) => onAINew(request, r)).finally(() => setSpanning(false))
  }
  const aiNew = onAINew && <form className="start-ai" onSubmit={(e) => { e.preventDefault(); go() }}>
    <label>{aiName ?? 'AI'}에게 새 작품 만들게 하기<textarea aria-label="AI에게 만들게 할 작품" rows={2} value={ask} placeholder="예: 바람에 흩날리는 입자들이 모일수록 3D 표면이 떨리고 소리가 낮아지는 작품" onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go() } }} /></label>
    <RefAttachBox refs={refs} />
    {confirm && gate.excluded.length > 0 && <div className="start-refs-confirm" role="alertdialog" aria-label="빠지는 참고 자료">
      <p>이 자료는 빼고 만들어요: {gate.excluded.map((x) => `${refTitle(x.attachment)} ${x.display}(${statusText(x.status)})`).join(' · ')}</p>
      <button type="submit" className="primary">빼고 만들기</button><button type="button" onClick={() => setConfirm(false)}>돌아가기</button>
    </div>}
    {!(confirm && gate.excluded.length > 0) && <button type="submit" className="primary" disabled={!ask.trim() || gate.wait || spanning}>{gate.wait ? '자료 읽는 중…' : spanning ? '적은 구간 다시 읽는 중…' : '만들게 하기'}</button>}
    <p className="muted">빈 작품에서 {aiName ?? 'AI'}가 노드·연결·식을 직접 지어요 — 앱이 먼저 돌려 보고, 보여 준 뒤 적용(실행 취소 가능). 모든 결과는 그 구조에서 나와요.</p>
  </form>
  // EXTERNAL-BASE-01(사용자 11-16): 예제는 외부 앱이 실제로 계산하는 것뿐 — 이을 앱이 없으면 단추를 끄고 이유를 말함(가짜 값으로 대신하지 않음)
  const four = <div className="start-four" role="group" aria-label="외부 앱 예제">
    <button className="primary" onClick={onFour} disabled={!onFour} title="앱은 그리지 않아요 — Live가 TD를, TD가 Max를, Max가 Blender를, Blender가 다시 Live와 TD를 움직이는 고리">네 프로그램 그물 · 서로 움직임</button><span className="muted">Live · Max · TouchDesigner · Blender가 서로의 값을 바꿔요(실제 구조로) — 없는 프로그램은 빼고 이유를 말해요</span>
    <button onClick={onTree} disabled={!onTree} title="Blender 세계수 3D가 TD 움직임으로 자라고, TD가 이펙트를 입히고, Max가 그 움직임으로 소리를 만들어요">세계수 · Blender·TD·Max</button>
    {!onFour && <p className="muted" role="note">외부 앱 예제는 데스크톱 앱에서 TouchDesigner·Blender·Max·Live와 이어질 때 지어요 — 지금은 이을 앱이 없어요.</p>}
  </div>
  /** 시험 전용 입구(test-scenes.ts) — 사용자 목록에 없음 */
  const scenes = testScenesOn() && <div className="start-actions" role="group" aria-label="시험 장면(사용자 목록에 없음)">
    <button onClick={onExample}>예제로</button>{onSimExample && <button onClick={onSimExample}>입자 → 소리 예제</button>}{onFirstArtwork && <button onClick={onFirstArtwork}>작품 1</button>}
  </div>
  if (blank) return <section className="start-card blank" aria-label="시작" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>무엇으로 시작할까요?</strong></header>
    <div className="start-actions">
      <button className="primary" onClick={onRandom}>구조부터 랜덤 생성</button>
      <button onClick={onRecommend} title="규칙 기반 추천 · 실제 AI 아님">추천 받기</button>
    </div>
    <p className="muted">추천은 규칙 기반이에요 (실제 AI 아님).</p>
    {four}
    {scenes}
    {aiNew}
  </section>
  return <section className="start-card" aria-label="시작" onContextMenu={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
    <header><strong>무엇으로 시작할까요?</strong><button aria-label="시작 카드 닫기" title="닫기 (Esc)" onClick={onClose}>×</button></header>
    {candidate ? <p className="start-why"><b>{candidate.title}</b><br /><span className="muted">{candidate.why}</span></p> : <p className="muted">{workName ? `지금 결과: ${workName}` : '지금 결과는 예제 작품이에요.'}</p>}
    <div className="start-actions">
      <button onClick={onRandom}>구조부터 랜덤 생성</button>
      <button onClick={onRecommend} title="규칙 기반 추천 · 실제 AI 아님">추천 받기</button>
    </div>
    {candidate && <>
      <div className="start-actions"><button onClick={() => onReroll(parts.map((p) => p.id))}>다시 굴리기</button></div>
      <fieldset className="start-parts"><legend>일부만 다시</legend>
        {parts.map((p) => <label key={p.id}><input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} />{p.label}</label>)}
        <button disabled={!picked.length} onClick={() => onReroll(picked)}>고른 것만 다시</button>
      </fieldset>
    </>}
    <div className="start-actions end">{testScenesOn() && <button onClick={onExample} title="시험 장면(사용자 목록에 없음)">예제로</button>}<button className="primary" onClick={onClose}>이걸로 시작</button></div>
    {onFour && four /* 작품이 열린 뒤의 카드: 이을 앱이 있을 때만(예전처럼 — 결과 화면을 덜 가림) */}
    {aiNew}
  </section>
}
