/**
 * AIX-1(사용자 일괄 승인 11-25 21:02 → 권장안 ① 코드로): Pd 구조 칸 **안**의 접는 줄 "Max 패치에서 옮기기" — 새 패널 없음.
 * .maxpat 글을 고르면 데스크톱 변환기(SEMPORT maxpat2pd 의미 규칙)가 앱 안 Pd FUDI 글과 의미 계약(항목마다 의미 보존·조건부 동등·근사·미지원 + 이유)을 돌려줌.
 * 이 칸은 작품을 바꾸지 않는다: '옮긴 글을 패치 글 칸에'는 아래 글 칸에만 넣고, 넣기는 사람이 기존 '패치 고치기'(실행 취소 한 칸)로 한다.
 * 원본 .maxpat은 읽기만(파일 내용만 보냄 — 경로·다른 파일은 안 봄). 데스크톱이 없으면 이유를 말함.
 */
import { useState } from 'react'
import type { PdPortAnswer, PdPortLevel } from './connections.ts'

const LV: Record<PdPortLevel, string> = { exact: '의미 보존', conditional: '조건부 동등', approximate: '근사', unsupported: '미지원' }
export function PdPortBox({ onText }: { onText: (fudi: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [ans, setAns] = useState<PdPortAnswer | null>(null)
  const [name, setName] = useState('')
  const port = window.creativeConnections?.pdPortMaxpat
  const pick = async (f: File | undefined) => {
    if (!f || !port) return
    setBusy(true); setName(f.name); setAns(null)
    try { setAns(await port(await f.text())) } catch (e) { setAns({ ok: false, why: e instanceof Error ? e.message : String(e) }) } finally { setBusy(false) }
  }
  return <details className="pd-port" data-testid="pd-port">
    <summary>Max 패치에서 옮기기</summary>
    {!port ? <p role="note">데스크톱 앱에서만 돼요(변환기는 따로 프로세스)</p> : <>
      <label>.maxpat 고르기 <input type="file" accept=".maxpat,.json" aria-label="옮길 Max 패치" disabled={busy} onChange={(e) => void pick(e.currentTarget.files?.[0])} /></label>
      {busy && <p role="status">옮기는 중…</p>}
      {ans && !ans.ok && <p role="alert">{name}: {ans.why}</p>}
      {ans && ans.ok && <div aria-label="옮긴 결과">
        <p role="status" data-pd-port-overall={ans.semantic.overall}>{name} · 전체 {ans.semantic.overall_ko} · {(Object.keys(LV) as PdPortLevel[]).map((k) => `${LV[k]} ${ans.semantic.count[k] ?? 0}`).join(' · ')}{ans.droppedCords ? ` · 못 잇는 선 ${ans.droppedCords}` : ''}</p>
        {ans.modes?.fudi && ans.modes.ops !== ans.modes.fudi && <p role="note" data-pd-port-modes={`${ans.modes.fudi}/${ans.modes.ops}`}>위 등급은 이 글(앱 안 Pd에 넣을 글) 기준 — 같은 패치를 .pd 파일·Pd MCP 넣기로 옮기면 {LV[ans.modes.ops]}(하위 패치 등을 그쪽은 지음)</p>}
        {ans.unconverted.length > 0 && <p role="note">못 옮긴 상자(Pd에서 점선 max/… 자리 — 선은 붙어 있음): {ans.unconverted.map((u) => u.max).join(' · ')}</p>}
        <ul aria-label="의미 보존이 아닌 것과 이유">{ans.semantic.notExact.map((i, k) => <li key={k} data-level={i.level}><b>{LV[i.level]}</b> {i.max ?? i.aspect} — {i.why}</li>)}</ul>
        <button onClick={() => onText(ans.fudi)}>옮긴 글을 패치 글 칸에(아직 안 넣음)</button>
      </div>}
    </>}
  </details>
}
