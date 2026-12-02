/**
 * RUE P2 — 실행 섬(island)과 섬 경계 계약의 **자리**(PD_UNIFIED_ENGINE_PLAN §2 · 명세 D2는 P3).
 * 편집 단위 = Pd 상자(작품 그래프 · 구조 보기) · 실행 단위 = 섬. 지금(P2)은 "Pd 트랙 = 섬 하나" — 기존 실행 경로 그대로(비교군·복구 경로로도 남김).
 * P3 분할기(AGP — 제안 우선)는 이 꼴을 채운다: 섬마다 상자 목록 · 경계 채널 · 계약 — 논리 그래프(작품)는 바꾸지 않고 실행 계획만.
 * 이 파일은 실행을 바꾸지 않는다(계획을 읽어 보이고·시험하는 자리).
 */
import type { MusicSection } from './music.ts'
import { parsePd } from './pd-record.ts'

/** 섬 경계 계약(§2) — 섬을 나눌 때 지켜야 하는 것. 지금 섬 하나 = 트랙이라 경계는 트랙 입출력(P1-io)뿐 */
export const ISLAND_CONTRACT = Object.freeze({
  /** 앞방향 오디오: 64프레임 블록 버퍼 · 같은 틱 안 위상 순서 → 추가 지연 0[추정 — P3 실측 대기] */
  audioBlock: 64,
  /** 섬을 넘는 고리(피드백)는 64표본 이상 */
  loopMin: 64,
  /** 섬을 넘는 메시지 = 시각 붙은 사건(D4 공통 사건) · 같은 논리 시각의 동기 왕복 없음 */
  messages: 'timestamped-events' as const,
  syncRoundTrip: false,
})

export interface PdIsland {
  id: string
  /** 지금은 트랙 하나(P3에서 트랙 안을 여러 섬으로 나눌 수 있음) */
  trackId: string
  /** 이 섬이 실행하는 상자(정본이 있으면 계층 nodeId 전부 · 없으면 맨 위 번호) */
  boxes: string[]
  /** 어떻게 정해졌나: 'track'(기본 — 트랙 = 섬 하나) · P3: 'proposed' | 'applied' */
  plan: 'track'
  /** 경계: 섬 밖과 주고받는 것(지금은 트랙 입출력 · 사건 이름) */
  boundary: { audioIn: number; audioOut: number; receives: string[]; sends: string[] }
}

const RX_R = /^(?:r|receive)\s+(\S+)/, RX_S = /^(?:s|send)\s+(\S+)/
/** 작품의 실행 섬(지금은 Pd 트랙마다 하나) — 실행 경로는 바꾸지 않음 */
export function pdIslands(music: MusicSection | undefined): PdIsland[] {
  const out: PdIsland[] = []
  for (const t of music?.tracks ?? []) {
    if (!t.pd) continue
    const src = t.pd.source
    const nodes = src !== undefined ? parsePd(src, t.pd.use ?? {}).nodes : null
    const texts = nodes ? nodes.map((n) => n.text) : t.pd.patch.split(';').map((x) => x.trim().replace(/^obj\s+-?\d+\s+-?\d+\s+/, '')).filter(Boolean)
    out.push({
      id: `island:${t.id}`, trackId: t.id, plan: 'track',
      boxes: nodes ? nodes.map((n) => n.nodeId) : texts.map((_, i) => String(i)),
      boundary: { audioIn: t.pd.ins?.length ?? 0, audioOut: t.pd.outs ?? 2, receives: [...new Set(texts.map((x) => RX_R.exec(x)?.[1]).filter((x): x is string => !!x))], sends: [...new Set(texts.map((x) => RX_S.exec(x)?.[1]).filter((x): x is string => !!x))] },
    })
  }
  return out
}
