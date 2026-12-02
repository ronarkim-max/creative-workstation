/**
 * RUE P1-io 수용 기준 "오디오 스레드 평상시 새 할당 0": tools/pd-io-alloc.ts(따로 Node 프로세스 · --single-threaded · GCProfiler)로
 *   입력 없는 판(off)과 입력 3·출력 4·효과 줄 판(on)을 60000블록씩 → ① Pd(wasm) getbytes·resizebytes 0(두 판) ② JS 새 할당 on − off ≤ 64 KB(블록당 약 1 B — 잡음 한계).
 * off 자체가 0이 아닌 까닭(기준 커밋 f9f1e48f에서도 같음 — P1-io가 만든 것 아님): master-dsp 계량·클립 등이 클로저 변수에 실수를 표본마다 써서 V8이 수 상자를 새로 만듦
 *   (소리가 0이 아닐 때만). 이 판정은 P1-io가 **더한** 할당만 본다 — 엔진 전체 기존 할당은 따로 보고(RUE P1-io 결과 보고 "남은 위험").
 * 한계: Node V8 추정(Chrome 오디오 스레드 증명 아님).
 */
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('Pd 입력·다채널·효과 줄 길이 평상시 할당을 더하지 않음(Pd wasm 0 · JS on − off ≤ 64 KB / 60000블록)', () => {
  const r = spawnSync(process.execPath, ['--single-threaded', resolve('tools/pd-io-alloc.ts')], { encoding: 'utf8', timeout: 300000, env: { PATH: process.env.PATH, HOME: process.env.HOME } })
  expect(r.status, r.stderr).toBe(0)
  const x = JSON.parse(/@@ALLOC (.*)/.exec(r.stdout)![1]!) as Record<'off' | 'on', { bytes: number; pd: number; sound: boolean; grows: number }>
  console.log('PD_IO_ALLOC', JSON.stringify(x), 'on−off', x.on.bytes - x.off.bytes)
  expect(x.off.sound && x.on.sound).toBe(true) // 소리가 실제로 남(빈 길을 잰 것이 아님)
  expect([x.off.pd, x.on.pd]).toEqual([0, 0])
  expect([x.off.grows, x.on.grows]).toEqual([0, 0])
  expect(x.on.bytes - x.off.bytes).toBeLessThanOrEqual(64 * 1024)
}, 320_000)
