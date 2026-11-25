/**
 * WIN-KIT-01 (2026-11-17, R4-FINISH 2차): Windows 실행본 실측 — 화면 쪽 측정(시험 기록 CW_DEVICE_LOG가 켜진 실행본에서만 쓰임).
 * 판정은 app/tools/win-verdict.ts가 시험 기록(device-log-*.jsonl의 note)으로 한다. 여기 함수는 **재기만** 하고 아무것도 고치지 않는다.
 *  - CW-405  frameProbe: 결과 화면 프레임 간격(rAF)·끊김·GPU 이름·JS 메모리 전후
 *  - PK-05 · CW-906 · PK-19  screenProbe: 화면 배율(devicePixelRatio)·해상도·창 크기·여러 화면 여부 + 보이는 조작 중 닿을 수 없음/가려짐(PK-19 e2e와 같은 규칙)
 *    + 결과 그림의 실제 화소 크기가 배율과 맞는지(고르기 좌표가 배율에 맞는지의 바탕)
 *  - CW-203  quotaProbe: 이 프로필의 저장소를 쓰레기 글로 가득 채운 뒤 자동 저장(시험 열쇠) → 정직한 경고가 나오나, 원래 자동 저장 기록은 그대로인가 → 쓰레기를 지움
 *  - CW-204  bulkLibrary·searchTimes: 라이브러리 최대 크기(MAX_ITEMS)의 대량 글을 만들어 데스크톱이 **따로 만든 시험 저장소**에 쓰고 읽고(시간), 다시 읽어 검사·검색 시간
 * 남기지 않는 것: 작품 내용·이름·그림 화소(시험 기록에는 숫자·짧은 상태만).
 */
import { MAX_ITEMS, readLibraryChecked, searchItems, type LibraryItem, type LibraryState } from '../loop/library.ts'
import { measureTraits, recordFrames, type CaptureRecord } from '../loop/capture.ts'
import { writeAutosave, AUTOSAVE_KEY } from './recovery.ts'
import type { Project } from '../model/types.ts'

export type FrameStats = { frames: number; seconds: number; budgetMs: number; p50: number; p95: number; p99: number; longest: number; drops: number; dropRatio: number }

const pct = (sorted: number[], p: number) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))]! : 0
const r2 = (x: number) => Math.round(x * 100) / 100

/** 프레임 간격(ms)에서: 분위수 · 가장 긴 간격 · 끊김(간격 > 예산의 1.5배 = 한 장 이상 건너뜀) */
export function frameStats(intervals: readonly number[], budgetMs = 1000 / 60): FrameStats {
  const s = [...intervals].filter((x) => Number.isFinite(x) && x >= 0).sort((a, b) => a - b)
  const drops = s.filter((x) => x > budgetMs * 1.5).length
  return { frames: s.length, seconds: r2(s.reduce((a, b) => a + b, 0) / 1000), budgetMs: r2(budgetMs), p50: r2(pct(s, 0.5)), p95: r2(pct(s, 0.95)), p99: r2(pct(s, 0.99)), longest: r2(s.at(-1) ?? 0), drops, dropRatio: s.length ? r2(drops / s.length) : 0 }
}

/** 화면 주사율 짐작(가장 흔한 짧은 간격) — 120Hz 화면에서 16.7ms를 예산으로 잡아 끊김을 못 보는 일을 막음 */
export function refreshBudget(intervals: readonly number[]): number {
  const s = [...intervals].filter((x) => x > 2 && x < 50).sort((a, b) => a - b)
  const p20 = pct(s, 0.2)
  for (const hz of [240, 165, 144, 120, 90, 75, 60, 50, 30]) if (p20 <= 1000 / hz * 1.15) return 1000 / hz
  return 1000 / 60
}

/** CW-405: seconds 동안 rAF 간격을 잼(그동안 화면은 평소처럼 돎 — 측정만) */
export async function frameProbe(seconds: number, raf: (cb: (t: number) => void) => number = requestAnimationFrame): Promise<FrameStats & { kind: 'frame-probe'; gpu: string | null; heapBeforeMB: number | null; heapAfterMB: number | null; dpr: number }> {
  const heap = () => { const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory; return m ? r2(m.usedJSHeapSize / 1048576) : null }
  const before = heap(), times: number[] = []
  await new Promise<void>((done) => { let last = -1, start = -1; const step = (t: number) => { if (start < 0) start = t; if (last >= 0) times.push(t - last); last = t; if (t - start < seconds * 1000) raf(step); else done() }; raf(step) })
  return { kind: 'frame-probe', ...frameStats(times, refreshBudget(times)), gpu: gpuName(), heapBeforeMB: before, heapAfterMB: heap(), dpr: devicePixelRatio }
}

/** GPU 이름(WebGL가 알려 주는 것 — 장치 이름이지 개인 정보 아님). 못 읽으면 null */
export function gpuName(): string | null {
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl) return null
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 120)
  } catch { return null }
}

/** 가린 것의 이름(태그.클래스) — reachProblems 안에서는 같은 식을 글로 둠(REACH-RULE 블록은 e2e와 글이 같아야 해서).  SVG의 className은 글이 아니라 SVGAnimatedString이라 class 속성으로 읽는다 — 실측(2026-11-17)에서 "path.[object SVGAnimatedString]"으로 찍혀 무엇이 가렸는지 알 수 없었음 */
export function coverLabel(at: Pick<Element, 'tagName' | 'getAttribute'>): string {
  return `${at.tagName.toLowerCase()}.${(at.getAttribute('class') ?? '').slice(0, 30)}`
}

/**
 * 보이는 조작(단추·입력·고르기 칸·펼침)마다 화면 안에 있고 가려지지 않는가 — e2e/reach.ts reachProblems와 같은 규칙(글이 같음)
 * (칸 안에서 스크롤로 밀려 있으면 꺼내 본 뒤 원래대로 돌려 놓음). 조작 이름은 시험 기록에 앞 40자만(화면 글).
 */
export function reachProblems(root: ParentNode = document): string[] {
  // REACH-RULE:BEGIN — 여기부터 REACH-RULE:END까지 글은 src/app/win-probe.ts와 e2e/reach.ts가 똑같아야 한다(win-probe.test.ts가 비교 — 한쪽만 고치면 실패)
  const out: string[] = []
  const shown = (el: Element) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('[hidden]') && !(el.matches('summary') ? el.parentElement?.parentElement?.closest('details:not([open])') : el.closest('details:not([open])')) }
  const name = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`
  // 누를 자리: 선(SVG 도형 — 구조 보기의 굽은 연결선)은 선 위의 실제 점(REACH-LINE-01 — 사각형 가운데는 선 위가 아님), 보통 조작은 사각형 안 격자.
  // REACH-RATIO-01(2026-11-22): 옛 규칙의 맹점 둘(R4_TALLY 7절) — ① 선은 9점 중 한 점만 닿아도 통과 ② 사각형은 가운데 한 점만 봄 →
  // 선은 길이 5%~95%의 19점, 사각형은 3×3 격자(1/6·1/2·5/6)로 보고, 그 조작에 닿는 점이 **절반 이상**이어야 통과. 화면·칸 밖 점은 닿지 않는 점으로 셈.
  const MIN_SHARE = 0.5
  const spots = (el: Element): [number, number][] => {
    const geo = (el instanceof SVGGeometryElement ? [el] : el instanceof SVGElement ? [...el.querySelectorAll('path, line, polyline')] : []) as SVGGeometryElement[]
    const pts: [number, number][] = []
    for (const g of geo) {
      const len = g.getTotalLength(), m = g.getScreenCTM(); if (!m || !(len > 0)) continue
      for (let k = 1; k <= 19; k++) { const q = g.getPointAtLength(len * k / 20).matrixTransform(m); pts.push([q.x, q.y]) }
    }
    if (pts.length) return pts
    const r = el.getBoundingClientRect()
    for (const fy of [1 / 6, 1 / 2, 5 / 6]) for (const fx of [1 / 6, 1 / 2, 5 / 6]) pts.push([r.left + r.width * fx, r.top + r.height * fy])
    return pts
  }
  const outside = (el: Element, [cx, cy]: [number, number]) => {
    if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return true
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
      const q = p.getBoundingClientRect(); if (cx < q.left || cx > q.right || cy < q.top || cy > q.bottom) return true
    }
    return false
  }
  const clipped = (el: Element) => spots(el).every((s) => outside(el, s))
  const hit = (el: Element) => {
    const pts = spots(el)
    let ok = 0, cover: Element | null = null
    for (const s of pts) {
      if (outside(el, s)) continue
      const at = document.elementFromPoint(s[0], s[1])
      if (!at) continue
      if (at === el || el.contains(at) || (el instanceof HTMLInputElement && el.type === 'file' && el.closest('label')?.contains(at))) { ok++; continue } // 파일 칸은 이름표가 대신 받음
      cover ??= at
    }
    if (ok >= pts.length * MIN_SHARE) return null
    const share = `${ok}/${pts.length}점`
    return cover ? `${cover.tagName.toLowerCase()}.${(cover.getAttribute('class') ?? '').slice(0, 30)} (${share})` : `누를 수 있는 점 없음 (${share})`
  }
  const els = [...root.querySelectorAll('.workstation :is(button, input, select, textarea, summary, [role=button], [role=slider], [tabindex="0"])')].filter(shown)
  const saved = new Map<Element, [number, number]>()
  for (const el of els) {
    if (clipped(el)) {
      for (let p = el.parentElement; p; p = p.parentElement) if (!saved.has(p)) saved.set(p, [p.scrollTop, p.scrollLeft])
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      if (clipped(el)) { out.push(`닿을 수 없음: ${name(el)}`); continue }
    }
    let by = hit(el)
    // 반쯤 잘린 조작(칸 아래 경계의 크기 조절 띠 밑 — 실측 2026-11-17 "법칙이 다른 후보 만들기")도 스크롤로 밀려 있는 것: 꺼내 본 뒤에도 가려져 있어야 '가려짐'
    if (by) { for (let p = el.parentElement; p; p = p.parentElement) if (!saved.has(p)) saved.set(p, [p.scrollTop, p.scrollLeft]); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); by = hit(el) }
    if (by) out.push(`가려짐: ${name(el)} ← ${by}`)
  }
  for (const [p, [t, l]] of saved) { p.scrollTop = t; p.scrollLeft = l }
  return out
  // REACH-RULE:END
}

/** 결과 그림 캔버스의 실제 화소 크기 ÷ (화면 크기 × 배율) — 1에서 멀면 고르기 좌표·선명도가 배율을 따르지 않음 */
export function canvasScale(c: HTMLCanvasElement | null, dpr = devicePixelRatio): number | null {
  if (!c) return null
  const r = c.getBoundingClientRect()
  return r.width > 0 && r.height > 0 ? r2(Math.min(c.width / (r.width * dpr), c.height / (r.height * dpr))) : null
}

/** PK-05 · CW-906 · PK-19: 지금 창·화면에서 한 번 잼(창 크기를 바꿔 가며 여러 번 누름 — 메인이 agent-desktop으로) */
export function screenProbe(view: string) {
  const problems = reachProblems()
  const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="clean-result-canvas"]')
  const sc = screen as Screen & { isExtended?: boolean }
  return { kind: 'screen-probe' as const, view, dpr: r2(devicePixelRatio), screenW: screen.width, screenH: screen.height, availW: screen.availWidth, availH: screen.availHeight, innerW: innerWidth, innerH: innerHeight, extended: typeof sc.isExtended === 'boolean' ? sc.isExtended : null, colorDepth: screen.colorDepth, problems: problems.length, sample: problems.slice(0, 5), canvasScale: canvasScale(canvas) }
}

/**
 * CW-203 저장소 부족: 이 프로필의 localStorage를 쓰레기 글로 꽉 채운 뒤 시험 열쇠로 자동 저장 → 경고가 나오는지, 원래 자동 저장 기록은 그대로인지.
 * 끝나면 쓰레기를 모두 지움(시험 열쇠 접두어만). 시험 실행본 · 별도 프로필에서만(키트가 그렇게 띄움).
 */
export const QUOTA_JUNK = 'cw.winkit.junk.'
export const QUOTA_TEST_KEY = 'cw.winkit.autosave-probe'
export function quotaProbe(storage: Storage, project: Project, now = Date.now()) {
  const before = storage.getItem(AUTOSAVE_KEY)
  const chunk = 'x'.repeat(256 * 1024)
  let filled = 0, i = 0, full = false
  try {
    for (; i < 4096; i++) { try { storage.setItem(`${QUOTA_JUNK}${i}`, chunk); filled += chunk.length } catch { full = true; break } }
    // 작은 조각으로 남은 틈까지
    for (let j = 0; j < 4096 && full; j++) { try { storage.setItem(`${QUOTA_JUNK}s${j}`, 'x'.repeat(1024)); filled += 1024 } catch { break } }
    const warning = writeAutosave(storage, project, true, now, QUOTA_TEST_KEY)
    const after = storage.getItem(AUTOSAVE_KEY)
    return { kind: 'quota-probe' as const, full, filledMB: r2(filled / 1048576), warning: warning ? warning.slice(0, 120) : null, originalIntact: before === after, originalPresent: before !== null }
  } finally {
    // 열쇠를 먼저 모은 뒤 지움 — 지우는 동안 key(i) 순서가 바뀌어(Chromium) 일부가 남던 것(e2e가 찾음)
    const junk: string[] = []
    for (let k = 0; k < storage.length; k++) { const key = storage.key(k); if (key && (key.startsWith(QUOTA_JUNK) || key === QUOTA_TEST_KEY)) junk.push(key) }
    for (const key of junk) storage.removeItem(key)
  }
}

/** CW-204: 대량 라이브러리 글(라이브러리 최대 개수 · 항목마다 다른 작품 글 · 30초 기록) */
export function bulkLibrary(projectJson: string, n = MAX_ITEMS, seconds = 30, sampleHz = 10): LibraryState {
  const len = Math.max(2, Math.round(seconds * sampleHz))
  const t = Array.from({ length: len }, (_, k) => k / sampleHz), wave = t.map((x) => 0.5 + 0.5 * Math.sin(x))
  const items: LibraryItem[] = Array.from({ length: n }, (_, k) => {
    const record: CaptureRecord = { t, wind: wave, speed: wave, gaps: [], truncated: false, projectJson: projectJson.replace(/^\{/, `{"winkit":${k},`), revision: k }
    return { id: `winkit-${k}`, kind: 'capture', name: `시험 덩어리 ${k} ${['바람', '입자', '소리', '빛'][k % 4]}`, nameEdited: false, folder: k % 5 === 0 ? `묶음${k % 3}` : '', tags: [`t${k % 7}`, `무늬${k % 11}`],
      createdAt: 1_700_000_000_000 + k, seconds, media: ['입자'], traits: measureTraits(recordFrames(record)), preview: wave.slice(0, 32), record }
  })
  return { version: 1, items, externals: [] }
}

/** CW-204: 다시 읽은 글 검사(앱이 라이브러리를 열 때와 같은 검사) + 검색 시간(여러 질의) */
export function searchTimes(json: string, queries: readonly string[] = ['바람', '입자', 't3', '무늬7', '묶음1', '없는말', '시험', '덩어리 1', '빛', '']) {
  const t0 = performance.now()
  const { state, problem } = readLibraryChecked({ getItem: () => json })
  const parseMs = performance.now() - t0
  const times = queries.map((q) => { const a = performance.now(); const n = searchItems(state, q).length; return { ms: performance.now() - a, n } })
  const ms = times.map((x) => x.ms).sort((a, b) => a - b)
  return { items: state.items.length, dropped: problem?.dropped ?? 0, broken: problem?.broken ?? false, parseMs: r2(parseMs), searchP50: r2(pct(ms, 0.5)), searchMax: r2(ms.at(-1) ?? 0), queries: queries.length }
}
