/**
 * 시작 카드(loop-ui.tsx에서 나눔 — 파일 크기 상한 · EXTERNAL-BASE-01 2026-11-16).
 * 사용자에게 보이는 예제는 외부 앱이 실제로 계산하는 것뿐(네 프로그램 그물). 예전 앱 안 예제는 시험 전용 입구(test-scenes.ts).
 */
import { useState } from 'react'
import { testScenesOn } from './test-scenes.ts'
import { attachments, KIND_LABEL, useAttachments } from './ai-attach.ts'
import { TimePick } from './ai-time-pick.tsx'
import { AppsPick } from './ai-apps.tsx'

/** AI-ATTACH-01: '만들게 하기'에 붙이는 파일(사진·영상·소리·.blend·패치·프로젝트) — 사본만 · AI가 보고 지음 */
function AttachRow() {
  const list = useAttachments()
  const [note, setNote] = useState('')
  if (!attachments.available()) return null
  return <div className="start-attach" role="group" aria-label="AI에게 보여 줄 파일">
    <button type="button" onClick={() => { setNote(''); void attachments.pick().then((t) => setNote(t ?? ''), (e: unknown) => setNote(e instanceof Error ? e.message : String(e))) }} title="이미 있는 프로젝트(.blend·.maxpat·.pd 등)·사진·영상·소리를 붙이면 AI가 보고 그것에서 출발해 지어요 — 원본은 그대로(사본만)">파일 붙이기</button>
    {list.map((x) => <span key={x.id} className="start-attach-chip" data-prep={x.prep} title={x.why ?? x.note ?? x.name}>{KIND_LABEL[x.kind]} · {x.name.length > 22 ? `${x.name.slice(0, 21)}…` : x.name}{x.prep === 'working' ? ' · 준비 중' : x.prep === 'failed' ? ' · 못 풂' : ''}<button type="button" aria-label={`${x.name} 빼기`} onClick={() => attachments.remove(x.id)}>×</button></span>)}
    {note && <p className="muted start-hint" role="status">{note}</p>}
  </div>
}

/** 처음 켜면 보이는 시작 카드: 구조부터 랜덤 생성 / 추천(규칙 기반, 실제 AI 아님) / 다시 굴리기 / 일부만 다시. */
export function StartCard({ blank = false, candidate, workName, parts, onRandom, onRecommend, onReroll, onExample, onSimExample, onFirstArtwork, onAINew, aiName, onFour, onBlendTest, blendWhy, onOpen, onClose }: {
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
  onAINew?: (request: string) => void
  aiName?: string
  /** FOUR-01: 지금 이어진 Live·Max·TD·Blender의 실제 구조로 한 작품(연결 다리가 있을 때만) */
  onFour?: () => void
  /** 시험 전용(blend-example.ts): 내장 Blender 시험 장면 — 실행기가 없으면 이유(blendWhy)와 함께 꺼짐. 사용자 목록에 없음 */
  onBlendTest?: () => void
  blendWhy?: string
  /** V1-SETUP-01(사용자 12-04 "작품을 열면 그냥 한번에 열려야지"): 처음 켠 사람도 작품 파일(.cw.json — 예시 작품 포함)을 바로 엶. 옆 .blend는 열기 길이 지문으로 함께 가져옴 */
  onOpen?: () => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [ask, setAsk] = useState('')
  const aiNew = onAINew && <form className="start-ai" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) onAINew(ask.trim()) }}>
    <label>{aiName ?? 'AI'}에게 맡기기<textarea aria-label="AI에게 만들게 할 작품" rows={2} value={ask} placeholder="예: 바람에 흩날리는 입자들이 모일수록 3D 표면이 떨리고 소리가 낮아지는 작품" onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (ask.trim()) onAINew(ask.trim()) } }} /></label>
    <AttachRow />
    <TimePick />
    <AppsPick />
    <button type="submit" className="primary" disabled={!ask.trim()}>만들게 하기</button>
    <p className="muted start-hint" title="빈 작품에서 노드·연결·식을 직접 지어요 — 앱이 먼저 돌려 보고 화면에 띄워요(실행 취소 가능). 모든 결과는 그 구조에서 나와요.">노드·연결·식을 직접 지어요 · Undo 가능</p>
  </form>
  // EXTERNAL-BASE-01(사용자 11-16): 예제는 외부 앱이 실제로 계산하는 것뿐 — 이을 앱이 없으면 단추를 끄고 이유를 말함(가짜 값으로 대신하지 않음)
  const four = <div className="start-four" role="group" aria-label="외부 앱 예제">
    <button className="primary" onClick={onFour} disabled={!onFour} title="앱은 그리지 않아요 — Live가 TD를, TD가 Max를, Max가 Blender를, Blender가 다시 Live와 TD를 움직이는 고리">네 프로그램 그물 · 서로 움직임</button>
    {!onFour && <p className="muted start-hint" role="note" title="외부 앱 예제는 데스크톱 앱에서 TouchDesigner·Blender·Max·Live와 이어질 때 지어요 — 지금은 이을 앱이 없어요.">이을 앱이 없어요 — 데스크톱 앱에서 열려요</p>}
  </div>
  /** 시험 전용 입구(test-scenes.ts) — 사용자 목록에 없음 */
  const scenes = testScenesOn() && <div className="start-actions" role="group" aria-label="시험 장면(사용자 목록에 없음)">
    <button onClick={onExample}>예제로</button>{onSimExample && <button onClick={onSimExample}>입자 → 소리 예제</button>}{onFirstArtwork && <button onClick={onFirstArtwork}>작품 1</button>}<button onClick={onBlendTest} disabled={!onBlendTest} title={onBlendTest ? '시험 장면: 킥 박 → Geometry Nodes 입력 · 계산된 면적 → FM 변조 지수' : (blendWhy ?? '이 실행본에는 내장 Blender가 없어요')}>내장 Blender 시험 장면</button>
  </div>
  if (blank) return <section className="start-card blank" aria-label="시작" onContextMenu={(e) => e.stopPropagation()}>
    <header><strong>무엇으로 시작할까요?</strong></header>
    <div className="start-actions">
      <button className="primary" onClick={onRandom}>구조부터 랜덤 생성</button>
      <button onClick={onRecommend} title="규칙 기반 추천 · 실제 AI 아님">추천 받기</button>
      {onOpen && <button onClick={onOpen} title="작품 파일(.cw.json)을 열어요 — 예시 작품은 문서\Renat Table 예시 작품에 있어요. Blender 장면도 함께 열려요">작품 열기</button>}
    </div>
    <p className="muted start-hint">추천 = 규칙 기반 · AI 아님</p>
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
      {onOpen && <button onClick={onOpen} title="작품 파일(.cw.json)을 열어요 — Blender 장면도 함께 열려요">작품 열기</button>}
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
