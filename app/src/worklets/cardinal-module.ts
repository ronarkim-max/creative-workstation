/**
 * CARDINAL-WASM-01: 카디널 엔진 wasm 모듈을 둘 한 자리(처리기 안 · 메인 스레드 WAV 내보내기 · 시험이 각자 자기 것을 둠).
 * 처리기는 'cardinal-wasm' 메시지로 받은 WebAssembly.Module을, 메인 스레드는 앱 파일(cardinal-lite.wasm)을 컴파일한 것을 넣는다.
 * 모듈이 오기 전에 만든 카디널 트랙은 조용하고(상태 waiting-wasm), 모듈이 오면 다음 그래프 교체 때 소리가 난다.
 */
import type { WasmModule } from './cardinal-kernel.ts'
let current: WasmModule | null = null
export function setCardinalModule(m: WasmModule | null) { current = m }
export function cardinalModule(): WasmModule | null { return current }
