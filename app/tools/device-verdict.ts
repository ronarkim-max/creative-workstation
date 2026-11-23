/**
 * 실기기 시험 판정(DEVICE-KIT-01, 2026-11-16 — 사용자 "R4 중에서도 핵심적인 기능부터", 묶음 ② 외부 앱 실제 구조 짓기·뽑기).
 * integrations/device-kit/out/ 의 기록을 읽어 R4 항목마다 PASS / FAIL / NO-DATA / NEEDS-MANUAL 을 낸다.
 *   - device-log-*.jsonl  : desktop/device-log.cjs (CW_DEVICE_LOG) — 외부 앱 호출의 시각·걸린 시간·성공·답 모양, 그림 흐름 장 수, 그림 방향 시험
 *   - live-soak-*.jsonl   : desktop/live-soak.cjs (CW_LIVE_SOAK) — Live 10분 보내기
 *   - manual.json         : 사람이(메인 에이전트가 agent-desktop으로) 눈으로 확인한 것 — {"checks": {"pk02.newScene": {"pass": true, "note": "…"}}}
 * 기준은 R4_TALLY_20261114.md 각 줄의 남은 조건 원문(DEVICE_KIT_20261116.md 표에 그대로 옮김). 기록이 없으면 PASS라 하지 않는다(NO-DATA).
 *
 *   node tools/device-verdict.ts <out 폴더> [--json]
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

export type Line = { t: number; kind: string; channel?: string; target?: Record<string, unknown> | null; ms?: number; ok?: boolean; status?: string | null; reply?: Record<string, unknown> | null; stream?: string; frames?: number; seconds?: number; note?: Record<string, unknown> }
export type Soak = { ev: string; [k: string]: unknown }
export type Manual = { checks?: Record<string, { pass?: boolean; note?: string }>; 'CW-105'?: { alphaExpected?: 'shown' | 'hidden' } }
export type Grade = 'PASS' | 'FAIL' | 'NO-DATA' | 'NEEDS-MANUAL'
export type Verdict = { id: string; grade: Grade; why: string[]; manual: string[] }

/** 사람 확인 항목(manual.json checks 키) — 문서 표와 같은 이름 */
export const MANUAL: Record<string, { key: string; text: string }[]> = {
  'PD-13': [],
  'PK-02': [{ key: 'pk02.newScene', text: '짓기 성공 뒤 Blender 새 장(File > New)에서도 그림이 이어짐' }, { key: 'pk02.sceneSwitch', text: '장면 바꾸기 뒤에도 그림·구조가 이어짐' }],
  'PK-03': [{ key: 'pk03.doubleLoop', text: '그물 2중 고리(Live → 앱 → Live)가 멈추지 않고 되먹임 폭주 없음' }],
  'PK-04': [{ key: 'pk04.writesAccepted', text: '어댑터 능력 표대로 각 프로그램이 쓰기를 받아 줌(요청 표 29번)' }],
  'PK-06': [{ key: 'pk06.gnInstances', text: 'GN 인스턴스를 눌러 고름' }, { key: 'pk06.hidden', text: '가려진 물체를 고름' }, { key: 'pk06.cameras', text: '여러 카메라에서 같은 물체를 고름' }],
  'PK-18': [{ key: 'pk18.copyUndo', text: '복사본 실행 취소 뒤 원래 물체는 그대로' }],
  'CW-103': [{ key: 'cw103.noFeedback', text: 'TD 신호 왕복에서 값이 스스로 커지거나 떨리지 않음(되먹임 고리 없음)' }],
  'CW-105': [],
  'CW-106': [{ key: 'cw106.realObject', text: 'Max 패치 안 실제 객체 값이 바뀌고 앱으로 돌아옴' }],
}

const calls = (lines: Line[], channel: string, f: (l: Line) => boolean = () => true) => lines.filter((l) => l.kind === 'call' && l.channel === channel && f(l))
const buildOf = (l: Line) => String(l.target?.build ?? '')

function manualPart(id: string, manual: Manual, why: string[]): { missing: string[]; failed: boolean } {
  const missing: string[] = []; let failed = false
  for (const m of MANUAL[id] ?? []) {
    const c = manual.checks?.[m.key]
    if (!c || typeof c.pass !== 'boolean') missing.push(`${m.key}: ${m.text}`)
    else if (!c.pass) { failed = true; why.push(`사람 확인 실패 ${m.key}${c.note ? ` — ${c.note}` : ''}`) }
    else why.push(`사람 확인 ${m.key} 통과`)
  }
  return { missing, failed }
}

/** 자동 판정 결과(auto) + 사람 확인을 합쳐 한 등급 */
function finish(id: string, auto: Grade, why: string[], manual: Manual): Verdict {
  const m = manualPart(id, manual, why)
  const grade: Grade = auto === 'FAIL' || m.failed ? 'FAIL' : auto === 'NO-DATA' ? 'NO-DATA' : m.missing.length ? 'NEEDS-MANUAL' : auto
  return { id, grade, why, manual: m.missing }
}

/** 짓기 → 되돌리기 짝이 연달아 몇 번 성공했나(가장 긴 연속) */
function longestCycles(lines: Line[], build: string): number {
  let best = 0, run = 0, built = false
  for (const l of lines) {
    if (l.kind !== 'call' || buildOf(l) !== build) continue
    if (l.channel === 'cw:mcp-build') { if (l.ok) built = true; else { run = 0; built = false } }
    else if (l.channel === 'cw:mcp-undo') { if (l.ok && built) { run++; best = Math.max(best, run) } else run = 0; built = false }
  }
  return best
}

/** 실패 뒤에 같은 길이 다시 성공했나(복구) — 실패가 없으면 null */
function recovered(list: Line[]): boolean | null {
  const i = list.findIndex((l) => !l.ok)
  if (i < 0) return null
  return list.slice(i + 1).some((l) => l.ok)
}

export function judge(lines: Line[], soak: Soak[], manual: Manual): Verdict[] {
  lines = [...lines].sort((a, b) => a.t - b.t)
  const out: Verdict[] = []

  { // PD-13: AI가 사용자 PC의 전문 앱을 실제로 짓는 경로
    const why: string[] = [], builds = calls(lines, 'cw:mcp-build')
    const byBuild = new Map<string, { ok: number; bad: string[] }>()
    for (const b of builds) { const e = byBuild.get(buildOf(b)) ?? { ok: 0, bad: [] }; if (b.ok) e.ok++; else e.bad.push(String(b.status)); byBuild.set(buildOf(b), e) }
    for (const [k, e] of byBuild) why.push(`${k || '(이름 없음)'}: 성공 ${e.ok}${e.bad.length ? ` · 실패 ${e.bad.length}(${[...new Set(e.bad)].join(',')})` : ''}`)
    const auto: Grade = !builds.length ? 'NO-DATA' : [...byBuild.values()].some((e) => e.ok > 0) ? 'PASS' : 'FAIL'
    why.push('사용자 평소 프로젝트(요청 표 10번)는 이 세트 밖 — 이 판정은 시험 대상 짓기만')
    out.push(finish('PD-13', auto, why, manual))
  }
  { // PK-02: Windows Blender 짓기 성공 뒤 새 장·장면 바꾸기·30회
    const why: string[] = [], n = longestCycles(lines, 'probe-test')
    why.push(`Blender 짓기→되돌리기 연속 성공 ${n}회(기준 30)`)
    const lastBuild = calls(lines, 'cw:mcp-build', (l) => buildOf(l) === 'probe-test' && !!l.ok).at(-1)
    const framesAfter = lastBuild ? lines.filter((l) => l.kind === 'frame-rate' && l.stream === 'blender' && l.t > lastBuild.t).reduce((s, l) => s + (l.frames ?? 0), 0) : 0
    why.push(`마지막 짓기 뒤 Blender 그림 ${framesAfter}장`)
    const auto: Grade = !calls(lines, 'cw:mcp-build', (l) => buildOf(l) === 'probe-test').length ? 'NO-DATA' : n >= 30 && framesAfter > 0 ? 'PASS' : 'FAIL'
    out.push(finish('PK-02', auto, why, manual))
  }
  { // PK-03: Live 10분 hang 0 · 그물 2중 고리
    const why: string[] = [], end = soak.find((s) => s.ev === 'end') as { why?: string; errors?: number; secondsSending?: number; probes?: { asked?: number; answered?: number; timeouts?: number; maxMs?: number } } | undefined
    let auto: Grade = 'NO-DATA'
    if (end) {
      const p = end.probes ?? {}
      why.push(`보낸 시간 ${end.secondsSending ?? 0}초(기준 600) · 답 없음 ${p.timeouts ?? '?'}(기준 0) · 오류 ${end.errors ?? '?'} · 확인 ${p.answered ?? 0}/${p.asked ?? 0} · 가장 느린 답 ${p.maxMs ?? '?'}ms · 끝난 이유 ${end.why ?? '?'}`)
      auto = (end.secondsSending ?? 0) >= 600 && p.timeouts === 0 && end.errors === 0 && (p.answered ?? 0) > 0 ? 'PASS' : 'FAIL'
    } else if (soak.length) { why.push('Live 시험이 끝 줄(end) 없이 멈춤 — 앱이 닫혔거나 걸림'); auto = 'FAIL' }
    out.push(finish('PK-03', auto, why, manual))
  }
  { // PK-04: 결정·기기 — 각 프로그램이 쓰기를 받아 주는지
    const why: string[] = [], chans = ['cw:td-set', 'cw:blender-set', 'cw:max-set', 'cw:ableton-set']
    let seen = 0, bad = 0
    for (const c of chans) { const l = calls(lines, c); if (!l.length) continue; seen++; const ok = l.filter((x) => x.ok).length; why.push(`${c}: 성공 ${ok}/${l.length}`); if (!ok) bad++ }
    out.push(finish('PK-04', !seen ? 'NO-DATA' : bad ? 'FAIL' : 'PASS', why, manual))
  }
  { // PK-06: GN 인스턴스·가려진 물체·여러 카메라 — 고르기·분석 호출이 답을 줌 + 사람 확인
    const why: string[] = [], pick = calls(lines, 'cw:blender-pick'), an = calls(lines, 'cw:blender-analyze')
    why.push(`Blender 고르기 성공 ${pick.filter((l) => l.ok).length}/${pick.length} · 분석 성공 ${an.filter((l) => l.ok).length}/${an.length}`)
    out.push(finish('PK-06', !pick.length ? 'NO-DATA' : pick.some((l) => l.ok) ? 'PASS' : 'FAIL', why, manual))
  }
  { // PK-18: 복사본 실행 취소 · 짓기 중 끊김
    const why: string[] = [], undo = calls(lines, 'cw:mcp-undo', (l) => buildOf(l) === 'probe-test')
    const builds = calls(lines, 'cw:mcp-build', (l) => buildOf(l) === 'probe-test'), rec = recovered(builds)
    why.push(`되돌리기 성공 ${undo.filter((l) => l.ok).length}/${undo.length}`)
    why.push(rec === null ? '짓기 중 끊김 기록 없음(끊김 시험을 안 했거나 끊겨도 성공으로 기록됨)' : rec ? '짓기 실패 뒤 다시 짓기 성공(복구)' : '짓기 실패 뒤 복구 안 됨')
    const auto: Grade = !undo.length || rec === null ? 'NO-DATA' : undo.some((l) => l.ok) && rec ? 'PASS' : 'FAIL'
    out.push(finish('PK-18', auto, why, manual))
  }
  { // CW-103: TD 신호 왕복 되먹임 고리 없음 — "TouchDesigner와 실시간으로 잇기"는 cw:osc(target touchdesigner)로 보냄 · 구조 값 바꾸기는 cw:td-set
    const why: string[] = [], set = lines.filter((l) => l.kind === 'call' && (l.channel === 'cw:td-set' || (l.channel === 'cw:osc' && l.target?.target === 'touchdesigner')))
    const ok = set.filter((l) => l.ok).length, span = set.length > 1 ? (set.at(-1)!.t - set[0]!.t) / 1000 : 0, rate = span > 0 ? set.length / span : 0
    why.push(`TD 값 보내기 성공 ${ok}/${set.length} · 초당 ${rate.toFixed(1)}회(되먹임 폭주면 수백 회로 치솟음 — 기준 ≤ 60)`)
    const auto: Grade = set.length < 20 ? 'NO-DATA' : ok === set.length && rate <= 60 ? 'PASS' : 'FAIL'
    out.push(finish('CW-103', auto, why, manual))
  }
  { // CW-105: TD 그림 위아래·색·알파·크기
    const why: string[] = [], probes = lines.filter((l) => l.kind === 'note' && l.note?.kind === 'picture-probe').map((l) => l.note!)
    const last = probes.at(-1)
    let auto: Grade = 'NO-DATA'
    if (last) {
      if (last.failed) { why.push(`시험 실패: ${String(last.failed)}`); auto = 'FAIL' }
      else {
        const o = last.orientation, ce = Number(last.colourError), ae = Number(last.aspectError), al = String(last.alphaStripe), exp = manual['CW-105']?.alphaExpected
        why.push(`방향 ${String(o)} · 색 차 ${ce}(기준 ≤ 48) · 비율 차 ${ae}(기준 ≤ 0.02) · 투명 띠 ${al}${exp ? `(기대 ${exp})` : ''}`)
        auto = o === 'ok' && ce <= 48 && ae <= 0.02 && al !== 'other' && (!exp || exp === al) ? (exp ? 'PASS' : 'NEEDS-MANUAL') : 'FAIL'
        if (!exp) why.push('투명 띠 기대값(manual.json "CW-105".alphaExpected)이 없어 사람 확인 필요')
      }
    }
    out.push(finish('CW-105', auto, why, manual))
  }
  { // CW-106: Max 실제 객체 왕복 · 실패 복구
    const why: string[] = [], set = calls(lines, 'cw:max-set'), rec = recovered(set)
    why.push(`Max 값 보내기 성공 ${set.filter((l) => l.ok).length}/${set.length}`)
    why.push(rec === null ? 'Max 끊김 기록 없음(끊김 시험 필요)' : rec ? 'Max 끊김 뒤 다시 성공(복구)' : 'Max 끊김 뒤 복구 안 됨')
    // not-connected는 ok로 기록되므로(오류가 아님) 복구는 status로도 본다
    const nc = set.findIndex((l) => l.status === 'not-connected'), rec2 = nc >= 0 ? set.slice(nc + 1).some((l) => l.ok && l.status !== 'not-connected') : null
    const r = rec ?? rec2
    if (rec === null && rec2 !== null) why.push(rec2 ? 'Max 안 붙음 뒤 다시 성공(복구)' : 'Max 안 붙음 뒤 복구 안 됨')
    const auto: Grade = !set.length || r === null ? 'NO-DATA' : set.some((l) => l.ok && l.status !== 'not-connected') && r ? 'PASS' : 'FAIL'
    out.push(finish('CW-106', auto, why, manual))
  }
  return out
}

function readJsonl<T>(file: string): T[] {
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split('\n').filter((s) => s.trim()).flatMap((s) => { try { return [JSON.parse(s) as T] } catch { return [] } })
}

export function readOut(dir: string): { lines: Line[]; soak: Soak[]; manual: Manual } {
  const files = readdirSync(dir)
  const lines = files.filter((f) => /^device-log-.*\.jsonl$/.test(f)).flatMap((f) => readJsonl<Line>(join(dir, f)))
  const soakFile = files.filter((f) => /^live-soak.*\.jsonl$/.test(f)).sort().at(-1)
  const soak = soakFile ? readJsonl<Soak>(join(dir, soakFile)) : []
  let manual: Manual = {}
  if (files.includes('manual.json')) manual = JSON.parse(readFileSync(join(dir, 'manual.json'), 'utf8').replace(/^\uFEFF/, '')) as Manual // Windows PowerShell 5의 UTF8은 BOM을 붙임
  return { lines, soak, manual }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('device-verdict.ts')) {
  const [dir, ...rest] = process.argv.slice(2)
  if (!dir) { console.error('사용법: node tools/device-verdict.ts <device-kit/out 폴더> [--json]'); process.exit(2) }
  const { lines, soak, manual } = readOut(resolve(dir))
  const v = judge(lines, soak, manual)
  if (rest.includes('--json')) console.log(JSON.stringify(v, null, 1))
  else for (const x of v) { console.log(`${x.id.padEnd(7)} ${x.grade}`); for (const w of x.why) console.log(`        ${w}`); for (const m of x.manual) console.log(`        [사람 확인 필요] ${m}`) }
  process.exit(v.some((x) => x.grade === 'FAIL') ? 1 : 0)
}
