// MAX-FEEDBACK-01 "되먹임 고리 옮기기" — 읽은 Max 패치의 되먹임 고리마다: 읽은 점화식(또는 옮기지 않는 이유) · 그대로인 것/잃는 것 ·
// 그림 구조로 작품에 넣기(식 노드 + 식 그림 — 명령 한 묶음, 실행 취소 한 번) · Blender Simulation Zone spec 내려받기(새 파일).
// 원본 .maxpat·Max는 건드리지 않는다. 점화식은 물체 설명에 따른 우리 해석("짜 맞춤") — 실제 Max 실행에서 잰 것이 아니다. 자리·낱말은 ASSUMPTION.
import { useMemo, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { MaxpatAnalysis } from '../loop/maxpat-analyze.ts'
import { feedbackOffers } from '../loop/max-feedback.ts'
import { feedbackPictureOps } from '../loop/max-feedback-project.ts'

function save(name: string, text: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function MaxFeedbackMoves({ analysis, store }: { analysis: MaxpatAnalysis; store: DocumentStore }) {
  const offers = useMemo(() => feedbackOffers(analysis), [analysis])
  const [said, setSaid] = useState<Record<number, string>>({})
  if (!offers.length) return null
  const put = (i: number) => {
    const o = offers[i]!, key = `${Date.now().toString(36)}${i}`, r = feedbackPictureOps(store.getCommittedState().document, o, key)
    if ('error' in r) { setSaid((s) => ({ ...s, [i]: `못 넣었어요: ${r.error}` })); return }
    const res = store.dispatch({ id: `max-feedback-${key}`, label: `Max 되먹임을 그림 구조로: ${o.read.ok ? o.read.eq.text : ''}`.slice(0, 120), origin: 'user', ops: r.ops })
    setSaid((s) => ({ ...s, [i]: res.ok ? `작품에 넣었어요 — ${r.ids.input ? '입력 식 → ' : ''}되먹임 식 → 식 그림(결과에 레이어로). 셋 다 보통 식 노드라 구조 보기에서 고칠 수 있어요 · 실행 취소 한 번이면 빠져요.` : `못 넣었어요: ${res.error.message}` }))
  }
  return <details className="principle-map" data-max-feedback={offers.length}>
    <summary>되먹임 고리 옮기기 — 고리 {offers.length}개 · 옮길 수 있음 {offers.filter((o) => o.expr).length}</summary>
    <p className="muted">고리를 점화식으로 읽어 그림(식 노드 + 식 그림)·3D(Blender Simulation Zone) 구조로 옮겨요. “짜 맞춤” — 물체 설명에 따른 우리 해석이고 실제 Max에서 잰 것이 아니에요. 원본은 그대로예요.</p>
    <ul>{offers.map((o, i) => <li key={i} data-feedback={o.read.ok ? 'read' : 'refused'}>
      {o.read.ok ? <>
        <b>{o.read.eq.boxes.map((b) => b.text).join(' · ')}</b> <code>{o.read.eq.text}</code>
        <br /><small className="muted">옮기면 {o.steps}걸음 지연(30장/초) · 그대로: {o.kept.join(' / ')}</small>
        <br /><small className="muted">잃는 것: {o.lost.join(' / ')}</small>
        {o.expr ? <><br /><code>{o.expr}</code> <button onClick={() => put(i)} aria-label={`${o.read.eq.text} — 그림 구조로 작품에 넣기`}>그림 구조로 작품에 넣기</button>
          {o.gn && <> <button onClick={() => save(`renat-feedback-gn-${i + 1}.json`, JSON.stringify(o.gn, null, 1))} aria-label={`${o.read.eq.text} — Blender Simulation Zone spec 내려받기`}>Blender용 Simulation Zone(spec) 내려받기</button></>}</>
          : <><br /><span>옮기지 않아요: {o.problem}</span></>}
        {said[i] && <p role="status">{said[i]}</p>}
      </> : <><b>옮기지 않아요</b> — {o.read.why}{o.read.at ? <> <code>{o.read.at}</code></> : null}</>}
    </li>)}</ul>
    <p className="muted">Blender: 내려받은 spec을 <code>integrations/blender-embed/gn_feedback_from_spec.py build</code>가 새 .blend로 지어요(그룹 입력 x에 값·키프레임을 주면 프레임마다 한 걸음).</p>
  </details>
}
