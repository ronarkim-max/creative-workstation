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

/**
 * [loadbang]류 정책(RUE P2 검토 P2-2b) — **한 곳**. 평평한 길은 [loadbang]을 부르지 않는데 .pd 정본 길(canvas_loadbang)은 부름 → 옮기면 뜻이 바뀜(열 때 초기화·[metro] 시작).
 *  'keep'(안전 기본값 · 사용자 답 전까지): [loadbang]·[loadmess]·[init]이 (하위 패치 안까지) 있으면 옮기지 않고 이유를 알림에 남김.
 *  'migrate-and-tell': 옮기고 알림에 "이제 [loadbang]이 돌아요"를 적음.
 * 사용자 결정(FIX-OR-FEATURE-01·뜻 변경) — 이 값 하나만 바꾸면 됨.
 */
export const PD_MIGRATE_LOADBANG: 'keep' | 'migrate-and-tell' = 'keep'
const LOADBANG_CLS = /^(?:.*\/)?(?:loadbang|loadmess|init)$/

export interface PdMigration { trackId: string; from: 'flat' | 'rt1'; ok: boolean; why?: string; /** 옮겼지만 알릴 것 */ note?: string }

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
    // 쉼표·달러: 평평한 글의 맨 `$`는 살아 있는 달러(메시지 인자·$0)인데 .pd 레코드의 맨 `$`는 읽을 때 캔버스 인자로 풀림 → Pd 저장처럼 `\$`(RUE P2 검토 P2-2a)
    const esc = body.replace(/(?<!\\),/g, ' \\, ').replace(/(?<!\\)\$/g, '\\$').replace(/\s+/g, ' ').trim()
    out.push(`#X ${esc}${w ? `, f ${w[2]}` : ''};`)
  }
  return { text: `${out.join('\n')}\n`, skipped }
}

const shape = (text: string) => {
  const d = parsePd(text)
  const nodes = d.nodes.filter((n) => n.canvasId === '').sort((a, b) => a.index - b.index).map((n) => `${n.head}|${n.text.replace(/\\\$/g, '$').replace(/\s*\\?,\s*/g, ',').replace(/\s+/g, ' ')}|${Number.isFinite(n.x) ? n.x : ''}|${Number.isFinite(n.y) ? n.y : ''}`)
  const edges = d.edges.filter((e) => e.canvasId === '').map((e) => `${e.from}.${e.outlet}>${e.to}.${e.inlet}`).sort()
  return { nodes, edges, problems: d.problems }
}

/** 한 트랙 저장 꼴을 옮김(못 옮기면 null + 이유) */
export function migratePdStore(pd: PdStore): { next: PdStore | null; from: 'flat' | 'rt1'; why?: string; note?: string } | null {
  if (pd.source !== undefined) {
    const st = pdRuntimeStale(pd)
    return st ? { next: st.next, from: 'rt1' } : null
  }
  if (!pd.patch.trim()) return null
  const { text, skipped } = flatToSource(pd.patch)
  if (skipped.some((s) => !s.startsWith('clear'))) return { next: null, from: 'flat', why: `평평한 글의 ${[...new Set(skipped)].join('·')} 문장은 .pd 정본으로 옮기지 않음 — 그대로 둠` }
  const lb = parsePd(text).nodes.some((n) => n.kind === 'obj' && LOADBANG_CLS.test(n.cls))
  let note: string | undefined
  if (lb) {
    if (PD_MIGRATE_LOADBANG === 'keep') return { next: null, from: 'flat', why: '[loadbang]류가 있어 옛 꼴 그대로 둠 — 옛 길은 [loadbang]을 부르지 않고 새 꼴은 여는 순간 부름(뜻이 바뀜 · 사용자 결정 대기)' }
    note = '이제 [loadbang]이 돌아요(옛 꼴은 안 불렀음)'
  }
  const a = shape(pd.patch), b = shape(text)
  if (b.problems.length) return { next: null, from: 'flat', why: `옮긴 정본을 읽지 못함: ${b.problems[0]}` }
  if (a.nodes.join('\n') !== b.nodes.join('\n') || a.edges.join() !== b.edges.join()) return { next: null, from: 'flat', why: '옮기면 상자·선이 달라짐 — 그대로 둠' }
  const w = withSource(pd, text)
  return w.ok ? { next: w.store, from: 'flat', ...(note ? { note } : {}) } : { next: null, from: 'flat', why: w.why }
}

/** 작품 음악 전체 — 옮긴 것과 못 옮긴 것(이유) */
export function pdMigrate(music: MusicSection): { music: MusicSection; done: PdMigration[] } {
  const done: PdMigration[] = []
  const tracks = music.tracks.map((t) => {
    if (!t.pd) return t
    const r = migratePdStore(t.pd); if (!r) return t
    done.push({ trackId: t.id, from: r.from, ok: !!r.next, ...(r.why ? { why: r.why } : {}), ...(r.note ? { note: r.note } : {}) })
    return r.next ? { ...t, pd: r.next } : t
  })
  return { music: done.some((d) => d.ok) ? { ...music, tracks } : music, done }
}
