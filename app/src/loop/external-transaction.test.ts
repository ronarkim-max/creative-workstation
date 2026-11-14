// PK-18 외부 쓰기 거래 계약 v0: 답 없으면 committed 아님 · 그새 바뀌면 덮지 않음 · 두 번 눌러도 한 번 · 원본 파일은 승인+사본 먼저 · 되돌리기도 CAS. 등급: unit.
import { describe, expect, it } from 'vitest'
import { advance, key, prepare, TxJournal, type Tx, type TxTarget } from './external-transaction.ts'

const own: TxTarget = { engine: 'td', kind: 'own-scope', ref: '/cw_probe' }
const base = (target: TxTarget = own): Tx => prepare('tx1', target, [{ path: '/cw_probe/a', par: 'v', expect: 0.5 }], [{ path: '/cw_probe/a', par: 'v', before: 0.5, after: 0.8 }], 0)
const K = key('/cw_probe/a', 'v')

describe('PK-18 외부 쓰기 거래 v0', () => {
  it('검사 → 보냄 → 답 applied = committed · 답이 없으면 unconfirmed(됐다고 하지 않음) → 관찰로 정리', () => {
    let t = advance(base(), { type: 'check', now: { [K]: 0.5 }, at: 1 }); expect(t.phase).toBe('checked')
    t = advance(t, { type: 'apply', at: 2 }); expect(t.phase).toBe('applying')
    expect(advance(t, { type: 'ack', status: 'applied', at: 3 }).phase).toBe('committed')
    const u = advance(t, { type: 'ack', status: 'unknown', at: 3 }); expect(u.phase).toBe('unconfirmed')
    expect(advance(u, { type: 'observe', now: { [K]: 0.8 }, at: 4 }).phase).toBe('committed')
    expect(advance(u, { type: 'observe', now: { [K]: 0.5 }, at: 4 }).phase).toBe('failed')
    expect(advance(u, { type: 'observe', now: { [K]: 0.1 }, at: 4 }).phase).toBe('conflict')
  })
  it('그새 사람이 바꿨으면 쓰지 않음(conflict) · 검사 없이 적용 거절', () => {
    expect(advance(base(), { type: 'check', now: { [K]: 0.6 }, at: 1 }).phase).toBe('conflict')
    const r = advance(base(), { type: 'apply', at: 1 }); expect(r.phase).toBe('prepared'); expect(r.log.at(-1)!.detail).toMatch(/거절/)
  })
  it('원본 파일: 승인 없이·사본 없이 검사로 못 감', () => {
    const file: TxTarget = { engine: 'blender', kind: 'user-file', ref: 'C:/work/a.blend' }
    expect(advance(base(file), { type: 'check', now: { [K]: 0.5 }, at: 1 }).phase).toBe('prepared')
    let t = advance(base(file), { type: 'copy', ref: 'C:/cw/copy/a.blend', at: 1 })
    expect(advance(t, { type: 'check', now: { [K]: 0.5 }, at: 2 }).log.at(-1)!.detail).toMatch(/승인/)
    t = advance(advance(base(file), { type: 'approve', at: 1 }), { type: 'copy', ref: 'C:/cw/copy/a.blend', at: 1 })
    expect(advance(t, { type: 'check', now: { [K]: 0.5 }, at: 2 }).phase).toBe('checked')
  })
  it('되돌리기도 CAS: 우리 값 그대로면 되돌림, 사람이 바꿨으면 덮지 않음', () => {
    const c = advance(advance(advance(base(), { type: 'check', now: { [K]: 0.5 }, at: 1 }), { type: 'apply', at: 2 }), { type: 'ack', status: 'applied', at: 3 })
    const back = advance(c, { type: 'compensate', now: { [K]: 0.8 }, at: 4 }); expect(back.phase).toBe('compensating')
    expect(advance(back, { type: 'compensate-ack', status: 'applied', at: 5 }).phase).toBe('compensated')
    expect(advance(c, { type: 'compensate', now: { [K]: 0.3 }, at: 4 }).phase).toBe('compensation-conflict')
  })
  it('같은 id 두 번 = 한 거래(멱등) · 기록 저장·다시 열기', () => {
    const j = new TxJournal()
    expect(j.begin('x', own, [], [], 0).duplicate).toBe(false)
    expect(j.begin('x', own, [], [], 1).duplicate).toBe(true)
    j.step('x', { type: 'check', now: {}, at: 2 })
    const back = TxJournal.from(JSON.parse(JSON.stringify(j.toJSON())))
    expect(back.get('x')!.phase).toBe('checked'); expect(back.open().map((t) => t.id)).toEqual(['x'])
  })
})

describe('PK-18 계약 v0.1(작업자 C2 요청)', () => {
  const committed = () => advance(advance(advance(base(), { type: 'check', now: { [K]: 0.5 }, at: 1 }), { type: 'apply', at: 2 }), { type: 'ack', status: 'applied', at: 3 })
  it('되돌리기 거절 → committed(쓴 값 그대로) → 다시 되돌리기 가능', () => {
    const r = advance(advance(committed(), { type: 'compensate', now: { [K]: 0.8 }, at: 4 }), { type: 'compensate-ack', status: 'rejected', at: 5 })
    expect(r.phase).toBe('committed')
    expect(advance(r, { type: 'compensate', now: { [K]: 0.8 }, at: 6 }).phase).toBe('compensating')
  })
  it('답 없는 되돌리기 → 관찰 before = compensated · after = committed · 그 밖 = compensation-conflict · 열린 거래', () => {
    const u = advance(advance(committed(), { type: 'compensate', now: { [K]: 0.8 }, at: 4 }), { type: 'compensate-ack', status: 'unknown', at: 5 })
    expect(u.phase).toBe('compensation-unconfirmed')
    expect(advance(u, { type: 'observe', now: { [K]: 0.5 }, at: 6 }).phase).toBe('compensated')
    expect(advance(u, { type: 'observe', now: { [K]: 0.8 }, at: 6 }).phase).toBe('committed')
    expect(advance(u, { type: 'observe', now: { [K]: 0.1 }, at: 6 }).phase).toBe('compensation-conflict')
    const j = TxJournal.from([u]); expect(j.open().length).toBe(1)
  })
  it('그 프로그램 CAS 거절 = conflict(안 됨과 구별) · delegated는 앱이 비교하지 않음 · abandon · note', () => {
    const a = advance(advance(base(), { type: 'check', now: {}, at: 1, delegated: [K] }), { type: 'apply', at: 2 })
    expect(a.log[1]!.detail).toMatch(/그 프로그램 expect 1개/)
    expect(advance(a, { type: 'ack', status: 'conflict', at: 3 }).phase).toBe('conflict')
    expect(advance(base(), { type: 'abandon', at: 1 }).phase).toBe('failed')
    expect(advance(a, { type: 'abandon', at: 3 }).phase).toBe('applying')
    const j = new TxJournal(); j.begin('n', own, [], [], 0); expect(j.note('n', '메모', 1)!.log.at(-1)!.detail).toBe('메모')
  })
})
