/**
 * LAT-COMP-01 '공통 시간표' 칸 안의 지연 보정 줄(새 패널 아님 — 접힌 묶음 하나). 앱마다: 잰 값(p50/p95·표본) · 방식(끔·잰 값·직접) · 직접 ms · 지금 앞당김.
 * 사람이 값을 보고 직접 고침(직접 편집 자유) — 기본 끔 · 못 재면 "정확도 모름" 그대로.
 */
import { useSyncExternalStore } from 'react'
import { LAT_APPS, LAT_LABEL, LAT_VIA, LEAD_MAX_MS, LEAD_MIN_MS, estimateText, type LatMode } from '../loop/lat-comp.ts'
import { latCompRun } from './lat-comp-run.ts'
import { NumberField } from './number-field.tsx'

const NF = { width: '5em', display: 'inline-block' } as const

export function LatCompRows() {
  useSyncExternalStore(latCompRun.subscribe, latCompRun.version)
  const st = latCompRun.getSettings()
  return <details className="lat-comp" aria-label="지연 보정">
    <summary>지연 보정(앱마다 미리 보내기) · {LAT_APPS.map((a) => { const l = latCompRun.lead(a); return `${LAT_LABEL[a]} ${l.basis === 'off' ? '끔' : l.basis === 'unknown' ? '모름' : `${l.ms} ms`}` }).join(' · ')}</summary>
    <ul aria-label="앱별 지연">{LAT_APPS.map((a) => {
      const s = st[a], lead = latCompRun.lead(a)
      return <li key={a} data-app={a}>
        <b>{LAT_LABEL[a]}</b> · <span aria-label={`${LAT_LABEL[a]} 잰 값`}>{estimateText(latCompRun.estimate(a))}</span>
        {' '}<label>방식 <select aria-label={`${LAT_LABEL[a]} 보정 방식`} value={s.mode} onChange={(e) => latCompRun.setMode(a, e.target.value as LatMode)}>
          <option value="off">끔(제때 보냄)</option>{a !== 'pd' && <option value="measured">잰 값만큼 앞당김</option>}<option value="manual">직접 ms</option>
        </select></label>
        {s.mode === 'manual' && <> <NumberField style={NF} label={`${LAT_LABEL[a]} 직접 ms`} min={LEAD_MIN_MS} max={LEAD_MAX_MS} step={0.5} value={s.manualMs} onCommit={(v) => latCompRun.setManual(a, v)} />ms(+ 앞당김 · − 늦춤)</>}
        {(a === 'touchdesigner' || a === 'max') && <> <button aria-label={`${LAT_LABEL[a]} 확인 왕복으로 재기`} disabled={latCompRun.probing !== null} onClick={() => { void latCompRun.probe(a) }}>{latCompRun.probing === a ? '재는 중…' : '확인 왕복으로 재기'}</button></>}
        <br /><span className="muted" aria-label={`${LAT_LABEL[a]} 지금 보정`}>지금: {lead.text}{latCompRun.lastProbe[a] ? ` · 마지막 재기: ${latCompRun.lastProbe[a]}` : ''} · 재는 길: {LAT_VIA[a]}</span>
      </li>
    })}</ul>
    <p className="muted">쓰는 곳: 시퀀서 출력(TD·Max·Pd·앱 안 Blender) · 월드 시간 보내기(TD·Max·앱 안 Blender 프레임). 한쪽 지연 = 왕복의 반(추정) — 받는 길과 재는 길이 달라 정확하다고 하지 않아요. 이 컴퓨터에만 저장(작품 파일에는 안 들어감).</p>
  </details>
}
