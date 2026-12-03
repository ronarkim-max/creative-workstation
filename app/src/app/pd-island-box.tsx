/**
 * RUE P3 · D2 적용(Pd 구조 칸 안 — 새 패널 아님): 섬 나눔 제안 자리에 '적용(검증 뒤)' · '되돌리기' · (편집 뒤 못 맞추면) '다시 검증'.
 * 제안 우선: 누르기 전에는 작품·실행 그대로(D2-T05). 적용 = 오프라인 차등 렌더(loop/pd-island-verify.ts)가 같다고 할 때만 작품 명령 한 칸(D2-T06),
 * 다르거나 판정 불가면 적용하지 않고 이유(D2-T04). 실측(이 기기에서 검증할 때 잰 시간)과 추정(편집 때 그 섬만 · 메모리)을 나눠 적음(D2-T07) — 실측은 화면 상태만(작품에 안 둠).
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { onPolicyNote } from '../model/pd-island-policy.ts'
import { islandAuto } from './pd-island-auto-run.ts'
import { autoOf } from '../loop/pd-island-auto.ts'
import { parsePd } from '../model/pd-record.ts'
import type { MusicTrack } from '../model/music.ts'
import type { MusicPd } from '../model/music-pd.ts'
import { islandRun } from '../model/pd-island-plan.ts'
import { applicableIslands } from '../model/pd-island-split.ts'
import { verifyIslands, type VerifyMeasure } from '../loop/pd-island-verify.ts'
import { loadPd } from './pd-wasm-load.ts'
import type { MusicApi } from './music-shared.ts'

/** 임시 계측 캐시(작품 밖 · 새로고침하면 사라짐): 트랙 → 마지막 검증 실측 */
const measured = new Map<string, VerifyMeasure>()
const ms = (v: number) => (!(v >= 0) ? '측정 안 됨' : v === 0 ? '0(시계 정밀도 밑)' : `${Number(v.toPrecision(3))} ms`)

export function PdIslandBox({ api, track: t, health: hRaw }: { api: MusicApi; track: MusicTrack & { pd: MusicPd }; health?: object | null }) {
  const health = hRaw as { islPrep?: number; prepWait?: boolean } | null | undefined
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [tie, setTie] = useState(''), [cut, setCut] = useState('')
  useEffect(() => onPolicyNote((id, text) => { if (id === t.id) setMsg({ ok: false, text }) }), [t.id]) // 상자를 지워 정책을 푼 알림
  useSyncExternalStore((f) => islandAuto.subscribe(f), () => islandAuto.status.get(t.id))
  const auto = islandAuto.status.get(t.id), eff = autoOf(api.music, t.pd)
  const setPd = (f: (pd: MusicPd) => MusicPd, what: string) => api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => (x.id === t.id && x.pd ? { ...x, pd: f({ ...x.pd }) } : x)) }), `${what} · ${t.name}`)
  const subs = (() => { try { return parsePd(t.pd.source ?? t.pd.patch, t.pd.use ?? {}).nodes.filter((n) => n.canvasId === '' && n.kind === 'subpatch') } catch { return [] } })()
  const triSel = (v: boolean | undefined) => (v === undefined ? 'inherit' : v ? 'on' : 'off')
  const triVal = (s: string) => (s === 'inherit' ? undefined : s === 'on')
  const [busy, setBusy] = useState(false)
  const plan = t.pd.plan, run = islandRun(t.pd), a = applicableIslands(t)
  const setPlan = (next: MusicPd['plan'] | undefined, what: string) => api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => {
    if (x.id !== t.id || !x.pd) return x
    const pd: MusicPd = { ...x.pd }
    if (next) pd.plan = next; else delete pd.plan
    return { ...x, pd }
  }) }), `${what} · ${t.name}`)
  // 섬 경계 고정(사용자 12-03 21시 승인): 실행 계획 정책(MusicPd.islandFix — 작품 상태 · .pd 정본 아님) · 바꿈마다 한 칸
  const fix = t.pd.islandFix ?? []
  const setFix = (next: string[][], what: string) => api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => {
    if (x.id !== t.id || !x.pd) return x
    const pd: MusicPd = { ...x.pd }
    if (next.length) pd.islandFix = next; else delete pd.islandFix
    return { ...x, pd }
  }) }), `${what} · ${t.name}`)
  const tieBoxes = () => {
    const ids = [...new Set(tie.split(/[\s,#]+/).filter((x) => /^\d{1,5}$/.test(x)))]
    if (ids.length < 2) { setMsg({ ok: false, text: '묶을 상자 번호를 둘 이상(예: 0 3)' }); return }
    if (setFix([...fix, ids], `섬 경계 고정: ${ids.map((x) => `#${x}`).join(' ')} 늘 같은 섬`)) { setTie(''); setMsg({ ok: true, text: '고정함 — 제안은 이 묶음을 나누지 않아요 · 실행 취소 한 칸' }) }
  }
  const verify = async () => {
    setBusy(true); setMsg({ ok: true, text: '검증 중 — 원래 계획과 섬 계획을 같은 입력으로 그려 비교해요' })
    const mod = await loadPd()
    const r = verifyIslands(t.pd, t.id, mod)
    setBusy(false)
    if (r.measured) measured.set(t.id, r.measured)
    if (!r.ok) { setMsg({ ok: false, text: `적용 안 함 — 원래 계획(track) 유지: ${r.why}` }); return }
    const ok = setPlan(r.plan, `섬 계획 적용(섬 ${r.plan.islands.length}개)`)
    setMsg(ok ? { ok: true, text: `섬 ${r.plan.islands.length}개로 적용 — 실행 취소(Ctrl+Z) 한 칸이면 원래 계획` } : { ok: false, text: '작품에 넣지 못함' })
  }
  const m = measured.get(t.id), n = plan?.islands.length ?? a.islands.length
  return <div role="group" aria-label={`${t.name} 실행 섬 계획`} className="pd-islands">
    <p role="status" aria-label="섬 계획 상태" data-plan={plan ? (run.texts ? 'islands' : 'track-fallback') : 'none'}>
      {!plan ? (a.islands.length ? `섬 나눔 제안 · 섬 ${a.islands.length}개(적용 안 함)` : `섬 나눔 안 됨 — ${a.blocked.join(' · ')}`)
        : run.texts ? `섬 ${plan.islands.length}개로 적용됨(검증한 지문 그대로)` : `섬 계획 적용됨 · ${run.why}`}
    </p>
    {(plan?.islands ?? a.islands).length > 0 && <p className="muted">{(plan?.islands ?? a.islands).map((g, k) => `섬 ${k + 1}: ${g.map((x) => `#${x}`).join(' ')}`).join(' · ')} · 경계 채널 0(섬 사이 선·이름 없음 — 제안기가 확인)</p>}
    {!plan && <button disabled={busy || !a.islands.length} onClick={() => void verify()}>적용(검증 뒤)</button>}
    {plan && <button disabled={busy} onClick={() => { setPlan(undefined, '섬 계획 되돌림(원래 track)'); setMsg({ ok: true, text: '원래 계획(트랙 = 섬 하나)으로 — 실행 취소로 다시 섬 계획' }) }}>되돌리기</button>}
    {plan && !run.texts && <button disabled={busy || !a.islands.length} onClick={() => void verify()}>다시 검증</button>}
    {plan?.check && <p className="muted" aria-label="섬 검증 내용">검증 [실측]: {plan.check.frames}프레임 · 출력 {plan.check.channels}채널 비트까지 같음(지연 보정 없음 → 입출력 지연 같음) · Pd 인쇄 {plan.check.lines}줄 순서 맞음 · 보낸 음·메시지 {plan.check.inputs}개{plan.check.audioIn ? ' · 소리 입력 넣음' : ''} — 유한 시험이라 모든 입력의 동등성 증명은 아님</p>}
    {m && <p className="muted" aria-label="섬 비용">실측(이 기기 · 마지막 검증 때 — 작품에 안 둠): 트랙 짓기 {ms(m.trackBuildMs)} · DSP 정렬 {ms(m.trackDspMs)} / 섬 엔진 {m.islandDspMs.length}개 짓기 {ms(m.islandBuildMs)} · 섬별 DSP 정렬 {m.islandDspMs.map(ms).join(' · ')}</p>}
    {n > 1 && <p className="muted">추정: 편집하면 바뀐 섬만 다시 지어요(그 섬만 소리 줄임) · 메모리 = 섬마다 Pd 엔진 하나(엔진마다 시작 32 MB[사실] → +{(n - 1) * 32} MB 이상) · 섬이 새로 생기면 새 엔진을 만드는 동안 블록 기한을 넘을 수 있음(PC 실측 FC-13)</p>}
    {plan && health?.prepWait && <p role="status" aria-label="섬 계획 실행">실행: 재생 중이라 지금 계획 그대로 — 정지하면 섬 계획으로 바꿔요(새 섬 엔진 준비는 정지 중에만)</p>}
    {plan && !health?.prepWait && health?.islPrep ? <p role="status" aria-label="섬 계획 실행">실행: 섬 엔진 준비 중(정지 중) — 지금 계획 소리 그대로, 다 되면 겹쳐 바꿈</p> : null}
    {!plan && a.proposal.islands.length > 1 && <p>{a.proposal.islands.slice(1).map((_, k) => <button key={k} onClick={() => setFix([...fix, [a.proposal.islands[k]![0]!, a.proposal.islands[k + 1]![0]!]], `섬 경계 고정: 섬 ${k + 1}·${k + 2} 나누지 않음`)}>섬 {k + 1}·{k + 2} 나누지 않음(고정)</button>)}</p>}
    <p><label>늘 같은 섬으로 묶을 상자 <input aria-label="묶을 상자 번호" value={tie} placeholder="예: 0 3" onChange={(e) => setTie(e.target.value)} /></label> <button onClick={tieBoxes}>묶기(고정)</button></p>
    {fix.length > 0 && <ul aria-label="고정한 섬 경계">{fix.map((g, k) => <li key={k}>고정 {k + 1}: {g.map((x) => `#${x}`).join(' ')} 늘 같은 섬 <button aria-label={`고정 ${k + 1} 풀기`} onClick={() => setFix(fix.filter((_, j) => j !== k), `섬 경계 고정 ${k + 1} 풂`)}>풀기</button></li>)}</ul>}
    <fieldset aria-label="자동 섬 나누기"><legend>자동 섬 나누기(기본 끔 = 제안 + 사람이 적용)</legend>
      <label><input type="checkbox" checked={api.music.pdIslandAuto === true} onChange={(e) => api.apply((m) => { const n = { ...m }; if (e.target.checked) n.pdIslandAuto = true; else delete n.pdIslandAuto; return n }, e.target.checked ? '작품 기본: 자동 섬 나누기 허용' : '작품 기본: 자동 섬 나누기 끔')} /> 이 작품 기본: 자동 허용</label>
      <label> · 이 트랙 <select aria-label="이 트랙 자동 섬 나누기" value={triSel(t.pd.islandAuto)} onChange={(e) => setPd((pd) => { const v = triVal(e.target.value); if (v === undefined) delete pd.islandAuto; else pd.islandAuto = v; return pd }, `자동 섬 나누기: ${e.target.value === 'inherit' ? '작품 따름' : e.target.value === 'on' ? '허용' : '끔'}`)}><option value="inherit">작품 따름</option><option value="on">허용</option><option value="off">끔</option></select></label>
      {subs.map((n) => <label key={n.nodeId}> · [{n.text}](#{n.nodeId}) <select aria-label={`하위 패치 #${n.nodeId} 자동 섬 나누기`} value={triSel(t.pd.islandAutoSub?.[n.nodeId])} onChange={(e) => setPd((pd) => { const m = { ...pd.islandAutoSub }, v = triVal(e.target.value); if (v === undefined) delete m[n.nodeId]; else m[n.nodeId] = v; if (Object.keys(m).length) pd.islandAutoSub = m; else delete pd.islandAutoSub; return pd }, `하위 패치 #${n.nodeId} 자동 섬 나누기`)}><option value="inherit">트랙 따름</option><option value="on">허용</option><option value="off">끔</option></select></label>)}
      {eff.any && <p role="status" aria-label="자동 섬 나누기 상태" data-auto={auto?.state ?? 'idle'}>{auto ? auto.why || auto.state : '판단 전'}</p>}
      {plan?.auto && <p className="muted" aria-label="자동 적용 기록">자동 적용 기록: {plan.auto.cause} · 바뀌기 전 {plan.auto.prev ? `섬 ${plan.auto.prev.length}개` : '원래 계획(track)'} → 섬 {plan.islands.length}개 · 검증 {plan.check ? `${plan.check.frames}프레임 비트 같음` : '—'}</p>}
    </fieldset>
    <p><label>분할 경계 지정(두 상자를 다른 섬으로) <input aria-label="나눌 두 상자 번호" value={cut} placeholder="예: 0 3" onChange={(e) => setCut(e.target.value)} /></label> <button onClick={() => { const ids = [...new Set(cut.split(/[\s,#|]+/).filter((x) => /^\d{1,5}$/.test(x)))]; if (ids.length !== 2) { setMsg({ ok: false, text: '상자 번호 둘(예: 0 3)' }); return } if (setPd((pd) => { pd.islandCut = [...(pd.islandCut ?? []), ids]; return pd }, `섬 경계 지정: #${ids[0]} | #${ids[1]}`)) setCut('') }}>나누기(고정)</button></p>
    {(a.proposal.cuts ?? []).length > 0 && <ul aria-label="지정한 분할 경계">{a.proposal.cuts!.map((c, k) => <li key={k} data-ok={c.ok ? 'true' : 'false'}>#{c.a} | #{c.b}: {c.ok ? '지킴(서로 다른 섬)' : `적용 불가 — ${c.why}${c.alt ? ` · 대안: ${c.alt}` : ''}`} <button aria-label={`경계 ${k + 1} 풀기`} onClick={() => setPd((pd) => { const l = (pd.islandCut ?? []).filter((_, j) => j !== k); if (l.length) pd.islandCut = l; else delete pd.islandCut; return pd }, `섬 경계 지정 ${k + 1} 풂`)}>풀기</button></li>)}</ul>}
    {msg && <p role="status" aria-label="섬 계획 알림" data-ok={msg.ok ? 'true' : 'false'}>{msg.text}</p>}
  </div>
}
