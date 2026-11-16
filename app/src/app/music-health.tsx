/**
 * 음악 엔진 상태 줄(CW-108·CW-403·CW-404 자동 범위): 문제 종류를 섞지 않고 따로 — 정책 · 실패 · 부하 · 음량 안전 · 메모리 · 지연(부품별, 보고/추정/모름 구분).
 * 마스터 끝 단계 아래 한 줄. 장치에서 실제로 잰 지연·xrun은 없다고 말함(실기기 — 요청 표).
 */
import { useSyncExternalStore } from 'react'
import { budgetText } from '../loop/latency.ts'
import { musicTransport } from './music-shared.ts'

const POLICY: Record<string, string> = { off: '소리 꺼짐', running: '소리 켜짐', suspended: '브라우저가 소리를 막음(눌러야 켜짐 — 정책)', closed: '오디오 장치 닫힘' }

export function MusicHealthLine() {
  useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.report)
  useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.state)
  useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.audioState) // 정책·장치로 멈추면 보고가 끊겨도 다시 그림
  const h = musicTransport.health()
  const load = h.load.missed || h.load.late || h.load.overflow || h.load.jumps
    ? `부하: 놓침 ${h.load.missed} · 늦음 ${h.load.late} · 넘침 ${h.load.overflow} · 건너뜀 ${h.load.jumps}` : '부하: 놓침 0'
  const mb = h.memory.sampleBytes / (1024 * 1024)
  return <div className="music-health" role="status" aria-label="음악 엔진 상태">
    <span data-k="policy">{POLICY[h.policy]}</span>
    {h.failure ? <span data-k="failure"> · 실패: {h.failure}</span> : null}
    <span data-k="load"> · {load}</span>
    {h.loudness ? <span data-k="loudness"> · 트루피크 {Number.isFinite(h.loudness.tpDb) ? h.loudness.tpDb.toFixed(1) : '−∞'} dBTP · 리미터 줄임 {h.loudness.grDb.toFixed(1)} dB</span> : null}
    <span data-k="memory"> · 샘플 {mb.toFixed(mb < 1 ? 2 : 1)} MB</span>
    <span data-k="latency" title={h.latency.parts.map((p) => `${p.label}: ${p.note ?? ''}`).join('\n')}> · {budgetText(h.latency)}</span>
    <span data-k="device"> · 장치 실측(지연·xrun) 없음</span>
  </div>
}
