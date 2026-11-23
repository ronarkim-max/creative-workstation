/**
 * PK-00 SOURCE GATE — 개발 패킷을 맡기 전에 "필요한 원문이 열리는가 · 읽었는가 · 바뀌었는가 · 기준이 어긋났는가"를 본다.
 *
 *   node app/tools/source-gate.ts check PK-07 [--fetch] [--remote] [--require-read] [--scan <작업지시/PR설명 파일>] [--write <파일>]
 *   node app/tools/source-gate.ts links [--fetch]          스펙·크로스워크·라우팅표 링크 전수 검사
 *   node app/tools/source-gate.ts attest PK-07 <ref>:<경로>… --by <이름> [--note …]   읽은 원문 기록(자기 신고)
 *   node app/tools/source-gate.ts refresh-refs              원격 브랜치 이름 목록 갱신(네트워크)
 *
 * 코드를 되돌리거나 고치지 않는다. 종료 코드: 0 통과 · 1 막는 것 있음 · 2 사용법.
 * 설정: docs/working/source-gate/packets.json · 읽기 기록: docs/working/source-gate/READ_LEDGER.jsonl
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type Access, type Baseline, type GitOps, type LedgerEntry, type PacketManifest, type PacketReport, type RemoteLookup, type SourceRow,
  type RejectedEntry, blockers, checkDrift, extractSources, findStaleClaims, parseLedger, parseUrl, readStatus, relevantRejected, renderReport, resolveSource, sectionsById, summarize,
} from './source-gate-core.ts'
import { relativeLinks } from './source-gate-core.ts'
import { landmarks, packetSections, sourcesByPacket, specMentionsSha, specSources, webRefs } from './source-gate-spec.ts'

// Windows에서도 맞게 — new URL().pathname은 '/C:/…'가 된다
const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const CFG = resolve(repo, 'docs/working/source-gate/packets.json')
const REJECTED = resolve(repo, 'docs/working/source-gate/rejected.json')
const LEDGER = resolve(repo, 'docs/working/source-gate/READ_LEDGER.jsonl')

interface Config {
  note: string
  planRef: string
  specPath: string
  crosswalkPath: string
  matrixPath: string
  codeRef: string
  baselines: Baseline[]
  landmarkCorrections?: Record<string, { actual: string; why: string; checkedOn: string }>
  knownBranches: string[]
  packets: Record<string, PacketManifest>
}

const git = (...a: string[]): string => execFileSync('git', a, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const gitTry = (...a: string[]): string | null => { try { return git(...a) } catch { return null } }

function treeish(ref: string): string | null {
  for (const c of [`refs/remotes/origin/${ref}`, `refs/heads/${ref}`]) if (gitTry('rev-parse', '-q', '--verify', c)) return c
  if (/^[0-9a-f]{7,40}$/.test(ref) && gitTry('rev-parse', '-q', '--verify', `${ref}^{commit}`)) return ref
  return null
}

export function makeAccess(cfg: Config): Access {
  const local = (gitTry('for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes/origin') ?? '').split('\n').map((s) => s.replace(/^origin\//, '')).filter((s) => s && s !== 'origin' && s !== 'HEAD')
  const names = [...new Set([...local, ...cfg.knownBranches])]
  return {
    knownRefs: () => names,
    hasRef: (ref) => treeish(ref) !== null,
    blobSha: (ref, path) => { const t = treeish(ref); return t ? gitTry('rev-parse', '-q', '--verify', `${t}:${path}`) : null },
  }
}

const gitOps: GitOps = {
  resolve: (ref) => { const t = treeish(ref) ?? (/^[0-9a-f]{7,40}$/.test(ref) ? ref : null); return t ? gitTry('rev-parse', '-q', '--verify', `${t}^{commit}`) : null },
  isAncestor: (a, b) => {
    const r = spawnSync('git', ['merge-base', '--is-ancestor', a, b], { cwd: repo })
    if (r.status === 0) return true
    if (r.status === 1) return false
    return 'unknown' // 얕은 복제로 이어지는 기록이 없음
  },
  countBetween: (a, b) => { const n = gitTry('rev-list', '--count', `${a}..${b}`); return n == null ? null : Number(n) },
}

function readFromRef(ref: string, path: string): string | null {
  const t = treeish(ref)
  return t ? gitTry('show', `${t}:${path}`) : null
}

const treeFilesOf = (t: string | null): string[] => (t ? (gitTry('ls-tree', '-r', '--name-only', t) ?? '').split('\n') : [])

function loadConfig(): Config { return JSON.parse(readFileSync(CFG, 'utf8')) as Config }
function loadLedger(): LedgerEntry[] { return existsSync(LEDGER) ? parseLedger(readFileSync(LEDGER, 'utf8')) : [] }

function fetchRef(ref: string): boolean {
  if (treeish(ref)) return true
  const r = spawnSync('git', ['fetch', '--depth=1', '--quiet', 'origin', `+refs/heads/${ref}:refs/remotes/origin/${ref}`], { cwd: repo, encoding: 'utf8' })
  return r.status === 0
}

const remoteLookup: RemoteLookup = (s) => {
  const api = s.kind === 'issue' || s.kind === 'pull' ? `issues/${s.id}` : s.kind === 'commit' ? `commits/${s.id}` : `actions/runs/${s.id}`
  const r = spawnSync('gh', ['api', `repos/ronarkim-max/creative-workstation/${api}`, '--jq', '(.state // .conclusion // .status // "ok")'], { encoding: 'utf8' })
  return r.status === 0 ? { exists: true, state: r.stdout.trim() } : { exists: false, state: (r.stderr || '').trim().slice(0, 80) }
}

// ── 패킷 보고 만들기 ────────────────────────────────────────────────────

export function buildReport(packet: string, cfg: Config, opts: { fetch: boolean; remote: boolean; requireRead: boolean; scanText?: string }): PacketReport {
  const access = makeAccess(cfg)
  const refs = access.knownRefs()
  const specMd = readFromRef(cfg.planRef, cfg.specPath) ?? ''
  const crossMd = readFromRef(cfg.planRef, cfg.crosswalkPath) ?? ''
  const manifest = cfg.packets[packet]
  const rows: SourceRow[] = []
  const seen = new Set<string>()
  const add = (srcs: ReturnType<typeof extractSources>, via: string) => {
    for (const s of srcs) {
      const key = `${s.kind}|${s.ref ?? ''}|${s.path ?? s.id}`
      if (seen.has(key)) continue
      seen.add(key)
      rows.push({ ...s, via, status: 'OK', read: 'N/A' })
    }
  }

  // ① 스펙 §28.1이 이 패킷에 지정한 S-xx
  const sIds = sourcesByPacket(specMd).get(packet) ?? new Set<string>()
  for (const s of specSources(specMd)) {
    if (!sIds.has(s.id)) continue
    const p = parseUrl(s.url, `${s.id} ${s.label}`, refs)
    if (p) add([p], `스펙 §28 ${s.id}`)
  }
  // ② 패킷 매니페스트가 가리키는 PD/CW의 크로스워크 섹션
  const secs = sectionsById(crossMd)
  for (const id of [...(manifest?.pd ?? []), ...(manifest?.cw ?? [])]) {
    const body = secs.get(id)
    if (body === undefined) { rows.push({ kind: 'blob', ref: cfg.planRef, path: `${cfg.crosswalkPath}#${id}`, label: id, via: `크로스워크 ${id}`, status: 'MISSING_PATH', read: 'N/A', detail: `${id} 섹션 없음` }); continue }
    add(extractSources(body, refs), `크로스워크 ${id}`)
  }
  // ③ 패킷 코드 위치(스펙 "파일:") — 이미 있어야 하는데 없는 것은 깨진 원문
  const sec = packetSections(specMd).get(packet)
  const lm = sec ? landmarks(sec.body) : []
  // 스펙의 "파일:"에는 코드(HEAD)와 계획 문서(planRef)가 섞여 있다 — 둘 중 어디에도 없을 때만 깨짐으로 본다.
  const treeFiles = (t: string | null): string[] => (t ? (gitTry('ls-tree', '-r', '--name-only', t) ?? '').split('\n') : [])
  const codeFiles = [...treeFiles('HEAD'), ...treeFiles(treeish(cfg.planRef))]
  for (const l of lm) {
    if (l.proposed) continue
    // 'desktop/*', 'runtime/kernel-sandbox.*' 같은 와일드카드는 접두사가 맞는 파일이 하나라도 있으면 있는 것으로 본다
    const star = l.path.indexOf('*')
    const found = star >= 0
      ? codeFiles.some((f) => f.startsWith(l.path.slice(0, star)) || f.includes('/' + l.path.slice(0, star)))
      : codeFiles.some((f) => f === l.path || f.endsWith('/' + l.path))
    const corr = cfg.landmarkCorrections?.[l.path]
    if (!found && corr) {
      // 스펙 원문은 그대로 두고, 알려진 위치 차이는 설정에 기록 — 대상이 실제로 있을 때만 인정한다
      const ok = codeFiles.includes(corr.actual)
      rows.push({ kind: 'blob', ref: 'HEAD', path: l.path, label: l.path, via: '스펙 코드 위치(보정)', status: ok ? 'OK' : 'MISSING_PATH', read: 'N/A', detail: ok ? `→ ${corr.actual} (${corr.why})` : `보정 대상 ${corr.actual} 도 없음` })
      continue
    }
    if (!found) rows.push({ kind: 'blob', ref: 'HEAD', path: l.path, label: l.path, via: '스펙 코드 위치', status: 'MISSING_PATH', read: 'N/A', detail: 'HEAD·계획 브랜치 어디에도 없음(스펙 시점 이후 이동/삭제, 또는 proposed 표기 누락)' })
  }

  // 상태 판정
  const ledger = loadLedger()
  for (const r of rows) {
    if (r.via.startsWith('스펙 코드 위치') || r.detail === `${r.label} 섹션 없음`) continue
    if (r.kind === 'blob' && r.ref && opts.fetch && !access.hasRef(r.ref)) fetchRef(r.ref)
    const res = resolveSource(r, makeAccess(cfg), opts.remote ? remoteLookup : undefined)
    r.status = res.status; r.blob = res.blob; r.detail = res.detail
    r.read = readStatus(r, res.blob, packet, ledger)
  }

  const drift = cfg.baselines.map((b) => checkDrift(b, gitOps))
  const stale = findStaleClaims({
    'README_START_HERE.md': readFromRef(cfg.codeRef, 'README_START_HERE.md') ?? (existsSync(resolve(repo, 'README_START_HERE.md')) ? readFileSync(resolve(repo, 'README_START_HERE.md'), 'utf8') : null),
    'AGENTS.md': existsSync(resolve(repo, 'AGENTS.md')) ? readFileSync(resolve(repo, 'AGENTS.md'), 'utf8') : null,
  })
  const rej = existsSync(REJECTED) ? (JSON.parse(readFileSync(REJECTED, 'utf8')) as { entries: RejectedEntry[] }).entries : []
  const rejected = relevantRejected(`${sec ? `${sec.title}\n${sec.body}` : ''}\n${opts.scanText ?? ''}`, rej)
  return { packet, rows, drift, stale, rejected, noPlanLinkage: !manifest || ((manifest.pd?.length ?? 0) + (manifest.cw?.length ?? 0) === 0), summary: summarize(rows), blocking: blockers(rows, opts) }
}

/** 스펙 §29 공식 자료(외부 URL) — 열어 볼 수는 없으나 이 패킷이 근거로 삼는 것을 목록으로 */
function officialRefsFor(packet: string, specMd: string): string[] {
  return webRefs(specMd).filter((w) => w.applies.includes(packet)).map((w) => `${w.id} ${w.title} — ${w.url}`)
}

// ── 명령 ────────────────────────────────────────────────────────────────

function cmdCheck(args: string[]): number {
  const packet = args.find((a) => /^PK-\d{2}$/.test(a))
  if (!packet) { console.error('쓰기: source-gate check PK-NN [--fetch] [--remote] [--require-read] [--write 파일]'); return 2 }
  const cfg = loadConfig()
  const flag = (n: string) => args.includes(n)
  const si = args.indexOf('--scan')
  const scanText = si >= 0 && args[si + 1] ? readFileSync(resolve(args[si + 1]), 'utf8') : undefined
  const rep = buildReport(packet, cfg, { fetch: flag('--fetch'), remote: flag('--remote'), requireRead: flag('--require-read'), scanText })
  const specMd = readFromRef(cfg.planRef, cfg.specPath) ?? ''
  let text = renderReport(rep)
  const official = officialRefsFor(packet, specMd)
  if (official.length) text += `\n## 이 패킷이 근거로 삼는 공식 자료(스펙 §29, 열어 확인하지는 않음)\n${official.map((o) => `- ${o}`).join('\n')}\n`
  const wi = args.indexOf('--write')
  if (wi >= 0 && args[wi + 1]) writeFileSync(resolve(repo, args[wi + 1]), text)
  else process.stdout.write(text)
  return rep.blocking.length ? 1 : 0
}

function cmdLinks(args: string[]): number {
  const cfg = loadConfig()
  const access = makeAccess(cfg)
  const refs = access.knownRefs()
  let bad = 0, total = 0
  const unfetched = new Set<string>()
  for (const [name, path] of [['스펙', cfg.specPath], ['크로스워크', cfg.crosswalkPath], ['라우팅표', cfg.matrixPath]] as const) {
    const md = readFromRef(cfg.planRef, path)
    if (md == null) { console.log(`✗ ${name}: ${cfg.planRef}:${path} 를 열 수 없음`); bad++; continue }
    const srcs = extractSources(md, refs).filter((s) => s.kind === 'blob')
    if (args.includes('--fetch')) for (const s of srcs) if (!access.hasRef(s.ref!)) fetchRef(s.ref!)
    let nb = 0
    for (const s of srcs) {
      total++
      const r = resolveSource(s, makeAccess(cfg))
      if (r.status === 'OK') continue
      nb++
      if (r.status === 'NOT_FETCHED') unfetched.add(s.ref!)
      else { bad++; console.log(`  ✗ [${r.status}] ${s.ref}:${s.path}`) }
    }
    console.log(`${nb === 0 ? '✓' : '·'} ${name}: blob 링크 ${srcs.length}개 중 문제 ${nb}`)
    // 같은 브랜치 안의 상대 링크 `[글](FILE.md)` — 라우팅표·마스터 플랜이 많이 쓴다
    const rel = relativeLinks(md, path)
    const tree = new Set(treeFilesOf(treeish(cfg.planRef)))
    const relBad = rel.filter((r) => !tree.has(r.target))
    total += rel.length
    for (const r of relBad) { bad++; console.log(`  ✗ [MISSING_RELATIVE] ${path} → ${r.href} (찾는 곳 ${r.target})`) }
    console.log(`${relBad.length === 0 ? '✓' : '·'} ${name}: 상대 링크 ${rel.length}개 중 문제 ${relBad.length}`)
  }
  if (unfetched.size) console.log(`\n아직 받지 않은 ref ${unfetched.size}개(--fetch로 받기): ${[...unfetched].join(', ')}`)
  console.log(`\n전체 blob 링크 ${total}개 · 깨짐 ${bad} · 미수신 ref ${unfetched.size}`)
  return bad || unfetched.size ? 1 : 0
}

function cmdAttest(args: string[]): number {
  const packet = args.find((a) => /^PK-\d{2}$/.test(a))
  const byI = args.indexOf('--by')
  const noteI = args.indexOf('--note')
  const by = byI >= 0 ? args[byI + 1] : ''
  if (!packet || !by) { console.error('쓰기: source-gate attest PK-NN <ref>:<경로>… --by <이름> [--note 문구]'); return 2 }
  const cfg = loadConfig()
  const access = makeAccess(cfg)
  let n = 0
  for (const a of args) {
    if (a === packet || a.startsWith('--') || a === by || (noteI >= 0 && a === args[noteI + 1])) continue
    const i = a.indexOf(':')
    if (i < 0) { console.error(`형식 오류(ref:경로): ${a}`); return 2 }
    const ref = a.slice(0, i), path = a.slice(i + 1)
    const blob = access.blobSha(ref, path)
    if (!blob) { console.error(`열 수 없는 원문이라 기록하지 않음: ${a} (먼저 git fetch --depth=1 origin ${ref})`); return 1 }
    const e: LedgerEntry = { packet, ref, path, blob, by, at: new Date().toISOString(), ...(noteI >= 0 ? { note: args[noteI + 1] } : {}) }
    appendFileSync(LEDGER, JSON.stringify(e) + '\n')
    n++
  }
  console.log(`읽기 기록 ${n}건 추가(${packet}, ${by}) — 자기 신고이며 원문이 바뀌면 STALE로 표시됨`)
  return 0
}

function cmdRefreshRefs(): number {
  const cfg = loadConfig()
  const out = spawnSync('git', ['ls-remote', '--heads', 'origin'], { cwd: repo, encoding: 'utf8' })
  if (out.status !== 0) { console.error('git ls-remote 실패 — 네트워크/권한 확인'); return 1 }
  cfg.knownBranches = out.stdout.split('\n').map((l) => l.replace(/^.*refs\/heads\//, '').trim()).filter(Boolean).sort()
  writeFileSync(CFG, JSON.stringify(cfg, null, 2) + '\n')
  console.log(`브랜치 ${cfg.knownBranches.length}개 기록`)
  return 0
}

export function specSanity(cfg: Config): string[] {
  const md = readFromRef(cfg.planRef, cfg.specPath) ?? ''
  const msgs: string[] = []
  for (const b of cfg.baselines) if (!specMentionsSha(md, b.pinned)) msgs.push(`스펙에 ${b.name} 기준 SHA ${b.pinned.slice(0, 8)}가 적혀 있지 않음 — packets.json baselines 재확인`)
  return msgs
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (isMain) {
  const [cmd, ...rest] = process.argv.slice(2)
  const code = cmd === 'check' ? cmdCheck(rest) : cmd === 'links' ? cmdLinks(rest) : cmd === 'attest' ? cmdAttest(rest) : cmd === 'refresh-refs' ? cmdRefreshRefs() : (console.error('명령: check | links | attest | refresh-refs'), 2)
  process.exit(code)
}
