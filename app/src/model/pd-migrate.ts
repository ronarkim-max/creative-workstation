/**
 * RUE P2 — 옛 작품 Pd 트랙 **자동 이전**(PD_UNIFIED_ENGINE_PLAN §8 P2 수용 기준 "옛 작품 자동 이전 + 되돌림").
 *  - 평평한 글(정본 없음) → .pd 정본(source) + 판 2 실행 글: 하위 패치·abstraction·[clone]·구조 보기 계층을 쓸 수 있게.
 *    쉼표: 평평한 글에서 쉼표는 상자 안 원자(D1 2차 N2 — 예: [expr min(1, max(0, …))])라 .pd 레코드에서는 `\,`로 적음(끝 `, f N`은 상자 폭 그대로).
 *  - 옛 실행 글 판 1(rt 없음·1) → 지금 판(pdRuntimeStale의 다음 꼴 — 정본 그대로, 실행 글만 새로).
 * 지키는 것: 옮기기 전후 맨 위 상자(머리말·글·자리)·선이 **같을 때만** 옮김 — 다르면 그대로 두고 이유(지어내지 않음 · 몰래 뜻을 바꾸지 않음).
 * 소리·구조가 같은지는 예제 작품 6트랙을 1차 wasm 기준 지문으로 대조(tools/pd-p2-migrate.test.ts).
 * 원본 보호: 작품 파일은 그대로(사람이 저장하기 전까지) · 화면은 이전을 한 거래로 넣어 Ctrl+Z 한 칸에 옛 꼴로(app/pd-migrate-open.ts).
 */
import type { MusicSection } from './music.ts'
import { parsePd, pdAtoms } from './pd-record.ts'
import { pdRuntimeStale, withSource, type PdStore } from './pd-defs.ts'

export interface PdMigration { trackId: string; from: 'flat' | 'rt1'; ok: boolean; why?: string }

/** 평평한 글 → .pd 레코드 글(쉼표 = 상자 안 원자 → `\,` · 끝 `, f N` = 폭) · clear·disconnect·coords 아닌 문장만 상자·선으로 */
export function flatToSource(flat: string): { text: string; skipped: string[] } {
  const skipped: string[] = [], out = ['#N canvas 0 50 450 300 12;']
  for (const raw of flat.split(/(?<!\\);/)) {
    const st = raw.trim().replace(/\s*\n\s*/g, ' '); if (!st) continue
    const a = pdAtoms(st)
    if (!a.length) continue
    if (a[0] === 'clear') { if (out.length > 1) skipped.push('clear(앞 상자를 지우는 문장 — 정본에는 남은 상자만)'); out.length = 1; continue }
    if (a[0] === 'disconnect' || a[0] === 'coords' || a[0] === 'array') { skipped.push(a[0]); continue }
    if (!['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text', 'connect'].includes(a[0]!)) { skipped.push(a[0]!); continue }
    // 끝 `, f N`(폭)은 그대로 · 그 밖 쉼표는 상자 안 원자 → `\,`
    const w = /^(.*?)\s*,\s*f\s+(\d+)\s*$/.exec(st)
    const body = w ? w[1]! : st
    const esc = body.replace(/(?<!\\),/g, ' \\, ').replace(/\s+/g, ' ').trim()
    out.push(`#X ${esc}${w ? `, f ${w[2]}` : ''};`)
  }
  return { text: `${out.join('\n')}\n`, skipped }
}

const shape = (text: string) => {
  const d = parsePd(text)
  const nodes = d.nodes.filter((n) => n.canvasId === '').sort((a, b) => a.index - b.index).map((n) => `${n.head}|${n.text.replace(/\s*\\?,\s*/g, ',').replace(/\s+/g, ' ')}|${Number.isFinite(n.x) ? n.x : ''}|${Number.isFinite(n.y) ? n.y : ''}`)
  const edges = d.edges.filter((e) => e.canvasId === '').map((e) => `${e.from}.${e.outlet}>${e.to}.${e.inlet}`).sort()
  return { nodes, edges, problems: d.problems }
}

/** 한 트랙 저장 꼴을 옮김(못 옮기면 null + 이유) */
export function migratePdStore(pd: PdStore): { next: PdStore | null; from: 'flat' | 'rt1'; why?: string } | null {
  if (pd.source !== undefined) {
    const st = pdRuntimeStale(pd)
    return st ? { next: st.next, from: 'rt1' } : null
  }
  if (!pd.patch.trim()) return null
  const { text, skipped } = flatToSource(pd.patch)
  if (skipped.some((s) => !s.startsWith('clear'))) return { next: null, from: 'flat', why: `평평한 글의 ${[...new Set(skipped)].join('·')} 문장은 .pd 정본으로 옮기지 않음 — 그대로 둠` }
  const a = shape(pd.patch), b = shape(text)
  if (b.problems.length) return { next: null, from: 'flat', why: `옮긴 정본을 읽지 못함: ${b.problems[0]}` }
  if (a.nodes.join('\n') !== b.nodes.join('\n') || a.edges.join() !== b.edges.join()) return { next: null, from: 'flat', why: '옮기면 상자·선이 달라짐 — 그대로 둠' }
  const w = withSource(pd, text)
  return w.ok ? { next: w.store, from: 'flat' } : { next: null, from: 'flat', why: w.why }
}

/** 작품 음악 전체 — 옮긴 것과 못 옮긴 것(이유) */
export function pdMigrate(music: MusicSection): { music: MusicSection; done: PdMigration[] } {
  const done: PdMigration[] = []
  const tracks = music.tracks.map((t) => {
    if (!t.pd) return t
    const r = migratePdStore(t.pd); if (!r) return t
    done.push({ trackId: t.id, from: r.from, ok: !!r.next, ...(r.why ? { why: r.why } : {}) })
    return r.next ? { ...t, pd: r.next } : t
  })
  return { music: done.some((d) => d.ok) ? { ...music, tracks } : music, done }
}
