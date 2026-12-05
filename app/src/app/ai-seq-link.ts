/**
 * SEQ-LINK-01 화면 쪽(사용자 2026-12-04 12:37 "서로 상호작용 되게"): 첫 짓기가 끝나면(keepAfterFirstBuild 뒤) 작품 시퀀서의 박·음을
 * 고른 프로그램에 잇는다 — model/seq-link.ts(정해진 이름 beat·note · 기존 시퀀서 출력 music.outs). 작품 명령 한 칸(실행 취소 됨) ·
 * 첫 짓기 카드의 판 번호를 맞춤(카드의 '실행 취소'는 그 판일 때만 보임 — ai-blend-keep.ts와 같은 꼴).
 * 잇는 곳: 사람이 고른 TD·Max(알아서면 둘 다 — 안 켜진 앱이면 보내도 받는 이 없음, UDP) · Pd 트랙이 있으면 앱 안 Pd.
 * 사람이 'Renat 음악(시퀀서)'를 빼기로 골랐으면 잇지 않음.
 */
import type { DocumentStore } from '../model/history.ts'
import type { OutApp } from '../model/music-seqtypes.ts'
import type { MusicSection } from '../model/music.ts'
import { withSeqLinks } from '../model/seq-link.ts'
import type { BandApp } from '../model/music-bands.ts'
import { aiApps } from './ai-apps-state.ts'
import { aiBuild } from './ai-build-progress.ts'
import { newMusicId } from './music-id.ts'

/** 이을 앱(시퀀서를 쓰기로 했을 때만) */
export function seqLinkApps(picked: readonly string[] | undefined, hasPd: boolean): OutApp[] {
  if (picked && !picked.includes('music')) return []
  const want = (k: string) => !picked || picked.includes(k)
  return [...(want('td') ? ['touchdesigner' as const] : []), ...(want('max') ? ['max' as const] : []), ...(hasPd && want('pd') ? ['pd' as const] : [])]
}

/**
 * 시퀀서 절에 박·음 출력과 대역 보내기를 더한 새 절(더할 것이 없으면 null) — 순수 함수.
 * CM-SEQ-LINK-01(PC 12-04: Code Mode 후보로 트랙이 들어오면 첫 짓기 끝의 잇기가 이미 지나가 TD·Max에 안 이어졌음): cm-work 채택도 같은 함수로 같은 한 칸에.
 */
export function seqLinkMusic(m: MusicSection | undefined): { music: MusicSection; added: string[]; r: boolean; bands: boolean } | null {
  if (!m?.tracks.length) return null
  const apps = seqLinkApps(aiApps.picked(), m.tracks.some((t) => !!t.pd))
  const r = withSeqLinks(m, apps, newMusicId)
  // BAND-LINK-01: 같은 프로그램으로 소리 크기·대역 값도(사람이 이미 정했으면 그대로)
  const bandTo = apps.filter((a): a is BandApp => a !== 'blender'), bands = !m.bands && bandTo.length ? { to: bandTo } : null
  if (!r && !bands) return null
  return { music: { ...(r?.music ?? m), ...(bands ? { bands } : {}) }, added: [...(r?.added ?? []), ...(bands ? bands.to.map((a) => `${a}:bands`) : [])], r: !!r, bands: !!bands }
}

export function linkSeqAfterBuild(store: DocumentStore): string[] {
  const l = seqLinkMusic(store.getCommittedState().document.music)
  if (!l) return []
  const { music, added } = l, r = l.r, bands = l.bands
  const rev = store.getSnapshot().committedRevision
  const d = store.dispatch({ id: `seq-link-${Date.now().toString(36)}`, label: '시퀀서 박·음과 소리 대역을 다른 프로그램에 잇기', origin: 'ai', ops: [{ type: 'music.set', args: { music } }] })
  if (!d.ok) return []
  const s = aiBuild.get(), note = `시퀀서 → ${[...new Set(added.map((a) => a.split(':')[0]))].join('·')} (${r ? 'beat·note' : ''}${r && bands ? ' · ' : ''}${bands ? '소리 크기·대역' : ''})`
  if (s.status === 'applied' && s.revision === rev) aiBuild.set({ ...s, revision: store.getSnapshot().committedRevision, summary: s.summary.includes(note) ? s.summary : `${s.summary} · ${note}` })
  return added
}
