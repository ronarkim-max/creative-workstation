/**
 * AUDIO-KIT-01 — 앱 안 '오디오 장치 측정'(실기기 시험 기록 CW_DEVICE_LOG가 켜진 실행본에서만). 실제 AudioContext·처리기에서 숫자를 모아
 * 단계마다 시험 기록(deviceNote)에 한 줄씩 남긴다. 계산은 loop/audio-probe.ts, 판정은 tools/audio-verdict.ts.
 *   env     장치 보고값(표본률·baseLatency·outputLatency·블록 크기) + 지연 부품(CW-403 · 설계/보고/실측/모름 구분)
 *   clock   getOutputTimestamp 짝 → 두 시계 표류·흔들림(CW-403)
 *   play    예시 음악 N분: 놓침·늦음·넘침·건너뜀(xrun) · JS 힙·샘플 메모리 · 처리기 적용 목표=실제 샘플(CW-108·CW-402·PD-12) · 화면 바퀴 간격(CW-407)
 *   stress  트랙을 늘린 무거운 음악: 부하에서 상태 줄이 놓침을 정직하게 보이나 · 화면이 살아 있나(CW-404)
 *   flood   재생 중 갱신 1000번 폭주: 마지막 값이 닿나 · 화면 멈춤 · 소리 놓침(CW-401)
 *   hotplug (따로 단추) 장치를 뽑고 다시 꽂는 동안 장치 수 변화·소리 상태(CW-406 — 뽑고 꽂기는 사람)
 * 남기는 것: 숫자·상태 글·장치 **개수**뿐(장치 이름·ID·소리 내용은 남기지 않음). 재생은 앱 예시 음악(사용자 작품을 바꾸지 않음 — 측정 뒤 멈춤).
 */
import { musicExample } from '../model/music-examples.ts'
import type { MusicSection } from '../model/music.ts'
import { appliedExactness, clockDrift, deviceCounts, floodSummary, frameGaps, loadSummary, type HealthSample, type TsPair } from '../loop/audio-probe.ts'
import type { MusicTransport } from './music-transport.ts'

export interface ProbeIO {
  transport: MusicTransport
  note(x: object): Promise<unknown>
  /** 진행 글(화면) */
  status(s: string): void
  sleep?(ms: number): Promise<void>
}
const wait = (io: ProbeIO, ms: number) => (io.sleep ? io.sleep(ms) : new Promise<void>((r) => setTimeout(r, ms)))
const heapMB = (): number | null => { const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory; return m ? m.usedJSHeapSize / (1024 * 1024) : null }

function newIds(): (p: string) => string { let n = 0; return (p) => `${p}-probe-${++n}` }
/** 측정용 음악: 앱 예시(사용자 작품 아님) — 무겁게(stress)는 예시를 여러 번 이어 붙여 트랙을 늘림(트랙 상한 안) */
export function probeMusic(heavy = 1): MusicSection {
  const id = newIds()
  const m = musicExample('drums-fm', id)
  for (let i = 1; i < heavy && m.tracks.length < 60; i++) m.tracks.push(...musicExample('poly-filter', id).tracks)
  return m
}

/** rAF 시각 모으기 — 멈추면 배열을 돌려줌 */
function frames(): { stop(): number[] } {
  const ts: number[] = []
  let on = true
  const tick = (t: number) => { if (!on) return; ts.push(t); requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  return { stop: () => { on = false; return ts } }
}
function sample(t: MusicTransport, t0: number): HealthSample {
  const h = t.health()
  return { t: (performance.now() - t0) / 1000, ...h.load, policy: h.policy, heapMB: heapMB(), sampleMB: h.memory.sampleBytes / (1024 * 1024) }
}

export interface ProbeOptions { playMinutes: number; clockSeconds?: number; stressSeconds?: number; floodCount?: number }

export async function runAudioProbe(io: ProbeIO, o: ProbeOptions): Promise<{ ok: boolean; phases: string[]; failed?: string }> {
  const t = io.transport, done: string[] = []
  const run = `${Date.now().toString(36)}`
  try {
    // play 먼저 켜 장치를 엶(env는 열린 장치의 보고값이 필요)
    io.status('장치 열기…')
    await t.play(probeMusic(1))
    if (t.state !== 'playing' || !t.ctx) { await io.note({ audio: 'env', run, failed: t.error || '소리를 켜지 못함' }); return { ok: false, phases: done, failed: t.error || '소리를 켜지 못함' } }
    const ctx = t.ctx as AudioContext & { renderQuantumSize?: number }
    await wait(io, 500)
    const h0 = t.health()
    await io.note({ audio: 'env', run, sampleRate: ctx.sampleRate, baseLatency: ctx.baseLatency ?? null, outputLatency: (ctx as AudioContext & { outputLatency?: number }).outputLatency ?? null, quantum: ctx.renderQuantumSize ?? 128, state: ctx.state,
      parts: h0.latency.parts.map((p) => ({ id: p.id, s: p.seconds, basis: p.basis })), perceptual: h0.latency.perceptual })
    done.push('env')

    io.status('시계 짝 재는 중…')
    const pairs: TsPair[] = []
    const cs = o.clockSeconds ?? 10
    for (let i = 0; i < cs * 4; i++) { try { const ts = ctx.getOutputTimestamp?.(); if (ts && typeof ts.contextTime === 'number' && typeof ts.performanceTime === 'number' && ts.performanceTime > 0) pairs.push({ ctx: ts.contextTime, perf: ts.performanceTime / 1000 }) } catch { /* 없음 = 모름 */ } await wait(io, 250) }
    await io.note({ audio: 'clock', run, ...clockDrift(pairs) })
    done.push('clock')

    io.status(`예시 음악 ${o.playMinutes}분 재생하며 재는 중…`)
    const t0 = performance.now(), ss: HealthSample[] = [sample(t, t0)], fr = frames()
    const appliedFrom = t.applied.length
    const endAt = t0 + o.playMinutes * 60_000
    let nextNote = t0 + 60_000
    while (performance.now() < endAt) {
      await wait(io, 1000)
      ss.push(sample(t, t0))
      if (performance.now() >= nextNote) { nextNote += 60_000; io.status(`재생 측정 ${Math.round((performance.now() - t0) / 60000)}/${o.playMinutes}분`) }
      if (t.state !== 'playing') break
    }
    const gaps = frameGaps(fr.stop())
    await io.note({ audio: 'play', run, ...loadSummary(ss), applied: appliedExactness(t.applied.slice(appliedFrom)), frames: gaps, state: t.state })
    done.push('play')

    io.status('부하 걸기(트랙을 늘린 음악)…')
    const s0 = performance.now(), sb: HealthSample[] = [sample(t, s0)], fr2 = frames()
    t.update(probeMusic(6))
    const se = s0 + (o.stressSeconds ?? 20) * 1000
    while (performance.now() < se) { await wait(io, 500); sb.push(sample(t, s0)) }
    const shown = t.health().load, rep = t.report
    await io.note({ audio: 'stress', run, ...loadSummary(sb), frames: frameGaps(fr2.stop()), tracks: t.current?.tracks.length ?? 0,
      honest: { shownMissed: shown.missed, reportMissed: rep?.missed ?? null, shownLate: shown.late, reportLate: rep?.late ?? null }, policyEnd: t.health().policy })
    done.push('stress')

    io.status('갱신 폭주…')
    const base = probeMusic(1)
    t.update(base)
    await wait(io, 500)
    const before = t.health().load, fr3 = frames(), n = o.floodCount ?? 1000, f0 = performance.now()
    let last = 0
    for (let i = 0; i < n; i++) {
      last = -24 + (i % 25) // 트랙 0 음량(dB) — 끝값이 닿았는지 봄
      const m = { ...base, tracks: base.tracks.map((tr, k) => (k === 0 ? { ...tr, mix: { ...tr.mix, gain: last } } : tr)) }
      t.update(m)
      if (i % 50 === 49) await wait(io, 0) // 화면이 숨 쉴 틈(실제 입력 장치 이벤트처럼 쪼개져 옴)
    }
    const fms = performance.now() - f0
    await wait(io, 1000)
    const after = t.health().load
    await io.note({ audio: 'flood', run, ...floodSummary({ sent: n, ms: fms, finalExpected: last, finalSeen: t.current?.tracks[0]?.mix.gain ?? null, uiGaps: fr3.stop(), missedDelta: after.missed - before.missed, lateDelta: after.late - before.late }) })
    done.push('flood')
    return { ok: true, phases: done }
  } catch (e) {
    const failed = e instanceof Error ? e.message : String(e)
    await io.note({ audio: 'error', run, phases: done, failed: failed.slice(0, 200) }).catch(() => undefined)
    return { ok: false, phases: done, failed }
  } finally { t.stop() }
}

/** CW-406: 사람이 장치를 뽑았다가 다시 꽂는 동안(기본 60초) 장치 수 바뀜·소리 상태를 기록 — 장치 이름은 남기지 않음 */
export async function runHotplugWatch(io: ProbeIO, seconds = 60): Promise<{ changes: number }> {
  const md = navigator.mediaDevices
  const count = async () => { try { return deviceCounts(await md.enumerateDevices()) } catch { return null } }
  let midi: { inputs: { size: number }; outputs: { size: number }; onstatechange: unknown } | null = null
  try { midi = await (navigator as Navigator & { requestMIDIAccess?: () => Promise<typeof midi> }).requestMIDIAccess?.() ?? null } catch { midi = null }
  const t = io.transport
  if (t.state !== 'playing') await t.play(probeMusic(1)).catch(() => undefined)
  const events: { t: number; kind: string; devices?: Record<string, number> | null; midi?: [number, number]; policy: string }[] = []
  const t0 = performance.now()
  const push = async (kind: string) => events.push({ t: Math.round(performance.now() - t0), kind, devices: await count(), midi: midi ? [midi.inputs.size, midi.outputs.size] : undefined, policy: t.health().policy })
  await push('start')
  const onDev = () => void push('devicechange')
  md?.addEventListener?.('devicechange', onDev)
  if (midi) (midi as { onstatechange: unknown }).onstatechange = () => void push('midi')
  let lastPolicy = t.health().policy
  const end = t0 + seconds * 1000
  while (performance.now() < end) {
    await wait(io, 250)
    const p = t.health().policy
    if (p !== lastPolicy) { lastPolicy = p; await push('policy') }
    io.status(`장치를 뽑았다가 다시 꽂아 주세요 · 남은 ${Math.ceil((end - performance.now()) / 1000)}초 · 바뀜 ${events.length - 1}`)
  }
  md?.removeEventListener?.('devicechange', onDev)
  await push('end')
  t.stop()
  await io.note({ audio: 'hotplug', seconds, midiAvailable: !!midi, events: events.slice(0, 20) }) // 시험 기록 한 줄 상한(4000자) 안
  return { changes: events.filter((e) => e.kind !== 'start' && e.kind !== 'end').length }
}
