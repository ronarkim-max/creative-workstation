/**
 * RUE P2 — 작품을 열 때 옛 꼴 Pd 트랙을 자동 이전(model/pd-migrate.ts) · **한 거래**(Ctrl+Z 한 칸에 옛 꼴로) · 알림 한 줄.
 * 작품 파일은 그대로(사람이 저장하기 전까지 — 원본 보호). 옮기지 못한 트랙은 그대로 두고 이유를 알림에.
 */
import type { DocumentStore } from '../model/history.ts'
import { pdMigrate } from '../model/pd-migrate.ts'
import { systemTransaction } from './editing.ts'

export function pdMigrateOnOpen(store: DocumentStore, notify: (t: string) => void): number {
  const music = store.getSnapshot().document.music
  if (!music) return 0
  const r = pdMigrate(music)
  if (!r.done.length) return 0
  const ok = r.done.filter((d) => d.ok), name = (id: string) => music.tracks.find((t) => t.id === id)?.name ?? id
  if (ok.length) {
    const res = store.dispatch(systemTransaction([{ type: 'music.set', args: { music: r.music } }], `Pd 옛 꼴 → 새 꼴 자동 이전(${ok.map((d) => name(d.trackId)).join(', ')})`))
    if (!res.ok) { notify(`Pd 옛 꼴 자동 이전을 못 넣었어요: ${res.error.message}`); return 0 }
  }
  const bad = r.done.filter((d) => !d.ok)
  notify([ok.length ? `Pd 트랙 ${ok.length}개를 새 꼴(.pd 정본)로 옮겼어요 — 소리·구조 같음 · 실행 취소 한 번이면 옛 꼴 · 파일은 저장 전까지 그대로` : '', ...ok.filter((d) => d.note).map((d) => `${name(d.trackId)}: ${d.note}`), ...bad.map((d) => `${name(d.trackId)}: ${d.why}`)].filter(Boolean).join(' · '))
  return ok.length
}
