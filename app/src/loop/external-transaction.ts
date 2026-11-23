/**
 * PK-18 외부 쓰기 거래 계약 v0.1(2026-11-09 작업자 C2 요청 7개 반영 — 되돌리기 거절·답 없음의 뜻 고침, CAS 거절 conflict, delegated, live-value, abandon, note) · 처음 v0(BUILD_SPEC PK-18·§16 "prepare/copy/check/apply/ack/compensate", ADR-05 "사본 기본, 원본 수정은 명시 승인").
 * 단일 작성자: 총괄. 작업자 C(PK-18)가 이 상태 기계에 맞춰 데스크톱·다리 쪽을 구현한다. 기존 ExternalHistory(EXT-UNDO-01·EXT-ACK-01)는
 * 그대로 두고, 그 한 기록이 "어떤 단계를 거쳐 정말 적용됐나"를 말하는 층이다(새 Undo 체계를 따로 만들지 않음).
 *
 * 지키는 것(불변):
 *  - 답(ack)이 없으면 결코 'committed'가 아니다 → 'unconfirmed'(됐는지 모름 — 다음 관찰로만 정리).
 *  - 쓰기 전 값(readSet.expect)이 지금 값과 다르면(사람이 그새 바꿈) 쓰지 않는다 → 'conflict'. 자동 복구가 사람 작업을 덮지 않음.
 *  - 같은 id 거래를 두 번 받으면 두 번째는 아무것도 하지 않는다(멱등 — 두 번 누르기·다시 보내기).
 *  - 사용자 원본 파일 대상(target.kind 'user-file')은 사본 없이 apply 단계로 갈 수 없다(approval + copy가 먼저).
 *  - 되돌리기(compensate)도 같은 CAS: 우리가 쓴 값 그대로일 때만 before로.
 */

export type TxPhase = 'prepared' | 'copied' | 'checked' | 'applying' | 'committed' | 'unconfirmed' | 'conflict' | 'failed' | 'compensating' | 'compensated' | 'compensation-conflict' | 'compensation-unconfirmed'
export interface TxWrite { path: string; par: string; before: unknown; after: unknown }
export interface TxRead { path: string; par: string; expect: unknown }
/** kind: own-scope = 앱이 만든 공간(/cw_probe 등) · copy = 사본 · user-file = 사용자 원본 파일(승인+사본 먼저) ·
 *  live-value = 열린 프로그램의 살아 있는 값 하나(파일이 아님 — 파일은 사람이 저장할 때만 바뀜, TD-WRITE·EXT-ADOPT-Q) — v0.1 요청 PK-18 #5 */
export interface TxTarget { engine: 'td' | 'blender' | 'max' | 'live'; kind: 'own-scope' | 'copy' | 'user-file' | 'live-value'; ref: string }
export interface Tx {
  id: string                       // 멱등 열쇠(같은 사용자 행동 = 같은 id)
  target: TxTarget
  reads: TxRead[]
  writes: TxWrite[]
  phase: TxPhase
  approval?: { by: 'user'; at: number }       // user-file 대상일 때만 필요
  copyRef?: string                            // 사본을 만든 경우 그 위치
  log: { at: number; phase: TxPhase; detail: string }[]
}
export type TxEvent =
  | { type: 'copy'; ref: string; at: number }
  | { type: 'approve'; at: number }
  /** delegated: 앱이 비교할 수 없어(받은 구조가 우리 쓰기보다 오래됨·값이 구조에 없음) 그 프로그램이 적용 순간 expect로 비교하는 key들 — v0.1 #4 */
  | { type: 'check'; now: Record<string, unknown>; at: number; delegated?: string[] }   // 'path\u0000par' → 지금 값
  | { type: 'apply'; at: number }
  /** conflict = 그 프로그램이 CAS로 거절(그새 바뀌어 덮지 않음) — 'rejected'(안 됨)와 구별, v0.1 #3 */
  | { type: 'ack'; status: 'applied' | 'rejected' | 'unknown' | 'conflict'; detail?: string; at: number }
  | { type: 'observe'; now: Record<string, unknown>; at: number } // 나중 관찰(unconfirmed 정리)
  | { type: 'compensate'; now: Record<string, unknown>; at: number }
  | { type: 'compensate-ack'; status: 'applied' | 'rejected' | 'unknown'; at: number }
  /** 보내기 전(prepared·copied·checked)에 멈춘 거래 — 보낸 것이 없으니 failed로 닫음. 보낸 뒤(applying~)는 거절, v0.1 #6 */
  | { type: 'abandon'; at: number }

export const key = (path: string, par: string) => `${path}\u0000${par}`
const same = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)) : a === b)

export function prepare(id: string, target: TxTarget, reads: TxRead[], writes: TxWrite[], at: number): Tx {
  return { id, target, reads, writes, phase: 'prepared', log: [{ at, phase: 'prepared', detail: `${writes.length}개 쓰기 준비` }] }
}

/** 한 사건으로 다음 단계. 허용되지 않는 사건은 상태를 바꾸지 않고 이유를 남긴다(조용히 넘어가지 않음). */
export function advance(tx: Tx, e: TxEvent): Tx {
  const to = (phase: TxPhase, detail: string, extra: Partial<Tx> = {}): Tx => ({ ...tx, ...extra, phase, log: [...tx.log, { at: e.at, phase, detail }] })
  const refuse = (why: string): Tx => ({ ...tx, log: [...tx.log, { at: e.at, phase: tx.phase, detail: `거절: ${why}` }] })
  switch (e.type) {
    case 'approve': return tx.phase === 'prepared' ? { ...tx, approval: { by: 'user', at: e.at }, log: [...tx.log, { at: e.at, phase: tx.phase, detail: '사람이 승인' }] } : refuse(`${tx.phase}에서는 승인 단계가 아님`)
    case 'copy':
      if (tx.phase !== 'prepared') return refuse(`${tx.phase}에서 사본을 만들 수 없음`)
      return to('copied', `사본 ${e.ref}`, { copyRef: e.ref })
    case 'check': {
      const ready = tx.phase === 'copied' || (tx.phase === 'prepared' && tx.target.kind !== 'user-file')
      if (!ready) return refuse(tx.target.kind === 'user-file' ? '원본 파일은 사본 먼저' : `${tx.phase}에서 검사 안 함`)
      if (tx.target.kind === 'user-file' && !tx.approval) return refuse('원본 파일 쓰기는 사람 승인이 먼저')
      const del = new Set(e.delegated ?? [])
      const changed = tx.reads.filter((r) => !del.has(key(r.path, r.par)) && (!(key(r.path, r.par) in e.now) || !same(e.now[key(r.path, r.par)], r.expect)))
      const n = tx.reads.length - [...del].filter((k) => tx.reads.some((r) => key(r.path, r.par) === k)).length
      return changed.length ? to('conflict', `그새 바뀜(덮지 않음): ${changed.map((r) => `${r.path}.${r.par}`).join(', ')}`) : to('checked', del.size ? `쓰기 전 값 그대로(앱 ${n}개 · 그 프로그램 expect ${tx.reads.length - n}개)` : '쓰기 전 값 그대로')
    }
    case 'apply': return tx.phase === 'checked' ? to('applying', '보냄') : refuse(`${tx.phase}에서 적용 안 함(검사 먼저)`)
    case 'ack':
      if (tx.phase !== 'applying') return refuse(`${tx.phase}에서 받은 답`)
      return e.status === 'applied' ? to('committed', e.detail ?? '그 프로그램이 적용했다고 답함') : e.status === 'conflict' ? to('conflict', e.detail ?? '그 프로그램: 그새 바뀌어 덮지 않음') : e.status === 'rejected' ? to('failed', e.detail ?? '그 프로그램이 거절') : to('unconfirmed', '답을 못 받음 — 됐는지 모름')
    case 'observe': {
      if (tx.phase === 'compensation-unconfirmed') { // v0.1 #2: 답 없던 되돌리기 — before면 되돌려짐, after면 안 됨
        const all = tx.writes.every((w) => key(w.path, w.par) in e.now)
        if (!all) return refuse('관찰에 그 값이 없음')
        const back = tx.writes.every((w) => same(e.now[key(w.path, w.par)], w.before)), still = tx.writes.every((w) => same(e.now[key(w.path, w.par)], w.after))
        return back ? to('compensated', '나중 관찰: 되돌려져 있음') : still ? to('committed', '나중 관찰: 되돌리기 안 됨 — 쓴 값 그대로') : to('compensation-conflict', '나중 관찰: 다른 값(사람·다른 쪽이 바꿈)')
      }
      if (tx.phase !== 'unconfirmed') return refuse(`${tx.phase}는 관찰로 정리하지 않음`)
      const all = tx.writes.every((w) => key(w.path, w.par) in e.now)
      if (!all) return refuse('관찰에 그 값이 없음')
      const applied = tx.writes.every((w) => same(e.now[key(w.path, w.par)], w.after))
      const untouched = tx.writes.every((w) => same(e.now[key(w.path, w.par)], w.before))
      return applied ? to('committed', '나중 관찰: 적용돼 있음') : untouched ? to('failed', '나중 관찰: 적용 안 됨') : to('conflict', '나중 관찰: 다른 값(사람·다른 쪽이 바꿈)')
    }
    case 'compensate': {
      if (tx.phase !== 'committed' && tx.phase !== 'unconfirmed') return refuse(`${tx.phase}는 되돌릴 것이 없음`)
      const moved = tx.writes.filter((w) => !same(e.now[key(w.path, w.par)], w.after))
      return moved.length ? to('compensation-conflict', `우리가 쓴 뒤 바뀜 — 되돌리지 않음(사람 작업 보호): ${moved.map((w) => `${w.path}.${w.par}`).join(', ')}`) : to('compensating', 'before로 되돌리기 보냄')
    }
    case 'compensate-ack':
      if (tx.phase !== 'compensating') return refuse(`${tx.phase}에서 받은 되돌리기 답`)
      // v0.1 #1: 되돌리기를 거절당하면 원래 쓰기는 아직 적용된 채 → committed(다시 되돌리기 시도 가능), 답 없음 → compensation-unconfirmed
      return e.status === 'applied' ? to('compensated', '되돌림 확인') : e.status === 'rejected' ? to('committed', '되돌리기 거절 — 쓴 값 그대로') : to('compensation-unconfirmed', '되돌리기 답 없음 — 됐는지 모름')
    case 'abandon':
      return tx.phase === 'prepared' || tx.phase === 'copied' || tx.phase === 'checked' ? to('failed', '보내기 전에 멈춤 — 보내지 않음') : refuse(`${tx.phase}: 이미 보냈거나 끝난 거래는 버릴 수 없음`)
  }
}

/** 멱등: 같은 id가 이미 있으면 새로 만들지 않고 있는 것을 돌려줌 */
export class TxJournal {
  private byId = new Map<string, Tx>()
  begin(id: string, target: TxTarget, reads: TxRead[], writes: TxWrite[], at: number): { tx: Tx; duplicate: boolean } {
    const had = this.byId.get(id)
    if (had) return { tx: had, duplicate: true }
    const tx = prepare(id, target, reads, writes, at); this.byId.set(id, tx); return { tx, duplicate: false }
  }
  step(id: string, e: TxEvent): Tx | undefined { const t = this.byId.get(id); if (!t) return undefined; const n = advance(t, e); this.byId.set(id, n); return n }
  get(id: string) { return this.byId.get(id) }
  open(): Tx[] { return [...this.byId.values()].filter((t) => ['prepared', 'copied', 'checked', 'applying', 'unconfirmed', 'compensating', 'compensation-unconfirmed'].includes(t.phase)) }
  /** v0.1 #7: 단계를 바꾸지 않는 기록 한 줄 */
  note(id: string, detail: string, at: number): Tx | undefined { const t = this.byId.get(id); if (!t) return undefined; const n = { ...t, log: [...t.log, { at, phase: t.phase, detail }] }; this.byId.set(id, n); return n }
  /** 저장·다시 열기용(작품 파일이 아니라 작업 기록) */
  toJSON(): Tx[] { return [...this.byId.values()] }
  static from(list: Tx[]): TxJournal { const j = new TxJournal(); for (const t of list) j.byId.set(t.id, t); return j }
}
