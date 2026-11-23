/**
 * CW-1002 "자원 상한과 오류가 사용자 창작을 갑자기 삭제하거나 영원히 막지 않고 실제 관리·복구 수준이 정직하게 설명된다" — 상한에 닿는 순간들.
 * 등급: unit(진짜 문서 기록·명령·라이브러리 함수 — 화면 알림 글은 그 함수가 돌려주는 글 그대로). 장시간 사용·실제 디스크 가득 참은 여기서 못 봄.
 * 상한마다 같은 세 가지를 본다: ① 이미 있는 것이 말없이 사라지지 않는다 ② 무슨 상한에 닿았는지 글이 나온다 ③ 사람이 풀 길이 있다(지우면 다시 됨).
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_HISTORY_LIMIT, createDocumentStore } from '../model/history.ts'
import { parseExpr } from '../model/expr.ts'
import { MAX_PROJECT_BYTES, serializeProject } from '../model/format.ts'
import { firstArtworkProject } from './artwork.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { MAX_ITEMS, MAX_PRINCIPLES, addItem, addPrinciple, linkedToLiveSkill, principleCapNote, removeItem, unlinkSkill, type LibraryItem, type LibraryState } from './library.ts'
import type { KnowledgeRecord } from './blend-toe-knowledge.ts'
import { SimLive } from './sim-live.ts'
import { TrajectoryRecorder } from './trajectory.ts'

const item = (i: number) => ({ id: `it-${i}`, kind: 'capture', name: `조각 ${i}`, nameEdited: false, folder: '', tags: [], createdAt: i, seconds: 1 } as unknown as LibraryItem)
const rec = (i: number, linked = false) => ({ principleId: `p-${i}`, claim: `원리 ${i}`, linkedSkillRevisions: linked ? [`s@${i}`] : [] } as unknown as KnowledgeRecord)
const empty: LibraryState = { version: 1, items: [], externals: [] } as unknown as LibraryState
/** 링크 글 `s@i`의 도구 's'가 실제로 있는 라이브러리(독립 검토 11-14: 링크는 도구가 남아 있을 때만 자리를 지킴) */
const withTool: LibraryState = { ...empty, skills: [{ id: 's', name: '도구' }] } as unknown as LibraryState

describe('CW-1002 상한에 닿을 때', () => {
  it('라이브러리 200개: 201번째는 넣지 않고 이유를 말한다 — 있던 200개는 그대로 · 하나 지우면 다시 들어간다', () => {
    let s = empty
    for (let i = 0; i < MAX_ITEMS; i++) { const r = addItem(s, item(i)); if ('error' in r) throw new Error(r.error); s = r }
    const over = addItem(s, item(999))
    expect(over).toMatchObject({ error: expect.stringContaining(`최대 ${MAX_ITEMS}개`) })
    expect(s.items).toHaveLength(MAX_ITEMS); expect(s.items.some((x) => x.id === 'it-0')).toBe(true) // 가장 오래된 것도 그대로
    const freed = removeItem(s, 'it-0'), again = addItem(freed, item(999))
    expect('error' in again).toBe(false)
  })
  it('원리 기록 200개: 도구가 쓰지 않는 가장 오래된 것 하나만 보관 칸으로 비키고 그렇다고 말한다 · 도구가 쓰는 기록은 지우지 않는다(모두 쓰이면 새 것을 안 넣고 이유)', () => {
    let s = withTool
    for (let i = 0; i < MAX_PRINCIPLES; i++) s = addPrinciple(s, rec(i, i < 5)) // 처음 5개는 도구가 가리킴
    expect(s.principles).toHaveLength(MAX_PRINCIPLES); expect(principleCapNote(empty, s, rec(0))).toBeNull()
    const next = addPrinciple(s, rec(1000)), note = principleCapNote(s, next, rec(1000))
    expect(next.principles).toHaveLength(MAX_PRINCIPLES)
    expect(next.principles!.slice(0, 5).map((k) => k.principleId)).toEqual(['p-0', 'p-1', 'p-2', 'p-3', 'p-4']) // 도구가 쓰는 오래된 기록은 남음
    expect(next.principles!.some((k) => k.principleId === 'p-5')).toBe(false); expect(next.principles!.at(-1)!.principleId).toBe('p-1000')
    // ARCHIVE-RESTORE-01(사용자 결정 11-16): 비킨 것은 지우지 않고 보관 칸으로 — 되살릴 수 있다고 말함
    expect(note).toContain('가장 오래 손대지 않은 하나를 보관 칸으로 옮겼어요'); expect(note).toContain('되살릴 수 있어요'); expect(note).toContain('원리 5')
    expect(next.principleArchive!.map((k) => k.principleId)).toEqual(['p-5'])
    // 같은 id를 다시 넣는 것은 자리가 필요 없다(바꾸기) — 아무것도 안 비킴
    expect(principleCapNote(next, addPrinciple(next, rec(1000)), rec(1000))).toBeNull()
    let full = withTool
    for (let i = 0; i < MAX_PRINCIPLES; i++) full = addPrinciple(full, rec(i, true))
    const refused = addPrinciple(full, rec(2000))
    expect(refused.principles).toEqual(full.principles) // 하나도 안 지움
    expect(principleCapNote(full, refused, rec(2000))).toContain('기록에 넣지 못했어요')
    expect(principleCapNote(full, refused, rec(2000))).toContain('도구 "도구"을(를) 휴지통에서 완전히 지우면')
    // 독립 검토 2차: 기록마다 도구가 둘이면 도구 하나를 지워서는 자리가 안 난다고 말함(지킬 수 없는 안내를 하지 않음)
    const two = { ...full, skills: [{ id: 's', name: '도구' }, { id: 't', name: '도구2' }], principles: full.principles!.map((k) => ({ ...k, linkedSkillRevisions: ['s@1', 't@1'] })) } as unknown as LibraryState
    expect(principleCapNote(two, addPrinciple(two, rec(2001)), rec(2001))).toContain('도구 하나를 지워서는 자리가 나지 않아요')
    // 링크 빼기는 그 도구만: id가 'a'와 'a@b'인 도구가 있어도 'a'를 지우면 'a@b@3'은 그대로
    const ab = unlinkSkill({ ...empty, principles: [{ ...rec(1), linkedSkillRevisions: ['a@2', 'a@b@3'] }] } as unknown as LibraryState, 'a')
    expect(ab.principles![0]!.linkedSkillRevisions).toEqual(['a@b@3'])
    // 안내대로 하면 실제로 자리가 난다(전에는 도구를 지워도 링크가 남아 영원히 막혔음 — 독립 검토 11-14에서 찾음)
    const purged = unlinkSkill({ ...full, skills: [] } as LibraryState, 's')
    expect(purged.principles!.every((k) => !linkedToLiveSkill(purged, k))).toBe(true)
    const after = addPrinciple(purged, rec(2000))
    expect(after.principles!.at(-1)!.principleId).toBe('p-2000'); expect(after.principles).toHaveLength(MAX_PRINCIPLES)
    // 옛 데이터: 이미 지워진 도구의 링크만 남은 기록도 자리를 막지 않음(unlink 없이도)
    expect(addPrinciple({ ...full, skills: [] } as LibraryState, rec(3000)).principles!.at(-1)!.principleId).toBe('p-3000')
    // 휴지통의 도구(되살릴 수 있음)는 아직 있는 도구로 셈 — 그 기록은 지키고 새 것을 안 넣음
    const trashed = { ...full, skills: [{ id: 's', name: '도구', trashed: true }] } as unknown as LibraryState
    expect(addPrinciple(trashed, rec(4000)).principles).toEqual(full.principles)
  })
  it('실행 취소 200칸: 250번 고쳐도 지금 작품은 마지막 그대로이고, 되돌릴 수 있는 것은 최근 200칸(그보다 옛 칸만 사라짐 — 화면이 "최근 200"이라고 말함)', () => {
    const store = createDocumentStore(simExampleProject())
    for (let i = 0; i < 250; i++) { const r = store.dispatch({ id: `e${i}`, label: `고침 ${i}`, origin: 'user', ops: [{ type: 'param.set', args: { nodeId: SIM, paramId: 'seed', base: i + 1 } }] }); expect(r.ok).toBe(true) }
    const seed = () => store.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'seed')!.base
    expect(seed()).toBe(250); expect(store.getHistory().past).toHaveLength(DEFAULT_HISTORY_LIMIT)
    let undone = 0; while (store.undo().ok) undone++
    expect(undone).toBe(DEFAULT_HISTORY_LIMIT); expect(seed()).toBe(50) // 200칸 전의 값까지 — 그 앞은 못 감(작품이 지워진 것이 아님)
  })
  it('작품 크기 상한: 넘치게 만드는 변경은 거절되고(이유 포함) 작품은 그 전 그대로 — 잘라서 저장하지 않는다', () => {
    const store = createDocumentStore(firstArtworkProject()), before = serializeProject(store.getSnapshot().document)
    const n = store.getSnapshot().document.composition.nodeOrder[0]!
    const huge = 'x'.repeat(MAX_PROJECT_BYTES)
    const r = store.dispatch({ id: 'big', label: '큰 이름', origin: 'user', ops: [{ type: 'node.rename', args: { nodeId: n, label: huge } } as never] })
    expect(r.ok).toBe(false)
    expect(serializeProject(store.getSnapshot().document)).toBe(before)
  })
  it('식 크기 상한: 너무 큰 식은 읽지 않고 몇 개가 상한인지 말한다(앞부분만 쓰지 않음)', () => {
    const long = parseExpr(Array.from({ length: 600 }, (_, i) => `x*${i}`).join(' + '))
    expect(long.ok).toBe(false); if (!long.ok) expect(long.error).toMatch(/식이 \d+자보다 길어요/)
    const deep = parseExpr(Array.from({ length: 450 }, () => 'x').join('+')) // 글은 짧지만 조각이 많음
    expect(deep.ok).toBe(false); if (!deep.ok) expect(deep.error).toMatch(/식이 너무 커요\(\d+개 넘음\)/)
  })
  it('오래 돌려도(앱 시간 10분 = 36,000바퀴 · 상태 사건 3,000번): 값이 끝까지 유한하고, 기록 장부(궤적·점검점·사건)가 상한 안에서만 자란다', () => {
    const p = firstArtworkProject(), book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
    let t = 0, maxTicks = 0, maxCheck = 0, bad = 0
    for (let k = 0; k < 36_000; k++) {
      t += 1 / 60
      const live = book.step(p, t, 1 / 60); book.lastT = t
      for (const v of live.values()) if (typeof v === 'number' && !Number.isFinite(v)) bad++
      if (k % 12 === 0) book.events.push({ t, revision: 0, nodeId: 'x', key: 'k', indices: [], op: 'spin', amount: 0.01, origin: 'user' })
      if (book.events.length > SimLive.MAX_EVENTS) book.events.splice(0, book.events.length - SimLive.MAX_EVENTS) // 앱이 사건을 넣을 때 하는 정리와 같은 상한
      if (k % 600 === 0) { maxTicks = Math.max(maxTicks, rec.ticks.length); maxCheck = Math.max(maxCheck, rec.checkpoints.length) }
    }
    expect(bad).toBe(0)
    expect(rec.ticks.length).toBeLessThanOrEqual(Math.ceil(rec.seconds * 60) + 120) // 최근 seconds초만(굴러가는 창)
    expect(maxTicks).toBeLessThanOrEqual(Math.ceil(rec.seconds * 60) + 120)
    expect(maxCheck).toBeLessThanOrEqual(Math.ceil(rec.seconds / rec.every) + 4)
    expect(book.events.length).toBeLessThanOrEqual(SimLive.MAX_EVENTS)
  }, 120_000)
})
