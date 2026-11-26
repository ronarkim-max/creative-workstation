/** FX-05: 파일 샘플 자산의 원래 경로·길이(있을 때만) — 형식 검사·더하기 함수. 옛 작품(둘 다 없음)도 그대로 맞음 */
import { describe, expect, it } from 'vitest'
import { emptyMusic, musicProblems } from '../model/music.ts'
import { addFileAsset } from '../model/music-edit.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const SHA = 'a'.repeat(64)
describe('FX-05 샘플 자산', () => {
  it('원래 경로·길이를 남기고, 같은 지문은 하나로', () => {
    const r = addFileAsset(emptyMusic(), { name: 'x.wav', bytes: 10, sha256: SHA, path: 'C:\\Users\\me\\x.wav', seconds: 1.23456 }, id)
    expect(r.music.assets[0]!.file).toEqual({ name: 'x.wav', bytes: 10, sha256: SHA, path: 'C:\\Users\\me\\x.wav', seconds: 1.235 })
    expect(musicProblems(r.music)).toEqual([])
    expect(addFileAsset(r.music, { name: 'y.wav', bytes: 10, sha256: SHA }, id).assetId).toBe(r.assetId)
  })
  it('브라우저(경로 모름)·옛 작품은 그 칸 없이', () => {
    const r = addFileAsset(emptyMusic(), { name: 'x.wav', bytes: 10, sha256: SHA }, id)
    expect(r.music.assets[0]!.file).toEqual({ name: 'x.wav', bytes: 10, sha256: SHA })
    expect(musicProblems(r.music)).toEqual([])
  })
  it('틀린 칸은 잡음', () => {
    const m = emptyMusic(), bad = (file: object) => musicProblems({ ...m, assets: [{ id: 'a1', name: 'x', kind: 'file', file: { name: 'x', bytes: 1, sha256: SHA, ...file } }] })
    expect(bad({ path: 5 }).join()).toMatch(/file\.path/)
    expect(bad({ seconds: -1 }).join()).toMatch(/file\.seconds/)
    expect(bad({ pcm: 'data:' }).join()).toMatch(/모르는 칸/)
  })
})
