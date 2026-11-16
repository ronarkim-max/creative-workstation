/**
 * AI-ROUTER-01 화면: 요청 한 줄 → 라우터(Laya가 PC에 있으면 Laya, 없으면 규칙 라우터 — "Laya 아님" 표시)가 유형·도구를 고름 →
 * LLM 도구(값·구조·잇기)는 기존 단추 경로 그대로, 비LLM 도구는 여기서: MAP-Elites 탐색(음악 값) · DDSP 분석·재합성(트랙 소리) · 재료 모델(설치 전 목록).
 * 사람이 고른 도구를 언제든 바꿀 수 있다(라우터는 제안). 적용은 언제나 제안 → 검토 → 적용(실행 취소 한 칸).
 */
import { useState } from 'react'
import { route, TASK_LABEL, TOOL_LABEL, type RouteDecision, type TaskType, type ToolId } from '../loop/ai-router.ts'
import { exploreMusic, MUSIC_AXES, type MusicExploreResult } from '../loop/map-elites.ts'
import { analyze, describe as describeDdsp, noiseGain, synth, tilt, transpose, type DdspParams } from '../loop/ddsp.ts'
import { MATERIAL_MODELS } from '../loop/ai-materials.ts'
import { renderMusic } from '../loop/music-render.ts'
import { stereoWav } from '../loop/music-wav.ts'
import { musicChangedKeys, type MusicSection } from '../model/music.ts'
import type { DocumentStore } from '../model/history.ts'
import { createProposal, type Proposal } from '../model/session.ts'
import { transaction } from './editing.ts'
import { resourceKey } from '../model/commands.ts'

const MUSIC_KEY = resourceKey(['music', 'section'])

const DDSP_SR = 16000

interface Props {
  store: DocumentStore
  instruction: string
  canRoute: boolean
  busy: boolean
  /** LLM 도구 실행(기존 panels 경로 — 값 제안·구조 제안·잇기 제안) */
  onLLM: (tool: 'llm-params' | 'llm-plan' | 'llm-routes') => void
  /** 만든 제안을 검토 칸으로 */
  onProposal: (proposal: Proposal, description: string) => void
  onError: (m: string) => void
}

function save(bytes: Uint8Array | string, name: string, type: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }))
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function AIRouterPanel({ store, instruction, canRoute, busy, onLLM, onProposal, onError }: Props) {
  const [decision, setDecision] = useState<(RouteDecision & { fallbackNote?: string }) | null>(null)
  const [tool, setTool] = useState<ToolId | null>(null)
  const [explore, setExplore] = useState<MusicExploreResult | null>(null)
  const [working, setWorking] = useState('')
  const [ddsp, setDdsp] = useState<{ p: DdspParams; track: string; length: number } | null>(null)
  const [edit, setEdit] = useState({ semis: 0, tilt: 0, noise: 1 })
  const music = (): MusicSection | undefined => store.getCommittedState().document.music
  const [trackId, setTrackId] = useState('')

  const decide = async () => {
    const bridge = window.creativeConnections
    const laya = bridge?.layaClassify ? { classify: (i: { text: string; labels: { id: TaskType; description: string }[] }) => bridge.layaClassify!(i) } : null
    const d = await route(instruction, { canRoute, hasMusic: !!music()?.tracks.length }, laya)
    setDecision(d); setTool(d.tool)
  }

  const runExplore = () => {
    const m = music(); if (!m?.tracks.length) { onError('탐색할 음악 트랙이 없어요 — 음악 편집에서 트랙을 먼저 넣어요'); return }
    setWorking('MAP-Elites 탐색 중 — 실제로 그려 재는 중(48번)')
    setTimeout(() => { try { setExplore(exploreMusic(m, { trackId: trackId || undefined, budget: 48, seed: (Date.now() % 1000) + 1 })) } catch (e) { onError(e instanceof Error ? e.message : String(e)) } finally { setWorking('') } }, 0)
  }
  const takeCandidate = (c: MusicExploreResult['candidates'][number]) => {
    const base = store.getCommittedState()
    const keys = [MUSIC_KEY, ...musicChangedKeys(base.document.music, c.music).map((k) => resourceKey(['music', k]))]
    const r = createProposal(base, transaction([{ type: 'music.set', args: { music: c.music } }], `MAP-Elites 후보 · 값 ${c.changed}개`), { readKeys: [MUSIC_KEY], scope: keys })
    if (!r.ok) { onError(r.error.message); return }
    onProposal(r.proposal, `MAP-Elites 후보 — 밝기 ${Math.round(2 ** c.desc[0])} Hz · 음량 ${c.desc[1].toFixed(1)} dB · 바뀐 값 ${c.changed}개(음악 편집에서 그대로 고칠 수 있는 값)`)
  }

  const runDdsp = () => {
    const m = music(), t = m?.tracks.find((x) => x.id === trackId) ?? m?.tracks[0]
    if (!m || !t) { onError('뜯을 음악 트랙이 없어요'); return }
    setWorking('DDSP 분석 중')
    setTimeout(() => {
      try {
        const r = renderMusic({ ...m, tracks: [t] }, { sampleRate: DDSP_SR, bars: Math.min(m.bars, 2), tail: 0 })
        const mono = new Float32Array(r.L.length); for (let i = 0; i < mono.length; i++) mono[i] = 0.5 * (r.L[i]! + r.R[i]!)
        setDdsp({ p: analyze(mono, DDSP_SR), track: t.name, length: mono.length }); setEdit({ semis: 0, tilt: 0, noise: 1 })
      } catch (e) { onError(e instanceof Error ? e.message : String(e)) } finally { setWorking('') }
    }, 0)
  }
  const edited = () => ddsp && noiseGain(tilt(transpose(ddsp.p, edit.semis), edit.tilt), edit.noise)
  const exportDdsp = () => {
    const p = edited(); if (!p || !ddsp) return
    const y = synth(p, ddsp.length)
    save(stereoWav(y, y, DDSP_SR, { bits: 16, dither: true }).bytes, `DDSP-${ddsp.track}.wav`, 'audio/wav')
    save(JSON.stringify({ kind: 'ddsp-analysis', note: '학습 없는 DDSP 신호 구조(f0·하모닉·잡음 대역) — 신경망 예측 아님', edits: edit, sr: p.sr, hop: p.hop, f0: Array.from(p.f0), voiced: Array.from(p.voiced), harm: p.harm.map((h) => Array.from(h)), noise: p.noise.map((z) => Array.from(z)), bands: Array.from(p.bands) }), `DDSP-${ddsp.track}.json`, 'application/json')
  }

  const tracks = music()?.tracks ?? []
  const label = decision ? (decision.router === 'laya' ? decision.reason : `규칙 라우터 · Laya 아님 — ${decision.reason}`) : ''
  return <div className="ai-router" aria-label="AI 라우터">
    <button disabled={busy || !instruction.trim()} onClick={() => { void decide() }} title="요청을 정해진 작업 유형과 도구로 나눠요. 열린 창작·코드는 LLM으로">라우터로 도구 고르기</button>
    {decision && <div className="ai-route-decision" role="status">
      <p>유형: <b>{TASK_LABEL[decision.type]}</b> · 도구: <b>{TOOL_LABEL[decision.tool]}</b> · 확신 {decision.confidence.toFixed(2)}</p>
      <p className="muted">{label}{decision.fallbackNote ? ` · ${decision.fallbackNote}` : ''}</p>
      {decision.alt && <p className="muted" aria-label={decision.alt.router === 'laya' ? 'Laya 답(나란히)' : '규칙 라우터 답(나란히)'}>나란히: {decision.alt.router === 'laya' ? 'Laya는' : '앱 안 규칙 라우터는'} <b>{TASK_LABEL[decision.alt.type]}</b>{decision.alt.type === decision.type ? ' — 같음' : ' — 다르게 봄'} · 확신 {decision.alt.confidence.toFixed(2)}{decision.scores ? ` · Laya 확률 ${Object.entries(decision.scores).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${TASK_LABEL[k as TaskType]} ${v.toFixed(2)}`).join(' · ')}` : ''}</p>}
      <label>도구 바꾸기<select aria-label="쓸 도구" value={tool ?? ''} onChange={(e) => setTool(e.target.value as ToolId)}>
        {(Object.keys(TOOL_LABEL) as ToolId[]).map((t) => <option key={t} value={t} disabled={t === 'llm-routes' && !canRoute}>{TOOL_LABEL[t]}</option>)}
      </select></label>
      {(tool === 'map-elites' || tool === 'ddsp') && tracks.length > 0 && <label>트랙<select aria-label="대상 트랙" value={trackId} onChange={(e) => setTrackId(e.target.value)}><option value="">{tool === 'ddsp' ? '첫 트랙' : '모든 트랙'}</option>{tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      {tool && (tool === 'llm-params' || tool === 'llm-plan' || tool === 'llm-routes') && <button disabled={busy} onClick={() => onLLM(tool)}>{TOOL_LABEL[tool]} 실행</button>}
      {tool === 'map-elites' && <button disabled={!!working} onClick={runExplore}>탐색 실행</button>}
      {tool === 'ddsp' && <button disabled={!!working} onClick={runDdsp}>소리 뜯기(DDSP)</button>}
      {working && <p className="muted">{working}</p>}
    </div>}
    {tool === 'map-elites' && explore && <div className="ai-explore" aria-label="MAP-Elites 후보">
      <p>{MUSIC_AXES[0]} × {MUSIC_AXES[1]} 격자 {explore.archive.bins[0]}×{explore.archive.bins[1]} 중 {explore.archive.filled}칸 · 잰 횟수 {explore.archive.evaluations} · 못 쓴 것 {explore.archive.broken.count}{explore.archive.broken.count ? `(${Object.entries(explore.archive.broken.reasons).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''} · 점수로 거르지 않음</p>
      <ul>{explore.candidates.map((c) => <li key={c.cell}><button onClick={() => takeCandidate(c)}>칸 {c.cell}: 밝기 {Math.round(2 ** c.desc[0])} Hz · {c.desc[1].toFixed(1)} dB · 값 {c.changed}개 → 제안으로</button></li>)}</ul>
    </div>}
    {tool === 'ddsp' && ddsp && (() => { const d = describeDdsp(ddsp.p); return <div className="ai-ddsp" aria-label="DDSP 구조">
      <p>{ddsp.track}: 유성 {(d.voicedRatio * 100).toFixed(0)}% · 중앙 f0 {d.medianF0.toFixed(1)} Hz · 하모닉 {d.harmonics}개 · 잡음/하모닉 {Number.isFinite(d.noiseToHarmonicDb) ? `${d.noiseToHarmonicDb.toFixed(1)} dB` : '하모닉 없음'}</p>
      <p className="muted">학습 없는 DDSP 신호 구조(신경망 예측 아님) — 값을 직접 고쳐 다시 합성</p>
      <label>이조(반음)<input type="number" aria-label="DDSP 이조" min={-24} max={24} value={edit.semis} onChange={(e) => setEdit({ ...edit, semis: Number(e.target.value) })} /></label>
      <label>하모닉 기울기(dB/옥타브)<input type="number" aria-label="DDSP 기울기" min={-24} max={12} step={0.5} value={edit.tilt} onChange={(e) => setEdit({ ...edit, tilt: Number(e.target.value) })} /></label>
      <label>잡음 양(배)<input type="number" aria-label="DDSP 잡음" min={0} max={4} step={0.1} value={edit.noise} onChange={(e) => setEdit({ ...edit, noise: Number(e.target.value) })} /></label>
      <button onClick={exportDdsp}>다시 합성 WAV + 구조 JSON 내보내기</button>
    </div> })()}
    {tool === 'material' && <div className="ai-materials" aria-label="재료 모델"><p>구조 없는 재료(결과만) — 이 컴퓨터에 아직 없음(설치는 사용자 요청표):</p>
      <ul>{MATERIAL_MODELS.map((m) => <li key={m.id}>{m.label}: {m.gives} · <span className="muted">{m.notStructure}</span> · 설치 전</li>)}</ul></div>}
  </div>
}

