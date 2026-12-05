/** FX-10 검토 11-26: AI가 실제로 읽는 길(첫 짓기 app_read_work · Code Mode cm-read)의 시퀀서 요약이 작품 박자(3/4)를 씀. 등급: unit(진짜 문서 저장소 · 진짜 답 함수) */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { emptyMusic } from '../model/music.ts'
import { answerWork, beginLiveWork, endLiveWork } from './ai-live-work.ts'
import { answerCm, setCmStore } from './cm-work.ts'

const threeFour = () => { const p = aiCanvasProject(); return { ...p, music: emptyMusic(), timeline: { tempo: [{ atBeat: 0, bpm: 120 }], beatsPerBar: 3, loop: null, leader: 'app-result', tempoOwner: 'app' } } as typeof p }
afterEach(() => { endLiveWork(); setCmStore(null) })

describe('FX-10 AI 읽기 = 작품 박자', () => {
  it('첫 짓기 read', () => {
    beginLiveWork(createDocumentStore(threeFour()), null)
    const r = answerWork({ op: 'read' }); expect(r.ok).toBe(true)
    expect(r.text).toMatch(/"beatsPerBar":3\b/); expect(r.text).toMatch(/"barSeconds":1\.5\b/)
  })
  it('Code Mode cm-read', async () => {
    setCmStore(createDocumentStore(threeFour()))
    const r = await answerCm({ op: 'cm-read' } as never); expect(r.ok).toBe(true)
    expect((r as { text: string }).text).toMatch(/"beatsPerBar":3\b/)
  })
})
