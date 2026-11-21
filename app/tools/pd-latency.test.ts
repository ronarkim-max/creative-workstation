import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { measurePdLatency } from '../src/loop/pd-latency.ts'

// 진짜 Pd 엔진(pd-lite.wasm — Pure Data + libpd, 앱 처리기가 쓰는 같은 파일)을 Node WebAssembly로 돌린다(가짜 아님 · 시험은 app/에서 돎)
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as object

describe('I119-A 내장 Pd 구간 실측(진짜 libpd wasm · 표본 시계)', () => {
  it('[r] 로 보낸 값이 Pd 출력 표본에 나오기까지: 한 번도 놓치지 않고 64표본 블록 + 커널 미리 그림 안(≤ 128표본)', () => {
    const r = measurePdLatency(mod, { trials: 48 })
    expect(r.notSeen).toBe(0)
    expect(r.frames.n).toBe(48)
    expect(r.frames.max!).toBeLessThanOrEqual(128)
    expect(r.frames.min!).toBeGreaterThanOrEqual(0)
    expect(r.ms.p95!).toBeLessThanOrEqual((128 / 48000) * 1000 + 1e-9)
    expect(r.what).toContain('스피커는 포함 안 함')
  })
})
