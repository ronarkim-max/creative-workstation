/**
 * REF-ATTACH-01(#111) 갈래 B — 영상 근거. 시간 표시를 붙인 프레임에서 움직임·떨림 주기·장면 전환을, 소리 트랙에서 소리 시작점·박자를 잰다.
 * - 구간 근거(span): 기본은 2초 창(1초 간격) + 영상 전체 + 사람이 프롬프트에 적은 구간(deps.spans — 예: 4~10초)을 그대로.
 * - 계산은 순수 함수(회색 프레임·소리 표본 입력 — Node 단위 시험) · 브라우저 프레임 뽑기(extractFrames)·소리 해독(decodeAudio)만 따로.
 * - 떨림 주기: 밝기 무게중심(x·y)의 시간 신호를 자기상관 — 일정한 흔들림이면 그 주기가 뚜렷하게 나옴(strength). 프레임 차 에너지는 '얼마나 움직이나'.
 * 읽지 않는 것: 움직이는 것이 무엇인지(물체 알아보기) · 소리의 음높이·악기(모델 필요).
 */
import type { Evidence, RefAttachment, TimeSpan } from './ref-evidence.ts'

export const VIDEO_FPS = 12
export const VIDEO_MAX_SEC = 60
export const VIDEO_SIDE = 64

export interface GrayFrame { t: number; w: number; h: number; g: Float32Array }

/** 프레임 사이 차 에너지(0..1, 픽셀 평균 절댓값) — 프레임 i는 i-1과의 차(첫 프레임 0) */
export function motionEnergy(fr: readonly GrayFrame[]): number[] {
  return fr.map((f, i) => {
    if (!i) return 0
    const p = fr[i - 1]!.g; let s = 0
    for (let k = 0; k < f.g.length; k++) s += Math.abs(f.g[k]! - p[k]!)
    return s / f.g.length
  })
}

/** 밝기 무게중심(0..1) */
export function centroids(fr: readonly GrayFrame[]): { x: number[]; y: number[] } {
  const x: number[] = [], y: number[] = []
  for (const f of fr) {
    let s = 0, sx = 0, sy = 0
    for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { const v = f.g[j * f.w + i]!; s += v; sx += v * (i + 0.5) / f.w; sy += v * (j + 0.5) / f.h }
    x.push(s ? sx / s : 0.5); y.push(s ? sy / s : 0.5)
  }
  return { x, y }
}

/**
 * 자기상관으로 주기(표본 수) — 평균을 뺀 뒤 정규화 자기상관의 첫 봉우리(지연 2 ~ n/2). 봉우리 = 앞뒤보다 크고 0.2 이상.
 * 신호가 거의 평평하면(분산 ≈ 0) null.
 */
export function periodOf(sig: readonly number[]): { lag: number; strength: number } | null {
  const n = sig.length; if (n < 6) return null
  const m = sig.reduce((a, b) => a + b, 0) / n, d = sig.map((v) => v - m)
  const v0 = d.reduce((a, b) => a + b * b, 0); if (v0 < 1e-9 * n) return null
  const r = (lag: number) => { let s = 0; for (let i = 0; i + lag < n; i++) s += d[i]! * d[i + lag]!; return s / v0 * (n / (n - lag)) }
  const maxLag = Math.floor(n / 2), rs = Array.from({ length: maxLag + 2 }, (_, l) => (l <= maxLag ? r(l) : -1))
  for (let l = 2; l <= maxLag; l++) if (rs[l]! > rs[l - 1]! && rs[l]! >= rs[l + 1]! && rs[l]! >= 0.2) {
    // 둘레 세 점 포물선으로 지연을 조금 더 곱게
    const a = rs[l - 1]!, b = rs[l]!, c = rs[l + 1]!, den = a - 2 * b + c, off = den ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)) : 0
    return { lag: l + off, strength: Math.min(1, b) }
  }
  return null
}

/** 장면 전환: 차 에너지가 그 영상 중앙값의 6배를 넘고 0.12 이상인 프레임 시각 */
export function sceneCuts(fr: readonly GrayFrame[], e = motionEnergy(fr)): number[] {
  const sorted = [...e].sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)] ?? 0
  return fr.filter((_, i) => i > 0 && e[i]! >= 0.12 && e[i]! > med * 6).map((f) => +f.t.toFixed(3))
}

const fmtT = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(s % 1 ? 1 : 0).padStart(s % 1 ? 4 : 2, '0')}`

/** 구간 하나의 움직임·주기 근거 둘(구간 안 프레임이 6장보다 적으면 없음) */
function spanEvidence(a: RefAttachment, fr: readonly GrayFrame[], e: readonly number[], span: TimeSpan, fps: number, tag: string): Evidence[] {
  const idx = fr.map((f, i) => [f, i] as const).filter(([f]) => f.t >= span.from - 1e-6 && f.t <= span.to + 1e-6).map(([, i]) => i)
  if (idx.length < 6) return []
  const sub = idx.map((i) => fr[i]!), en = idx.map((i) => e[i]!).slice(1), mean = en.reduce((p, q) => p + q, 0) / Math.max(1, en.length)
  const c = centroids(sub), px = periodOf(c.x), py = periodOf(c.y), pe = periodOf(en)
  // 자리 흔들림(무게중심)을 먼저 — 흔들림의 세기(|속도|)는 주기의 절반에서 되풀이되므로, 자리 신호가 뚜렷하지 않을 때만 세기 신호를 씀
  const pos = [px && { ...px, axis: 'x' as const }, py && { ...py, axis: 'y' as const }].filter((p): p is NonNullable<typeof p> => !!p).sort((p, q) => q.strength - p.strength)[0]
  const best = pos && pos.strength >= 0.4 ? pos : pe ? { ...pe, axis: 'energy' as const } : pos
  const sp = `${fmtT(span.from)}–${fmtT(span.to)}`, out: Evidence[] = [
    { id: `${a.id}:motion:${tag}`, attachmentId: a.id, feature: 'motion', grade: 'measured', span, method: `프레임 차 에너지(${VIDEO_SIDE}px 회색 · 초당 ${fps}장)`,
      summary: `${sp} 움직임 평균 ${mean.toFixed(3)}`, data: { energy: en.map((v) => +v.toFixed(4)), mean: +mean.toFixed(4), fps } },
  ]
  if (best) {
    const seconds = best.lag / fps
    out.push({ id: `${a.id}:period:${tag}`, attachmentId: a.id, feature: 'period', grade: 'measured', span,
      method: best.axis === 'energy' ? '움직임 에너지 자기상관' : `밝기 무게중심 ${best.axis} 자기상관`,
      summary: `${sp} 반복·떨림 주기 ${seconds.toFixed(2)}초(뚜렷함 ${best.strength.toFixed(2)} · ${best.axis === 'energy' ? '움직임 세기' : best.axis === 'x' ? '가로' : '세로'} 흔들림)`,
      data: { seconds: +seconds.toFixed(4), strength: +best.strength.toFixed(3), axis: best.axis } })
  }
  return out
}

/** 순수: 프레임 → 영상 근거(전체 + 2초 창 + 사람이 적은 구간) */
export function videoEvidence(a: RefAttachment, fr: readonly GrayFrame[], duration: number, fps = VIDEO_FPS, spans: readonly TimeSpan[] = []): Evidence[] {
  const e = motionEnergy(fr), out: Evidence[] = []
  const end = fr.length ? fr[fr.length - 1]!.t : 0
  out.push(...spanEvidence(a, fr, e, { from: 0, to: end }, fps, 'all'))
  const cuts = sceneCuts(fr, e)
  out.push({ id: `${a.id}:cuts`, attachmentId: a.id, feature: 'scene-cut', grade: 'measured', span: { from: 0, to: end }, method: '프레임 차 에너지 급변(중앙값 6배·0.12 이상)',
    summary: cuts.length ? `장면 전환 ${cuts.length}번: ${cuts.slice(0, 6).map(fmtT).join(', ')}` : '장면 전환 없음', data: { times: cuts } })
  for (let s = 0; s + 2 <= end + 1e-6; s += 1) out.push(...spanEvidence(a, fr, e, { from: s, to: s + 2 }, fps, `w${s}`))
  for (const sp of spans) {
    const span = { from: Math.max(0, sp.from), to: Math.min(end, sp.to) }
    if (span.to - span.from >= 0.5) out.push(...spanEvidence(a, fr, e, span, fps, `ask${span.from}-${span.to}`))
  }
  if (duration > end + 1 / fps + 1e-6) out.push({ id: `${a.id}:clipped`, attachmentId: a.id, feature: 'motion', grade: 'measured', method: '길이 상한', summary: `앞 ${end.toFixed(1)}초만 읽음(전체 ${duration.toFixed(1)}초)`, data: { energy: [], mean: 0, readTo: end, duration } })
  return out
}

/** 순수: 소리 표본(한 채널) → 소리 시작점·박자 */
export function audioEvidence(a: RefAttachment, x: Float32Array, sr: number, spans: readonly TimeSpan[] = []): Evidence[] {
  const hop = 512, win = 1024, env: number[] = []
  for (let i = 0; i + win <= x.length; i += hop) { let s = 0; for (let k = 0; k < win; k++) s += x[i + k]! * x[i + k]!; env.push(Math.sqrt(s / win)) }
  const flux = env.map((v, i) => (i ? Math.max(0, v - env[i - 1]!) : 0))
  const peak = Math.max(1e-9, ...flux), dt = hop / sr, onsets: number[] = []
  const thr = Math.max(0.15 * peak, 1e-4)
  let last = -1
  for (let i = 1; i < flux.length - 1; i++) if (flux[i]! >= thr && flux[i]! >= flux[i - 1]! && flux[i]! > flux[i + 1]! && i * dt - last > 0.08) { onsets.push(+(i * dt).toFixed(3)); last = i * dt }
  const out: Evidence[] = []
  const dur = x.length / sr
  out.push({ id: `${a.id}:onsets`, attachmentId: a.id, feature: 'onsets', grade: 'measured', span: { from: 0, to: dur }, method: `소리 세기 증가(창 ${win} · 간격 ${hop})`,
    summary: onsets.length ? `소리 시작점 ${onsets.length}개(처음: ${onsets.slice(0, 5).map((t) => t.toFixed(2)).join(', ')}초)` : '뚜렷한 소리 시작점 없음', data: { times: onsets } })
  const tempo = (ts: readonly number[]) => {
    if (ts.length < 4) return null
    const iv = ts.slice(1).map((t, i) => t - ts[i]!).filter((d) => d > 0.2 && d < 2).sort((p, q) => p - q)
    if (iv.length < 3) return null
    const med = iv[Math.floor(iv.length / 2)]!, near = iv.filter((d) => Math.abs(d - med) / med < 0.12).length / iv.length
    let bpm = 60 / med; while (bpm < 60) bpm *= 2; while (bpm > 200) bpm /= 2
    return { bpm: +bpm.toFixed(1), confidence: +near.toFixed(2) }
  }
  const all = tempo(onsets)
  if (all) out.push({ id: `${a.id}:tempo`, attachmentId: a.id, feature: 'audio-tempo', grade: 'measured', span: { from: 0, to: dur }, method: '소리 시작점 간격 중앙값', summary: `박자 약 ${all.bpm} BPM(고른 정도 ${all.confidence})`, data: all })
  for (const sp of spans) {
    const t = tempo(onsets.filter((o) => o >= sp.from && o <= sp.to))
    if (t) out.push({ id: `${a.id}:tempo:ask${sp.from}-${sp.to}`, attachmentId: a.id, feature: 'audio-tempo', grade: 'measured', span: sp, method: '구간 안 소리 시작점 간격 중앙값', summary: `${fmtT(sp.from)}–${fmtT(sp.to)} 박자 약 ${t.bpm} BPM`, data: t })
  }
  return out
}

/** 브라우저: 영상 → 시간 표시 회색 프레임(seek). signal이 멈추면 AbortError */
export async function extractFrames(file: Blob, signal: AbortSignal, fps = VIDEO_FPS, maxSec = VIDEO_MAX_SEC, side = VIDEO_SIDE): Promise<{ frames: GrayFrame[]; duration: number }> {
  const url = URL.createObjectURL(file), v = document.createElement('video')
  v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url
  const wait = (ev: string) => new Promise<void>((ok, bad) => {
    const done = () => { v.removeEventListener(ev, done); v.removeEventListener('error', fail); ok() }
    const fail = () => { v.removeEventListener(ev, done); bad(new Error(`영상을 해독할 수 없음${v.error ? ` (코드 ${v.error.code})` : ''}`)) }
    v.addEventListener(ev, done); v.addEventListener('error', fail)
  })
  try {
    await wait('loadeddata')
    const duration = Number.isFinite(v.duration) ? v.duration : 0
    if (!duration || !v.videoWidth) throw new Error('영상 길이·크기를 읽을 수 없음')
    const s = side / Math.max(v.videoWidth, v.videoHeight), w = Math.max(4, Math.round(v.videoWidth * s)), h = Math.max(4, Math.round(v.videoHeight * s))
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = cv.getContext('2d', { willReadFrequently: true })!
    const frames: GrayFrame[] = [], end = Math.min(duration, maxSec), last = Math.max(0, duration - 1e-3)
    for (let k = 0; k * (1 / fps) <= end + 1e-9; k++) {
      if (signal.aborted) throw new DOMException('취소됨', 'AbortError')
      const t = Math.min(k / fps, last)
      v.currentTime = t; await wait('seeked')
      ctx.drawImage(v, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h)
      for (let i = 0; i < w * h; i++) g[i] = (0.2126 * d[i * 4]! + 0.7152 * d[i * 4 + 1]! + 0.0722 * d[i * 4 + 2]!) / 255
      frames.push({ t: +(k / fps).toFixed(4), w, h, g })
    }
    return { frames, duration }
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url) }
}

/** 브라우저: 영상 안 소리 → 한 채널 표본(없거나 못 읽으면 null) */
export async function decodeAudio(file: Blob, maxSec = VIDEO_MAX_SEC): Promise<{ x: Float32Array; sr: number } | null> {
  const AC = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext
  if (!AC) return null
  try {
    const ctx = new AC(1, 44100, 44100), buf = await ctx.decodeAudioData(await file.arrayBuffer())
    const n = Math.min(buf.length, Math.round(maxSec * buf.sampleRate)), x = new Float32Array(n)
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i]! += d[i]! / buf.numberOfChannels }
    return { x, sr: buf.sampleRate }
  } catch { return null }
}

export const VIDEO_NOT_READ = ['움직이는 것이 무엇인지(물체 알아보기 — 모델이 필요)', '소리의 음높이·악기(모델이 필요)']
