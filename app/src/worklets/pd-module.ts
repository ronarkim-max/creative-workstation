/**
 * PD-LITE-01: Pd 엔진 wasm 모듈을 둘 한 자리(처리기 안 · 메인 스레드 WAV 내보내기·구조 읽기 · 시험이 각자 자기 것을 둠) — cardinal-module.ts와 같은 꼴.
 * 모듈이 오기 전에 만든 Pd 트랙은 조용하고(waiting-wasm), 모듈이 오면 다음 그래프 교체 때 소리가 난다.
 */
import type { WasmModule } from './cardinal-kernel.ts'
let current: WasmModule | null = null
export function setPdModule(m: WasmModule | null) { current = m }
export function pdModule(): WasmModule | null { return current }
