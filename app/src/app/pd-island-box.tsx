/**
 * RUE P3 · D2 적용(Pd 구조 칸 안 — 새 패널 아님): 섬 나눔 제안 자리에 '적용(검증 뒤)' · '되돌리기' · (편집 뒤 못 맞추면) '다시 검증'.
 * 제안 우선: 누르기 전에는 작품·실행 그대로(D2-T05). 적용 = 오프라인 차등 렌더(loop/pd-island-verify.ts)가 같다고 할 때만 작품 명령 한 칸(D2-T06),
 * 다르거나 판정 불가면 적용하지 않고 이유(D2-T04). 실측(이 기기에서 검증할 때 잰 시간)과 추정(편집 때 그 섬만 · 메모리)을 나눠 적음(D2-T07) — 실측은 화면 상태만(작품에 안 둠).
 */
import { useState } from 'react'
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

export function PdIslandBox({ api, track: t }: { api: MusicApi; track: MusicTrack & { pd: MusicPd } }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const plan = t.pd.plan, run = islandRun(t.pd), a = applicableIslands(t)
  const setPlan = (next: MusicPd['plan'] | undefined, what: string) => api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => {
    if (x.id !== t.id || !x.pd) return x
    const pd: MusicPd = { ...x.pd }
    if (next) pd.plan = next; else delete pd.plan
    return { ...x, pd }
  }) }), `${what} · ${t.name}`)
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
    {msg && <p role="status" aria-label="섬 계획 알림" data-ok={msg.ok ? 'true' : 'false'}>{msg.text}</p>}
  </div>
}
