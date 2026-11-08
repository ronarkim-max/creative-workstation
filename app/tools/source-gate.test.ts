// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  REPO_URL, blockers, checkDrift, extractSources, findStaleClaims, parseLedger, relevantRejected, parseUrl, readStatus, relativeLinks, resolveSource, sectionsById, splitBlobTail, summarize,
  type Access, type GitOps, type SourceRow,
} from './source-gate-core.ts'
import { expandExtShorthand, expandPacketSpec, landmarks, packetSections, sourcesByPacket, specSources, webRefs } from './source-gate-spec.ts'

const REFS = ['main', 'cw/p3-p7', 'claude/pd-00-02-first-artwork', 'docs/master-execution-plan-20261106']
const U = (tail: string) => `${REPO_URL}/${tail}`

describe('PK-00 SOURCE GATE — 링크 파싱', () => {
  it("브랜치 이름에 '/'가 있어도 가장 긴 아는 ref로 자른다", () => {
    expect(splitBlobTail('cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md', REFS)).toEqual({ ref: 'cw/p3-p7', path: 'docs/working/P3_UCR_SLICE_CW300.md' })
    expect(splitBlobTail('docs/master-execution-plan-20261106/docs/working/X.md', REFS)).toEqual({ ref: 'docs/master-execution-plan-20261106', path: 'docs/working/X.md' })
    expect(splitBlobTail('main/AGENTS.md', REFS)).toEqual({ ref: 'main', path: 'AGENTS.md' })
  })
  it('percent 인코딩된 한글 경로를 풀고 #앵커는 버린다', () => {
    const s = parseUrl(U('blob/main/docs/archive/03_%EC%9D%98%EC%82%AC.md#L10'), 'a', REFS)
    expect(s).toMatchObject({ kind: 'blob', ref: 'main', path: 'docs/archive/03_의사.md' })
  })
  it('이슈·PR·커밋·Actions 링크를 종류별로 읽는다', () => {
    expect(parseUrl(U('issues/40'), 'i', REFS)).toMatchObject({ kind: 'issue', id: '40' })
    expect(parseUrl(U('pull/61'), 'p', REFS)).toMatchObject({ kind: 'pull', id: '61' })
    expect(parseUrl(U('commit/a54467e3a2e97a2bc2b95d02e192b7a29bff8b7e'), 'c', REFS)).toMatchObject({ kind: 'commit' })
    expect(parseUrl(U('actions/runs/42531850951'), 'r', REFS)).toMatchObject({ kind: 'actions', id: '42531850951' })
  })
  it('모르는 ref는 첫 마디를 ref로 두어 UNKNOWN_REF로 드러나게 한다', () => {
    expect(splitBlobTail('nope/docs/x.md', REFS)).toEqual({ ref: 'nope', path: 'docs/x.md' })
  })
  it('같은 줄의 "읽을 부분"을 붙이고 같은 원문은 한 번만 모은다', () => {
    const md = `- [AGENTS](${U('blob/main/AGENTS.md')}) — **읽을 부분:** PHILOSOPHY-OPS-01 / 권한\n- [again](${U('blob/main/AGENTS.md')})`
    const r = extractSources(md, REFS)
    expect(r).toHaveLength(1)
    expect(r[0].section).toBe('PHILOSOPHY-OPS-01 / 권한')
  })
  it('섹션 제목(### PD-03 / ### CW-502) 단위로 본문을 나눈다', () => {
    const md = '## 1. PD\n### PD-00\nA\n### PD-01\nB\n## 2. CW\n### CW-000\nC\n'
    const m = sectionsById(md)
    expect(m.get('PD-00')?.trim()).toBe('A')
    expect(m.get('PD-01')?.trim()).toBe('B')
    expect(m.get('CW-000')?.trim()).toBe('C')
  })
  it('상대 링크를 문서 위치 기준으로 풀고 외부 URL·앵커는 제외한다', () => {
    const md = '[a](X.md#s) [b](../y/Z.md) [c](https://e.com) [d](#top) [e](/abs/F.md)'
    expect(relativeLinks(md, 'docs/working/DOC.md').map((r) => r.target)).toEqual(['docs/working/X.md', 'docs/y/Z.md', 'abs/F.md'])
  })
})

describe('PK-00 SOURCE GATE — 상태 판정', () => {
  const access = (have: Record<string, string>, known: string[] = REFS): Access => ({
    knownRefs: () => known,
    hasRef: (r) => Object.keys(have).some((k) => k.startsWith(r + '\0')),
    blobSha: (r, p) => have[`${r}\0${p}`] ?? null,
  })
  const blob = (ref: string, path: string) => ({ kind: 'blob' as const, ref, path, label: path })

  it('열리면 OK + blob, 파일이 없으면 MISSING_PATH', () => {
    const a = access({ 'main\0A.md': 'sha1' })
    expect(resolveSource(blob('main', 'A.md'), a)).toEqual({ status: 'OK', blob: 'sha1' })
    expect(resolveSource(blob('main', 'B.md'), a).status).toBe('MISSING_PATH')
  })
  it('원격 브랜치 목록에는 있으나 안 받았으면 NOT_FETCHED(복구 명령 안내), 목록에도 없으면 UNKNOWN_REF', () => {
    const a = access({ 'main\0A.md': 's' })
    const nf = resolveSource(blob('cw/p3-p7', 'A.md'), a)
    expect(nf.status).toBe('NOT_FETCHED')
    expect(nf.detail).toContain('git fetch')
    expect(resolveSource(blob('typo-branch', 'A.md'), a).status).toBe('UNKNOWN_REF')
  })
  it('이슈/PR은 --remote 없이는 열어 보지 않고(REMOTE_UNCHECKED), 있을 때 상태만 알린다 — 닫힘이 완료 증거가 아님', () => {
    const a = access({})
    const issue = { kind: 'issue' as const, id: '40', label: 'i' }
    expect(resolveSource(issue, a).status).toBe('REMOTE_UNCHECKED')
    expect(resolveSource(issue, a, () => ({ exists: true, state: 'closed' }))).toEqual({ status: 'REMOTE_OK', detail: 'closed' })
    expect(resolveSource(issue, a, () => ({ exists: false }))).toMatchObject({ status: 'REMOTE_MISSING' })
  })
  it('읽기 기록: 없으면 UNREAD · 같은 blob이면 READ · 읽은 뒤 원문이 바뀌면 STALE · 다른 패킷의 기록은 세지 않음', () => {
    const s = blob('main', 'A.md')
    const L = parseLedger(
      [
        JSON.stringify({ packet: 'PK-00', ref: 'main', path: 'A.md', blob: 'old', by: 'x', at: 't' }),
        JSON.stringify({ packet: 'PK-05', ref: 'main', path: 'A.md', blob: 'new', by: 'y', at: 't' }),
        'not json',
        '',
      ].join('\n'),
    )
    expect(L).toHaveLength(2)
    expect(readStatus(s, 'new', 'PK-00', L)).toBe('STALE')
    expect(readStatus(s, 'old', 'PK-00', L)).toBe('READ')
    expect(readStatus(s, 'new', 'PK-05', L)).toBe('READ')
    expect(readStatus(s, 'new', 'PK-07', L)).toBe('UNREAD')
    expect(readStatus({ kind: 'issue', id: '1', label: '' }, undefined, 'PK-00', L)).toBe('N/A')
  })
  it('막는 것: 깨진 링크·미수신은 항상, UNREAD/STALE은 --require-read일 때만', () => {
    const row = (o: Partial<SourceRow>): SourceRow => ({ kind: 'blob', ref: 'main', path: 'A.md', label: '', via: 't', status: 'OK', read: 'READ', ...o })
    const rows = [row({}), row({ path: 'B.md', status: 'MISSING_PATH' }), row({ path: 'C.md', status: 'NOT_FETCHED', detail: 'git fetch' }), row({ path: 'D.md', read: 'UNREAD' }), row({ path: 'E.md', read: 'STALE' })]
    expect(blockers(rows, { requireRead: false })).toHaveLength(2)
    expect(blockers(rows, { requireRead: true })).toHaveLength(4)
    expect(summarize(rows).MISSING_PATH).toBe(1)
  })
})

describe('PK-00 SOURCE GATE — 기준 SHA 표류', () => {
  const base = { name: 'x', ref: 'br', pinned: 'aaaaaaaa11111111', where: '§4' }
  const ops = (o: Partial<GitOps> & { head?: string | null; pinned?: string | null }): GitOps => ({
    resolve: (r) => (r === 'br' ? (o.head === undefined ? 'bbbb' : o.head) : (o.pinned === undefined ? 'aaaaaaaa11111111' : o.pinned)),
    isAncestor: o.isAncestor ?? (() => true),
    countBetween: o.countBetween ?? (() => 2),
  })
  it('같음 / 앞섬(+N) / 갈라짐 / ref 없음 / 판정 불가(얕은 복제)를 구별한다', () => {
    expect(checkDrift(base, ops({ head: 'aaaaaaaa11111111' })).state).toBe('SAME')
    expect(checkDrift(base, ops({})) ).toMatchObject({ state: 'AHEAD', ahead: 2 })
    expect(checkDrift(base, ops({ isAncestor: () => false })).state).toBe('DIVERGED')
    expect(checkDrift(base, ops({ head: null })).state).toBe('REF_MISSING')
    expect(checkDrift(base, ops({ pinned: null })).state).toBe('UNDETERMINABLE')
    expect(checkDrift(base, ops({ isAncestor: () => 'unknown' })).state).toBe('UNDETERMINABLE')
  })
})

describe('PK-00 SOURCE GATE — 현황 근거 금지 문장', () => {
  it('README_START_HERE의 "현재 실제 코드 없음"을 줄 번호와 함께 찾는다', () => {
    const hits = findStaleClaims({ 'README_START_HERE.md': '# t\n**2026-10-30 / 현재 실제 코드 없음 / ...**\n', 'AGENTS.md': null })
    expect(hits).toHaveLength(1)
    expect(hits[0]).toMatchObject({ file: 'README_START_HERE.md', line: 2 })
  })
  it('해당 문장이 없으면 아무것도 찾지 않는다', () => {
    expect(findStaleClaims({ 'README_START_HERE.md': '현재 앱은 app/에 있다' })).toEqual([])
  })
})

describe('PK-00 SOURCE GATE — 스펙 본문 파서', () => {
  it('패킷 범위·나열 표기를 펼친다', () => {
    expect(expandPacketSpec('PK-04~19')).toHaveLength(16)
    expect(expandPacketSpec('PK-02/03/13/18')).toEqual(['PK-02', 'PK-03', 'PK-13', 'PK-18'])
    expect(expandPacketSpec('PK-00~20 전부')).toHaveLength(21)
    expect(expandPacketSpec('적용: PK-07.')).toEqual(['PK-07'])
  })
  const SPEC = [
    '### PK-07 — TouchDesigner 합성 [P0]',
    '- **파일:** `integrations/touchdesigner_setup.py`, `app/src/loop/td-structure.ts`, `result-stage.tsx`; proposed `integrations/td_pick.py`.',
    '- **구현:** x',
    '### PK-08 — 소리 [P0]',
    '- **파일:** `audio-engine.ts`.',
    '## 다음 장',
    '- **[WEB-01] TouchDesigner Render Pick DAT** — https://docs.derivative.ca/Render_Pick_DAT : 설명. 적용: PK-07.',
    '- **[WEB-10] Live API** — https://docs.cycling74.com/reference/live.observer 와 https://x : 설명. 적용: PK-03/04.',
    `2. [S-05] **마스터 실행 계획 원문**: ${U('blob/docs/master-execution-plan-20261106/docs/working/MASTER_EXECUTION_PLAN_20261106.md')}`,
    '| S-02/05 | PK-04~06 | 설명 |',
    '| S-21/22 (그 외) | PK-01~02 전부 | 설명 |',
  ].join('\n')
  it('패킷 제목·코드 위치를 뽑고 proposed 표시를 구별한다', () => {
    const secs = packetSections(SPEC)
    expect(secs.get('PK-07')?.title).toContain('TouchDesigner')
    expect(secs.get('PK-08')?.body).not.toContain('WEB-01') // `## ` 제목에서 끊김
    expect(landmarks(secs.get('PK-07')!.body)).toEqual([
      { path: 'integrations/touchdesigner_setup.py', proposed: false },
      { path: 'app/src/loop/td-structure.ts', proposed: false },
      { path: 'result-stage.tsx', proposed: false },
      { path: 'integrations/td_pick.py', proposed: true },
    ])
  })
  it('{a,b} 묶음과 proposed 이후 경로를 정확히 처리한다(스펙 PK-10/PK-04 표기)', () => {
    const body = '- **파일:** `app/src/loop/{cut,assembly}.ts`, `desktop/*`; proposed `model/provenance.ts`, `loop/executor-contract.ts`.\n'
    expect(landmarks(body)).toEqual([
      { path: 'app/src/loop/cut.ts', proposed: false },
      { path: 'app/src/loop/assembly.ts', proposed: false },
      { path: 'desktop/*', proposed: false },
      { path: 'model/provenance.ts', proposed: true },
      { path: 'loop/executor-contract.ts', proposed: true },
    ])
  })
  it('x.tsx/css 축약은 두 파일로, 디렉터리 경로는 그대로 둔다', () => {
    expect(expandExtShorthand('app/src/app/App.tsx/css')).toEqual(['app/src/app/App.tsx', 'app/src/app/App.css'])
    expect(expandExtShorthand('app/src/app/panels')).toEqual(['app/src/app/panels'])
    expect(expandExtShorthand('desktop/mcp-hub.cjs')).toEqual(['desktop/mcp-hub.cjs'])
  })
  it('WEB 자료의 적용 패킷, §28 원문, §28.1 대응표를 읽는다', () => {
    const w = webRefs(SPEC)
    expect(w.find((x) => x.id === 'WEB-01')?.applies).toEqual(['PK-07'])
    expect(w.find((x) => x.id === 'WEB-10')?.applies).toEqual(['PK-03', 'PK-04'])
    expect(specSources(SPEC)[0]).toMatchObject({ id: 'S-05' })
    const m = sourcesByPacket(SPEC)
    expect([...(m.get('PK-05') ?? [])].sort()).toEqual(['S-02', 'S-05'])
    expect([...(m.get('PK-01') ?? [])].sort()).toEqual(['S-21', 'S-22'])
    expect(m.get('PK-07')).toBeUndefined()
  })
})

describe('PK-00 SOURCE GATE — 사용자 기각안 확인 목록', () => {
  const E = [
    { id: 'REJ-LOCKSTEP', text: '락스텝', why: 'w', source: 's', triggers: ['락스텝', 'zero-delay loop'] },
    { id: 'REJ-OTHER', text: '기타', why: 'w', source: 's', triggers: ['절대없는말'] },
  ]
  it('본문에 관련 키워드가 있는 기각안만 발췌와 함께 돌려준다', () => {
    const r = relevantRejected('외부 앱 간 값의 폐회로는 algebraic zero-delay loop가 아니라 경로 지연이 있는 동적 계', E)
    expect(r.map((x) => x.entry.id)).toEqual(['REJ-LOCKSTEP'])
    expect(r[0].excerpt).toContain('zero-delay loop')
  })
  it('키워드가 없으면 비어 있다', () => { expect(relevantRejected('관계없는 문장', E)).toEqual([]) })
  it('저장소의 rejected.json은 모든 트리거가 유효한 정규식이고 출처가 있다', async () => {
    const { readFileSync } = await import('node:fs')
    const j = JSON.parse(readFileSync(new URL('../../docs/working/source-gate/rejected.json', import.meta.url), 'utf8')) as { entries: { id: string; source: string; triggers: string[] }[] }
    expect(j.entries.length).toBeGreaterThan(10)
    for (const e of j.entries) {
      expect(e.source).toMatch(/Issue #40/)
      for (const t of e.triggers) expect(() => new RegExp(t, 'i')).not.toThrow()
    }
    expect(new Set(j.entries.map((e) => e.id)).size).toBe(j.entries.length)
  })
})
