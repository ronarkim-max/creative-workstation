/**
 * FX-06 스템 묶음: 압축하지 않는(store) ZIP 하나 — 스템 WAV 여럿을 내려받기 한 번(브라우저는 여러 내려받기를 막고, 데스크톱은 저장 창이 한 번)으로.
 * 형식: PKWARE APPNOTE 4.3(로컬 머리 · 중앙 목록 · 끝 레코드) · 이름 UTF-8(플래그 비트 11) · CRC-32. 4 GB·65535개 넘는 ZIP64는 안 씀(넘으면 던짐).
 */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
export function crc32(b: Uint8Array): number { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

export function zipStore(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], central: Uint8Array[] = []
  if (files.length > 0xffff) throw new RangeError('ZIP 파일이 너무 많아요')
  const names = files.map((f) => enc.encode(f.name))
  // 쓰기 전에 전체를 잰다(검토 11-26: 예전엔 파일마다 앞 오프셋만 봐서 마지막 파일 뒤 중앙 목록 오프셋·크기가 32비트를 넘어도 잘린 값을 적었음)
  let localEnd = 0, cdLen = 0
  for (let i = 0; i < files.length; i++) {
    if (names[i]!.length > 0xffff) throw new RangeError('ZIP 안 파일 이름이 너무 길어요')
    if (localEnd > 0xffffffff) throw new RangeError('ZIP이 4 GB를 넘어요')
    localEnd += 30 + names[i]!.length + files[i]!.bytes.length; cdLen += 46 + names[i]!.length
  }
  if (files.some((f) => f.bytes.length > 0xfffffffe) || localEnd > 0xffffffff || cdLen > 0xffffffff || localEnd + cdLen + 22 > 0xffffffff) throw new RangeError('ZIP이 4 GB를 넘어요')
  let off = 0
  for (const [i, f] of files.entries()) {
    const name = names[i]!, crc = crc32(f.bytes), size = f.bytes.length
    const h = new DataView(new ArrayBuffer(30))
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true)
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true)
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true)
    parts.push(new Uint8Array(h.buffer), name, f.bytes); central.push(new Uint8Array(c.buffer), name)
    off += 30 + name.length + size
  }
  const cdSize = central.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22))
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true)
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0))
  let p = 0; for (const x of all) { out.set(x, p); p += x.length }
  return out
}
