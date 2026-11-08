/**
 * PD-12 GAP-023 장면 막대(SCENE-01: 버전 = 장면). 결과 화면에서 공연하듯 장면을 넘긴다.
 * - 넘어갈 장면(원래 작품 · 각 버전) · 전환(즉시 / 서서히 N초) · 언제(지금 / 다음 박 / 다음 마디 — 작품 템포가 켜졌을 때)
 * - 노브로 섞기: 지금 장면 ↔ 고른 장면 사이 0..1(연주 값 — 실행 취소에 안 쌓임)
 * - "이 값을 작품에 남기기": 지금 섞인 숫자 값을 원래 작품에 한 번에(실행 취소 한 칸). 구조는 바꾸지 않음(구조까지는 버전 합치기로).
 * 작품 기록은 연주 중에 바뀌지 않는다(원본 보호). 템포 켜기·BPM은 작품 파일에 남는 값이라 실행 취소 한 칸.
 */
import { useEffect, useState } from 'react'
import type { Project, Timing } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import type { Version } from '../loop/branch.ts'
import { morphProject, structureDiffers, timingOf, type ScenePlayer, type SceneTransition, type SceneWhen } from '../loop/scene.ts'

export const ORIGINAL_SCENE = 'original'

export function sceneDoc(id: string, original: Project, versions: readonly Version[]): Project | undefined {
  return id === ORIGINAL_SCENE ? original : versions.find((v) => v.id === id)?.experiment.store.getSnapshot().document
}

/** 결과 바퀴용: 지금 시각의 연주 문서(장면이 없으면 그대로) */
export function sceneMorph(player: ScenePlayer, versions: readonly Version[]) {
  return (p: Project, t: number): Project => {
    player.lastT = t
    const s = player.at(t)
    if (!s) return p
    const from = sceneDoc(s.fromId, p, versions), to = sceneDoc(s.toId, p, versions)
    if (!from || !to) return p
    return morphProject(from, to, s.k)
  }
}

/** 원래 작품에 지금 연주 값을 남기는 명령(같은 노드·같은 값이 원래 작품에도 있고 값이 다를 때만, 범위 안으로) */
export function keepOps(original: Project, performed: Project): Op[] {
  const ops: Op[] = []
  for (const id of original.composition.nodeOrder) {
    const a = original.composition.nodes[id]!, b = performed.composition.nodes[id]
    if (!b) continue
    for (const q of a.params) {
      const v = b.params.find((x) => x.id === q.id)?.base
      if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v - q.base) < 1e-9) continue
      const base = Math.min(q.max ?? Infinity, Math.max(q.min ?? -Infinity, v))
      ops.push({ type: 'param.set', args: { nodeId: id, paramId: q.id, base } })
    }
  }
  return ops
}

export function SceneBar({ player, original, versions, onTiming, onKeep, onNote }: {
  player: ScenePlayer
  original: Project
  versions: readonly Version[]
  onTiming: (t: Timing) => void
  onKeep: (ops: Op[], label: string) => void
  /** 남길 값이 없을 때 알림(숫자 값이 같고 구조만 다르면 — 버전 합치기로) */
  onNote: (text: string) => void
}) {
  const scenes = [{ id: ORIGINAL_SCENE, name: '원래 작품' }, ...versions.map((v) => ({ id: v.id, name: v.name }))]
  const [target, setTarget] = useState(versions[0]?.id ?? ORIGINAL_SCENE)
  const [fade, setFade] = useState(false)
  const [seconds, setSeconds] = useState(2)
  const [when, setWhen] = useState<SceneWhen>('now')
  const [mix, setMix] = useState(0)
  const [, tick] = useState(0)
  useEffect(() => { const h = window.setInterval(() => tick((x) => x + 1), 100); return () => window.clearInterval(h) }, [])
  const timing = timingOf(original)
  const now = player.lastT ?? 0
  const s = player.at(now)
  const name = (id: string) => scenes.find((x) => x.id === id)?.name ?? id
  const toDoc = sceneDoc(target, original, versions)
  const structural = toDoc ? structureDiffers(sceneDoc(player.current ?? ORIGINAL_SCENE, original, versions) ?? original, toDoc) : false
  const status = !s ? '지금: 원래 작품(연주 값 없음)'
    : s.waiting ? `${name(s.toId)}로 — ${when === 'bar' ? '다음 마디' : '다음 박'} 기다리는 중`
    : s.k >= 1 ? `지금 장면: ${name(s.toId)}`
    : `${name(s.fromId)} → ${name(s.toId)} · ${Math.round(s.k * 100)}%`
  const transition: SceneTransition = fade ? { kind: 'fade', seconds } : { kind: 'instant' }
  const performedNow = () => sceneMorph(player, versions)(original, now)
  return <section className="scene-bar" aria-label="장면">
    <span className="scene-title">장면</span>
    <label>넘어갈 장면 <select aria-label="넘어갈 장면" value={target} onChange={(e) => { setTarget(e.target.value); setMix(0) }}>
      {scenes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select></label>
    <div className="segmented" role="group" aria-label="전환">
      <button aria-pressed={!fade} onClick={() => setFade(false)}>즉시</button>
      <button aria-pressed={fade} onClick={() => setFade(true)}>서서히</button>
    </div>
    {fade && <label className="scene-seconds"><input aria-label="서서히 걸리는 초" type="number" min={0.1} max={120} step={0.1} value={seconds} onChange={(e) => setSeconds(Math.min(120, Math.max(0.1, Number(e.target.value) || 0.1)))} />초</label>}
    <div className="segmented" role="group" aria-label="언제">
      <button aria-pressed={when === 'now'} onClick={() => setWhen('now')}>지금</button>
      <button aria-pressed={when === 'beat'} disabled={!timing.on} title={timing.on ? '' : '박자를 켜면 쓸 수 있어요'} onClick={() => setWhen('beat')}>다음 박</button>
      <button aria-pressed={when === 'bar'} disabled={!timing.on} title={timing.on ? '' : '박자를 켜면 쓸 수 있어요'} onClick={() => setWhen('bar')}>다음 마디</button>
    </div>
    <button className="primary" onClick={() => { player.go(target, now, timing.on ? when : 'now', transition, timing); setMix(0) }}>넘어가기</button>
    <label className="scene-mix" title="지금 장면 ↔ 고른 장면 사이를 손으로(연주 값 — 실행 취소에 안 쌓임)">노브로 섞기
      <input aria-label="장면 섞기" type="range" min={0} max={1} step={0.01} value={mix} onChange={(e) => { const k = Number(e.target.value); setMix(k); player.mix(player.current ?? ORIGINAL_SCENE, target, k) }} />
    </label>
    <label className="scene-timing" title="작품마다 켜고 끔(작품 파일에 남음) · 앱 안 시계 — Ableton Link·MIDI clock 맞추기는 아직">
      <input type="checkbox" aria-label="박자 켜기" checked={timing.on} onChange={(e) => onTiming({ ...timing, on: e.target.checked })} />박자
      <input aria-label="템포(BPM)" type="number" min={20} max={400} step={1} value={timing.bpm} disabled={!timing.on} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 20 && v <= 400) onTiming({ ...timing, bpm: v }) }} />BPM
      <input aria-label="마디당 박" type="number" min={1} max={32} step={1} value={timing.beatsPerBar} disabled={!timing.on} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 32) onTiming({ ...timing, beatsPerBar: v }) }} />박
    </label>
    <span className="scene-status" role="status">{status}{structural ? ' · 구조가 달라 노드·연결은 한 번에 바뀜' : ''}</span>
    <button disabled={!s} onClick={() => { const ops = keepOps(original, performedNow()); if (ops.length) { onKeep(ops, `장면 값 남기기: ${s ? name(s.toId) : ''}`); player.stop(); setMix(0) } else onNote(structural ? '남길 숫자 값이 없어요 — 이 장면은 구조(노드·연결·법칙)가 달라요. 구조까지 가져오려면 버전 나무에서 고른 것만 원래로' : '남길 숫자 값이 없어요(원래 작품과 같아요)') }}>이 값을 작품에 남기기</button>
    <button disabled={!s} onClick={() => { player.stop(); setMix(0) }}>원래 값으로</button>
  </section>
}
