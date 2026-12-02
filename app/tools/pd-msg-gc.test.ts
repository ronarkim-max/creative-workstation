/**
 * RUE P1-msg 소리 스레드 할당 — 사용자 승인 11-27(DECISION_REQUESTS 끝 "예외 승인 (권장)", USER_ACTION_QUEUE FC-9):
 *   같은 기호 재사용 경로 할당 0 · 처음 보는 기호는 엔진당 4096개 상한 · 숫자 사건 보고는 보고 1회(약 85 ms = 4096프레임)당 ≤ 2.3 KB.
 * ① 실제 전송 길(tools/pd-msg-gc.ts: Worker + 진짜 MessagePort + 묶음 cw-music + 메인 pdOut.receiveEv): 메시지마다 고유 번호 → 받은 사건의 번호로 빠짐·겹침·엉뚱함을 따로 셈(4차 5) ·
 *    짝마다(평균 아님 — 4차 2) |B − C| ≤ 2.3 KB × 보고 수(6000블록 = 187.5 보고 → 0.43 MB).
 * ② 연속 값 길 전체(rack-extras·보고·실제 전송 — 4차 6): 옛 판(ui-r5 — P1-msg 전, 임시 git worktree)과 새 판을 같은 일꾼·같은 [snapshot~] 패치로 → 구간마다 새 − 옛 ≤ 2.3 KB × 보고 수.
 *    차례 고정(7차 D5 — tools/pd-msg-gc.ts·worker): 일꾼은 보고마다 부모의 답(메시지 + 'gc-ack')을 다 받은 뒤 다음 블록으로 · 국면 바꿈도 부모 확인 뒤 · 데우기 20000블록(메시지 없음). 그 전에는 메시지 도착 차례(부하)에 따라 ① 3B−4C가 0.36~0.92 MB로 갈렸다. ①은 (그대로) 같은 측정을 3번 돌려 짝마다(같은 회 안의 B·C) |B − C|의 최솟값으로 판정(구간을 따로 최소로 하면 회가 섞임 — C가 낮게 나온 회도 있었음). 여유 없이 승인값 그대로 — 단 데우기 구간(① 1B, ② 1A)은 판정 밖 · ① 3B는 같은 한계로 판정(값은 찍음).
 *    이 힙 측정은 64바이트 넘는 ArrayBuffer 내용(V8 힙 밖)을 못 본다 — 보고 칸 바이트는 pd-msg.test.ts 'D2'가 직접 셈(5차).
 * 한계: 힙 사용량 + GC가 비운 양(v8 GCProfiler)으로 잰 Node 추정치(Chrome 오디오 스레드 증명 아님) · 감도 S − C > 2.5 MB로 재는 법이 잡음을 확인.
 */
import { spawnSync, execFileSync } from 'node:child_process'
import { existsSync, rmSync, symlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const KB_PER_REPORT = 2.3e3, REPORTS = (6000 * 128) / 4096, LIMIT = KB_PER_REPORT * REPORTS
const run = (args: string[]) => {
  const r = spawnSync(process.execPath, ['--single-threaded', resolve('tools/pd-msg-gc.ts'), '6000', ...args], { encoding: 'utf8', timeout: 600000, env: { PATH: process.env.PATH, HOME: process.env.HOME } }) // 시험 러너의 환경(NODE_ENV=test 등)이 묶음 동작을 바꾸지 않게 · --single-threaded: V8 최적화를 같은 차례로(되풀이해도 같은 바이트 — 동시 최적화 시점에 따라 바탕이 57/106 MB로 갈리던 것)
  expect(r.status, r.stderr).toBe(0)
  return JSON.parse(/@@RESULT (.*)/.exec(r.stdout)![1]!) as Record<string, { bytes: number; sent: number; events: number; backs: number; pd: boolean; health: { evDrop: number; msgDrop: number } }> & { total: { sent: number; events: number; missing: number; dup: number; stray: number } }
}

it('① 실제 전송 길: 메시지 하나하나가 사건으로(빠짐·겹침 0) · 짝마다 |B − C| ≤ 2.3 KB/보고 · 감도 대조는 잡힘', () => {
  const runs = [run([]), run([]), run([])] // 7차 D5: 세 번 → 짝마다 최솟값(잡음은 더하는 쪽으로만)
  for (const x of runs) expect(x.total).toMatchObject({ events: x.total.sent, missing: 0, dup: 0, stray: 0 }) // 회마다 빠짐·겹침 0
  const R = runs[0]!, gap = (b: string, c: string) => Math.min(...runs.map((x) => Math.abs(x[b]!.bytes - x[c]!.bytes)))
  console.log('PD_ALLOC_RUNS', runs.map((x) => ['3B', '4C', '5B', '6C', '7B', '8C'].map((k) => +(x[k]!.bytes / 1e6).toFixed(3)).join(' ')).join(' | '))
  console.log('PD_ALLOC', JSON.stringify(Object.fromEntries(Object.entries(R).filter(([k]) => k !== 'total').map(([k, v]) => [k, +((v as { bytes: number }).bytes / 1e6).toFixed(3)]))), JSON.stringify(R.total))
  for (const k of ['1B', '3B', '5B', '7B', '4C', '6C', '8C']) expect(R[k]!.pd).toBe(true)
  expect(R.total.sent).toBeGreaterThan(5000)
  expect(R.total).toMatchObject({ events: R.total.sent, missing: 0, dup: 0, stray: 0 })
  for (const b of ['1B', '3B', '5B', '7B']) { expect(R[b]!.events).toBeGreaterThan(R[b]!.sent * 0.9); expect(R[b]!.backs).toBeGreaterThan(100); expect(R[b]!.health).toMatchObject({ evDrop: 0, msgDrop: 0 }) }
  // 1B는 데우기(새 길 함수가 최적화 전 — 값만 찍음) · 3B부터 같은 한계(Claude 6차: 3B가 넘던 원인 = 최적화 전 Float64Array 칸 거듭 읽기, pd-ev.ts take()에서 한 번만 읽게 고침)
  for (const [b, c] of [['3B', '4C'], ['5B', '6C'], ['7B', '8C']] as const) expect(gap(b, c)).toBeLessThanOrEqual(LIMIT)
  for (const x of runs) expect(x['9S']!.bytes - x['8C']!.bytes).toBeGreaterThan(2.5e6) // 감도는 회마다
}, 900000)

it('② 연속 값 길 전체(rack-extras·보고·전송): 옛 판(ui-r5) 대비 보고당 증가 ≤ 2.3 KB(승인값)', () => {
  const repo = resolve('..'), old = '/tmp/pd-bitsame-old-app'
  if (existsSync(old)) rmSync(old, { recursive: true, force: true })
  execFileSync('git', ['-C', repo, 'worktree', 'prune']) // 지난 회가 끊겨(환경 재시작 등) 반쯤 남은 등록도 치움
  execFileSync('git', ['-C', repo, 'worktree', 'add', '--detach', old, 'origin/claude/ui-r5'])
  try {
    symlinkSync(resolve('node_modules'), resolve(old, 'app/node_modules'))
    const O = run(['--app', resolve(old, 'app'), '--patch', 'lfo', '--phases', 'A,A,A,A']), N = run(['--patch', 'lfo', '--phases', 'A,A,A,A'])
    for (const k of ['1A', '2A', '3A']) { expect(O[k]!.pd).toBe(true); expect(N[k]!.pd).toBe(true) } // 두 판 모두 Pd 엔진이 실제로 돈 구간만 비교
    const d = ['2A', '3A'].map((k) => N[k]!.bytes - O[k]!.bytes) // 1A는 데우기(최적화 전) — 판정 밖, 값은 찍음
    console.log('PD_ALLOC_CONT old', ['1A', '2A', '3A'].map((k) => O[k]!.bytes), 'new', ['1A', '2A', '3A'].map((k) => N[k]!.bytes), 'B/report(2A·3A)', d.map((x) => Math.round(x / REPORTS)))
    for (const x of d) expect(x).toBeLessThanOrEqual(LIMIT)
    expect(N['3A']!.backs).toBeGreaterThan(100) // 새 판에서 수 사건 묶음이 실제로 오감
  } finally { execFileSync('git', ['-C', repo, 'worktree', 'remove', '--force', old]) }
}, 900000)
