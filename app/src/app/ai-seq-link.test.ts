/** SEQ-LINK-01 화면 쪽: 이을 앱 고르기(시퀀서를 뺐으면 없음 · 알아서면 TD·Max · Pd 트랙이 있을 때만 Pd) */
import { describe, expect, it } from 'vitest'
import { seqLinkApps } from './ai-seq-link.ts'

describe('SEQ-LINK-01 seqLinkApps', () => {
  it('알아서 = TD·Max(+ Pd 트랙이 있으면 Pd)', () => {
    expect(seqLinkApps(undefined, false)).toEqual(['touchdesigner', 'max'])
    expect(seqLinkApps(undefined, true)).toEqual(['touchdesigner', 'max', 'pd'])
  })
  it('사람이 고르면 고른 것만 · 시퀀서를 안 골랐으면 잇지 않음', () => {
    expect(seqLinkApps(['music', 'td'], true)).toEqual(['touchdesigner'])
    expect(seqLinkApps(['music', 'pd', 'max'], true)).toEqual(['max', 'pd'])
    expect(seqLinkApps(['td', 'max'], true)).toEqual([])
    expect(seqLinkApps(['music'], false)).toEqual([])
  })
})

// CM-SEQ-LINK-01(PC 12-04: Code Mode 채택으로 들어온 kick·bass가 TD·Max에 안 이어졌음 — 잇기는 첫 짓기 끝에 한 번뿐이었음)
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { answerCm, setCmStore } from './cm-work.ts'

describe('CM-SEQ-LINK-01 Code Mode 채택 = 트랙 + 박·음·대역 잇기 한 칸', () => {
  it('채택하면 music.outs에 beat·note(TD·Max) · bands · 실행 취소 한 번에 모두 빠짐', async () => {
    const store = createDocumentStore(aiCanvasProject()); setCmStore(store)
    try {
      const music = [{ op: 'track', preset: 'kick', name: 'kick', as: 'k' }, { op: 'pattern', track: '$k', steps: 'x...x...x...x...' }, { op: 'track', preset: 'bass', name: 'bass', as: 'b' }, { op: 'clip', track: '$b', start: 0, length: 16, notes: [{ at: 0, dur: 1, pitch: 36 }] }]
      const pv = await answerCm({ op: 'cm-preview', steps: [], music })
      expect(pv.ok).toBe(true); expect(pv.text).toMatch(/잇기/)
      const before = store.getCommittedState().document.music
      const c = await answerCm({ op: 'cm-commit', steps: [], music, label: 't' })
      expect(c.ok).toBe(true)
      const m = store.getCommittedState().document.music!
      expect(m.tracks.map((t) => t.name)).toEqual(['kick', 'bass'])
      const outs = (m.outs ?? []).map((o) => `${o.app}:${o.name}`)
      for (const w of ['touchdesigner:beat', 'touchdesigner:note', 'max:beat', 'max:note']) expect(outs).toContain(w)
      expect(m.bands?.to).toEqual(['touchdesigner', 'max'])
      store.undo()
      expect(store.getCommittedState().document.music).toEqual(before)
      // 검토 ③: 트랙이 이미 있는 작품에서 사람이 연결·대역을 끊었으면 다른 편집(bpm)을 채택해도 되살리지 않음
      await answerCm({ op: 'cm-commit', steps: [], music, label: 't2' })
      const cut = { ...store.getCommittedState().document.music! }; delete (cut as { outs?: unknown }).outs; delete (cut as { bands?: unknown }).bands
      expect(store.dispatch({ id: 'cut', label: 'cut', origin: 'user', ops: [{ type: 'music.set', args: { music: cut } }] }).ok).toBe(true)
      expect((await answerCm({ op: 'cm-commit', steps: [], music: [{ op: 'bpm', bpm: 100 }], label: 't3' })).ok).toBe(true)
      const after = store.getCommittedState().document.music!
      expect(after.bpm).toBe(100); expect(after.outs ?? []).toEqual([]); expect(after.bands).toBeUndefined()
    } finally { setCmStore(null) }
  })
})
