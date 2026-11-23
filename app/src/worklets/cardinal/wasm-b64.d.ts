/** vite.config cwWasmB64: `*.wasm?b64` = 그 wasm 바이트의 base64 글 */
declare module '*.wasm?b64' { const b64: string; export default b64 }
