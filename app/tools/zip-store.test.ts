/** FX-06 스템 ZIP — 바깥 해제기(python zipfile)가 같은 바이트로 읽음 · CRC-32 알려진 값 */
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { crc32, zipStore } from '../src/loop/zip-store.ts'

describe('zipStore', () => {
  it('CRC-32("123456789") = cbf43926', () => expect(crc32(new TextEncoder().encode('123456789')).toString(16)).toBe('cbf43926'))
  it('python zipfile이 이름(한글)·바이트 그대로 읽고 testzip 통과', () => {
    const a = new Uint8Array(70000).map((_, i) => (i * 7) & 255), b = new TextEncoder().encode('두 번째')
    const dir = mkdtempSync(join(tmpdir(), 'cw-zip-')), f = join(dir, 's.zip'); writeFileSync(f, zipStore([{ name: '곡 - 킥.wav', bytes: a }, { name: 'b.wav', bytes: b }]))
    const out = execFileSync('python3', ['-I', '-c', 'import sys,zipfile,hashlib;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip());[print(i.filename,i.file_size,hashlib.sha256(z.read(i)).hexdigest()[:12]) for i in z.infolist()]', f], { encoding: 'utf8' })
    const sha = (x: Uint8Array) => createHash('sha256').update(x).digest('hex').slice(0, 12)
    expect(out.trim().split('\n')).toEqual(['None', `곡 - 킥.wav 70000 ${sha(a)}`, `b.wav ${b.length} ${sha(b)}`])
  })
})
