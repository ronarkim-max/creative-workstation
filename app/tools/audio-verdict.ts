/**
 * 오디오·입력 장치 실측 판정(AUDIO-KIT-01, 2026-11-17 — 사용자 11-17 07:59 "나머지 r4 작업 병렬로 … r4를 끝내는걸 목표로").
 * integrations/audio-kit/out/ 의 device-log-*.jsonl(앱 안 '오디오 장치 측정'이 남긴 note.audio 줄) + manual.json(사람 칸)을 읽어
 * CW-108 · CW-401 · CW-402 · CW-403 · CW-404 · CW-406 · CW-407 · PD-12 마다 PASS / FAIL / NO-DATA / NEEDS-MANUAL.
 * 기록이 없으면 PASS라 하지 않는다(NO-DATA). 청감·장치 뽑고 꽂기·실제 입력 장치 폭주처럼 사람만 볼 수 있는 것은 manual.json 칸이 채워져야 한다.
 * 기준 숫자는 ASSUMPTION(문서 AUDIO_KIT_20261117.md 표) — 사용자·Codex가 바꾸면 여기와 문서를 같이 고친다.
 *
 *   node tools/audio-verdict.ts <out 폴더> [--json]
 */
import { resolve } from 'node:path'
import { readOut, type Grade, type Line, type Manual, type Verdict } from './device-verdict.ts'

/** 기준(ASSUMPTION) */
export const AUDIO_LIMITS = {
  /** CW-108 재생 측정 최소 길이(초) */ playMin: 60,
  /** CW-407 장시간 포착(초) — 10분 */ longMin: 600,
  /** 메모리 새는지: JS 힙 기울기 상한(MB/분) */ heapSlope: 5,
  /** 화면이 살아 있음: 바퀴 최대 간격(ms) */ uiAlive: 1000,
  /** CW-402·PD-12: 샘플 정확 판정에 필요한 적용 음 수 */ appliedMin: 50,
  /** CW-403: 시계 짝 최소 수 */ pairsMin: 20,
}

export const AUDIO_MANUAL: Record<string, { key: string; text: string }[]> = {
  'CW-108': [{ key: 'cw108.listen', text: '재생 측정 동안 끊김·잡음·튀는 소리가 귀에 안 들림' }],
  'CW-401': [{ key: 'cw401.realDevice', text: '실제 MIDI·센서 장치로 빠르게 많이 보냈을 때 앱·소리가 살아 있고 마지막 값이 닿음' }],
  'CW-402': [],
  'CW-403': [],
  'CW-404': [{ key: 'cw404.listen', text: '부하 걸기 동안 상태 줄의 놓침 표시와 귀로 들은 끊김이 맞음(숨기지 않음)' }],
  'CW-406': [{ key: 'cw406.unplug', text: '측정 중 오디오/MIDI/마이크 장치를 뽑았을 때 앱이 멈추지 않고 상태를 알림' }, { key: 'cw406.replug', text: '다시 꽂은 뒤 소리·입력이 돌아옴(작품 정의는 그대로)' }],
  'CW-407': [],
  'PD-12': [{ key: 'pd12.shadow', text: '박자 적용(그림자 준비 → 다음 박)을 실제 실행본에서 켜고 적용이 박에 맞게 들림' }],
}

type N = Record<string, unknown>
const notes = (lines: readonly Line[], phase: string): N[] => lines.filter((l) => l.kind === 'note' && l.note && (l.note as N).audio === phase).map((l) => l.note as N)
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)

function finish(id: string, auto: Grade, why: string[], manual: Manual): Verdict {
  const missing: string[] = []; let failed = false
  for (const m of AUDIO_MANUAL[id] ?? []) {
    const c = manual.checks?.[m.key]
    if (!c || typeof c.pass !== 'boolean') missing.push(`${m.key}: ${m.text}`)
    else if (!c.pass) { failed = true; why.push(`사람 확인 실패 ${m.key}${c.note ? ` — ${c.note}` : ''}`) }
    else why.push(`사람 확인 ${m.key} 통과`)
  }
  const grade: Grade = auto === 'FAIL' || failed ? 'FAIL' : auto === 'NO-DATA' ? 'NO-DATA' : missing.length ? 'NEEDS-MANUAL' : auto
  return { id, grade, why, manual: missing }
}

export function judgeAudio(lines: readonly Line[], manual: Manual): Verdict[] {
  const L = AUDIO_LIMITS, out: Verdict[] = []
  const env = notes(lines, 'env').at(-1), clock = notes(lines, 'clock').at(-1), plays = notes(lines, 'play'), stress = notes(lines, 'stress').at(-1), flood = notes(lines, 'flood').at(-1), hot = notes(lines, 'hotplug').at(-1)
  const play = plays.reduce<N | undefined>((best, p) => ((num(p.seconds) ?? 0) > (num(best?.seconds) ?? -1) ? p : best), undefined) // 가장 긴 재생
  const failedEnv = env && typeof env.failed === 'string' ? env.failed : null

  { // CW-108: 지연·부하·메모리(실제 장치)
    const why: string[] = []
    let auto: Grade = 'NO-DATA'
    if (failedEnv) { why.push(`장치를 열지 못함: ${failedEnv}`); auto = 'FAIL' }
    else if (env && play) {
      const sec = num(play.seconds) ?? 0, xr = (num(play.missed) ?? 0) + (num(play.late) ?? 0) + (num(play.overflow) ?? 0), slope = num(play.heapSlopeMBperMin)
      why.push(`장치 보고: 표본률 ${env.sampleRate} · baseLatency ${env.baseLatency ?? '모름'} · outputLatency ${env.outputLatency ?? '모름'} · 블록 ${env.quantum}`)
      why.push(`재생 ${sec}초 · 놓침+늦음+넘침 ${xr} · JS 힙 ${play.heapStartMB ?? '?'}→${play.heapEndMB ?? '?'} MB(기울기 ${slope ?? '모름'} MB/분) · 샘플 ${play.sampleMB} MB`)
      auto = sec < L.playMin ? 'NO-DATA' : xr > 0 || (slope !== null && slope > L.heapSlope) ? 'FAIL' : 'PASS'
      if (sec < L.playMin) why.push(`재생이 ${L.playMin}초보다 짧음 — 다시 재기`)
      if (slope === null) why.push('JS 힙을 못 읽음(performance.memory 없음) — 메모리는 판정에서 뺌')
    } else why.push('env·play 기록 없음')
    out.push(finish('CW-108', auto, why, manual))
  }
  { // CW-401: 입력 폭주(앱 안 주입 — 실제 장치는 사람 칸)
    const why: string[] = []
    let auto: Grade = 'NO-DATA'
    if (flood) {
      why.push(`갱신 ${flood.sent}번(${flood.perSecond}/초) · 마지막 값 ${flood.lastReached ? '닿음' : '안 닿음'} · 화면 최대 멈춤 ${flood.uiMaxGapMs} ms · 소리 놓침 +${flood.missedDelta} 늦음 +${flood.lateDelta}`)
      auto = flood.lastReached === true && (num(flood.uiMaxGapMs) ?? Infinity) < L.uiAlive && num(flood.missedDelta) === 0 ? 'PASS' : 'FAIL'
    } else why.push('flood 기록 없음')
    out.push(finish('CW-401', auto, why, manual))
  }
  const appliedVerdict = (id: string) => {
    const why: string[] = []
    let auto: Grade = 'NO-DATA'
    const a = play?.applied as N | undefined
    if (a) {
      const n = num(a.n) ?? 0
      why.push(`처리기 적용 ${n}음 · 목표=실제 샘플 ${a.exact}/${n} · 최대 차 ${a.maxDiff}프레임 · 재생 중 놓침 ${play?.missed}`)
      auto = n < L.appliedMin ? 'NO-DATA' : a.maxDiff === 0 && num(play?.missed) === 0 ? 'PASS' : 'FAIL'
      if (n < L.appliedMin) why.push(`적용 음이 ${L.appliedMin}개보다 적음`)
    } else why.push('play 기록 없음')
    if (id === 'PD-12' && stress) why.push(`부하 때 놓침 +${stress.missed} 늦음 +${stress.late}(xrun 수를 셈 — 부하 판정은 CW-404)`)
    if (id === 'CW-402') why.push('측정 길: 음악 처리기(MUSIC-PRO 3 소리 스레드 예약) — 결과 시계 FM 스위치 길은 같은 처리기 결과 샘플 원리(기존 e2e)')
    return finish(id, auto, why, manual)
  }
  out.push(appliedVerdict('CW-402'))
  { // CW-403: 부품별·지각 지연(설계/보고/실측/모름 구분) + 두 시계 짝
    const why: string[] = []
    let auto: Grade = 'NO-DATA'
    if (env && clock && !failedEnv) {
      const parts = (env.parts as { id: string; s: number | null; basis: string }[] | undefined) ?? []
      why.push(`부품: ${parts.map((p) => `${p.id} ${p.s === null ? '모름' : `${(p.s * 1000).toFixed(2)}ms`}(${p.basis})`).join(' · ')}`)
      const per = env.perceptual as { seconds: number; basis: string; lowerBound: boolean } | undefined
      if (per) why.push(`지각 지연 ${per.basis === 'measured' ? '실측' : '추정'} ${per.lowerBound ? '≥ ' : ''}${(per.seconds * 1000).toFixed(1)} ms`)
      why.push(`시계 짝 ${clock.n}개 · 표류 ${clock.ppm ?? '모름'} ppm · 흔들림 ${clock.jitterMs ?? '모름'} ms`)
      const reported = parts.some((p) => (p.id === 'base' || p.id === 'output') && p.s !== null)
      auto = (num(clock.n) ?? 0) >= L.pairsMin && clock.ppm !== null && reported ? 'PASS' : 'FAIL'
      if (!reported) why.push('장치가 baseLatency·outputLatency를 하나도 안 알려 줌')
      why.push('귀까지 왕복(마이크 되받기)은 이 키트 밖 — 지각 지연은 "추정"으로 남음(정직)')
    } else why.push('env·clock 기록 없음')
    out.push(finish('CW-403', auto, why, manual))
  }
  { // CW-404: 부하에서 정직한 상태
    const why: string[] = []
    let auto: Grade = 'NO-DATA'
    if (stress) {
      const h = stress.honest as N
      why.push(`트랙 ${stress.tracks}개 · ${stress.seconds}초 · 놓침 +${stress.missed} 늦음 +${stress.late} · 상태 줄 놓침 ${h.shownMissed}=보고 ${h.reportMissed} · 화면 최대 멈춤 ${(stress.frames as N).max} ms · 끝 상태 ${stress.policyEnd}`)
      const honest = h.shownMissed === h.reportMissed && h.shownLate === h.reportLate
      auto = honest && (num((stress.frames as N).max) ?? Infinity) < L.uiAlive && stress.policyEnd === 'running' ? 'PASS' : 'FAIL'
    } else why.push('stress 기록 없음')
    out.push(finish('CW-404', auto, why, manual))
  }
  { // CW-406: 뽑기·다시 꽂기
    const why: string[] = []
    let auto: Grade = 'NO-DATA'
    if (hot) {
      const ev = (hot.events as { kind: string; policy: string; devices?: Record<string, number> | null }[]) ?? []
      const changes = ev.filter((e) => e.kind === 'devicechange' || e.kind === 'midi').length
      why.push(`${hot.seconds}초 · 장치 바뀜 ${changes}번 · MIDI ${hot.midiAvailable ? '있음' : '없음(권한·장치)'} · 끝 소리 상태 ${ev.at(-1)?.policy}`)
      auto = changes >= 2 ? (ev.at(-1)?.policy === 'running' ? 'PASS' : 'FAIL') : 'NO-DATA'
      if (changes < 2) why.push('뽑기와 다시 꽂기가 둘 다 기록되지 않음 — 다시 하기')
    } else why.push('hotplug 기록 없음')
    out.push(finish('CW-406', auto, why, manual))
  }
  { // CW-407: 장시간 포착의 빠짐(0.25초 이하 포함)·메모리
    const why: string[] = []
    let auto: Grade = 'NO-DATA'
    if (play) {
      const f = play.frames as N, sec = num(play.seconds) ?? 0, slope = num(play.heapSlopeMBperMin)
      why.push(`${sec}초 · 바퀴 ${f.n}개 · 간격 p50 ${f.p50} p95 ${f.p95} 최대 ${f.max} ms · 50ms 넘음 ${f.over50} · 100ms 넘음 ${f.over100} · 250ms 넘음 ${f.over250} · 힙 기울기 ${slope ?? '모름'} MB/분`)
      why.push('측정한 것: 결과 기록이 한 칸씩 쓰이는 화면 바퀴의 간격(기록 자체가 아니라 그 박자) — 빠짐 수를 숨기지 않고 셈')
      auto = sec < L.longMin ? 'NO-DATA' : slope !== null && slope > L.heapSlope ? 'FAIL' : 'PASS'
      if (sec < L.longMin) why.push(`장시간(${L.longMin}초) 측정 아님 — 재생 분을 10 이상으로`)
    } else why.push('play 기록 없음')
    out.push(finish('CW-407', auto, why, manual))
  }
  out.push(appliedVerdict('PD-12'))
  return out
}

if (process.argv[1]?.endsWith('audio-verdict.ts')) {
  const [dir, ...rest] = process.argv.slice(2)
  if (!dir) { console.error('사용법: node tools/audio-verdict.ts <audio-kit/out 폴더> [--json]'); process.exit(2) }
  const { lines, manual } = readOut(resolve(dir))
  const v = judgeAudio(lines, manual)
  if (rest.includes('--json')) console.log(JSON.stringify(v, null, 1))
  else for (const x of v) { console.log(`${x.id.padEnd(7)} ${x.grade}`); for (const w of x.why) console.log(`        ${w}`); for (const m of x.manual) console.log(`        [사람 확인 필요] ${m}`) }
  process.exit(v.some((x) => x.grade === 'FAIL') ? 1 : 0)
}
