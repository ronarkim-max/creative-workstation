/**
 * AI-ATTACH-01(사용자 2026-11-20 23:03 "맨 처음에 내가 말로 클로드한테 지시하는 거 말고 이미 있는 프로젝트라던가 사진이나 영상 같은 거를
 * 따로 첨부해가지고 클로드한테 설명을 해주면은 그걸 보고서 작업할 수 있게 만드는 기능도 추가를 해줘"):
 * 시작 화면 '만들게 하기'에 붙이는 파일들. 고르기는 데스크톱 열기 창(사본만 · 화면은 경로를 모름 — desktop/ai-attach.cjs).
 * 화면이 하는 일 — AI가 **볼 수 있게** 바꾸기:
 *  - 사진: 긴 변 1568px 이하 PNG 한 장(AI가 Read로 직접 봄)
 *  - 영상: 같은 간격 장면 3~8장(PNG) + 길이·크기(브라우저가 푸는 코덱만 — 못 풀면 이유를 그대로 적음)
 *  - 소리: 앱이 **측정**한 사실(길이·피크·RMS·밝기·박 추정 — 추정은 추정이라고) + 파형·세기 그림 한 장
 *  - .blend: 첫 짓기가 그 장면을 앱 안 Blender에 연다(ai-first-scene.ts) → AI는 Blender MCP로 읽고 고침
 *  - 패치·글(.maxpat·.pd·.json 등): 그대로(AI가 Read로 읽음) · 그 밖의 프로젝트 파일: 이름·크기만 + 사본(읽을 수 있으면 AI가 읽음)
 * 원본은 건드리지 않는다. 첨부는 작품 데이터가 아니다(첫 짓기의 참고 자료 — 이 창 동안만 목록에 남음).
 */
import { useSyncExternalStore } from 'react'

export type AttachKind = 'image' | 'video' | 'audio' | 'blend' | 'text' | 'project' | 'other'
export interface AttachItem { id: string; name: string; kind: AttachKind; bytes: number; frames: number; note: string }
export type AttachState = AttachItem & { prep: 'ready' | 'working' | 'failed'; why?: string }

export const KIND_LABEL: Record<AttachKind, string> = { image: '사진', video: '영상', audio: '소리', blend: 'Blender', text: '패치·글', project: '프로젝트', other: '파일' }

/** 영상 장면을 뽑을 시각(초): 길이에 따라 3~8장, 같은 간격(구간 가운데) */
export function frameTimes(duration: number): number[] {
  if (!(duration > 0) || !Number.isFinite(duration)) return [0]
  const n = Math.min(8, Math.max(3, Math.ceil(duration / 5)))
  return Array.from({ length: n }, (_, k) => Math.min(duration - 0.05, ((k + 0.5) / n) * duration)).map((t) => Math.max(0, t))
}

/** 긴 변을 max 이하로(비율 그대로, 정수) */
export function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h, 1))
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }
}

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity)
const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : '-∞')

/** 소리 측정(앱 계산): 길이 · 피크 · RMS · 16구간 세기 · 밝기(영교차율 → 대략 주파수) · 박 추정(세기 변화의 자기상관 — 추정) */
export function audioFacts(chans: readonly Float32Array[], sr: number): { text: string; envelope: number[] } {
  const n = chans[0]?.length ?? 0
  if (!n || !(sr > 0)) return { text: '소리: 빈 파일', envelope: [] }
  const mono = new Float32Array(n)
  for (const c of chans) for (let i = 0; i < n; i++) mono[i]! += c[i]! / chans.length
  let peak = 0, sum = 0, zc = 0
  for (let i = 0; i < n; i++) { const v = mono[i]!; const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; if (i && (mono[i - 1]! < 0) !== (v < 0)) zc++ }
  const rms = Math.sqrt(sum / n), dur = n / sr
  const seg = 16, envelope = Array.from({ length: seg }, (_, k) => {
    const a = Math.floor((k * n) / seg), b = Math.floor(((k + 1) * n) / seg); let s = 0
    for (let i = a; i < b; i++) s += mono[i]! * mono[i]!
    return Math.sqrt(s / Math.max(1, b - a))
  })
  // 박 추정: 10ms 창 세기의 증가분(onset) → 자기상관 최대(60~180 BPM)
  const hop = Math.max(1, Math.round(sr * 0.01)), frames = Math.floor(n / hop), on = new Float32Array(frames)
  let prev = 0
  for (let f = 0; f < frames; f++) { let s = 0; for (let i = f * hop; i < (f + 1) * hop; i++) s += Math.abs(mono[i]!); const e = s / hop; on[f] = Math.max(0, e - prev); prev = e }
  let best = 0, bestLag = 0
  const lo = Math.round(60 / 180 / 0.01), hi = Math.round(60 / 60 / 0.01)
  if (frames > hi * 3) for (let lag = lo; lag <= hi; lag++) { let s = 0; for (let f = lag; f < frames; f++) s += on[f]! * on[f - lag]!; if (s > best) { best = s; bestLag = lag } }
  const bpm = bestLag ? 60 / (bestLag * 0.01) : 0
  const bright = (zc / 2) / dur // 영교차율의 반 ≈ 주된 주파수(대략)
  const env = envelope.map((e) => fmt(db(e))).join(' ')
  return {
    envelope,
    text: `소리(앱이 측정): ${dur.toFixed(1)}초 · ${chans.length}채널 · ${sr}Hz · 피크 ${fmt(db(peak))} dBFS · RMS ${fmt(db(rms))} dBFS · 밝기(영교차) 약 ${Math.round(bright)}Hz${bpm ? ` · 박 추정 약 ${Math.round(bpm)} BPM(추정)` : ''} · 16구간 세기(dBFS): ${env}`,
  }
}

// ---------------------------------------------------------------- 상태(이 창 동안)
let items: AttachState[] = []
const subs = new Set<() => void>()
const jobs = new Map<string, Promise<void>>()
const emit = () => { items = [...items]; subs.forEach((f) => f()) }
const patch = (id: string, p: Partial<AttachState>) => { items = items.map((x) => (x.id === id ? { ...x, ...p } : x)); emit() }
type Bridge = { attachPick?: () => Promise<{ status: string; items: AttachItem[]; skipped?: string[] }>; attachRead?: (a: { id: string }) => Promise<Uint8Array>; attachDerived?: (a: { id: string; frames: Uint8Array[]; note?: string }) => Promise<unknown> }
const bridge = (): Bridge | undefined => (window as unknown as { creativeConnections?: Bridge }).creativeConnections

async function canvasPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'))
  if (!blob) throw new Error('그림을 PNG로 못 바꿨어요')
  return new Uint8Array(await blob.arrayBuffer())
}
function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); if (!g) throw new Error('그리기 칸을 못 만들었어요')
  return [c, g]
}
const mimeOf = (name: string, kind: AttachKind) => { const e = name.toLowerCase().split('.').pop() ?? ''; return kind === 'video' ? (e === 'webm' ? 'video/webm' : e === 'mov' ? 'video/quicktime' : 'video/mp4') : kind === 'image' ? (e === 'jpg' ? 'image/jpeg' : `image/${e}`) : `audio/${e === 'mp3' ? 'mpeg' : e}` }

async function prepImage(it: AttachItem, bytes: Uint8Array): Promise<{ frames: Uint8Array[]; note: string }> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: mimeOf(it.name, 'image') }))
  const s = fitSize(bmp.width, bmp.height, 1568), [c, g] = canvasOf(s.w, s.h)
  g.drawImage(bmp, 0, 0, s.w, s.h)
  return { frames: [await canvasPng(c)], note: `사진 ${bmp.width}×${bmp.height}` }
}

async function prepVideo(it: AttachItem, bytes: Uint8Array): Promise<{ frames: Uint8Array[]; note: string }> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeOf(it.name, 'video') }))
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url
  try {
    await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('이 영상 형식(코덱)을 앱이 못 풀어요 — mp4(H.264)·webm이면 돼요')); setTimeout(() => rej(new Error('영상을 여는 데 너무 오래 걸려요')), 30000) })
    const s = fitSize(v.videoWidth, v.videoHeight, 1280), frames: Uint8Array[] = []
    const [c, g] = canvasOf(s.w, s.h), times = frameTimes(v.duration)
    for (const t of times) {
      await new Promise<void>((res, rej) => { v.onseeked = () => res(); v.onerror = () => rej(new Error('영상을 넘기지 못했어요')); v.currentTime = t })
      g.drawImage(v, 0, 0, s.w, s.h); frames.push(await canvasPng(c))
    }
    return { frames, note: `영상 ${v.duration.toFixed(1)}초 · ${v.videoWidth}×${v.videoHeight} · 장면 ${frames.length}장(${times.map((t) => `${t.toFixed(1)}초`).join(', ')})` }
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load() }
}

async function prepAudio(_it: AttachItem, bytes: Uint8Array): Promise<{ frames: Uint8Array[]; note: string }> {
  const ctx = new OfflineAudioContext(1, 1, 44100)
  const buf = await ctx.decodeAudioData(bytes.slice().buffer as ArrayBuffer)
  const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i))
  const facts = audioFacts(chans, buf.sampleRate)
  // 파형(위) + 16구간 세기(아래) 그림 — AI가 소리의 모양을 '볼' 수 있게(측정값으로 그림)
  const W = 1200, H = 320, [c, g] = canvasOf(W, H), mono = chans[0]!, n = mono.length
  g.fillStyle = '#101216'; g.fillRect(0, 0, W, H); g.strokeStyle = '#7fc4ff'; g.beginPath()
  for (let x = 0; x < W; x++) { const a = Math.floor((x * n) / W), b = Math.max(a + 1, Math.floor(((x + 1) * n) / W)); let lo = 0, hi = 0; for (let i = a; i < b; i++) { const v = mono[i]!; if (v < lo) lo = v; if (v > hi) hi = v } g.moveTo(x + 0.5, 110 - hi * 100); g.lineTo(x + 0.5, 110 - lo * 100) }
  g.stroke(); g.fillStyle = '#ffc478'
  facts.envelope.forEach((e, k) => { const h = Math.max(1, Math.min(1, (db(e) + 60) / 60) * 90); g.fillRect(k * (W / 16) + 2, H - 10 - h, W / 16 - 4, h) })
  g.fillStyle = '#dde'; g.font = '14px sans-serif'; g.fillText(`파형(위) · 16구간 세기 dBFS(아래) · ${buf.duration.toFixed(1)}초`, 10, 236)
  return { frames: [await canvasPng(c)], note: facts.text }
}

function prepare(it: AttachItem): Promise<void> {
  const b = bridge()
  if (!b?.attachRead || !b.attachDerived || !['image', 'video', 'audio'].includes(it.kind)) { patch(it.id, { prep: 'ready' }); return Promise.resolve() }
  patch(it.id, { prep: 'working' })
  const job = (async () => {
    try {
      const got: unknown = await b.attachRead!({ id: it.id })
      if (!(got instanceof Uint8Array)) throw new Error((got as { why?: string } | null)?.why ?? '첨부를 읽지 못했어요')
      const bytes = got
      const out = it.kind === 'image' ? await prepImage(it, bytes) : it.kind === 'video' ? await prepVideo(it, bytes) : await prepAudio(it, bytes)
      await b.attachDerived!({ id: it.id, frames: out.frames, note: out.note })
      patch(it.id, { prep: 'ready', frames: out.frames.length, note: out.note })
    } catch (e) {
      // 못 푼 이유를 AI에게도 그대로(파일 사본은 그래도 감) — 지어낸 설명을 넣지 않음
      const why = e instanceof Error ? e.message : String(e)
      await b.attachDerived!({ id: it.id, frames: [], note: `앱이 이 ${KIND_LABEL[it.kind]}을(를) 풀지 못했어요: ${why}` }).catch(() => undefined)
      patch(it.id, { prep: 'failed', why })
    }
  })()
  jobs.set(it.id, job)
  return job
}

export const attachments = {
  get: () => items,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  available: () => !!bridge()?.attachPick,
  /** 열기 창 → 목록에 더함(같은 파일은 한 번) · 돌려줌: 알릴 글(못 붙인 것) */
  async pick(): Promise<string | null> {
    const b = bridge(); if (!b?.attachPick) return '이 실행본은 파일을 붙일 수 없어요(데스크톱 앱에서만)'
    const r = await b.attachPick()
    if (r.status === 'error' && !r.items?.length) return (r as { why?: string }).why ?? '파일을 붙이지 못했어요'
    for (const it of r.items) if (!items.some((x) => x.id === it.id) && items.length < 12) { items = [...items, { ...it, prep: 'ready' }]; emit(); void prepare(it) }
    return r.skipped?.length ? `못 붙인 것: ${r.skipped.join(' · ')}` : null
  },
  remove(id: string) { items = items.filter((x) => x.id !== id); emit() },
  clear() { items = []; emit() },
  /** 준비(장면 뽑기 등)가 끝날 때까지 기다림 — 실패도 끝(이유가 AI에게 감) */
  async settle(): Promise<void> { await Promise.all(items.map((x) => jobs.get(x.id) ?? Promise.resolve())) },
  /** AI 부름에 보낼 목록(이름만) */
  forBuild: (): { id: string }[] => items.map((x) => ({ id: x.id })),
  /** 지시문에 붙일 한 줄 */
  line: (): string => (items.length ? `첨부 ${items.length}개를 꼭 보고 그것에서 출발해 지어 주세요: ${items.map((x) => `${x.name}(${KIND_LABEL[x.kind]})`).join(', ')}` : ''),
}

/** 첫 짓기가 열 .blend 첨부(여럿이면 첫 것) */
export function attachedBlend(): AttachState | null { return items.find((x) => x.kind === 'blend') ?? null }

export function useAttachments(): readonly AttachState[] { return useSyncExternalStore(attachments.subscribe, attachments.get, attachments.get) }
