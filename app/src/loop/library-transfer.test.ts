/**
 * CW-205 라이브러리 파일 옮기기 (마스터 플랜 P2): 다른 컴퓨터·다른 사람의 파일을 가져올 때
 *  - 지금 라이브러리를 덮지 않고, 같은 ID인데 내용이 다르면 **지금 것을 그대로 두고 그렇다고 센다**(전에는 "이미 있는 것"으로 뭉뚱그림),
 *  - 변조된 파일(그림 자리에 웹 주소·스크립트, 모르는 종류, 틀린 경로, 너무 큼)은 그 항목만 버리거나 파일을 거절한다.
 * 라이브러리 파일에는 이 컴퓨터의 파일 경로가 들어가지 않는다(TD·Blender 안 경로만) — 아래 마지막 시험.
 */
import { describe, expect, it } from 'vitest'
import { tearExternal } from './external-fragment.ts'
import { LIBRARY_FILE_KIND, MAX_LIBRARY_FILE_CHARS, emptyLibrary, exportLibrary, importLibrary } from './library.ts'

const struct = { ops: [{ path: '/project1/noise1', name: 'noise1', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] }
const ext = (id: string, name?: string) => { const e = tearExternal(struct as never, 'td', '/project1/noise1', [], { id, now: 1 }); return name ? { ...e, name, nameEdited: true } : e }
const file = (externals: unknown[]) => JSON.stringify({ kind: LIBRARY_FILE_KIND, version: 1, items: [], externals })

describe('CW-205 같은 ID, 다른 내용', () => {
  it('다른 컴퓨터에서 이름을 고친 같은 조각: 지금 것을 그대로 두고 "내용이 다른 것"으로 센다(덮지도 둘로 만들지도 않음)', () => {
    const mine = { ...emptyLibrary(), externals: [ext('e1', '내 이름')] }
    const r = importLibrary(mine, file([ext('e1', '저쪽 이름'), ext('e2')]))
    if ('error' in r) throw new Error(r.error)
    expect(r).toMatchObject({ added: 1, duplicates: 0, conflicts: 1 })
    expect(r.state.externals.find((x) => x.id === 'e1')!.name).toBe('내 이름')
  })
  it('완전히 같은 것은 그대로 "이미 있는 것"', () => {
    const mine = { ...emptyLibrary(), externals: [ext('e1')] }
    expect(importLibrary(mine, exportLibrary(mine))).toMatchObject({ added: 0, duplicates: 1, conflicts: 0 })
  })
})

describe('CW-205 변조된 파일', () => {
  it('그림 자리에 웹 주소나 스크립트가 있으면 그림만 버리고(불러오지 않음) 조각은 남긴다', () => {
    for (const thumb of ['http://example.com/x.jpg', 'javascript:alert(1)', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=']) {
      const r = importLibrary(emptyLibrary(), file([{ ...ext('e1'), thumb }]))
      if ('error' in r) throw new Error(r.error)
      expect(r.added).toBe(1)
      expect(r.state.externals[0]!.thumb).toBeUndefined()
    }
  })
  it('모르는 종류·뿌리가 단계에 없음·경로 모양이 틀림 → 그 항목만 버리고 센다', () => {
    const good = ext('ok')
    const bad = [{ ...ext('k1'), kind: 'script' }, { ...ext('k2'), rootPath: '/elsewhere' }, { ...ext('k3'), rootPath: 'C:\\Windows\\x' }, { ...ext('k4'), source: 'photoshop' }] // EXT-TEAR-ANY(R3): max·ableton은 이제 아는 출처 — 정말 모르는 출처로 시험
    const r = importLibrary(emptyLibrary(), file([good, ...bad]))
    if ('error' in r) throw new Error(r.error)
    expect(r).toMatchObject({ added: 1, dropped: 4 })
  })
  it('너무 크거나 남의 파일·JSON 아님은 파일째 거절(지금 라이브러리 그대로)', () => {
    expect(importLibrary(emptyLibrary(), 'x'.repeat(MAX_LIBRARY_FILE_CHARS + 1))).toEqual({ error: expect.stringContaining('너무 커요') })
    expect(importLibrary(emptyLibrary(), JSON.stringify({ kind: 'other', externals: [] }))).toEqual({ error: expect.stringContaining('종류 표시') })
    expect(importLibrary(emptyLibrary(), '\u0000')).toEqual({ error: expect.stringContaining('JSON') })
  })
  it('내보낸 파일에는 이 컴퓨터의 파일 경로가 없다(조각의 경로는 TD·Blender 안 경로)', () => {
    const text = exportLibrary({ ...emptyLibrary(), externals: [ext('e1')] })
    expect(text).not.toMatch(/[A-Za-z]:\\|\/home\/|\/Users\/|file:\/\//)
  })
})
