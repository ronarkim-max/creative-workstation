/**
 * RUST-ON-01 (사용자 11-26 06:4x "켜기 + 화면 확인 (권장)"): Rust wasm 계산(입자 · 밀어내기 CPU 길)을 켜고 끄는 **설정 한 줄** — 새 패널 없이 명령 검색(⌘K)의 '설정' 묶음.
 * - 기본 켬. 이 컴퓨터에만 기억(localStorage — 작품 파일과 따로, preview-quality.ts와 같은 꼴).
 * - 줄 글이 지금 어느 판으로 도는지 말함: Rust wasm / JS(꺼 둠) / JS로 되돌아감 — 까닭(못 올림·단계 트랩 등). 결과는 두 판이 비트까지 같음이 계약(시험).
 * - 다시 켜면 되돌아갔던 것을 한 번 다시 해 봄(파일에서 다시 올림).
 * - 결과 화면이 실제로 어느 판인지: 결과 무대 data-sim-impl(입자 시뮬레이션마다 rs/js). 화면 시험용 손잡이 __cwRust(지금 상태 · 같은 작품을 두 판으로 돌려 비교).
 */
import { useSyncExternalStore, type ReactNode } from 'react'
import { PARTICLES_RS, makeParticleSim, particlesRsStatus, retryParticlesRs, type ParticleSimRs } from '../loop/particles-rs.ts'
import { PUSH_RS, PUSH_RS_MAX, pushRsStatus, retryPushRs, stepPushCpuSel } from '../loop/push-rs.ts'
import { initPushState, pushConstants } from '../loop/push-field.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID } from '../loop/particles.ts'
import { SimLive } from '../loop/sim-live.ts'
import type { PaletteCommand } from './command-palette.tsx'

const KEY = 'cw.rustEngine.v1'
const read = (): boolean => { try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as { on?: unknown }; return v.on !== false } catch { return true } }
let on = read()
const apply = () => { PARTICLES_RS.on = on; PUSH_RS.on = on; if (on) { retryParticlesRs(); retryPushRs() } }
apply()
const subs = new Set<() => void>()
let ver = 0

/** 한 갈래가 지금 어느 판인가(사람이 읽는 글) */
function implText(st: { on: boolean; available: boolean; why: string }): string {
  if (!st.on) return 'JS(꺼 둠)'
  return st.available ? 'Rust wasm' : `JS로 되돌아감 — ${st.why || '까닭 모름'}`
}
export const rustEngine = {
  get: () => on,
  set(next: boolean) { on = next; apply(); try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ on })) } catch { /* 저장 못 해도 이번 실행은 그대로 */ } ver++; subs.forEach((f) => f()) },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  version: () => ver,
  /** 지금 상태: 설정 · 입자 · 밀어내기(CPU 길) */
  describe() {
    const p = particlesRsStatus(), q = pushRsStatus()
    return { on, particles: implText(p), push: implText(q), particlesRs: p.on && p.available, pushRs: q.on && q.available, fallbacks: p.fallbacks + q.fallbacks }
  },
}

/** 명령 검색 '설정' 묶음의 한 줄(App이 넣음). 글이 지금 판을 보여 주고, 누르면 켜고 끔 */
export function useRustEngineCommand(icon: ReactNode): PaletteCommand {
  useSyncExternalStore(rustEngine.subscribe, rustEngine.version)
  const d = rustEngine.describe()
  return {
    id: 'rust-engine', group: '설정', icon,
    label: `Rust 계산 ${d.on ? '켜짐' : '꺼짐'} — 입자: ${d.particles} · 밀어내기(CPU 길): ${d.push} · 누르면 ${d.on ? '끄기(JS로)' : '켜기'}`,
    keywords: ['rust', 'wasm', '러스트', '성능', '엔진', '입자', '밀어내기', 'js', '계산'],
    run: () => rustEngine.set(!d.on),
  }
}

/**
 * 같은 입력을 Rust 판·JS 판으로 돌려 비교(화면 시험 손잡이 — 제품 묶음·배포본 CSP 안의 진짜 wasm으로). 설정은 바꾸지 않고 돌린 뒤 되돌림.
 * 입자: 입자 예제 작품의 결과 한 바퀴(SimLive) steps번 — 정렬도 흐름 + 마지막 x·y·a 지문. 밀어내기: CPU 단계 steps번 — pos·vel 지문.
 */
export function rustCompare(steps = 120) {
  const fnv = (u: Uint8Array, h = 0x811c9dc5) => { for (const b of u) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h }
  const bytes = (a: Float32Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  const saved = [PARTICLES_RS.on, PUSH_RS.on] as const, status = rustEngine.describe() // 지금 설정의 상태(비교하는 동안 잠시 바꾸기 전)
  const run = (rs: boolean) => {
    PARTICLES_RS.on = rs; PUSH_RS.on = rs
    const p = simExampleProject(), live = new SimLive(); live.prepare(p); const flow: number[] = []
    for (let i = 1; i <= steps; i++) flow.push(live.step(p, i / 30, 1 / 30).get(SIM_NODE_TEMPLATE_ID) ?? NaN)
    const sim = live.entries.get(SIM_NODE_TEMPLATE_ID)!.sim as ParticleSimRs
    const big = makeParticleSim(2000, 3) as ParticleSimRs
    for (let i = 0; i < steps; i++) big.step(1 / 60, { speed: 1.3, coupling: 0.2, noise: 0.4, attract: 0.3, lag: 3, radius: 3 }, (i % 17) / 8)
    const st = initPushState(Math.min(4000, PUSH_RS_MAX), 7), s = { count: 0, seed: 0, cx: 0.1, cy: 0, cz: -0.1, radius: 0.6, strength: 5, damping: 1.3, bound: 1 }
    for (let i = 0; i < steps; i++) stepPushCpuSel(st, pushConstants({ ...s, cx: s.cx + Math.sin(i * 0.2) * 0.4 }, 1 / 60))
    return { impl: sim.impl ?? 'js', bigImpl: big.impl ?? 'js', flow, sim: fnv(bytes(big.a), fnv(bytes(big.x), fnv(bytes(big.y)))), push: fnv(bytes(st.pos), fnv(bytes(st.vel))) }
  }
  try {
    const a = run(true), b = run(false)
    return { rs: a, js: b, same: a.sim === b.sim && a.push === b.push && a.flow.length === b.flow.length && a.flow.every((v, i) => Object.is(v, b.flow[i])), status }
  } finally { PARTICLES_RS.on = saved[0]; PUSH_RS.on = saved[1] }
}
;(globalThis as unknown as { __cwRust?: unknown }).__cwRust = { describe: () => rustEngine.describe(), set: (v: boolean) => rustEngine.set(v), compare: rustCompare }
