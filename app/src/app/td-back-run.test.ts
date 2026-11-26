/**
 * TD-BACK-01 화면 쪽: 받은 묶음이 그물 중계기가 읽는 자리(tdChannelValues)와 Pd [r cw_td_<이름>]으로 가는지. 등급: unit.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyTdBack, tdBackValues } from './td-back-run.ts'
import { tdChannelValues } from './route-runner.ts'
import { readRaw } from './mesh-runner.ts'
import { musicTransport } from './music-shared.ts'
import { tdBackBinding, tdBackKey } from '../loop/td-back.ts'
import type { Project } from '../model/types.ts'

afterEach(() => { tdBackValues.clear(); tdChannelValues.clear(); vi.restoreAllMocks() })

describe('TD-BACK-01 받은 값 나르기', () => {
  it('그물 받기 노드가 읽는 자리로(같은 열쇠) — readRaw가 그 값을 읽음 · 오래되면 안 읽음', () => {
    expect(applyTdBack({ brightness: 0.42, Bad: 1 }, undefined, 1000)).toEqual(['brightness'])
    expect(tdChannelValues.get(tdBackKey('brightness'))).toEqual({ value: 0.42, at: 1000 })
    expect(readRaw(tdBackBinding('brightness'), 2000)).toBe(0.42)
    expect(readRaw(tdBackBinding('brightness'), 9000)).toBeNull()
    expect(readRaw(tdBackBinding('motion'), 2000)).toBeNull()
  })
  it('Pd 트랙: 패치가 [r cw_td_<이름>]으로 듣는 이름만 그 트랙에 보냄', () => {
    const sent: unknown[] = []
    vi.spyOn(musicTransport, 'pdSend').mockImplementation((t, n, v) => { sent.push([t, n, v]); return true })
    const doc = { composition: { nodes: {}, nodeOrder: [] }, music: { tracks: [
      { id: 'pd1', pd: { patch: 'obj 10 10 r cw_td_low;\nobj 10 40 r cw_td_chapter;' } }, { id: 'pd2', pd: { patch: 'obj 1 1 r cw_time;' } }, { id: 'drums' },
    ] } } as unknown as Project
    applyTdBack({ low: 0.5, chapter: 2, motion: 0.1 }, doc, 1)
    expect(sent).toEqual([['pd1', 'cw_td_low', 0.5], ['pd1', 'cw_td_chapter', 2]])
  })
})
