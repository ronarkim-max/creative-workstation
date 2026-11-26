/**
 * RUE P1-msg 검토 2차 1 — 소리 스레드 새 할당을 **실제 전송·반환 길**로 잼(tools/pd-msg-gc.ts: Worker + 진짜 MessagePort + 묶음 cw-music + 메인 pdOut.receive·'pd-ev-back').
 * 판정(바이트 — v8 GCProfiler로 GC가 비운 양까지 더함): 데운 뒤 두 짝에서 새 길(B) − 대조(C, 같은 수·꼴의 받는 메시지와 같은 크기 칸 옮김) < 0.4 MB/3000블록,
 * 감도 대조(S, 블록마다 약 1 KB) − 대조 > 1.5 MB — 재는 법이 블록당 수백 바이트를 잡음. 등급: 실제 전송 길 · Node(Chrome 아님).
 * 한계(정직하게): 바탕(기존 길 — 재생기·보고 등)이 이 일꾼에서 블록마다 약 10 KB를 할당해 잡음이 ±0.25 MB/3000블록(블록당 ~80 B) — 그 밑은 '0'이라 못 함.
 */
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('RUE P1-msg 소리 스레드: 새 길(시각 메시지 받기·사건 묶음 옮기기·돌려받기)이 대조보다 더 할당하지 않음 · 감도 대조는 잡힘', () => {
  const r = spawnSync(process.execPath, [resolve('tools/pd-msg-gc.ts'), '3000'], { encoding: 'utf8', timeout: 240000 })
  expect(r.status, r.stderr).toBe(0)
  const m = /@@RESULT (.*)/.exec(r.stdout); expect(m, r.stdout).toBeTruthy()
  const R = JSON.parse(m![1]!) as Record<string, { bytes: number; msgs: number }>
  console.log('PD_ALLOC', JSON.stringify(R))
  for (const [b, c] of [['3B', '4C'], ['5B', '6C']] as const) {
    expect(R[b]!.msgs).toBeGreaterThan(500) // 새 길이 실제로 돌았음(메시지를 받음)
    expect(R[b]!.bytes - R[c]!.bytes).toBeLessThan(0.4e6)
  }
  expect(R['7S']!.bytes - R['6C']!.bytes).toBeGreaterThan(1.5e6)
}, 300000)
