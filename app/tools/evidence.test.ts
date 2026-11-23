// CW-009 증거 패킷 검사 — 실제 git 대신 정해 둔 가짜 기록(CI는 기록 1개짜리 clone이라 진짜 기록을 볼 수 없음).
import { describe, expect, it } from 'vitest'
import { REQUIRED, verifyPacket, type Git } from './evidence.ts'

const BASE = '9ed4b230aff84a7f0e2d18b0d42edb1859772e34', HEAD = '7539fd7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const CHANGED = ['app/README.md', 'app/src/app/manual-data.ts']
const git: Git = {
  isCommit: (s) => BASE.startsWith(s) || HEAD.startsWith(s),
  isAncestor: (a, b) => BASE.startsWith(a) && HEAD.startsWith(b),
  diffNames: () => CHANGED,
}
const good = () => ({
  task_ids: ['CW-008'],
  snapshot: { branch: 'cw/p0-p2-from-loopd-9ed4b23', base: BASE, head: HEAD, pr: null },
  sources_read: ['app/README.md 전문'], baseline: 'npm run check 통과', file_diff: [...CHANGED], design_compare: '배너만, 원문 유지',
  test_run: [{ cmd: 'npx vitest run src/app/manual-truth.test.ts', exit: 0 }], evidence_grade: { unit: ['manual-truth.test.ts'] },
  artifacts: [], safety: '원본·사용자 PC 안 건드림', outstanding: [], verdict_requested: ['문구가 실제 동작과 맞나'],
})

describe('CW-009 증거 패킷', () => {
  it('git과 맞는 패킷은 통과', () => {
    expect(verifyPacket(good(), git)).toEqual({ ok: true, problems: [] })
  })
  it('음성: head SHA를 한 글자 바꾸면 거절(없는 커밋)', () => {
    const p = good(); p.snapshot.head = HEAD.slice(0, -1) + 'b'
    const r = verifyPacket(p, git)
    expect(r.ok).toBe(false)
    expect(r.problems.join()).toContain('이 저장소에 없음')
  })
  it('음성: base와 head를 뒤바꾸면 거절(후손 아님)', () => {
    const p = good(); p.snapshot = { ...p.snapshot, base: HEAD, head: BASE }
    expect(verifyPacket(p, git).problems.join()).toContain('후손이 아님')
  })
  it('음성: 바뀐 파일을 빠뜨리거나 안 바뀐 파일을 넣으면 거절', () => {
    const p = good(); p.file_diff = ['app/README.md', 'docs/x.md']
    const r = verifyPacket(p, git).problems.join()
    expect(r).toContain('빠진 실제 변경: app/src/app/manual-data.ts')
    expect(r).toContain('실제로 안 바뀐 파일: docs/x.md')
  })
  it('음성: 필수 필드가 없거나 모르는 시험 등급("real-ish")이면 거절', () => {
    for (const k of REQUIRED) { const p: Record<string, unknown> = good(); delete p[k]; expect(verifyPacket(p, git).problems.join()).toContain(`필수 필드 없음: ${k}`) }
    const p = good(); (p.evidence_grade as Record<string, string[]>) = { 'real-ish': ['x'] }
    expect(verifyPacket(p, git).problems.join()).toContain('모르는 시험 등급')
  })
  it('음성: 토큰·사용자 폴더 경로가 들어가면 거절', () => {
    const t = good(); t.safety = 'ghp_' + 'a'.repeat(36)
    expect(verifyPacket(t, git).problems.join()).toContain('GitHub 토큰')
    const w = good(); w.artifacts = ['C:\\Users\\ronar\\Downloads\\x.zip'] as never[]
    expect(verifyPacket(w, git).problems.join()).toContain('Windows 사용자 폴더')
  })
})
