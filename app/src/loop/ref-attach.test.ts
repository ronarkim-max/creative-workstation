// REF-ATTACH-01(#111) 갈래 A — 첨부 목록 상태 기계: 순번·같은 이름 구분·빼기·늦은 결과 버림(세대)·빠지는 자료
import { describe, expect, it } from 'vitest'
import { addRefs, clearRefs, emptyRefList, excludedRefs, kindOf, refPending, refTitle, removeRef, retryRef, setRefStatus, usableRefs, REF_MAX_BYTES, REF_MAX_COUNT } from './ref-attach.ts'
import type { AnalysisStatus } from './ref-evidence.ts'
import { aiNewPlan, AI_NEW_LEAD, AI_INSTRUCTION_MAX } from '../app/ai-new-start.ts'

const f = (name: string, type = '', size = 1000) => ({ name, type, size })
const ok = (id: string): AnalysisStatus => ({ state: 'ok', evidence: [{ id: `${id}-e`, attachmentId: id, feature: 'palette', grade: 'measured', summary: '주된 색 #ff0000', data: { colors: ['#ff0000'], weights: [1] }, method: '시험' }], notRead: [] })

describe('REF-ATTACH-01 첨부 목록', () => {
  it('종류 알아보기: 사진·영상·프로젝트 형식 · 모르는 형식은 null', () => {
    expect(kindOf('a.png', 'image/png')).toEqual({ kind: 'image' })
    expect(kindOf('clip.MOV', '')).toEqual({ kind: 'video' })
    expect(kindOf('work.cw.json', 'application/json')).toEqual({ kind: 'project', format: 'renat' })
    expect(kindOf('patch.maxpat', '')).toEqual({ kind: 'project', format: 'max' })
    expect(kindOf('net.toe', '')).toEqual({ kind: 'project', format: 'td' })
    expect(kindOf('scene.blend1', '')).toEqual({ kind: 'project', format: 'blender' })
    expect(kindOf('notes.txt', 'text/plain')).toBeNull()
  })

  it('종류마다 순번(붙인 순서) · 빼면 남은 것으로 다시 매김 · 같은 이름은 id로 구분하고 "(2)"', () => {
    let { list } = addRefs(emptyRefList(), [f('a.png', 'image/png'), f('v.mp4', 'video/mp4'), f('a.png', 'image/png'), f('p.cw.json')])
    expect(list.items.map((x) => refTitle(x.attachment))).toEqual(['사진 1', '영상 1', '사진 2', '프로젝트 1 · 르네트 테이블'])
    expect(list.items.map((x) => x.display)).toEqual(['a.png', 'v.mp4', 'a.png (2)', 'p.cw.json'])
    expect(new Set(list.items.map((x) => x.attachment.id)).size).toBe(4)
    list = removeRef(list, list.items[0]!.attachment.id)
    expect(list.items.map((x) => refTitle(x.attachment))).toEqual(['영상 1', '사진 1', '프로젝트 1 · 르네트 테이블'])
    expect(list.items[1]!.display).toBe('a.png') // 남은 같은 이름은 이제 하나
  })

  it('모르는 형식·너무 큰 파일·개수 초과는 분석하지 않고 목록에 이유와 함께 남김', () => {
    const many = Array.from({ length: REF_MAX_COUNT + 1 }, (_, i) => f(`p${i}.png`, 'image/png'))
    const r = addRefs(emptyRefList(), [f('x.txt', 'text/plain'), f('big.mp4', 'video/mp4', REF_MAX_BYTES + 1), ...many])
    expect(r.list.items[0]!.status).toMatchObject({ state: 'unsupported' })
    expect(r.list.items[1]!.status).toMatchObject({ state: 'unsupported', why: expect.stringContaining('너무 커요') })
    expect(r.list.items.at(-1)!.status).toMatchObject({ state: 'unsupported', why: expect.stringContaining(`${REF_MAX_COUNT}개까지`) })
    expect(r.added.every((x) => x.status.state === 'pending')).toBe(true)
    expect(r.added.length).toBe(REF_MAX_COUNT - 2)
  })

  it('늦은 결과: 뺀 자료·비운 목록·다시 읽기 전 세대의 결과는 버림 — 다른 요청에 섞이지 않음', () => {
    let { list } = addRefs(emptyRefList(), [f('a.png', 'image/png'), f('b.png', 'image/png')])
    const [a, b] = list.items.map((x) => x.attachment.id) as [string, string]
    list = removeRef(list, a)
    expect(setRefStatus(list, a, 0, ok(a))).toBe(list) // 뺀 자료
    list = setRefStatus(list, b, 0, { state: 'failed', why: '깨짐' })
    const r = retryRef(list, b); list = r.list
    expect(r.item!.gen).toBe(1)
    expect(setRefStatus(list, b, 0, ok(b)).items[0]!.status.state).toBe('pending') // 옛 세대 결과 버림
    list = setRefStatus(list, b, 1, ok(b))
    expect(list.items[0]!.status.state).toBe('ok')
    const cleared = clearRefs(list)
    const again = addRefs(cleared, [f('c.png', 'image/png')]).list
    expect(again.items[0]!.attachment.id).not.toBe(b) // 비운 뒤 id가 다시 쓰이지 않음
    expect(setRefStatus(again, b, 1, ok(b))).toBe(again)
  })

  it('생성에 들어가는 것 = 읽은 것만 · 빠지는 것 = 실패·미지원 · 읽는 중이면 기다림', () => {
    let { list } = addRefs(emptyRefList(), [f('a.png', 'image/png'), f('v.mp4', 'video/mp4'), f('x.txt', 'text/plain')])
    const [a, v] = list.items.map((x) => x.attachment.id) as [string, string]
    expect(refPending(list)).toBe(true)
    list = setRefStatus(list, a, 0, ok(a)); list = setRefStatus(list, v, 0, { state: 'failed', why: '영상을 풀 수 없음' })
    expect(refPending(list)).toBe(false)
    expect(usableRefs(list).map((x) => x.attachment.name)).toEqual(['a.png'])
    expect(excludedRefs(list).map((x) => x.attachment.name)).toEqual(['v.mp4', 'x.txt'])
  })

  it('요청 글: 글만이면 예전 글 그대로(refs 없음) · 자료가 있으면 근거 글과 refs를 실음', () => {
    const only = aiNewPlan('바람 입자', [], 1)
    expect(only).toEqual({ id: 1, text: `${AI_NEW_LEAD} 요청: 바람 입자` })
    let { list } = addRefs(emptyRefList(), [f('a.png', 'image/png')])
    const a = list.items[0]!.attachment.id
    list = setRefStatus(list, a, 0, ok(a))
    const withRef = aiNewPlan('사진 1의 색을 입자에', usableRefs(list), 2)
    expect(withRef.refs).toHaveLength(1)
    expect(withRef.text).toContain('[image 1 · a.png]')
    expect(withRef.text).toContain('주된 색 #ff0000')
    // 근거가 많아도 데스크톱 다리 상한(2000자) 안
    const big = Array.from({ length: 12 }, (_, i) => ({ ...usableRefs(list)[0]!, attachment: { ...usableRefs(list)[0]!.attachment, id: `r${i}`, ordinal: i + 1 }, status: { state: 'ok' as const, notRead: [], evidence: Array.from({ length: 8 }, (_, j) => ({ id: `e${i}-${j}`, attachmentId: `r${i}`, feature: 'palette', grade: 'measured' as const, summary: '긴 설명 '.repeat(20), data: {}, method: '시험' })) } }))
    const t = aiNewPlan('x', big, 3).text
    expect(t.length).toBeLessThanOrEqual(AI_INSTRUCTION_MAX)
    // 자료마다 같은 몫: 앞 자료가 근거를 많이 가져도 마지막 자료(12번째)가 글에서 빠지지 않음(e2e에서 영상 근거가 프로젝트를 밀어내던 것)
    for (let i = 1; i <= 12; i++) expect(t).toContain(`[image ${i} · a.png]`)
  })
})
