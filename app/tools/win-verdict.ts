/**
 * Windows 실행본 실측 판정(WIN-KIT-01, 2026-11-17 — R4-FINISH 2차: 사용자 "나머지 r4 작업 병렬로 … 계속 반복해서 r4를 끝내는걸 목표로").
 * integrations/win-kit 작업 폴더의 out/ 기록으로 CW-107 · CW-203 · CW-204 · CW-207 · CW-405 · PK-05 · CW-906 · PK-19 를 PASS / FAIL / NO-DATA / NEEDS-MANUAL.
 *   - device-log-*.jsonl : desktop/device-log.cjs(CW_DEVICE_LOG) — main 기록 + 화면 쪽 note(win-probe-panel: screen-probe · frame-probe · quota-probe · bulk-search · recovery-probe)
 *                          + main note(library-read · library-write · bulk-probe · second-instance · picture-port · picture-state)
 *   - crash-*.json · port-*.json · display-*.json · library-<mode>[-after].json : integrations/win-kit/*.ps1
 *   - manual.json : 사람이(메인 에이전트가 agent-desktop으로) 눈으로 확인한 것
 * 기준은 R4_TALLY_20261114.md 4절 그 줄의 남은 조건 + R4 감사(R4_PRECHECK_AUDIT_20261112.md) 원문 수용 조건(WIN_KIT_20261117.md 표에 그대로).
 * 기록이 없으면 PASS라 하지 않는다(NO-DATA). 숫자 기준은 ASSUMPTION(문서 표) — 바꾸면 여기와 문서를 같이.
 *
 *   node tools/win-verdict.ts <out 폴더> [--json]
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Grade, Verdict } from './device-verdict.ts'

export type Note = Record<string, unknown> & { kind?: string }
export type Kit = Record<string, unknown> & { kind?: string; file?: string }
export type Manual = { checks?: Record<string, { pass?: boolean | null; note?: string }> }
export type WinOut = { notes: Note[]; kit: Kit[]; manual: Manual }

/** 숫자 기준(ASSUMPTION — WIN_KIT_20261117.md 2절 표와 같게) */
export const LIMITS = Object.freeze({
  framesMin: 300, // 10초에 적어도 이만큼(30장/초 이상)
  p95FactorMax: 2, // p95 프레임 간격 ≤ 화면 한 장 예산 × 2
  dropRatioMax: 0.05, // 끊김(한 장 넘게 건너뜀) ≤ 5%
  heapGrowMBMax: 50, // 10초 사이 JS 메모리 증가 ≤ 50MB(누수 의심 기준)
  bulkWriteMsMax: 3000, bulkReadMsMax: 3000, parseMsMax: 1000, searchMsMax: 50,
  canvasScaleTol: 0.05, // 결과 그림 화소 ÷ (CSS 크기 × 배율)이 1 ± 5%
  impostorCloseMsMax: 4000, // 비밀 값 없는 연결을 3초 기다림 + 여유
})

export const MANUAL: Record<string, { key: string; text: string }[]> = {
  'CW-107': [{ key: 'cw107.openCorrupt', text: '열기 창으로 assets\\broken-*.cw.json 넷을 차례로 열 때마다 쉬운 말 오류가 나오고 지금 작품이 그대로' }, { key: 'cw107.libraryNotice', text: '망가진 라이브러리로 켰을 때 화면이 알림(조용히 비우지 않음)' }, { key: 'cw107.versionRestore', text: '직전 작업(버전) 되살리기가 됨' }],
  'CW-203': [{ key: 'cw203.recoveryRestored', text: '강제 종료 뒤 복구 물음 → 이어서 하기 → 고친 내용이 그대로' }, { key: 'cw203.duplicateFocus', text: '두 번째로 켜면 새 창 없이 첫 창이 앞으로' }],
  'CW-204': [],
  'CW-207': [{ key: 'cw207.honestNotice', text: '포트를 잡힌 채 켰을 때 화면이 포트를 못 연다고 쉬운 말로 알림' }, { key: 'cw207.recoversAfterRelease', text: '포트를 놓은 뒤 앱을 다시 켜면 TD 화면 받기가 열림' }],
  'CW-405': [],
  'PK-05': [{ key: 'pk05.pickMatches', text: '이 화면 배율에서 결과 화면의 입자·물체를 누르면 누른 그것이 고르기 판에 나옴' }],
  'CW-906': [{ key: 'cw906.keyboardAll', text: '이 화면에서 키보드만으로 결과·구조·나란히의 주요 조작에 닿음' }],
  'PK-19': [{ key: 'pk19.twoHours', text: '2시간 이어 써도 느려지거나 멈추지 않음(사람)' }],
}

function manualPart(id: string, manual: Manual, why: string[]) {
  const missing: string[] = []; let failed = false
  for (const m of MANUAL[id] ?? []) {
    const c = manual.checks?.[m.key]
    if (!c || typeof c.pass !== 'boolean') missing.push(`${m.key}: ${m.text}`)
    else if (!c.pass) { failed = true; why.push(`사람 확인 실패 ${m.key}${c.note ? ` — ${c.note}` : ''}`) }
    else why.push(`사람 확인 ${m.key} 통과`)
  }
  return { missing, failed }
}
function finish(id: string, auto: Grade, why: string[], manual: Manual): Verdict {
  const m = manualPart(id, manual, why)
  const grade: Grade = auto === 'FAIL' || m.failed ? 'FAIL' : auto === 'NO-DATA' ? 'NO-DATA' : m.missing.length ? 'NEEDS-MANUAL' : auto
  return { id, grade, why, manual: m.missing }
}
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const of = (notes: Note[], kind: string) => notes.filter((n) => n.kind === kind)
const kitOf = (kit: Kit[], kind: string) => kit.filter((k) => k.kind === kind)

export function judgeWin({ notes, kit, manual }: WinOut): Verdict[] {
  const out: Verdict[] = []

  { // CW-107: 원본을 덮지 않고 복구 가능 · 라이브러리 손상을 조용히 지우지 않음 — 남은 것: 열기 창 · 라이브러리 손상 · 버전 복구
    const why: string[] = []
    const before = kitOf(kit, 'library-broken')[0], after = kitOf(kit, 'library-broken-after')[0]
    const reads = of(notes, 'library-read'), brokenRead = reads.find((r) => r.hasError === true && r.test === true)
    let auto: Grade = 'NO-DATA'
    if (before && after) {
      const same = after.present === true && after.sha256 === before.sha256
      why.push(`망가진 시험 라이브러리: 앱을 거친 뒤 ${same ? '그대로(지우거나 덮지 않음)' : after.present ? '바뀜' : '없어짐'}`)
      why.push(brokenRead ? '앱이 읽다가 오류로 알아챔(library-read 오류 기록)' : '앱이 망가진 라이브러리를 읽은 기록 없음')
      auto = same && brokenRead ? 'PASS' : !same ? 'FAIL' : 'NO-DATA'
    } else why.push('library.ps1 -Mode broken 전후 기록 없음')
    out.push(finish('CW-107', auto, why, manual))
  }
  { // CW-203: 강제 종료·부분 쓰기·창 중복·저장소 부족에서 원본·정상 백업 보호 · 잃은 범위를 정직히
    const why: string[] = []; let bad = 0, ran = 0
    const crash = kitOf(kit, 'crash').at(-1)
    if (crash) {
      ran++
      const killedAt = Date.parse(String(crash.killedAt))
      const afterKill = of(notes, 'recovery-probe').filter((n) => !Number.isFinite(killedAt) || (num(n.t) ?? 0) > killedAt).at(0) // 강제 종료 뒤 처음 켠 것
      const okPrompt = !!afterKill && afterKill.prompt === true && afterKill.ok === true
      why.push(`강제 종료 ${crash.killed}개 → 다시 켬: 복구 물음 ${okPrompt ? '나옴' : afterKill ? `안 나옴(prompt ${String(afterKill.prompt)})` : '기록 없음'}`)
      const dupOk = crash.mainProcessesAfterDuplicate === 1 && crash.windowsAfterDuplicate === 1 && of(notes, 'second-instance').length > 0
      why.push(`중복 실행: 주 프로세스 ${String(crash.mainProcessesAfterDuplicate)} · 창 ${String(crash.windowsAfterDuplicate)} · 두 번째 실행 알아챔 ${of(notes, 'second-instance').length > 0}`)
      if (!okPrompt) bad++; if (!dupOk) bad++
    } else why.push('crash.ps1 기록 없음')
    const q = of(notes, 'quota-probe').at(-1)
    if (q) {
      ran++
      const ok = q.full === true && typeof q.warning === 'string' && q.warning.length > 0 && q.originalIntact === true
      why.push(`저장소 부족 흉내: 가득 ${String(q.full)}(${String(q.filledMB)}MB) · 경고 ${q.warning ? '나옴' : '없음'} · 원래 자동 저장 그대로 ${String(q.originalIntact)}`)
      if (!ok) bad++
    } else why.push('저장소 부족 흉내 기록 없음')
    const pb = kitOf(kit, 'library-partial')[0], pa = kitOf(kit, 'library-partial-after')[0]
    const partialRead = of(notes, 'library-read').find((r) => r.test === true && r.hasError === false && (num(r.missing) ?? 0) >= 1)
    if (pb && pa) {
      ran++
      const ok = !!partialRead && pa.present === true
      why.push(`쓰다 꺼진 흔적(남은 .tmp · 빠진 작품 파일): 목록 열림·빠진 것 ${partialRead ? `${String(partialRead.missing)}개 알아챔` : '기록 없음'} · library.json ${pa.present ? '남음' : '없어짐'}`)
      if (!ok) bad++
    } else why.push('library.ps1 -Mode partial 전후 기록 없음')
    const auto: Grade = !ran ? 'NO-DATA' : bad ? 'FAIL' : ran < 3 ? 'NO-DATA' : 'PASS'
    if (ran && ran < 3 && !bad) why.push(`세 시험(강제 종료·저장소 부족·부분 쓰기) 중 ${ran}개만 — 나머지가 있어야 판정`)
    out.push(finish('CW-203', auto, why, manual))
  }
  { // CW-204: 대량 저장·검색 성능 실측(Windows)
    const why: string[] = [], s = of(notes, 'bulk-search').at(-1)
    let auto: Grade = 'NO-DATA'
    if (s && s.status === 'measured') {
      const w = num(s.writeMs), r = num(s.readMs), p = num(s.parseMs), m = num(s.searchMax), items = num(s.items), dropped = num(s.dropped)
      why.push(`${items}개 · 쓰기 ${w}ms(≤ ${LIMITS.bulkWriteMsMax}) · 읽기 ${r}ms(≤ ${LIMITS.bulkReadMsMax}) · 검사 ${p}ms(≤ ${LIMITS.parseMsMax}) · 검색 최대 ${m}ms(≤ ${LIMITS.searchMsMax}) · 못 읽음 ${dropped} · 글 ${num(s.bytes)}자`)
      auto = w !== null && r !== null && p !== null && m !== null && w <= LIMITS.bulkWriteMsMax && r <= LIMITS.bulkReadMsMax && p <= LIMITS.parseMsMax && m <= LIMITS.searchMsMax && dropped === 0 && (items ?? 0) > 0 ? 'PASS' : 'FAIL'
    } else if (s) why.push(`대량 저장 안 함: ${String(s.status)}`)
    else why.push('"대량 저장·검색" 기록 없음')
    out.push(finish('CW-204', auto, why, manual))
  }
  { // CW-207: 포트 가로채기 실기기(+ 외부 식 안전 목록은 단위 시험 몫 — 여기서는 포트만)
    const why: string[] = []; let ran = 0, bad = 0
    const hold = kitOf(kit, 'port-hold').at(-1), refusedOpen = of(notes, 'picture-port').find((n) => n.ok === false)
    if (hold) {
      ran++
      why.push(`포트 ${String(hold.port)}를 먼저 잡음 → 앱이 ${refusedOpen ? `열지 못했다고 기록(사용 중 ${String(refusedOpen.inUse)})` : '열기 실패 기록 없음(앱이 포트를 잡고 있는 동안 켜지 않았나?)'}`)
      if (!refusedOpen || refusedOpen.inUse !== true) bad++
    } else why.push('port.ps1 -Hold 기록 없음')
    const imp = kitOf(kit, 'port-impostor').at(-1)
    if (imp) {
      ran++
      const refused = of(notes, 'picture-state').some((n) => typeof n.state === 'string' && /^refused:(bad-token|malformed|no-hello)/.test(n.state))
      const ok = imp.connected === true && imp.closedByApp === true && (num(imp.closedAfterMs) ?? Infinity) <= LIMITS.impostorCloseMsMax && refused
      why.push(`비밀 값 없는 가짜 연결: 붙음 ${String(imp.connected)} · 앱이 끊음 ${String(imp.closedByApp)}(${String(imp.closedAfterMs)}ms) · 앱 기록 거절 ${refused}`)
      if (!ok) bad++
    } else why.push('port.ps1 -Impostor 기록 없음')
    why.push('외부 식 안전 목록(RISKY_EXPR)은 단위 시험(desktop/trust.test.cjs) 몫 — 실기기 판정 밖')
    out.push(finish('CW-207', !ran ? 'NO-DATA' : bad ? 'FAIL' : ran < 2 ? 'NO-DATA' : 'PASS', why, manual))
  }
  const disp = kitOf(kit, 'display').at(-1)
  { // CW-405: 실제 GPU·프레임 드롭(·오래된 프레임/누수)
    const why: string[] = [], fs = of(notes, 'frame-probe'), f = fs.filter((n) => n.view === 'result').at(-1) ?? fs.at(-1)
    let auto: Grade = 'NO-DATA', lowRefresh = false
    if (f) {
      const frames = num(f.frames) ?? 0, p95 = num(f.p95), budget = num(f.budgetMs) ?? 16.67, dr = num(f.dropRatio), hb = num(f.heapBeforeMB), ha = num(f.heapAfterMB), secs = num(f.seconds)
      const grow = hb !== null && ha !== null ? ha - hb : null
      if (f.view !== 'result') why.push(`잰 화면이 결과 화면이 아님(${String(f.view)})`)
      why.push(`GPU ${String(f.gpu)} · ${frames}장 · p95 ${p95}ms(≤ ${(budget * LIMITS.p95FactorMax).toFixed(1)}) · 끊김 ${Math.round((dr ?? 0) * 100)}%(≤ ${LIMITS.dropRatioMax * 100}%) · 메모리 ${grow === null ? '?' : `${grow.toFixed(1)}MB`} 늘어남(≤ ${LIMITS.heapGrowMBMax})`)
      // CW-405-RATE(2026-11-18, 사용자 "코드로 해결"): 앱이 잰 프레임 속도와 Windows가 알려 준 화면 주사율(display.ps1)을 함께 적고, 주사율 대비 놓친 장을 셈.
      const rafHz = 1000 / budget, expected = secs !== null ? Math.round(secs * 1000 / budget) : null, lost = expected !== null ? Math.max(0, expected - frames) : null
      const osHz = Array.isArray(disp?.refresh) ? (disp.refresh as unknown[]).map(num).filter((x): x is number => x !== null && x > 0) : []
      why.push(`앱 프레임 속도 ${rafHz.toFixed(0)}장/초 · 이 시간에 그릴 수 있는 장 ${expected ?? '?'} 중 놓친 장 ${lost ?? '?'}${expected && lost !== null ? `(${(lost / expected * 100).toFixed(1)}%)` : ''} · Windows 화면 주사율 ${osHz.length ? osHz.map((x) => `${x}Hz`).join('·') : '기록 없음(display.ps1을 새 키트로 다시)'}`)
      const others = p95 !== null && p95 <= budget * LIMITS.p95FactorMax && (dr ?? 1) <= LIMITS.dropRatioMax && (grow === null || grow <= LIMITS.heapGrowMBMax)
      auto = frames >= LIMITS.framesMin && others ? 'PASS' : 'FAIL'
      if (frames < LIMITS.framesMin && rafHz <= 31) {
        if (osHz.length && Math.max(...osHz) <= 31) {
          // 화면 자체가 30Hz: 절대 기준(≥ 300장)은 "한 장도 안 놓침"이 되어 끊김 ≤ 5% 기준과 서로 안 맞음 → 통과도 실패도 아님(기준은 바꾸지 않음 — 사람·판정자 몫)
          why.push(`이 PC 화면이 30Hz라 10초 최대가 ${expected ?? '약 300'}장 — 절대 기준(≥ ${LIMITS.framesMin}장)은 이 화면에서 잴 수 없음. 기준은 그대로 두고 판정을 사람에게 넘김`)
          if (others) { auto = 'PASS'; lowRefresh = true }
        } else if (osHz.length) why.push(`화면은 ${Math.max(...osHz)}Hz인데 앱은 ${rafHz.toFixed(0)}장/초로 그림 — 화면 탓이 아님(앱·창·GPU 쪽에서 절반으로 떨어짐). FAIL 그대로`)
        else why.push('화면 주사율 기록이 없어 30장/초가 화면 탓인지 앱 탓인지 모름 — FAIL 그대로(새 display.ps1로 다시 재면 가름)')
      }
      if (!f.gpu || /SwiftShader|llvmpipe|Basic Render/i.test(String(f.gpu))) { why.push('하드웨어 GPU가 아님(소프트웨어 그리기) — 실제 GPU 판정 아님'); auto = 'NO-DATA'; lowRefresh = false }
    } else why.push('"프레임 10초" 기록 없음')
    const v = finish('CW-405', auto, why, manual)
    if (lowRefresh) { // 30Hz 화면: 도구는 PASS라 하지 않는다 — 60Hz 이상 화면에서 다시 재거나 판정자가 정함
      const c = manual.checks?.['cw405.rateJudged']
      if (!c || typeof c.pass !== 'boolean') { v.manual.push('cw405.rateJudged: 30Hz 화면이라 절대 장수(≥ 300)를 잴 수 없음 — 60Hz 이상 화면에서 다시 재거나, 판정자가 위 "놓친 장" 숫자로 정함'); if (v.grade === 'PASS') v.grade = 'NEEDS-MANUAL' }
      else if (!c.pass) { v.grade = 'FAIL'; v.why.push(`사람 판정 cw405.rateJudged 실패${c.note ? ` — ${c.note}` : ''}`) }
      else v.why.push(`사람 판정 cw405.rateJudged 통과${c.note ? ` — ${c.note}` : ''}`)
    }
    out.push(v)
  }
  // PK-05 · CW-906 · PK-19: 화면 점검(여러 창 크기·배율)
  const screens = of(notes, 'screen-probe')
  const screenLine = (s: Note) => `${String(s.view)} ${String(s.innerW)}×${String(s.innerH)} @${String(s.dpr)} · 닿을 수 없음/가려짐 ${String(s.problems)}${Array.isArray(s.sample) && s.sample.length ? ` (${(s.sample as string[]).slice(0, 2).join(' · ')})` : ''} · 그림 배율 ${String(s.canvasScale)}`
  { // PK-05: 결과 클릭의 실제 owner — 남은 것: retina/ultrawide·가림·오래된 장 클릭 실기기
    const why: string[] = [], hi = screens.filter((s) => (num(s.dpr) ?? 1) > 1 && s.view === 'result')
    let auto: Grade = 'NO-DATA'
    if (hi.length) {
      const scaleOk = hi.every((s) => s.canvasScale === null || Math.abs((num(s.canvasScale) ?? 0) - 1) <= LIMITS.canvasScaleTol)
      for (const s of hi) why.push(screenLine(s))
      why.push(scaleOk ? '결과 그림 화소가 화면 배율을 따름(고르기 좌표의 바탕)' : '결과 그림 화소가 배율과 다름 — 고르기 좌표가 어긋날 수 있음')
      auto = scaleOk ? 'PASS' : 'FAIL'
    } else why.push(screens.length ? '배율 > 1인 결과 화면 점검 기록 없음(이 PC 배율이 1이면 실측 불가)' : '"화면 점검" 기록 없음')
    out.push(finish('PK-05', auto, why, manual))
  }
  { // CW-906: 화면 잘림·스크롤 가림 없음 — 남은 것: 고DPI·다른 화면 실기기
    const why: string[] = [], hi = screens.filter((s) => (num(s.dpr) ?? 1) > 1)
    let auto: Grade = 'NO-DATA'
    if (hi.length) { for (const s of hi) why.push(screenLine(s)); auto = hi.every((s) => s.problems === 0) ? 'PASS' : 'FAIL' }
    else why.push('고DPI(배율 > 1) 화면 점검 기록 없음')
    out.push(finish('CW-906', auto, why, manual))
  }
  { // PK-19: 해상도·DPI·듀얼 모니터·2시간 (디자인 승인 몫은 이 판정 밖)
    const why: string[] = []
    const views = new Set(screens.map((s) => String(s.view))), sizes = new Set(screens.map((s) => `${String(s.innerW)}×${String(s.innerH)}`))
    if (disp) why.push(`화면 ${String(disp.count)}개 · 시스템 배율 ${String(disp.scale)}`)
    let auto: Grade = 'NO-DATA'
    if (screens.length) {
      for (const s of screens) why.push(screenLine(s))
      const enough = views.size >= 3 && sizes.size >= 2
      if (!enough) why.push(`세 화면(결과·구조·나란히) × 창 크기 둘 이상이 있어야 판정 — 지금 화면 ${views.size} · 크기 ${sizes.size}`)
      auto = screens.some((s) => s.problems !== 0) ? 'FAIL' : enough ? 'PASS' : 'NO-DATA'
    } else why.push('"화면 점검" 기록 없음')
    why.push('디자인 승인(PD-11 · CW-901)은 이 판정 밖 — 사용자 결정')
    const v = finish('PK-19', auto, why, manual)
    // 듀얼 모니터: 화면이 둘 이상일 때만 사람 확인을 요구(하나면 시험할 수 없음 — 그렇다고 적음, 통과로 치지 않음)
    const dual = manual.checks?.['pk19.dualMonitor']
    if (disp && (num(disp.count) ?? 1) >= 2) {
      if (!dual || typeof dual.pass !== 'boolean') { v.manual.push('pk19.dualMonitor: 창을 다른 화면으로 옮겨도 잘림·흐림 없음'); if (v.grade === 'PASS') v.grade = 'NEEDS-MANUAL' }
      else if (!dual.pass) { v.grade = 'FAIL'; v.why.push(`사람 확인 실패 pk19.dualMonitor${dual.note ? ` — ${dual.note}` : ''}`) }
      else v.why.push('사람 확인 pk19.dualMonitor 통과')
    } else { v.why.push('듀얼 모니터: 이 PC 화면이 하나라 시험 못 함 — 그대로 남음'); if (v.grade === 'PASS') v.grade = 'NEEDS-MANUAL'; v.manual.push('pk19.dualMonitor: 화면 둘인 PC에서(이 PC는 하나)') }
    out.push(v)
  }
  return out
}

function readJsonl(file: string): Record<string, unknown>[] {
  return readFileSync(file, 'utf8').replace(/^﻿/, '').split('\n').filter((s) => s.trim()).flatMap((s) => { try { return [JSON.parse(s) as Record<string, unknown>] } catch { return [] } })
}
const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) as Record<string, unknown> // PowerShell 5 UTF8은 BOM을 붙임

export function readWinOut(dir: string): WinOut {
  const files = readdirSync(dir).sort()
  const lines = files.filter((f) => /^device-log-.*\.jsonl$/.test(f)).flatMap((f) => readJsonl(join(dir, f)))
  const notes = lines.filter((l) => l.kind === 'note' && l.note && typeof l.note === 'object').map((l) => ({ ...(l.note as Note), t: l.t }))
  const kit = files.filter((f) => /^(crash|port|display)-.*\.json$|^library-(broken|partial)(-after)?\.json$/.test(f)).map((f) => ({ ...readJson(join(dir, f)), file: f }) as Kit)
  const manual = files.includes('manual.json') ? readJson(join(dir, 'manual.json')) as Manual : {}
  return { notes, kit, manual }
}

if (process.argv[1]?.endsWith('win-verdict.ts')) {
  const [dir, ...rest] = process.argv.slice(2)
  if (!dir) { console.error('사용법: node tools/win-verdict.ts <win-kit 작업 폴더\\out> [--json]'); process.exit(2) }
  const v = judgeWin(readWinOut(resolve(dir)))
  if (rest.includes('--json')) console.log(JSON.stringify(v, null, 1))
  else for (const x of v) { console.log(`${x.id.padEnd(7)} ${x.grade}`); for (const w of x.why) console.log(`        ${w}`); for (const m of x.manual) console.log(`        [사람 확인 필요] ${m}`) }
  process.exit(v.some((x) => x.grade === 'FAIL') ? 1 : 0)
}
