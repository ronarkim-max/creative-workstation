/**
 * BUILD_SPEC(CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md) 본문에서 패킷별 정보를 뽑는다.
 * 스펙을 손으로 옮겨 적은 두 번째 목록을 만들지 않으려는 것 — 스펙이 바뀌면 이 결과도 따라 바뀐다.
 */
import { REPO_URL } from './source-gate-core.ts'

export type PacketId = `PK-${string}`

/** "PK-04~19" · "PK-02/03/13/18" · "PK-00~20 전부" · "PK-14~17" → ['PK-04', …] */
export function expandPacketSpec(text: string): string[] {
  const out = new Set<string>()
  const pad = (n: number) => `PK-${String(n).padStart(2, '0')}`
  // 범위: PK-04~19
  for (const m of text.matchAll(/PK-(\d{2})\s*[~–-]\s*(?:PK-)?(\d{2})/g)) {
    for (let i = Number(m[1]); i <= Number(m[2]); i++) out.add(pad(i))
  }
  // 나열: PK-02/03/13/18
  for (const m of text.matchAll(/PK-(\d{2})((?:\/\d{2})+)/g)) {
    out.add(pad(Number(m[1])))
    for (const n of m[2].split('/').filter(Boolean)) out.add(pad(Number(n)))
  }
  // 단일: PK-07
  for (const m of text.matchAll(/PK-(\d{2})(?![\d~–/-])/g)) out.add(pad(Number(m[1])))
  return [...out].sort()
}

export interface PacketSection { id: string; title: string; body: string }

/** `### PK-07 — 제목 [P0]` 아래 본문 */
export function packetSections(specMd: string): Map<string, PacketSection> {
  const map = new Map<string, PacketSection>()
  const lines = specMd.split('\n')
  let cur: PacketSection | null = null
  const flush = () => { if (cur) map.set(cur.id, cur) }
  for (const l of lines) {
    const h = /^###\s+(PK-\d{2})\s*[—-]\s*(.+)$/.exec(l)
    if (h) { flush(); cur = { id: h[1], title: h[2].trim(), body: '' }; continue }
    if (cur && /^(#{1,2}\s|---\s*$)/.test(l)) { flush(); cur = null; continue }
    if (cur) cur.body += l + '\n'
  }
  flush()
  return map
}

export interface Landmark { path: string; proposed: boolean }

/** `a/{x,y}.ts` → ['a/x.ts','a/y.ts'] (스펙 PK-10이 이 표기를 씀). 중첩 없는 한 겹만. */
export function expandBraces(p: string): string[] {
  const m = /\{([^{}]+)\}/.exec(p)
  if (!m) return [p]
  return m[1].split(',').flatMap((alt) => expandBraces(p.slice(0, m.index) + alt.trim() + p.slice(m.index + m[0].length)))
}

/** `a/x.tsx/css` → ['a/x.tsx','a/x.css'] (스펙 PK-19의 확장자 나열 축약). 디렉터리 경로와 구별하려고 마지막 마디가 짧은 확장자일 때만. */
export function expandExtShorthand(p: string): string[] {
  const m = /^(.*\/[^/]+)\.([a-z]{2,4})\/([a-z]{2,4})$/.exec(p)
  return m ? [`${m[1]}.${m[2]}`, `${m[1]}.${m[3]}`] : [p]
}

/**
 * `- **파일:** \`a\`, \`b\`; proposed \`c\`` 한 줄에서 코드 위치.
 * 'proposed' 낱말이 나온 뒤의 경로는 그 줄 끝까지 "아직 없어도 정상"이다(스펙 PK-04/05/06/07/08/09/12/13/15/16/17).
 */
export function landmarks(body: string): Landmark[] {
  const line = body.split('\n').find((l) => /^- \*\*파일:\*\*/.test(l))
  if (!line) return []
  const out: Landmark[] = []
  let proposed = false
  const text = line.replace(/^- \*\*파일:\*\*/, '')
  for (const m of text.matchAll(/(proposed)|`([^`]+)`/gi)) {
    if (m[1]) { proposed = true; continue }
    const raw = m[2].trim().replace(/^proposed:\s*/i, '')
    if (!/[./]/.test(raw) || raw.includes(' ')) continue // 설명 조각 제외
    for (const p of expandBraces(raw).flatMap(expandExtShorthand)) out.push({ path: p, proposed })
  }
  return out
}

export interface WebRef { id: string; title: string; url: string; applies: string[] }

/** §29 `- **[WEB-01] 제목** — URL : 설명 … 적용: PK-07.` */
export function webRefs(specMd: string): WebRef[] {
  const out: WebRef[] = []
  for (const l of specMd.split('\n')) {
    const m = /^- \*\*\[(WEB-\d+)\]\s*(.+?)\*\*\s*—\s*(\S+)/.exec(l)
    if (!m) continue
    const applies = /적용:\s*(.+?)\.?\s*$/.exec(l)
    out.push({ id: m[1], title: m[2], url: m[3].replace(/[,;]+$/, ''), applies: applies ? expandPacketSpec(applies[1]) : [] })
  }
  return out
}

export interface SpecSource { id: string; label: string; url: string }

/** §28 `N. [S-01] **제목**: URL …` — 한 줄에 URL이 둘 이상일 수 있다 */
export function specSources(specMd: string): SpecSource[] {
  const out: SpecSource[] = []
  for (const l of specMd.split('\n')) {
    const m = /^\d+\.\s*\[(S-\d+)\]\s*\*\*(.+?)\*\*/.exec(l)
    if (!m) continue
    for (const u of l.matchAll(/(https:\/\/github\.com\/ronarkim-max\/creative-workstation\/[^\s)`>,]+)/g)) {
      out.push({ id: m[1], label: m[2], url: u[1].replace(/[.:;]+$/, '') })
    }
  }
  return out
}

/** §28.1 `| S-02/05/06/07/08 | PK-00~20 전부 | …` → 패킷 → S-id */
export function sourcesByPacket(specMd: string): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  for (const l of specMd.split('\n')) {
    const m = /^\|\s*(S-[\d/-]+(?:\s*\([^)]*\))?)\s*\|\s*([^|]+)\|/.exec(l)
    if (!m) continue
    const sids = [...m[1].replace(/\(.*?\)/g, '').matchAll(/(\d{2})/g)].map((x) => `S-${x[1]}`)
    for (const pk of expandPacketSpec(m[2])) {
      if (!map.has(pk)) map.set(pk, new Set())
      for (const s of sids) map.get(pk)!.add(s)
    }
  }
  return map
}

/** 스펙 §4가 고정한 기준 SHA — 문서 문장 파싱 대신 packets.json 기준 + 스펙에 그 SHA가 실제로 적혀 있는지 확인용 */
export function specMentionsSha(specMd: string, sha: string): boolean {
  return specMd.includes(sha.slice(0, 8))
}

export const GH = REPO_URL
