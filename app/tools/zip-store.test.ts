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

describe('zipStore 4 GB 경계(검토 11-26)', () => {
  // 실제 4 GB를 만들 수 없어 길이만 큰 가짜(쓰기 전 검사가 CRC보다 먼저여야 통과 — 예전 코드는 CRC를 돌거나 잘린 오프셋을 적음)
  const big = (n: number) => ({ length: n }) as unknown as Uint8Array
  it('마지막 파일 뒤 중앙 목록 오프셋이 32비트를 넘으면 쓰기 전에 던짐', () => {
    expect(() => zipStore([{ name: 'a.wav', bytes: big(0xfffffff0) }, { name: 'b.wav', bytes: big(0x100) }])).toThrow(/4 GB/)
  })
  it('파일 하나라도 끝 레코드까지 4 GB를 넘으면 던짐', () => {
    expect(() => zipStore([{ name: 'a.wav', bytes: big(0xffffffe0) }])).toThrow(/4 GB/)
  })
  it('이름이 65535바이트를 넘으면 던짐', () => {
    expect(() => zipStore([{ name: 'x'.repeat(70000), bytes: new Uint8Array(1) }])).toThrow(/이름/)
  })
})
