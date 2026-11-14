/**
 * PK-00 SOURCE GATE 핵심 로직(순수 함수 + 주입된 git/원격 접근기).
 *
 * 왜 있나: 계획(PR #61)·코드(PR #65)·원문 설계가 서로 다른 브랜치에 흩어져 있어, 새 세션이 "필요한 원문"을
 * 놓치거나 오래된 감사 결과를 최신 코드로 착각하기 쉽다(BUILD_SPEC §5 DEF-16, PK-00).
 * 이 도구는 (1) 패킷이 가리키는 원문 링크가 실제로 열리는지 (2) 읽었다고 기록된 원문이 그 뒤 바뀌었는지
 * (3) 스펙이 고정한 기준 SHA가 지금 브랜치와 얼마나 벌어졌는지 (4) 현황 근거로 인용하면 안 되는 옛 문장을 찾는다.
 *
 * 하지 않는 것: 코드를 되돌리거나 고치지 않는다. 읽기 기록(ledger)은 **자기 신고**이며 정말 읽었다는 증명이 아니다 —
 * 원문이 읽은 뒤 바뀌었는지(STALE)만 객관적으로 알 수 있다.
 */

export const REPO_URL = 'https://github.com/ronarkim-max/creative-workstation'

export type SourceKind = 'blob' | 'issue' | 'pull' | 'commit' | 'actions'
export interface SourceRef {
  kind: SourceKind
  /** blob: 브랜치/태그/SHA. 그 외: 없음 */
  ref?: string
  /** blob: 저장소 안 경로. 그 외: 번호/SHA/run id */
  path?: string
  id?: string
  /** 링크 글자(사람이 읽는 이름) */
  label: string
  /** 같은 링크 뒤의 "읽을 부분" 안내 */
  section?: string
}

export type SourceStatus =
  | 'OK' // 해당 ref에서 파일이 열림
  | 'MISSING_PATH' // ref는 있으나 파일 없음 — 링크가 틀렸거나 파일이 옮겨짐
  | 'UNKNOWN_REF' // 이 저장소에 없는 브랜치/SHA
  | 'NOT_FETCHED' // 원격에는 있을 수 있으나 이 복제본에는 아직 안 받음(--fetch로 받기)
  | 'REMOTE_UNCHECKED' // 이슈/PR/커밋/Actions — 기본은 열어 보지 않음(--remote)
  | 'REMOTE_OK'
  | 'REMOTE_MISSING'

export type ReadStatus = 'READ' | 'STALE' | 'UNREAD' | 'N/A'

export interface Access {
  /** 이 복제본이 아는 ref 이름 → 커밋 (브랜치명은 origin/ 접두사 없이) */
  knownRefs(): string[]
  /** ref에서 path의 blob SHA. 없으면 null */
  blobSha(ref: string, path: string): string | null
  /** ref가 로컬에서 풀리는가 */
  hasRef(ref: string): boolean
}

// ── 링크 파싱 ───────────────────────────────────────────────────────────

const LINK_RE = /\[([^\]]*)\]\((https:\/\/github\.com\/ronarkim-max\/creative-workstation\/[^)\s]+)\)/g
const BARE_RE = /(?<![(\w/])(https:\/\/github\.com\/ronarkim-max\/creative-workstation\/(?:blob|issues|pull|commit|actions\/runs)\/[^\s)>`]+)/g

/** `blob/<ref>/<path>`에서 ref에 '/'가 들어 있어(예: cw/p3-p7) 모호하다 → 아는 ref 중 가장 긴 것을 고른다. */
export function splitBlobTail(tail: string, refs: string[]): { ref: string; path: string } | null {
  const clean = decodeURIComponent(tail.replace(/[#?].*$/, ''))
  let best: string | null = null
  for (const r of refs) if ((clean === r || clean.startsWith(r + '/')) && (!best || r.length > best.length)) best = r
  if (best) return { ref: best, path: clean.slice(best.length + 1) }
  // 아는 ref가 없으면 SHA 모양이거나 새 브랜치 — 첫 마디를 ref로(UNKNOWN_REF로 보고됨)
  const i = clean.indexOf('/')
  return i < 0 ? null : { ref: clean.slice(0, i), path: clean.slice(i + 1) }
}

export function parseUrl(url: string, label: string, refs: string[]): SourceRef | null {
  const rest = url.slice(REPO_URL.length + 1)
  const [head, ...tailParts] = rest.split('/')
  const tail = tailParts.join('/')
  if (head === 'blob') {
    const s = splitBlobTail(tail, refs)
    return s ? { kind: 'blob', ref: s.ref, path: s.path, label } : null
  }
  if (head === 'issues') return { kind: 'issue', id: tail.replace(/[#?/].*$/, ''), label }
  if (head === 'pull') return { kind: 'pull', id: tail.replace(/[#?/].*$/, ''), label }
  if (head === 'commit') return { kind: 'commit', id: tail.replace(/[#?/].*$/, ''), label }
  if (head === 'actions') return { kind: 'actions', id: tail.replace(/^runs\//, '').replace(/[#?/].*$/, ''), label }
  return null
}

/** 문서 한 덩어리에서 원문 링크를 모은다. 같은 줄의 "읽을 부분:" 문구는 section으로 붙인다. */
export function extractSources(md: string, refs: string[]): SourceRef[] {
  const out: SourceRef[] = []
  const seen = new Set<string>()
  const push = (s: SourceRef | null, line: string) => {
    if (!s) return
    const key = `${s.kind}|${s.ref ?? ''}|${s.path ?? s.id ?? ''}`
    if (seen.has(key)) return
    seen.add(key)
    const m = /(?:읽을 부분|읽을 구간)[:：]\*{0,2}\s*(.+)$/.exec(line)
    if (m) s.section = m[1].replace(/\*\*/g, '').trim()
    out.push(s)
  }
  for (const line of md.split('\n')) {
    for (const m of line.matchAll(LINK_RE)) push(parseUrl(m[2], m[1], refs), line)
    for (const m of line.matchAll(BARE_RE)) push(parseUrl(m[1], m[1], refs), line)
  }
  return out
}

/** 같은 저장소 안 상대 링크 `[글](FILE.md#절)` — 외부 URL·앵커 전용·메일은 제외하고 문서 위치 기준 경로로 푼다. */
export function relativeLinks(md: string, docPath: string): { href: string; target: string }[] {
  const dir = docPath.includes('/') ? docPath.slice(0, docPath.lastIndexOf('/')) : ''
  const out: { href: string; target: string }[] = []
  for (const m of md.matchAll(/\]\(([^)\s]+)\)/g)) {
    const href = m[1]
    if (/^([a-z]+:|#|\/\/)/i.test(href)) continue
    const file = decodeURIComponent(href.replace(/[#?].*$/, ''))
    if (!file) continue
    const parts = (file.startsWith('/') ? file.slice(1) : `${dir}/${file}`).split('/').filter((x) => x && x !== '.')
    const stack: string[] = []
    for (const p of parts) { if (p === '..') stack.pop(); else stack.push(p) }
    out.push({ href, target: stack.join('/') })
  }
  return out
}

/** `### PD-03` / `### CW-502` 같은 제목 아래 본문을 id로 돌려준다(다음 같은 단계 제목 전까지). */
export function sectionsById(md: string, idPattern = /^#{3}\s+((?:PD|CW)-[0-9A-Z]+)\b/): Map<string, string> {
  const lines = md.split('\n')
  const map = new Map<string, string>()
  let id: string | null = null
  let buf: string[] = []
  const flush = () => { if (id) map.set(id, buf.join('\n')) }
  for (const l of lines) {
    const h = idPattern.exec(l)
    if (h) { flush(); id = h[1]; buf = [] }
    else if (/^#{1,2}\s/.test(l)) { flush(); id = null; buf = [] }
    else if (id) buf.push(l)
  }
  flush()
  return map
}

// ── 상태 판정 ───────────────────────────────────────────────────────────

export function resolveSource(s: SourceRef, a: Access, remote?: RemoteLookup): { status: SourceStatus; blob?: string; detail?: string } {
  if (s.kind === 'blob') {
    if (!a.hasRef(s.ref!)) {
      // 원격 브랜치 목록에는 있으나 이 복제본에 없음 = 아직 안 받음. 목록에도 없으면 링크의 ref가 틀림.
      return a.knownRefs().includes(s.ref!)
        ? { status: 'NOT_FETCHED', detail: `git fetch --depth=1 origin +refs/heads/${s.ref}:refs/remotes/origin/${s.ref}` }
        : { status: 'UNKNOWN_REF', detail: `${s.ref} 는 이 저장소의 브랜치 목록에 없음` }
    }
    const blob = a.blobSha(s.ref!, s.path!)
    return blob ? { status: 'OK', blob } : { status: 'MISSING_PATH', detail: `${s.ref}:${s.path}` }
  }
  if (!remote) return { status: 'REMOTE_UNCHECKED' }
  const r = remote(s)
  return r.exists ? { status: 'REMOTE_OK', detail: r.state } : { status: 'REMOTE_MISSING', detail: r.state }
}

export type RemoteLookup = (s: SourceRef) => { exists: boolean; state?: string }

export interface LedgerEntry {
  packet: string
  ref: string
  path: string
  blob: string
  by: string
  at: string
  note?: string
}

/** 읽기 기록과 현재 blob을 비교한다. 기록은 자기 신고 — 바뀌었는지(STALE)만 객관적. */
export function readStatus(s: SourceRef, blob: string | undefined, packet: string, ledger: LedgerEntry[]): ReadStatus {
  if (s.kind !== 'blob' || !blob) return 'N/A'
  const mine = ledger.filter((e) => e.packet === packet && e.ref === s.ref && e.path === s.path)
  if (mine.length === 0) return 'UNREAD'
  return mine.some((e) => e.blob === blob) ? 'READ' : 'STALE'
}

export function parseLedger(text: string): LedgerEntry[] {
  const out: LedgerEntry[] = []
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t) continue
    try { out.push(JSON.parse(t) as LedgerEntry) } catch { /* 깨진 줄은 무시하지 않고 호출자가 줄 수로 비교 */ }
  }
  return out
}

// ── 기준 SHA 표류 ───────────────────────────────────────────────────────

export interface Baseline { name: string; ref: string; pinned: string; where: string }
export type DriftState = 'SAME' | 'AHEAD' | 'DIVERGED' | 'REF_MISSING' | 'UNDETERMINABLE'
export interface Drift { baseline: Baseline; head?: string; state: DriftState; ahead?: number }

export interface GitOps {
  resolve(ref: string): string | null
  isAncestor(a: string, b: string): boolean | 'unknown'
  countBetween(a: string, b: string): number | null
}

export function checkDrift(b: Baseline, g: GitOps): Drift {
  const head = g.resolve(b.ref)
  if (!head) return { baseline: b, state: 'REF_MISSING' }
  const pinned = g.resolve(b.pinned)
  if (head === pinned || head.startsWith(b.pinned)) return { baseline: b, head, state: 'SAME' }
  if (!pinned) {
    // 고정 SHA가 이 복제본에 없음 — 얕은 복제일 수 있다
    return { baseline: b, head, state: 'UNDETERMINABLE' }
  }
  const anc = g.isAncestor(pinned, head)
  if (anc === 'unknown') return { baseline: b, head, state: 'UNDETERMINABLE' }
  if (anc) return { baseline: b, head, state: 'AHEAD', ahead: g.countBetween(pinned, head) ?? undefined }
  return { baseline: b, head, state: 'DIVERGED' }
}

// ── 현황 근거로 인용하면 안 되는 옛 문장 ────────────────────────────────

export interface StaleClaimRule { file: string; pattern: RegExp; why: string }

/** 스펙 §19: `README_START_HERE`의 '아직 코드 없음' 같은 문장을 제품 현황으로 인용하지 않는다. 규칙은 늘릴 수 있다. */
export const STALE_CLAIM_RULES: StaleClaimRule[] = [
  { file: 'README_START_HERE.md', pattern: /현재 실제 코드 없음|아직 코드 없음|실제 애플리케이션 코드[^\n]*포함되어 있지 않다/, why: '2026-10-30 초기 시점 문장 — 현재 구현은 CURRENT_STATE/STATUS_REGISTRY와 코드가 기준' },
  // AGENTS.md의 "mock-only" 서술은 같은 절 머리에서 "초기 UI 단계의 범위"라고 단서를 두므로 규칙에서 뺐다(오탐).
]

export interface StaleHit { file: string; line: number; text: string; why: string }

export function findStaleClaims(files: Record<string, string | null>, rules = STALE_CLAIM_RULES): StaleHit[] {
  const hits: StaleHit[] = []
  for (const r of rules) {
    const src = files[r.file]
    if (!src) continue
    src.split('\n').forEach((t, i) => { if (r.pattern.test(t)) hits.push({ file: r.file, line: i + 1, text: t.trim().slice(0, 140), why: r.why }) })
  }
  return hits
}

// ── 사용자 기각안 체크리스트 ─────────────────────────────────────────────

export interface RejectedEntry { id: string; text: string; why: string; source: string; triggers: string[] }

/** 패킷 본문에 관련 키워드가 나오는 기각안. 위반 판정이 아니라 "되살리지 말 것" 확인 목록이다(부정문 구별 불가). */
export function relevantRejected(text: string, entries: RejectedEntry[]): { entry: RejectedEntry; excerpt: string }[] {
  const out: { entry: RejectedEntry; excerpt: string }[] = []
  for (const e of entries) {
    for (const t of e.triggers) {
      const m = new RegExp(t, 'i').exec(text)
      if (m) { const i = Math.max(0, m.index - 20); out.push({ entry: e, excerpt: text.slice(i, m.index + m[0].length + 30).replace(/\s+/g, ' ') }); break }
    }
  }
  return out
}

// ── 패킷 보고 ───────────────────────────────────────────────────────────

export interface PacketManifest {
  /** 스펙 PK 제목 한 줄 */
  title?: string
  /** 마스터 플랜 쪽 연결 — 크로스워크 `### PD-xx`/`### CW-xxx` 섹션에서 원문 링크를 모은다 */
  pd?: string[]
  cw?: string[]
  /** 스펙 §29 WEB-xx 가운데 이 패킷에 적용되는 것(스펙 본문의 "적용: PK-xx"에서 자동으로도 모은다) */
  extra?: string[]
}

export interface SourceRow extends SourceRef { status: SourceStatus; read: ReadStatus; blob?: string; detail?: string; via: string }

export interface PacketReport {
  packet: string
  rows: SourceRow[]
  drift: Drift[]
  stale: StaleHit[]
  /** 이 패킷은 마스터 플랜 쪽 연결이 선언되지 않았음 → 원문 목록이 스펙 본문 링크로만 만들어졌다 */
  noPlanLinkage: boolean
  rejected: { entry: RejectedEntry; excerpt: string }[]
  summary: Record<SourceStatus | ReadStatus, number>
  blocking: string[]
}

export function summarize(rows: SourceRow[]): PacketReport['summary'] {
  const s = {} as PacketReport['summary']
  for (const k of ['OK', 'MISSING_PATH', 'UNKNOWN_REF', 'NOT_FETCHED', 'REMOTE_UNCHECKED', 'REMOTE_OK', 'REMOTE_MISSING', 'READ', 'STALE', 'UNREAD', 'N/A'] as const) s[k] = 0
  for (const r of rows) { s[r.status]++; s[r.read]++ }
  return s
}

/** 막는 것(blocking): 링크가 깨짐 · 아직 안 받은 ref · (옵션) 안 읽음/바뀜. 기준 SHA 표류는 알림이지 막지 않는다. */
export function blockers(rows: SourceRow[], opts: { requireRead: boolean }): string[] {
  const out: string[] = []
  for (const r of rows) {
    const name = r.kind === 'blob' ? `${r.ref}:${r.path}` : `${r.kind} ${r.id}`
    if (r.status === 'MISSING_PATH' || r.status === 'UNKNOWN_REF' || r.status === 'REMOTE_MISSING') out.push(`깨진 원문 링크 — ${name}`)
    if (r.status === 'NOT_FETCHED') out.push(`아직 받지 않은 ref — ${name} (${r.detail})`)
    if (opts.requireRead && r.read === 'UNREAD') out.push(`읽기 기록 없음(UNREAD) — ${name}`)
    if (opts.requireRead && r.read === 'STALE') out.push(`읽은 뒤 원문이 바뀜(STALE) — ${name}`)
  }
  return out
}

export function renderReport(p: PacketReport): string {
  const L: string[] = []
  L.push(`# SOURCE GATE — ${p.packet}`)
  if (p.noPlanLinkage) L.push('\n> ⚠ 마스터 플랜(PD/CW) 연결이 선언되지 않은 패킷 — 아래 목록은 스펙 본문 링크만 반영한다. 착수 때 `source-gate/packets.json`에 pd/cw를 채울 것.')
  const sm = p.summary
  L.push(`\n원문 ${p.rows.length}개 — 열림 ${sm.OK} · 깨짐 ${sm.MISSING_PATH + sm.UNKNOWN_REF + sm.REMOTE_MISSING} · 미수신 ${sm.NOT_FETCHED} · 원격 미확인 ${sm.REMOTE_UNCHECKED} | 읽음 ${sm.READ} · 바뀜 ${sm.STALE} · 안 읽음 ${sm.UNREAD}`)
  L.push('\n읽기 기록은 자기 신고이며 읽었다는 증명이 아니다(바뀜 여부만 객관).')
  if (p.drift.length) {
    L.push('\n## 기준 SHA 표류 (스펙이 고정한 시점 대비 지금)')
    for (const d of p.drift) L.push(`- ${d.baseline.name}: ${d.state}${d.ahead != null ? ` (+${d.ahead} 커밋)` : ''} — 고정 ${d.baseline.pinned.slice(0, 8)} → 지금 ${d.head?.slice(0, 8) ?? '?'} (${d.baseline.ref}, ${d.baseline.where})`)
  }
  if (p.stale.length) {
    L.push('\n## 현황 근거로 인용하면 안 되는 문장')
    for (const h of p.stale) L.push(`- ${h.file}:${h.line} "${h.text}" — ${h.why}`)
  }
  if (p.rejected.length) {
    L.push('\n## 되살리면 안 되는 사용자 기각안 (패킷 본문에 관련 키워드가 나옴 — 위반 판정이 아니라 확인 목록)')
    for (const r of p.rejected) L.push(`- ${r.entry.id}: ${r.entry.text} — ${r.entry.why} [${r.entry.source}] · 본문 "…${r.excerpt}…"`)
  }
  L.push('\n## 원문 목록')
  L.push('| 상태 | 읽기 | 원문 | 읽을 부분 | 출처 |\n|---|---|---|---|---|')
  for (const r of p.rows) {
    const name = r.kind === 'blob' ? `${r.ref}:${r.path}` : `${r.kind} ${r.id}`
    L.push(`| ${r.status}${r.detail && r.status !== 'OK' ? ` (${r.detail})` : ''} | ${r.read} | ${name} | ${r.section ?? ''} | ${r.via} |`)
  }
  if (p.blocking.length) { L.push('\n## 막는 것'); for (const b of p.blocking) L.push(`- ${b}`) }
  return L.join('\n') + '\n'
}
