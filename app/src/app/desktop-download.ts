/**
 * SAVE-WIN-01(2026-11-26, 사용자 PC P54): Windows 배포본에서 화면의 <a download>(blob:/data:) 내려받기가 "completed"인데 파일이 안 생김.
 * 데스크톱 다리(creativeConnections.saveDownload)가 있으면 같은 내려받기를 바이트로 넘겨 메인이 저장 창으로 묻고 쓴다.
 * 앱 안 내려받기 자리(작품 저장·WAV·MIDI·SVG·기록 …)를 하나하나 바꾸지 않고, 내려받기 단추의 클릭 한 곳에서 바꾼다.
 * 다리가 없으면(브라우저·시험) 아무것도 안 바꿈. 순서 지킴: 먼저 누른 내려받기가 먼저 메인에 닿는다(WAV → .events.json 짝).
 */
import { appNotice } from './app-notice.ts'
import { keepMeshHold } from './mesh-refs.ts'
type Save = (name: string, bytes: Uint8Array) => Promise<unknown>
type Bridge = { saveDownload?: Save }

export function isDesktopDownload(a: { download: string; href: string }): boolean {
  return !!a.download && /^(blob|data):/i.test(a.href)
}

/** data: 주소의 바이트(base64 또는 %-글) */
export function dataUrlBytes(href: string): Uint8Array {
  const comma = href.indexOf(','), head = href.slice(5, comma), body = href.slice(comma + 1)
  if (/;base64$/i.test(head)) { const bin = atob(body); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out }
  return new TextEncoder().encode(decodeURIComponent(body))
}

/**
 * 배포본 CSP(connect-src 'none')는 blob: 주소를 fetch로 다시 읽지 못하게 한다 → URL.createObjectURL에 넘긴 Blob을 주소별로 기억해 둔다
 * (revokeObjectURL이면 잊음 — 풀기 전에 누른 내려받기는 이미 읽기 시작했음).
 */
function blobReader(urlApi: { createObjectURL(o: Blob | MediaSource): string; revokeObjectURL(u: string): void }) {
  const known = new Map<string, Blob>()
  const make = urlApi.createObjectURL, revoke = urlApi.revokeObjectURL
  urlApi.createObjectURL = (o: Blob | MediaSource) => { const u = make.call(urlApi, o); if (o instanceof Blob) known.set(u, o); return u }
  urlApi.revokeObjectURL = (u: string) => { known.delete(u); revoke.call(urlApi, u) }
  return {
    read: async (href: string): Promise<ArrayBuffer> => {
      if (/^data:/i.test(href)) { const b = dataUrlBytes(href); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
      const blob = known.get(href); if (!blob) throw new Error('내려받을 내용을 찾지 못했어요: ' + href.slice(0, 60))
      return blob.arrayBuffer()
    },
    off: () => { urlApi.createObjectURL = make; urlApi.revokeObjectURL = revoke },
  }
}

export function installDesktopDownload(bridge: Bridge | undefined, proto: { click(this: HTMLAnchorElement): void } = HTMLAnchorElement.prototype, doc: Document | undefined = typeof document !== 'undefined' ? document : undefined, readIn?: (href: string) => Promise<ArrayBuffer>): () => void {
  const save = bridge?.saveDownload
  if (!save) return () => undefined
  const reader = readIn ? null : blobReader(URL)
  const read = readIn ?? reader!.read
  let chain: Promise<unknown> = Promise.resolve()
  const send = (a: HTMLAnchorElement) => {
    const name = a.download, href = a.href
    const bytes = read(href); bytes.catch(() => undefined) // 지금 읽기 시작(blob 주소는 곧 풀림) · 보내기만 차례대로
    chain = chain.then(async () => { const r = await save(name, new Uint8Array(await bytes)) as { warning?: unknown; held?: unknown; ckpts?: unknown } | undefined; if (r && r.held === false && Array.isArray(r.ckpts)) keepMeshHold(r.ckpts.filter((x): x is string => typeof x === 'string')); if (r && typeof r.warning === 'string') appNotice(r.warning) }) // D8-CKPT-LIFE: 저장은 됐지만 메시 기록 장부를 못 씀 — 알림.catch((e) => { console.error('저장하지 못했어요', e) })
  }
  const original = proto.click
  proto.click = function (this: HTMLAnchorElement) { if (isDesktopDownload(this)) send(this); else original.call(this) }
  // 사람이 직접 누른 <a download>(문서에 붙은 것)도 같은 길로
  const onClick = (e: MouseEvent) => {
    if (!e.isTrusted) return
    const a = (e.target as Element | null)?.closest?.('a')
    if (a && isDesktopDownload(a)) { e.preventDefault(); send(a) }
  }
  doc?.addEventListener('click', onClick, true)
  return () => { proto.click = original; doc?.removeEventListener('click', onClick, true); reader?.off() }
}
