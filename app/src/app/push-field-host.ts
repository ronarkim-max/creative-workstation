/**
 * #118 3단계 — 결과 화면의 장부(SimLive)에 꽂는 **WebGPU 실행기**. 노드 하나·세대 하나마다 GPU 상태(PushFieldGpu) 하나.
 *  - 장치는 비동기로 만든다: 준비되는 동안 'pending'(아무것도 안 돎 — 처음 상태 그대로) · 못 쓰면 'cpu'(이유 글 · 장부가 CPU로 돌림, 상한 1만).
 *  - 요약(반경 안 수)은 바퀴마다 4바이트만 비동기로 읽는다. 화면·소리 바퀴는 기다리지 않고 **마지막으로 받은 유효 값**을 쓴다.
 *    답에는 세대(gen)·단계 번호(tick)가 붙는다: 그 사이 count·seed가 바뀌었거나(새 세대) 노드가 지워졌으면 늦은 답은 버린다(stale).
 *  - 장치 손실: 이유를 남기고 CPU로 **처음부터 다시**(GPU에 있던 상태는 복구하지 않음 — 그렇다고 글로 말함).
 *  - 노드가 빠지거나 세대가 바뀌면 GPU 자원을 지운다(PushFieldGpu.counters로 확인).
 *  - 그리기 두 길: ① 캔버스 표시(WebGPU 캔버스 → 2D 결과 그림에 drawImage — CPU 복사 없음, 실제 GPU의 Chrome 기본) ②(대체) 캔버스 표시 뒤 장치를 잃는 기계
 *    (실측: 이 VM의 headless SwiftShader — 표시하면 "Device was destroyed"/"external Instance" 손실)에서는 한 번만 **GPU 상태를 다시 만들어(처음부터)**
 *    오프스크린 텍스처에 그린 작은 그림(가로 ≤ 512)을 비동기로 읽어 얹음 — 느리고 한두 장 늦음, 그렇다고 글로 말함(ASSUMPTION I118-DRAW-READBACK).
 *    그 뒤 또 잃으면 CPU로.
 * 정직: 소프트웨어 어댑터(SwiftShader)는 "실제 GPU 아님"으로 표시 — 표시 글은 loop/push-field.ts pushBackendLabel 하나.
 */
import type { NodeId } from '../model/types.ts'
import type { PushGpuHost, PushGpuStep, SimLive } from '../loop/sim-live.ts'
import { PUSH_CPU_MAX, pushBackendLabel, type PushFieldSettings } from '../loop/push-field.ts'
import { PushFieldGpu, probeWebGpu, type GpuProbe } from './push-field-gpu.ts'

let probing: Promise<GpuProbe> | null = null, probed: GpuProbe | null = null
/** 이 쪽(page)에서 WebGPU 캔버스 표시가 장치를 잃게 했나 — 그러면 그리기는 읽어 얹기(②) */
let presentBroken = false
export const PUSH_READBACK_MAX_W = 512
const probe = () => (probing ??= probeWebGpu().catch((e) => ({ ok: false, reason: `확인 실패: ${String(e)}` })).then((p) => (probed = p)))

interface Run { gen: number; gpu: PushFieldGpu | null; failed: string; note: string; reading: boolean; value?: number; valueTick?: number; canvas: HTMLCanvasElement | null; ctx: GPUCanvasContext | null; format: GPUTextureFormat | null; presented: boolean; pic: HTMLCanvasElement | null; picPending: boolean; picReady: boolean }

export class PushHost implements PushGpuHost {
  readonly runs = new Map<NodeId, Run>()
  /** stale = 버린 늦은 답·늦게 만들어진 장치 · reads = 받은 요약 · lost = 장치 손실 */
  readonly counters = { stale: 0, reads: 0, lost: 0 }
  /** 시험 손잡이: 요약 답을 일부러 늦춤(ms) — 늦어도 바퀴가 기다리지 않고 지난 세대 값이 안 섞이는지 */
  delayReadMs = 0
  /** 꽂힌 장부(시험 입구가 CPU 길 배열을 읽을 때) */
  book: SimLive | null = null

  step(id: NodeId, gen: number, s: PushFieldSettings, dt: number): PushGpuStep {
    const pr = probed
    if (!pr) { void probe(); return { backend: 'pending', label: `입자 ${s.count.toLocaleString()}개 · WebGPU 확인 중…` } }
    const cpu = (reason: string): PushGpuStep => ({ backend: 'cpu', label: pushBackendLabel({ kind: 'cpu', probe: { reason }, count: s.count, ran: Math.min(s.count, PUSH_CPU_MAX) }) })
    if (!pr.ok) return cpu(pr.reason)
    let r = this.runs.get(id)
    if (r && r.gen !== gen) { this.release(id); r = undefined }
    if (!r) r = this.start(id, gen, s, '')
    if (r.failed) return cpu(r.failed)
    const g = r.gpu
    if (!g) return { backend: 'pending', label: `입자 ${s.count.toLocaleString()}개 · WebGPU 장치 준비 중…${r.note ? ` · ${r.note}` : ''}` }
    if (g.lost) {
      if (r.presented && !presentBroken && !g.lostByTest) { // ② 캔버스 표시가 장치를 잃게 함 → 한 번만 다시 만들어 읽어 얹기로(처음부터)
        presentBroken = true; this.counters.lost++
        const why = `캔버스 표시 뒤 장치 손실(${g.lostReason || '이유 모름'}) — 그리기를 '그려서 읽어 얹기'로 바꿔 처음부터 다시`
        this.release(id); r = this.start(id, gen, s, why)
        return { backend: 'pending', restarted: true, label: `입자 ${s.count.toLocaleString()}개 · WebGPU 장치 다시 준비 중… · ${why}` }
      }
      r.failed = `GPU 장치 손실(${g.lostReason || '이유 모름'}) — CPU로 처음부터 다시`; this.counters.lost++
      g.destroy(); r.gpu = null
      return cpu(r.failed)
    }
    if (dt > 0) g.step(s, dt, 1)
    if (!r.reading) {
      r.reading = true
      const run = r
      void g.readInside().then((x) => new Promise<typeof x>((ok) => (this.delayReadMs > 0 ? setTimeout(() => ok(x), this.delayReadMs) : ok(x)))).then((x) => {
        run.reading = false
        if (this.runs.get(id) !== run || run.gen !== gen || !x) { this.counters.stale++; return } // 지난 세대·지운 노드의 늦은 답은 버림
        run.value = x.inside / Math.max(1, g.count); run.valueTick = x.tick; this.counters.reads++
      })
    }
    const draw = presentBroken ? ` · 그리기: 그려서 읽어 얹기(가로 ≤ ${PUSH_READBACK_MAX_W} · 느림 — 이 기계는 WebGPU 캔버스 표시가 안 됨)` : ''
    return { backend: 'webgpu', label: pushBackendLabel({ kind: 'webgpu', probe: pr, count: s.count, ran: s.count }) + draw + (r.note ? ` · ${r.note}` : ''), ...(r.value !== undefined ? { value: r.value, valueTick: r.valueTick! } : {}) }
  }

  private start(id: NodeId, gen: number, s: PushFieldSettings, note: string): Run {
      const run: Run = { gen, gpu: null, failed: '', note, reading: false, canvas: null, ctx: null, format: null, presented: false, pic: null, picPending: false, picReady: false }
      this.runs.set(id, run)
      void PushFieldGpu.create(s.count, s.seed, s.bound).then((m) => {
        if (this.runs.get(id) !== run) { m.gpu?.destroy(); this.counters.stale++; return } // 그사이 지워졌거나 세대가 바뀜
        if (m.gpu) run.gpu = m.gpu; else run.failed = m.probe.reason
      }, (e) => { if (this.runs.get(id) === run) run.failed = `장치 만들기 실패: ${String(e)}` })
      return run
  }

  /** 결과 화면에 그 노드의 GPU 입자를 그림. 돌려줌: 'gpu'(캔버스 표시) · 'gpu-read'(그려서 읽어 얹기) · false(못 그림) */
  paint(id: NodeId, ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number): 'gpu' | 'gpu-read' | false {
    const r = this.runs.get(id), g = r?.gpu
    if (!r || !g || g.lost) return false
    if (presentBroken) {
      const W = Math.max(1, Math.min(PUSH_READBACK_MAX_W, Math.round(w * dpr))), H = Math.max(1, Math.round(W * h / Math.max(1, w)))
      if (!r.picPending) {
        r.picPending = true
        g.setPointPx(1.2, W)
        void g.readDraw(W, H).then((res) => {
          r.picPending = false
          if (!res || this.runs.get(id) !== r) return
          const pic = r.pic ??= document.createElement('canvas')
          if (pic.width !== W || pic.height !== H) { pic.width = W; pic.height = H }
          const img = new ImageData(W, H)
          for (let y = 0; y < H; y++) img.data.set(res.px.subarray(y * res.row, y * res.row + W * 4), y * W * 4)
          pic.getContext('2d')?.putImageData(img, 0, 0); r.picReady = true
        })
      }
      if (r.picReady && r.pic) ctx.drawImage(r.pic, 0, 0, w, h)
      return 'gpu-read'
    }
    if (!r.canvas) {
      r.canvas = document.createElement('canvas')
      r.ctx = r.canvas.getContext('webgpu') as GPUCanvasContext | null
      if (!r.ctx) return false
      r.format = navigator.gpu.getPreferredCanvasFormat()
      r.ctx.configure({ device: g.device, format: r.format, alphaMode: 'premultiplied' })
    }
    const W = Math.max(1, Math.min(2048, Math.round(w * dpr))), H = Math.max(1, Math.min(2048, Math.round(h * dpr)))
    if (r.canvas.width !== W || r.canvas.height !== H) { r.canvas.width = W; r.canvas.height = H }
    r.presented = true
    g.setPointPx(1.6 * dpr, W)
    g.drawTo(r.ctx!.getCurrentTexture().createView(), r.format!)
    ctx.drawImage(r.canvas, 0, 0, w, h)
    return 'gpu'
  }

  /**
   * 고르기(#118 남은 일): 그 노드의 GPU 상태에서 클립 좌표 (cx, cy)·반경 안 가장 가까운 입자 하나 — **그 조각만** 비동기로 읽음(바퀴를 막지 않음).
   * 답에 세대(gen)·단계 번호(tick)를 붙임. 그 사이 세대가 바뀌었거나 노드가 지워졌으면 null(늦은 답 — stale로 셈).
   */
  async pick(id: NodeId, gen: number, cx: number, cy: number, rx: number, ry: number): Promise<{ id: number; pos: [number, number, number]; vel: [number, number, number]; tick: number } | null> {
    const r = this.runs.get(id), g = r?.gpu
    if (!r || !g || g.lost || r.gen !== gen) return null
    const res = await g.pick(cx, cy, rx, ry)
    if (this.runs.get(id) !== r || r.gen !== gen) { this.counters.stale++; return null }
    return res?.hit ? { ...res.hit, tick: res.tick } : null
  }
  /** 고른 입자를 그리기에서 강조(읽기 없음 — 셰이더가 그 id만 크게·흰색) */
  select(id: NodeId, particle: number | null): void { this.runs.get(id)?.gpu?.select(particle) }

  release(id: NodeId): void {
    const r = this.runs.get(id); if (!r) return
    this.runs.delete(id)
    try { r.ctx?.unconfigure() } catch { /* 이미 풀림 */ }
    r.gpu?.destroy()
  }
  releaseAll(): void { for (const id of [...this.runs.keys()]) this.release(id) }
  /** 시험 손잡이: 그 노드의 장치를 잃게 함(실제 손실과 같은 길) */
  loseDevice(id: NodeId): boolean { const g = this.runs.get(id)?.gpu; if (!g) return false; g.loseForTest(); return true }
}

const hosts = new WeakMap<SimLive, PushHost>()
const live = new Set<PushHost>()
/** 그 장부에 실행기를 꽂음(한 번만 — 같은 장부면 같은 실행기) */
export function attachPushGpu(book: SimLive): PushHost {
  let h = hosts.get(book)
  if (!h) { h = new PushHost(); h.book = book; hosts.set(book, h); book.pushGpu = h; live.add(h) }
  return h
}
export const pushHostOf = (book: SimLive): PushHost | undefined => hosts.get(book)
/** 그 장부의 GPU 자원을 모두 지움(화면이 사라질 때 — 장부도 다음에 처음부터) */
export function releasePushGpu(book: SimLive): void { const h = hosts.get(book); if (!h) return; h.releaseAll(); book.pushes.clear(); live.delete(h); hosts.delete(book); delete book.pushGpu }
/** 시험·PC 실측용(전역 __cwPushField.hosts): 꽂힌 실행기들의 지금 상태 */
export const pushHostsSnapshot = () => [...live].map((h) => ({ counters: { ...h.counters }, runs: [...h.runs].map(([id, r]) => ({ id, gen: r.gen, ready: !!r.gpu, failed: r.failed, value: r.value ?? null, valueTick: r.valueTick ?? null })) }))
export const pushHosts = () => [...live]
