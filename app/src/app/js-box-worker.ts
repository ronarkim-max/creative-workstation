/**
 * JS-BOX-01 상자 스레드(Worker): QuickJS를 여기서만 올리고, 메인과는 숫자·글만 주고받는다. 이 스레드에는 작품·파일·다리 어느 것도 없다.
 * QuickJS 싱글파일 판(wasm이 글 안에 들어 있음 — 내려받지 않음: connect-src 'none' 그대로)을 정적으로 묶는다(동적 import 없음 — file://에서 한 파일로 뜨게).
 */
import { newQuickJSWASMModuleFromVariant, type QuickJSSyncVariant } from 'quickjs-emscripten-core'
import { QuickJSFFI } from '@jitl/quickjs-singlefile-browser-release-sync/ffi'
import loader from '@jitl/quickjs-singlefile-browser-release-sync/emscripten-module'
import { createBox, handleBoxMessage, type JsBox } from './js-box-core.ts'

const variant = { type: 'sync', importFFI: async () => QuickJSFFI, importModuleLoader: async () => loader } as unknown as QuickJSSyncVariant
const scope = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: { data: unknown }) => void) | null }
let box: JsBox | null = null
const queue: unknown[] = []
const handle = (m: unknown) => { if (box) handleBoxMessage(box, m, (o) => scope.postMessage(o)) }
scope.onmessage = (e) => { if (box) handle(e.data); else if (queue.length < 64) queue.push(e.data) }
newQuickJSWASMModuleFromVariant(variant).then((Q) => { box = createBox(Q); scope.postMessage({ type: 'ready' }); for (const m of queue.splice(0)) handle(m) }, (e: unknown) => scope.postMessage({ type: 'failed', error: String(e).slice(0, 200) }))
