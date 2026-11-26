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
    const same = addFileAsset(r.music, { name: 'y.wav', bytes: 10, sha256: SHA }, id)
    expect(same.assetId).toBe(r.assetId); expect(same.music).toBe(r.music) // 새로 안 것이 없으면 작품 그대로(편집 기록 안 생김)
  })
  it('같은 지문 다시 연결: 경로를 몰랐던 옛 자산에 원래 경로·길이를 채움(이름은 그대로)', () => {
    const old = addFileAsset(emptyMusic(), { name: 'x.wav', bytes: 10, sha256: SHA }, id)
    const r = addFileAsset(old.music, { name: 'renamed.wav', bytes: 10, sha256: SHA, path: '/home/me/x.wav', seconds: 2 }, id)
    expect(r.assetId).toBe(old.assetId); expect(r.music.assets).toHaveLength(1)
    expect(r.music.assets[0]!.file).toEqual({ name: 'x.wav', bytes: 10, sha256: SHA, path: '/home/me/x.wav', seconds: 2 })
    expect(old.music.assets[0]!.file!.path).toBeUndefined() // 앞 판은 그대로(되돌리기)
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

describe('FX-05 다시 연결 → 저장된 원래 경로 · 실행 취소', () => {
  it('작품 명령(music.set) 한 칸 — 실행 취소하면 경로 없는 옛 자산으로', async () => {
    const { createDocumentStore } = await import('../model/history.ts')
    const { createSeedProject } = await import('../model/seed.ts')
    const { transaction } = await import('../app/editing.ts')
    const old = addFileAsset(emptyMusic(), { name: 'x.wav', bytes: 10, sha256: SHA }, id).music
    const store = createDocumentStore({ ...createSeedProject(), music: old })
    const next = addFileAsset(old, { name: 'x.wav', bytes: 10, sha256: SHA, path: '/home/me/x.wav' }, id).music
    expect(store.dispatch(transaction([{ type: 'music.set', args: { music: next } }], '샘플 가져오기 · x.wav')).ok).toBe(true)
    expect(store.getSnapshot().document.music!.assets[0]!.file!.path).toBe('/home/me/x.wav')
    store.undo()
    expect(store.getSnapshot().document.music!.assets[0]!.file!.path).toBeUndefined()
  })
})
