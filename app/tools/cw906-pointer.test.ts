/**
 * CW-906 "모든 주요 조작에 키보드/수치 접근이 있고 …" — 단추·입력이 아닌 요소에 포인터로만 하는 조작을 붙이면 실패하는 장치(2026-11-14).
 * 화면 코드(.tsx)를 구문 트리로 읽어, 소문자 태그(button·a·input·select·textarea·summary·option·label 제외)에 onClick·onDoubleClick·onPointerDown·onMouseDown이 있고
 * tabIndex+onKeyDown이 없는 곳을 찾는다. 있으면 아래 목록에 **키보드·숫자 대안이 어디 있는지** 적어야 통과한다(대안 없이 더하지 못하게).
 * 11-14 이 검사로 찾은 것: Mapping 곡선 점 더하기·빼기가 더블클릭으로만 됨 → 점에서 + / Insert / Delete로 고침(e2e cw906-curve-keys).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseSync } from 'rolldown/experimental'
import { describe, expect, it } from 'vitest'

const SRC = new URL('../src/', import.meta.url).pathname
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(f) && !/\.test\./.test(f) ? [p] : [] })
const INTERACTIVE = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary', 'option', 'label'])
/** 파일:태그:이벤트 → 키보드·숫자 대안 */
const ALLOWED: Record<string, string> = {
  'app/audio-select.tsx:canvas:onPointerDown': '파형·스펙트로그램 끌어 고르기 — 같은 창 아래 "숫자로 정확히 고치기"(샘플·Hz 칸, WindowFields)',
  'app/inspector.tsx:span:onPointerDown': '노브 끌기 — 안에 든 range 입력(화살표 키) + 옆 숫자 칸',
  'app/result-stage.tsx:canvas:onPointerDown': '결과에서 고르기 — 작품 목록·구조에서 키보드로 같은 노드 고르기(PK-19 키보드 한 바퀴 e2e)',
  'app/music-rack.tsx:path:onPointerDown': '랙 케이블 눌러 고르기(Delete로 빼기) — 단자에 초점을 두고 m = 그 단자의 케이블 메뉴(감쇠·오프셋·slew·모양·빼기), q = 단자 검색으로 잇기',
  'app/music-rack.tsx:svg:onPointerDown': '방 믹서 마당에서 점·듣는 사람 끌기 — 같은 패널의 x·y·listener 숫자 칸(값 막대 + 숫자)',
  'app/music-rack.tsx:li:onClick': '단자 검색 후보 누르기 — 검색 칸에서 ↑↓로 고르고 Enter(Ctrl/⌘+Enter 잇고 닫기)',
  'app/music-arrange.tsx:div:onDoubleClick': 'ARRANGE-01 편곡 줄의 빈 곳 두 번 눌러 새 클립 — 편곡 도구의 "+ 클립" 단추(재생 위치에 · 눈금자는 방향키로 옮김), 클립은 단추라 방향키·Ctrl+D·Ctrl+E·Delete',
  'app/blend-viewport.tsx:g:onPointerDown': 'VIEW3D-01 옮기기 화살 끌기 · 보는 방향 축(누름이 뒤 화면으로 새지 않게) — 같은 화면에서 G 뒤 X/Y/Z · Enter, 숫자 1/3/7',
  'app/blend-viewport.tsx:g:onClick': 'VIEW3D-01 보는 방향 축 누르기 — 같은 화면에서 숫자 1/3/7(앞·오른쪽·위)',
  'app/blend-stage.tsx:section:onPointerDown': '#112 뷰포트 칸의 누름이 결과 화면 고르기로 새지 않게 막는 것뿐(조작 아님) — 칸 안 조작은 모두 단추·위 두 줄',
  'app/music-piano-roll.tsx:div:onPointerDown': 'SEQ-TYPES-01 피아노롤 칸 끌어 음 그리기 — 같은 피아노롤 묶음(초점 가능)에서 Insert/N = 음 더하기, 방향키(Shift = 옥타브·마디) = 옮기기, Delete, Q, Ctrl+D, 고른 음의 Vel 숫자 칸',
  'app/blend-mat-curves.tsx:div:onPointerDown': 'MAT-NODES-02 색 램프 띠 누르면 그 자리에 점 — 같은 칸 아래 "점 더하기 +" 단추·점 자리 숫자 칸·점 빼기 −(점 표시는 단추라 Tab·Enter로 고름)',
  'app/blend-mat-curves.tsx:svg:onPointerDown': 'MAT-NODES-02 곡선 그림 누르면 점 더하기 — 같은 칸 아래 "점 더하기 +" 단추와 고른 점의 x·y 숫자 칸·손잡이 고르기',
  'app/blend-mat-curves.tsx:circle:onPointerDown': 'MAT-NODES-02 곡선 점 끌기 — ‹ › 단추로 점을 고르고 그 점의 x·y 숫자 칸',
  'app/route-ui.tsx:path:onDoubleClick': 'Mapping 곡선 위 더블클릭으로 점 더하기 — 점에서 + / Insert(11-14)',
}
type N = { type?: string; name?: { type?: string; name?: string }; attributes?: { type: string; name?: { name?: string } }[]; start?: number; [k: string]: unknown }
function scan(): { key: string; where: string }[] {
  const out: { key: string; where: string }[] = []
  for (const f of files(SRC)) {
    const text = readFileSync(f, 'utf8'), rel = f.slice(SRC.length)
    const walk = (n: unknown): void => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(walk); return }
      const x = n as N
      if (x.type === 'JSXOpeningElement' && x.name?.type === 'JSXIdentifier' && /^[a-z]/.test(x.name.name ?? '') && !INTERACTIVE.has(x.name.name!)) {
        const names = (x.attributes ?? []).filter((a) => a.type === 'JSXAttribute').map((a) => a.name?.name ?? '')
        const keyboard = names.includes('tabIndex') && names.includes('onKeyDown')
        for (const ev of names.filter((k) => /^on(Click|DoubleClick|PointerDown|MouseDown)$/.test(k))) if (!keyboard) out.push({ key: `${rel}:${x.name.name}:${ev}`, where: `${rel}:${text.slice(0, x.start).split('\n').length}` })
      }
      for (const k in x) if (k !== 'parent') walk(x[k])
    }
    walk(parseSync(f, text, { lang: 'tsx' }).program)
  }
  return out
}

describe('CW-906 포인터로만 하는 조작', () => {
  it('단추·입력이 아닌 요소의 포인터 조작은 키보드·숫자 대안이 적힌 것뿐', () => {
    const found = scan()
    expect(found.length).toBeGreaterThan(0) // 검사가 헛돌지 않음
    expect(found.filter((f) => !ALLOWED[f.key]).map((f) => f.where), '대안 없이 새로 생긴 포인터 전용 조작').toEqual([])
    expect(Object.keys(ALLOWED).filter((k) => !found.some((f) => f.key === k)), '없어진 것은 목록에서도 빼기').toEqual([])
  })
})
