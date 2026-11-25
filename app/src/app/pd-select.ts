/**
 * PD-INTEG(가이드 8절 "구조 View와 Pd 패치 그래프 연결 · 객체 및 연결 선택 동기화"): Pd 구조 칸의 상자·선 ↔ Pd가 실제로 도는 패치 글의 문장.
 * 구조(probeGraph — 앱 안 Pd가 지은 결과)의 상자 i = 패치 글에서 i번째로 상자를 만든 문장(clear 뒤부터 셈 — Pd 만들기 차례와 같음),
 * 선 [a,o,b,i] = 그 선을 만든 마지막 connect 문장. 구조에서 고르면 글에서 그 문장을 고르고, 글에서 커서를 두면 구조에서 그 상자·선을 고른다.
 * 화면 없는 순수 함수(pd-panel.tsx가 씀).
 */
const MAKES = new Set(['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text'])

export interface PdSpan { start: number; end: number; head: string; words: string[] }
export type PdPick = { kind: 'object'; i: number } | { kind: 'connection'; c: [number, number, number, number] }

/** 문장마다 글 안 자리(탈출 안 한 ';'까지 — music-pd.ts fudiStatements와 같은 끊기) */
export function statementSpans(patch: string): PdSpan[] {
  const out: PdSpan[] = []; let s = 0
  const push = (e: number) => { const raw = patch.slice(s, e); const lead = raw.length - raw.trimStart().length; const t = raw.trim(); if (t) { const w = t.split(/\s+/); out.push({ start: s + lead, end: e + 1, head: w[0]!, words: w }) } }
  for (let i = 0; i < patch.length; i++) {
    const c = patch[i]
    if (c === '\\') { i++; continue }
    if (c === ';') { push(i); s = i + 1 }
  }
  if (patch.slice(s).trim()) push(patch.length - 1)
  return out
}

/** 상자 i를 만든 문장(없으면 null) */
export function spanOfObject(patch: string, i: number): PdSpan | null {
  let k = -1, hit: PdSpan | null = null
  for (const sp of statementSpans(patch)) {
    if (sp.head === 'clear') { k = -1; hit = null; continue }
    if (MAKES.has(sp.head) && ++k === i) hit = sp
  }
  return hit
}
/** 선을 만든 마지막 connect 문장 */
export function spanOfConnection(patch: string, c: readonly number[]): PdSpan | null {
  let hit: PdSpan | null = null
  for (const sp of statementSpans(patch)) {
    if (sp.head === 'clear') hit = null
    else if (sp.head === 'connect' && sp.words.slice(1).map(Number).every((v, k) => v === c[k])) hit = sp
  }
  return hit
}
/** 글의 커서 자리 → 구조에서 고를 것 */
export function pickAt(patch: string, caret: number): PdPick | null {
  let k = -1
  for (const sp of statementSpans(patch)) {
    if (sp.head === 'clear') { k = -1; continue }
    const made = MAKES.has(sp.head) ? ++k : -1
    if (caret < sp.start || caret >= sp.end) continue
    if (made >= 0) return { kind: 'object', i: made }
    if (sp.head === 'connect' || sp.head === 'disconnect') { const n = sp.words.slice(1).map(Number); if (n.length === 4 && n.every(Number.isInteger)) return { kind: 'connection', c: n as [number, number, number, number] } }
    return null
  }
  return null
}
export const samePick = (a: PdPick | null, b: PdPick | null) => !!a && !!b && a.kind === b.kind && (a.kind === 'object' ? a.i === (b as { i: number }).i : a.c.join() === (b as { c: number[] }).c.join())
