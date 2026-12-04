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
