// RUST-ON-01: 저장소의 Rust wasm 바이트 = 매니페스트(출처·sha256)와 같음. 바이트만 몰래 바뀌는 것을 막는다.
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('../src/loop/rust/', import.meta.url))
// tools(tsconfig.node)에는 DOM 형식이 없어 WebAssembly를 globalThis에서(particles-rs.ts와 같은 꼴)
const WA = (globalThis as unknown as { WebAssembly: { instantiate(b: Uint8Array, i: object): Promise<{ instance: { exports: unknown } }> } }).WebAssembly
const manifest = JSON.parse(readFileSync(dir + 'wasm-manifest.json', 'utf8')) as { files: Record<string, { bytes: number; sha256: string; abi: number }> }

describe('RUST-ON-01 wasm 매니페스트', () => {
  for (const [name, m] of Object.entries(manifest.files)) it(`${name}: 크기·sha256이 기록과 같고 ABI 판이 같음`, async () => {
    const b = readFileSync(dir + name)
    expect(b.length).toBe(m.bytes)
    expect(createHash('sha256').update(b).digest('hex')).toBe(m.sha256)
    const imports: object = name === 'cw_particles.wasm' ? { m: { jcos: Math.cos, jsin: Math.sin, jatan2: Math.atan2 } } : {}
    const { instance } = await WA.instantiate(b, imports)
    expect((instance.exports as { abi_version(): number }).abi_version()).toBe(m.abi)
  })
})
