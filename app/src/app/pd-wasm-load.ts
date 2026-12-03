/**
 * PD-LITE-01: Pd 엔진 wasm(app/src/worklets/pd/pd-lite.wasm — engine/puredata-lite/build.sh wasm으로 만든 것, Pure Data·libpd BSD-3)을
 * 앱 묶음 안 base64 글(vite.config cwWasmB64)로 가져와 한 번만 컴파일 — file:// 배포본에서도 fetch 없이. cardinal-wasm-load.ts와 같은 꼴.
 */
import wasmB64 from '../worklets/pd/pd-lite.wasm?b64'
import { setPdModule } from '../worklets/pd-module.ts'
import { setPdPlanVerifier } from '../model/pd-island-plan.ts'
import { verifyIslands } from '../loop/pd-island-verify.ts'

let compiled: Promise<WebAssembly.Module | null> | null = null
export let pdStatus = 'not-loaded'
export function pdBytes(): Uint8Array {
  const bin = atob(wasmB64), out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
export function loadPd(): Promise<WebAssembly.Module | null> {
  if (!compiled) {
    pdStatus = 'loading'
    compiled = Promise.resolve().then(() => WebAssembly.compile(pdBytes() as BufferSource)).then((m) => { setPdModule(m); setPdPlanVerifier((pd, id) => { const r = verifyIslands(pd, id, m); return r.ok ? { ok: true, plan: r.plan } : { ok: false, why: r.why } }); pdStatus = 'ready'; return m }, (e: unknown) => { pdStatus = `failed: ${e instanceof Error ? e.message : String(e)}`; return null })
  }
  return compiled
}
