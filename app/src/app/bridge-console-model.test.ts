import { describe, expect, it } from 'vitest'
import { bridgeLogStore, logAsText, parseLogAnswer, parseRunAnswer, runAsText } from './bridge-console-model.ts'

const answer = (lines: unknown[], extra: Record<string, unknown> = {}) => ({
  program: 'blender', status: 'ok', lines, next: lines.length, dropped: 0,
  link: { state: 'ready', session: 1, frames: 3, lastFrameAgeMs: 5, connectedMs: 100 }, facts: { timer: { fails: 2 } }, replyMs: 12, answering: true, ...extra,
})

describe('SCRIPT-CONSOLE-01 화면 쪽 검사(데스크톱 답도 바깥 데이터)', () => {
  it('기록 답: 모양이 틀리면 통째로 버리고, 글은 제어 문자를 지우고 400자로', () => {
    expect(parseLogAnswer(null, 'blender')).toBeNull()
    expect(parseLogAnswer(answer([]), 'td')).toBeNull() // 물은 프로그램과 다른 답
    expect(parseLogAnswer(answer([{ seq: 1, text: 3 }]), 'blender')).toBeNull()
    expect(parseLogAnswer(answer([], { status: 'great' }), 'blender')).toBeNull()
    const a = parseLogAnswer(answer([{ seq: 1, t: 5, src: 'bridge', level: 'error', text: `<b>bold</b>\u0007${'x'.repeat(900)}` }, { seq: 2, t: 6, src: 'evil', level: 'boom', text: 'ok' }]), 'blender')!
    expect(a.lines[0]).toMatchObject({ src: 'bridge', level: 'error' })
    expect(a.lines[0]!.text.startsWith('<b>bold</b>x')).toBe(true)
    expect(a.lines[0]!.text).toHaveLength(400)
    expect(a.lines[1]).toMatchObject({ src: 'app', level: 'info' })
    expect(a.replyMs).toBe(12)
  })

  it('기록 고리: 같은 줄은 한 번만, 500줄 상한', () => {
    bridgeLogStore.reset()
    const lines = Array.from({ length: 300 }, (_, i) => ({ seq: i + 1, t: 1, src: 'bridge', level: 'info', text: `l${i + 1}` }))
    bridgeLogStore.merge(parseLogAnswer(answer(lines), 'blender')!)
    bridgeLogStore.merge(parseLogAnswer(answer(lines), 'blender')!)
    expect(bridgeLogStore.get('blender').lines).toHaveLength(300)
    const more = Array.from({ length: 300 }, (_, i) => ({ seq: 301 + i, t: 1, src: 'app', level: 'warn', text: `m${i}` }))
    bridgeLogStore.merge(parseLogAnswer({ ...answer(more), next: 600 }, 'blender')!)
    expect(bridgeLogStore.get('blender').lines).toHaveLength(500)
    expect(bridgeLogStore.get('blender').lines[0]!.seq).toBe(101)
    expect(logAsText('blender', bridgeLogStore.get('blender').lines.slice(-1))).toMatch(/Blender 앱 warn: m299$/)
  })

  it('실행 답: id·프로그램·상태 모양, 출력 길이 상한, 누가(사람/AI 허락/자유) 그대로', () => {
    expect(parseRunAnswer({ id: 'x', program: 'blender', status: 'ran', by: 'person' })).toBeNull()
    expect(parseRunAnswer({ id: 'c0123456789', program: 'live', status: 'ran', by: 'person' })).toBeNull()
    expect(parseRunAnswer({ id: 'c0123456789', program: 'td', status: 'done', by: 'person' })).toBeNull()
    const r = parseRunAnswer({ id: 'c0123456789', program: 'td', status: 'ran', by: 'ai', how: 'ai-free', result: 'ok', out: 'a'.repeat(40000), value: '42', ms: 3, cut: 8000, at: 1, endedAt: 2, sha256: 'f'.repeat(64), limit: 5 })!
    expect(r.out).toHaveLength(32000)
    expect(r.how).toBe('ai-free')
    expect(runAsText(r, 'print(1)')).toMatch(/^TouchDesigner · AI\(자유 사용\) · ran · ok · 3 ms/)
  })
})
