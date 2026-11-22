/**
 * #118 1~2단계 — "점에서 밀어내는 힘"의 **WebGPU 계산**(WGSL compute) + 같은 버퍼를 읽는 그리기(instanced draw) + 실패 시 CPU로 떨어지기.
 * 식·순서·상수는 loop/push-field.ts(CPU 기준)와 같다 — 상수(k = exp(−damping·dt) 등)는 호스트가 pushConstants로 한 번 계산해 둘 다 같은 값을 쓴다.
 *
 * 버퍼: pos(vec4f: xyz + 안정 id) · vel(vec4f) · 균일(상수 8개 + count) · 요약(atomic u32: 반경 안 입자 수).
 * 이 규칙은 다른 입자의 상태를 읽지 않으므로 제자리 갱신(이전/다음 버퍼를 나누지 않음 — 이웃 규칙을 더할 때 나눈다, 이슈 2절).
 * 그리기: pos 버퍼를 그대로 **인스턴스 꼭짓점 버퍼**로 읽어(CPU 복사 없음) 입자마다 작은 삼각형 하나. 지금은 시험용 오프스크린 그림(결과 화면 합성은 3단계).
 * 정직: 어댑터가 소프트웨어(SwiftShader·isFallbackAdapter)이면 "소프트웨어 WebGPU — 실제 GPU 아님"으로 말한다. 성능 숫자는 실제 GPU 증거가 아니다.
 * 장치 손실(device.lost)은 이유를 남기고 lost=true — 다음 호출은 하지 않는다(상태는 GPU에 있었으므로 복구 아님: 다시 만들면 seed에서 새로 시작).
 */
import { PUSH_CPU_MAX, initPushState, pushConstants, stepPushCpu, type PushFieldSettings, type PushState } from '../loop/push-field.ts'

/** WebGPU 표의 깃발 값(사양의 수 — TS DOM 목록에 형식만 있고 전역 상수 선언이 없어 여기 둠. 모듈을 읽기만 해도 jsdom에서 깨지지 않음) */
const BU = { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, VERTEX: 32, UNIFORM: 64, STORAGE: 128 } as const
const TU = { COPY_SRC: 1, RENDER_ATTACHMENT: 16 } as const
const STAGE_VERTEX = 1, MAP_READ = 1

export const PUSH_WGSL = /* wgsl */ `
struct P { c: vec4f, s: vec4f, n: vec4u }
@group(0) @binding(0) var<uniform> u: P;
@group(0) @binding(1) var<storage, read_write> pos: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> vel: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> inside: atomic<u32>;
@compute @workgroup_size(64)
fn step(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x;
  if (i >= u.n.x) { return; }
  let radius = u.c.w; let strength = u.s.x; let k = u.s.y; let dt = u.s.z; let b = u.s.w;
  var p = pos[i]; var v = vel[i];
  let d = p.xyz - u.c.xyz;
  let dist = sqrt((d.x * d.x + d.y * d.y) + d.z * d.z);
  var a = vec3f(0.0);
  if (dist < radius) {
    atomicAdd(&inside, 1u);
    if (dist > 0.0) { let q = 1.0 - dist / radius; let inv = ((strength * q) * q) / dist; a = d * inv; }
  }
  for (var j = 0u; j < 3u; j++) {
    var vj = (v[j] + a[j] * dt) * k;
    var pj = p[j] + vj * dt;
    if (pj > b) { pj = 2.0 * b - pj; vj = -vj; } else if (pj < -b) { pj = -2.0 * b - pj; vj = -vj; }
    p[j] = clamp(pj, -b, b); v[j] = vj;
  }
  pos[i] = p; vel[i] = v;
}
struct VO { @builtin(position) at: vec4f, @location(0) shade: f32 }
@vertex
fn vs(@builtin(vertex_index) vi: u32, @location(0) q: vec4f) -> VO {
  let b = u.s.w; let s = f32(u.n.y) * 0.0001; // 삼각형 크기(클립 단위 × 1e4 — 호스트가 그릴 화면 픽셀에 맞춤)
  var off = vec2f(-s, -s); if (vi == 1u) { off = vec2f(s, -s); } else if (vi == 2u) { off = vec2f(0.0, s); }
  var o: VO; o.at = vec4f(q.xy / b + off, 0.5, 1.0); o.shade = 0.5 + 0.5 * (q.z / b); return o;
}
@fragment
fn fs(i: VO) -> @location(0) vec4f { return vec4f(1.0, 0.7 * i.shade + 0.3, 0.36, 1.0); }
`

export interface GpuProbe { ok: boolean; reason: string; architecture?: string; vendor?: string; description?: string; fallback?: boolean; timestamp?: boolean; maxBuffer?: number }

/** 이 실행 환경에서 WebGPU를 쓸 수 있는가(어댑터·장치까지 실제로 만들어 봄). 실패는 이유 글로 */
export async function probeWebGpu(): Promise<GpuProbe> {
  const gpu = (globalThis.navigator as Navigator | undefined)?.gpu
  if (!gpu) return { ok: false, reason: typeof isSecureContext !== 'undefined' && !isSecureContext ? 'navigator.gpu 없음(안전한 문맥 아님)' : 'navigator.gpu 없음(이 브라우저·설정에서 WebGPU 꺼짐)' }
  let adapter: GPUAdapter | null
  try { adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' }) } catch (e) { return { ok: false, reason: `어댑터 요청 실패: ${String(e)}` } }
  if (!adapter) return { ok: false, reason: '어댑터 없음(GPU·드라이버가 막혔거나 없음)' }
  const info = adapter.info
  const base = { architecture: info.architecture, vendor: info.vendor, description: info.description, fallback: !!info.isFallbackAdapter, timestamp: adapter.features.has('timestamp-query'), maxBuffer: adapter.limits.maxStorageBufferBindingSize }
  try { const d = await adapter.requestDevice(); d.destroy() } catch (e) { return { ok: false, reason: `장치 만들기 실패: ${String(e)}`, ...base } }
  return { ok: true, reason: '', ...base }
}

export { pushBackendLabel } from '../loop/push-field.ts'

/** GPU 위의 입자 상태 하나(노드 하나·세대 하나). 자원 계수기로 새는지 본다 */
export class PushFieldGpu {
  static readonly counters = { created: 0, destroyed: 0 }
  lost = false
  lostReason = ''
  private readonly uni: GPUBuffer; private readonly pos: GPUBuffer; private readonly vel: GPUBuffer; private readonly inside: GPUBuffer
  private readonly pipe: GPUComputePipeline; private readonly bind: GPUBindGroup
  private destroyed = false
  tick = 0
  /** 그리기 삼각형 크기(클립 단위 × 1e4). 기본 200 = 0.02(64×64 확인 그림) — 결과 화면은 setPointPx로 */
  private sizeCode = 200
  /** 그릴 화면 가로 W픽셀에서 삼각형 한 변이 약 px픽셀이 되게 */
  setPointPx(px: number, W: number): void { const c = Math.max(1, Math.round((2 * px / Math.max(1, W)) * 1e4)); if (c === this.sizeCode || this.lost || this.destroyed) return; this.sizeCode = c; this.device.queue.writeBuffer(this.uni, 36, new Uint32Array([c])) }
  readonly device: GPUDevice; readonly count: number; readonly seed: number; readonly probe: GpuProbe
  private readonly module: GPUShaderModule
  private constructor(device: GPUDevice, count: number, seed: number, probe: GpuProbe) {
    this.device = device; this.count = count; this.seed = seed; this.probe = probe
    const d = device, n = Math.max(1, count)
    this.uni = d.createBuffer({ size: 48, usage: BU.UNIFORM | BU.COPY_DST })
    this.pos = d.createBuffer({ size: 16 * n, usage: BU.STORAGE | BU.VERTEX | BU.COPY_SRC | BU.COPY_DST })
    this.vel = d.createBuffer({ size: 16 * n, usage: BU.STORAGE | BU.COPY_SRC | BU.COPY_DST })
    this.inside = d.createBuffer({ size: 4, usage: BU.STORAGE | BU.COPY_SRC | BU.COPY_DST })
    const mod = d.createShaderModule({ code: PUSH_WGSL })
    this.pipe = d.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'step' } })
    this.bind = d.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [this.uni, this.pos, this.vel, this.inside].map((buffer, binding) => ({ binding, resource: { buffer } })) })
    this.module = mod
    void d.lost.then((x) => { if (!this.destroyed) { this.lost = true; this.lostReason = `${x.reason}: ${x.message}` } })
    PushFieldGpu.counters.created++
  }
  /** 장치를 만들고 CPU 기준과 **같은 처음 상태**(initPushState)를 올린다. WebGPU를 못 쓰면 null + 이유(probe) */
  static async create(count: number, seed: number, bound = 1): Promise<{ gpu: PushFieldGpu | null; probe: GpuProbe }> {
    const probe = await probeWebGpu()
    if (!probe.ok) return { gpu: null, probe }
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
    if (!adapter) return { gpu: null, probe: { ...probe, ok: false, reason: '어댑터가 사라짐' } }
    const device = await adapter.requestDevice()
    device.pushErrorScope('validation')
    const g = new PushFieldGpu(device, count, seed, probe)
    const init = initPushState(count, seed, bound)
    device.queue.writeBuffer(g.pos, 0, init.pos); device.queue.writeBuffer(g.vel, 0, init.vel)
    const err = await device.popErrorScope()
    if (err) { g.destroy(); return { gpu: null, probe: { ...probe, ok: false, reason: `셰이더·버퍼 검증 실패: ${err.message}` } } }
    return { gpu: g, probe }
  }
  /** steps 단계를 한 번에 제출(단계마다 같은 상수). 요약(반경 안 수)은 마지막 단계 것만 남게 단계마다 0으로 */
  step(s: PushFieldSettings, dt: number, steps = 1): void {
    if (this.lost || this.destroyed) return
    const c = pushConstants(s, dt), u = new ArrayBuffer(48)
    new Float32Array(u, 0, 8).set(c); new Uint32Array(u, 32, 4).set([this.count, this.sizeCode, 0, 0])
    this.device.queue.writeBuffer(this.uni, 0, u)
    const enc = this.device.createCommandEncoder(), groups = Math.ceil(this.count / 64)
    for (let k = 0; k < steps; k++) {
      enc.clearBuffer(this.inside)
      const pass = enc.beginComputePass(); pass.setPipeline(this.pipe); pass.setBindGroup(0, this.bind); pass.dispatchWorkgroups(groups); pass.end()
    }
    this.device.queue.submit([enc.finish()])
    this.tick += steps
  }
  /** 상태 읽기(대조·포착 때만 — 그리기 바퀴에서는 부르지 않음). 비동기: 기다리는 쪽은 화면·소리 바퀴가 아니다 */
  async read(): Promise<{ pos: Float32Array; vel: Float32Array; inside: number; tick: number }> {
    const n = this.count, size = 16 * n, d = this.device
    const rb = d.createBuffer({ size: 2 * size + 4, usage: BU.MAP_READ | BU.COPY_DST })
    const enc = d.createCommandEncoder()
    enc.copyBufferToBuffer(this.pos, 0, rb, 0, size); enc.copyBufferToBuffer(this.vel, 0, rb, size, size); enc.copyBufferToBuffer(this.inside, 0, rb, 2 * size, 4)
    d.queue.submit([enc.finish()])
    const tick = this.tick
    await rb.mapAsync(MAP_READ)
    const all = rb.getMappedRange()
    const out = { pos: new Float32Array(all.slice(0, size)), vel: new Float32Array(all.slice(size, 2 * size)), inside: new Uint32Array(all.slice(2 * size, 2 * size + 4))[0]!, tick }
    rb.unmap(); rb.destroy()
    return out
  }
  /**
   * compute → draw 확인: 계산한 pos 버퍼를 **그대로** 인스턴스 꼭짓점으로 읽어 w×h 오프스크린에 입자마다 삼각형을 그리고, 칠해진 픽셀 수를 센다(1단계 증거).
   * 그림을 화면에 내보내는 것이 아니라 "같은 버퍼를 그리기 패스가 읽는다"를 확인하는 시험용.
   */
  async drawProbe(w = 64, h = 64): Promise<{ lit: number; pixels: number }> {
    const r = await this.readDraw(w, h); let lit = 0
    if (r) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (r.px[y * r.row + x * 4 + 3]! > 0) lit++
    return { lit, pixels: w * h }
  }
  /**
   * 오프스크린 텍스처(rgba8unorm)에 그리고 그 그림을 읽음(비동기). 1단계 확인과, 캔버스 표시가 안 되는 기계의 대체 그리기(결과 화면 — 작은 해상도)가 같이 씀.
   * row = 한 줄 바이트(256 맞춤). 장치가 없거나 실패하면 null.
   */
  async readDraw(w: number, h: number): Promise<{ px: Uint8Array; row: number } | null> {
    if (this.lost || this.destroyed) return null
    const d = this.device, format: GPUTextureFormat = 'rgba8unorm'
    const tex = d.createTexture({ size: [w, h], format, usage: TU.RENDER_ATTACHMENT | TU.COPY_SRC })
    const row = Math.ceil((w * 4) / 256) * 256, rb = d.createBuffer({ size: row * h, usage: BU.MAP_READ | BU.COPY_DST })
    const enc = this.encodeDraw(tex.createView(), format)
    enc.copyTextureToBuffer({ texture: tex }, { buffer: rb, bytesPerRow: row }, [w, h])
    d.queue.submit([enc.finish()])
    try { await rb.mapAsync(MAP_READ); const px = new Uint8Array(rb.getMappedRange().slice(0)); rb.unmap(); return { px, row } }
    catch { return null } finally { if (!this.destroyed) { rb.destroy(); tex.destroy() } }
  }
  /** 그리기 파이프라인(색 형식마다 한 번 만듦) — pos 버퍼를 인스턴스 꼭짓점으로 읽음 */
  private readonly drawPipes = new Map<string, { pipe: GPURenderPipeline; bind: GPUBindGroup }>()
  private encodeDraw(view: GPUTextureView, format: GPUTextureFormat): GPUCommandEncoder {
    const d = this.device
    let dp = this.drawPipes.get(format)
    if (!dp) {
      const layout = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: STAGE_VERTEX, buffer: { type: 'uniform' } }] })
      const pipe = d.createRenderPipeline({
        layout: d.createPipelineLayout({ bindGroupLayouts: [layout] }),
        vertex: { module: this.module, entryPoint: 'vs', buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }] },
        fragment: { module: this.module, entryPoint: 'fs', targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      })
      dp = { pipe, bind: d.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: this.uni } }] }) }
      this.drawPipes.set(format, dp)
    }
    const enc = d.createCommandEncoder()
    const pass = enc.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] })
    pass.setPipeline(dp.pipe); pass.setBindGroup(0, dp.bind); pass.setVertexBuffer(0, this.pos); pass.draw(3, this.count); pass.end()
    return enc
  }
  /** #118 3단계: 결과 화면용 — 캔버스 텍스처에 그림(compute가 쓴 pos 버퍼를 그대로 · CPU 복사 없음) */
  drawTo(view: GPUTextureView, format: GPUTextureFormat): void {
    if (this.lost || this.destroyed) return
    this.device.queue.submit([this.encodeDraw(view, format).finish()])
  }
  /** 요약(반경 안 수)만 4바이트 읽기 — 비동기, 화면·소리 바퀴는 기다리지 않음. tick = 이 읽기를 낸 때의 단계 번호 */
  async readInside(): Promise<{ inside: number; tick: number } | null> {
    if (this.lost || this.destroyed) return null
    const d = this.device, rb = d.createBuffer({ size: 4, usage: BU.MAP_READ | BU.COPY_DST }), enc = d.createCommandEncoder(), tick = this.tick
    enc.copyBufferToBuffer(this.inside, 0, rb, 0, 4); d.queue.submit([enc.finish()])
    try { await rb.mapAsync(MAP_READ); const v = new Uint32Array(rb.getMappedRange().slice(0))[0]!; rb.unmap(); return { inside: v, tick } }
    catch { return null } finally { if (!this.destroyed) rb.destroy() }
  }
  /** 장치 손실 흉내(시험용 — 실제 손실과 같은 길: lost=true · 이유) */
  loseForTest(): void { this.lostByTest = true; this.device.destroy() }
  lostByTest = false
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    for (const b of [this.uni, this.pos, this.vel, this.inside]) b.destroy()
    this.device.destroy()
    PushFieldGpu.counters.destroyed++
  }
}

/**
 * 대조 틀: 같은 seed·같은 상수로 CPU 기준과 GPU를 steps단계 돌려 두 상태를 돌려줌. GPU를 못 쓰면 gpu=null + 이유(probe) —
 * 그때 CPU가 **실제 실행 길**이므로 CPU 상한(PUSH_CPU_MAX)까지만 돈다(ran = 실제로 돈 입자 수 — 표시 글과 같은 수).
 */
export async function runPushBoth(s: PushFieldSettings, dt: number, steps: number): Promise<{ cpu: PushState; ran: number; gpu: { pos: Float32Array; vel: Float32Array; inside: number } | null; probe: GpuProbe; cpuMs: number; gpuMs: number | null; draw: { lit: number; pixels: number } | null }> {
  const made = await PushFieldGpu.create(s.count, s.seed, s.bound), gpu = made.gpu
  const cpu = initPushState(s.count, s.seed, s.bound), c = pushConstants(s, dt), ran = gpu ? s.count : Math.min(s.count, PUSH_CPU_MAX)
  const t0 = performance.now()
  for (let k = 0; k < steps; k++) stepPushCpu(cpu, c, ran)
  const cpuMs = performance.now() - t0
  if (!gpu) return { cpu, ran, gpu: null, probe: made.probe, cpuMs, gpuMs: null, draw: null }
  try {
    // 한 번에 제출(단계마다 같은 상수). 측정은 제출~읽기 완료까지 — 소프트웨어 어댑터에선 GPU 성능이 아님
    const t1 = performance.now()
    gpu.step(s, dt, steps)
    const r = await gpu.read()
    const gpuMs = performance.now() - t1
    const draw = await gpu.drawProbe()
    return { cpu, ran, gpu: r, probe: made.probe, cpuMs, gpuMs, draw }
  } finally { gpu.destroy() }
}
