/**
 * PERF-WORKER-01: Inspector '빼면 소리가' 다시 돌려 보기를 다른 줄로 — ① 스레드 쪽 계산(구조화 복제한 작품 · 얼림) = 메인 계산 비트 일치
 * ② 마지막 요청만 돎(끌기 여러 걸음 중 가운데는 건너뜀) · 답은 같은 key에만 ③ 스레드가 없거나 죽으면 메인에서 같은 답(정직한 대체).
 */
import { describe, expect, it } from 'vitest'
import { ReplayOffload, replayJob, type ReplayPort, type ReplayReply, type ReplayRequest } from './replay-offload-core.ts'
import { replayedSoundEffect } from '../loop/sim-live.ts'
import { simExampleProject } from '../loop/particles.ts'
import { createDocumentStore } from '../model/history.ts'

/** 상태(입자)를 거쳐 소리에 닿는 작품 — 바람(node-sensor-noise)을 빼면 입자 정렬도 → 소리 조절이 달라짐(p5-capture.test CW-503과 같은 경우) */
function stateCase() {
  const p = createDocumentStore(simExampleProject()).getSnapshot().document, voices = ['node-audio-fm']
  return { p, voices, id: 'node-sensor-noise' }
}
/** 가짜 스레드: 보낸 것을 모아 두었다가 손으로 답함(진짜 스레드처럼 구조화 복제) */
function fakePort() {
  const sent: ReplayRequest[] = []; let reply: (r: ReplayReply) => void = () => {}, fail: (w: string) => void = () => {}
  const port: ReplayPort = { post: (m) => sent.push(structuredClone(m)), onReply: (f) => { reply = f }, onFail: (f) => { fail = f } }
  const answer = (i = 0) => { const m = sent.splice(i, 1)[0]!; reply({ seq: m.seq, ok: true, result: replayJob(m) }) }
  return { port, sent, answer, die: (w: string) => fail(w) }
}

describe('PERF-WORKER-01 다시 돌려 보기 다른 줄', () => {
  it('구조화 복제한 작품을 스레드처럼 계산한 답 = 메인 답(비트 일치)', () => {
    const { p, voices, id } = stateCase()
    expect(id).toBeTruthy()
    const main = replayedSoundEffect(p, id!, voices)
    const viaWorker = replayJob(structuredClone({ project: p, nodeId: id!, voices }))
    expect(viaWorker).not.toBeNull(); expect(main!.change).toBeGreaterThan(0.001)
    expect(Object.is(viaWorker!.change, main!.change)).toBe(true)
    expect(viaWorker).toEqual(main)
  })
  it('도는 사이 들어온 요청은 가장 새 것 하나만 · 답은 같은 key에만 · 스레드 답 = 메인 답', () => {
    const { p, voices, id } = stateCase(), f = fakePort(), off = new ReplayOffload(f.port)
    const req = { project: p, nodeId: id!, voices }
    expect(off.request(req, 'a').status).toBe('pending')
    off.request(req, 'b'); off.request(req, 'c') // b는 c에 밀려 건너뜀
    expect(f.sent.map((m) => m.seq)).toEqual([1])
    f.answer() // a 답 → c를 보냄
    expect(off.request(req, 'a')).toEqual({ status: 'done', result: replayedSoundEffect(p, id!, voices), key: 'a' })
    expect(f.sent).toHaveLength(1)
    f.answer()
    expect(off.counts).toEqual({ worker: 2, main: 0, skipped: 1 })
    const c = off.request(req, 'c'); expect(c.status).toBe('done')
  })
  it('스레드가 없으면 메인에서 바로(전과 같음) · 스레드가 죽으면 맡긴 요청을 메인에서 같은 답으로', () => {
    const { p, voices, id } = stateCase(), req = { project: p, nodeId: id!, voices }, want = replayedSoundEffect(p, id!, voices)
    const none = new ReplayOffload(null)
    expect(none.request(req, 'x')).toEqual({ status: 'done', result: want, key: 'x' })
    const f = fakePort(), off = new ReplayOffload(f.port)
    expect(off.request(req, 'y').status).toBe('pending')
    f.die('죽음')
    expect(off.usingWorker).toBe(false)
    expect(off.request(req, 'y')).toEqual({ status: 'done', result: want, key: 'y' })
    expect(off.counts.main).toBe(1)
  })
})
