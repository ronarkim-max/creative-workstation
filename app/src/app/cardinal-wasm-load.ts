/**
 * CARDINAL-WASM-01: 카디널 엔진 wasm(빌드 결과 app/src/worklets/cardinal/cardinal-lite.wasm — engine/cardinal-lite/build-wasm.sh로 만든 것)을
 * 앱 묶음 안 base64 글(vite.config cwWasmB64)로 가져와 컴파일한다 — file:// 배포본에서도 fetch 없이(CSP connect-src와 무관). 한 번만 컴파일해 둔다.
 * 메인 스레드: WAV 내보내기가 쓰도록 cardinal-module에 넣고, 음악 처리기에는 'cardinal-wasm' 메시지로 같은 모듈을 보낸다.
 * GPL-3.0-or-later 빌드 결과 — 앱 LICENSE·대응 소스 안내는 요청표 65(main 병합 전 사용자·변호사 확인).
 */
import wasmB64 from '../worklets/cardinal/cardinal-lite.wasm?b64'
import { setCardinalModule } from '../worklets/cardinal-module.ts'

let compiled: Promise<WebAssembly.Module | null> | null = null
/** 화면·시험이 읽는 상태(실패하면 이유 그대로) */
export let cardinalStatus = 'not-loaded'
export function cardinalBytes(): Uint8Array {
  const bin = atob(wasmB64), out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
/** 한 번만 컴파일(실패하면 null — 카디널 트랙은 조용하고 화면에 이유) */
export function loadCardinal(): Promise<WebAssembly.Module | null> {
  if (!compiled) {
    cardinalStatus = 'loading'
    compiled = Promise.resolve().then(() => WebAssembly.compile(cardinalBytes() as BufferSource)).then((m) => { setCardinalModule(m); cardinalStatus = 'ready'; return m }, (e: unknown) => { cardinalStatus = `failed: ${e instanceof Error ? e.message : String(e)}`; return null })
  }
  return compiled
}
