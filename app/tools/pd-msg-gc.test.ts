/**
 * RUE P1-msg 검토 2차 1 · 3차 1·2 — 소리 스레드 새 할당.
 * ① 실제 전송 길(tools/pd-msg-gc.ts: Worker + 진짜 MessagePort + 묶음 cw-music + 메인 pdOut.receiveEv·'pd-ev-back'): 진짜 사건 칸은 어느 구간이든 늘 돌려줌.
 *    전체 보낸 메시지 수 = 받은 사건 수(정확히) · B 구간마다 사건이 흐름·칸을 돌려받음·끝 health 손실 0·기다림 아님 — 새 길이 멈춘 채 통과하지 않게.
 *    짝 셋 평균 |B − C| < 0.8 MB/6000블록(C = 같은 수·꼴 받는 메시지 + 같은 크기 칸 옮김) · S(블록마다 약 1 KB) − C > 2.5 MB(감도).
 *    잰 값(11-27): B − C 평균 +0.40·+0.44 MB ≈ 보고당 약 2 KB — 묶음을 보고에 실어 옮기는(직렬화·transfer) 몫. JS 코드 몫은 ②에서 ~0.
 * ② 연속 값 길(커널 직접 — 전송 빼고): [snapshot~] 수 사건이 블록마다 나는 패치에서 사건 묶음 받기·돌려주기를 하든 안 하든 JS 할당 차이 < 0.05 MB/60000블록.
 *    (전송 자체 — 묶음 직렬화·돌려받는 메시지 역직렬화 — 는 플랫폼 몫이라 ①의 C로 잼. 기록: PD_ENGINE_RUN 8-3)
 * 한계(정직하게): 힙 사용량 + GC가 비운 양(v8 GCProfiler)으로 잰 Node 추정치. Chrome 오디오 스레드 증명 아님 · 잡음(±0.15 MB/6000블록) 밑은 '0'이라 못 함.
 */
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('① 실제 전송 길: 새 길(시각 메시지·사건 묶음 옮김·돌려받음)이 대조와 정한 허용 차이 안 · 새 길이 실제로 돌았음(사건 수 정확히) · 감도 대조는 잡힘', () => {
  const r = spawnSync(process.execPath, [resolve('tools/pd-msg-gc.ts'), '6000'], { encoding: 'utf8', timeout: 400000 })
  expect(r.status, r.stderr).toBe(0)
  const m = /@@RESULT (.*)/.exec(r.stdout); expect(m, r.stdout).toBeTruthy()
  const R = JSON.parse(m![1]!) as Record<string, { bytes: number; sent: number; events: number; backs: number; health: { evDrop: number; msgDrop: number; evWait: boolean } }>
  console.log('PD_ALLOC', JSON.stringify(Object.fromEntries(Object.entries(R).filter(([k]) => k !== 'total').map(([k, v]) => [k, +(v.bytes / 1e6).toFixed(3)]))))
  for (const b of ['1B', '3B', '5B', '7B']) {
    expect(R[b]!.sent).toBeGreaterThan(1000)
    expect(R[b]!.events).toBeGreaterThan(R[b]!.sent * 0.9) // 구간 안에서도 새 길이 돎(늦게 닿은 메시지는 이웃 구간으로 밀릴 수 있어 구간별은 ±)
    expect(R[b]!.backs).toBeGreaterThan(100)
    expect(R[b]!.health).toEqual({ evDrop: 0, msgDrop: 0, evWait: false })
  }
  const T = (R as unknown as { total: { sent: number; events: number } }).total
  expect(T.sent).toBeGreaterThan(5000); expect(T.events).toBe(T.sent) // 사건 전송량 정확히(하나라도 멈추거나 잃으면 실패)
  const pairs = [['3B', '4C'], ['5B', '6C'], ['7B', '8C']] as const, d = pairs.map(([b, c]) => R[b]!.bytes - R[c]!.bytes), mean = d.reduce((a, x) => a + x, 0) / d.length
  console.log('PD_ALLOC_BC', d.map((x) => +(x / 1e6).toFixed(3)), +(mean / 1e6).toFixed(3))
  // 허용 차이 근거(총괄 11-27 (a) — 사용자 확인 후보 USER_ACTION_QUEUE FC-8 · 계획 §10 수용 기준 4 풀이 · PD_ENGINE_RUN 8-3):
  // 묶음을 보고에 실어 옮기는 postMessage 직렬화·transfer·돌려받기 = 기존 보고 경로 예외(music-dsp.ts:16)와 같은 범주.
  // 잰 값 +0.35 MB/6000블록(보고 187개 ≈ 1.9 KB/보고, 실제 앱 연속 값 길은 약 2.3 KB/보고) · 커널 JS 몫 ≈ 0(②). 한계 0.8 MB ≈ 4.3 KB/보고 — 이보다 크면 다시 판단
  expect(Math.abs(mean)).toBeLessThan(0.8e6) // 양쪽 한계(3차 1)
  expect(R['9S']!.bytes - R['8C']!.bytes).toBeGreaterThan(2.5e6)
}, 600000)

it('② 연속 값 길(커널 직접 · 따로 프로세스): 수 사건 묶음을 받고 돌려줘도 커널 JS 할당 차이 < 0.05 MB/60000블록', () => {
  const r = spawnSync(process.execPath, [resolve('tools/pd-msg-alloc-cont.ts')], { encoding: 'utf8', timeout: 120000 })
  expect(r.status, r.stderr).toBe(0)
  const c = JSON.parse(/@@CONT (.*)/.exec(r.stdout)![1]!) as { off: number; on: number; n: number }
  console.log('PD_ALLOC_CONT', JSON.stringify(c))
  expect(c.n).toBeGreaterThan(100000) // 수 사건이 실제로 흘렀음
  expect(Math.abs(c.on - c.off)).toBeLessThan(0.05e6)
}, 180000)
