/** JS-BOX-01: 앱에 하나뿐인 상자 손잡이(스레드는 자유 코드 노드가 처음 생길 때 띄움). 상자 파일은 앱 자신의 파일(script-src 'self') */
import { JsBoxClient } from './js-box-client.ts'
import workerFile from './js-box-worker.ts?worker&url'

/** 빌드가 주는 주소는 '/assets/…'(뿌리 기준) — file://로 여는 배포본에서는 드라이브 뿌리를 가리키므로 문서 기준 상대 경로로(처리기 파일과 같은 이유, worklets/url.ts WORKLET-FILE-BASE) */
export const boxWorkerUrl = (url: string): string => (url.startsWith('/assets/') ? `.${url}` : url)
const dev = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV
export const jsBox = new JsBoxClient(() => new Worker(boxWorkerUrl(workerFile), { name: 'cw-js-box', type: dev ? 'module' : 'classic' }) as never)
/** 결과 화면의 실제 계산 장부에 상자를 꽂는다(다시 돌리기·WAV 내보내기 같은 다른 장부에는 없음 — 거기서는 0) */
export function attachJsBox<T extends { jsBox?: { read(id: string, source: string): number; send(id: string, source: string, x: number, t: number, dt: number): void } }>(book: T): T { book.jsBox = { read: (id, source) => jsBox.read(id, source), send: (id, source, x, t, dt) => jsBox.send(id, source, x, t, dt) }; return book }
