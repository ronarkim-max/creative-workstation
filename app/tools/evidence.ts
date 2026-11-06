/**
 * CW-009 Claude → ChatGPT 검증 인계: 증거 패킷(마스터 플랜 §3 필드)을 실제 git과 대조한다.
 * 사람이 "Task ID + 패킷"만 넘겨도 검증자가 같은 판단을 다시 할 수 있게 — 패킷이 git과 다르면 **거절**.
 *   node tools/evidence.ts <packet.json>        (저장소 안에서, 기록이 있는 clone 필요)
 * 검사: 필수 필드 · base/head가 진짜 커밋이고 head가 base의 후손 · file_diff가 `git diff --name-only base..head`와 같음
 *       · 시험 등급은 정한 이름만 · 비밀·사용자 기기 경로·개인 파일 경로가 없음. 판정(PASS/CONDITIONAL/FAIL)은 하지 않는다 — 검증자 몫.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export const GRADES = ['unit', 'e2e-fake', 'fake-sdk', 'loopback', 'real-app', 'user-tried'] as const
export const REQUIRED = ['task_ids', 'snapshot', 'sources_read', 'baseline', 'file_diff', 'design_compare', 'test_run', 'evidence_grade', 'artifacts', 'safety', 'outstanding', 'verdict_requested'] as const

export interface Git {
  isCommit(sha: string): boolean
  isAncestor(base: string, head: string): boolean
  diffNames(base: string, head: string): string[]
}
export interface Packet {
  task_ids: string[]
  snapshot: { branch: string; base: string; head: string; pr?: string | null }
  file_diff: string[]
  evidence_grade: Record<string, string[]>
  [k: string]: unknown
}

/** 비밀·기기 경로처럼 보이는 것. 패킷에 들어가면 안 된다(CW-009 "비밀·기기 경로·사용자 개인 파일은 제외"). */
const LEAKS: [RegExp, string][] = [
  [/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/, 'GitHub 토큰'],
  [/sk-(ant-)?[A-Za-z0-9-]{20,}/, 'API 키'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, '개인 키'],
  [/[A-Za-z]:\\Users\\[^\\\s"]+/, 'Windows 사용자 폴더 경로'],
  [/\/(home|Users)\/[^/\s"]+\/(Downloads|Documents|Desktop)\b/, '사용자 개인 폴더 경로'],
]

const SHA = /^[0-9a-f]{7,40}$/

export function verifyPacket(packet: unknown, git: Git): { ok: boolean; problems: string[] } {
  const problems: string[] = []
  if (typeof packet !== 'object' || packet === null) return { ok: false, problems: ['패킷이 JSON 객체가 아님'] }
  const p = packet as Partial<Packet> & Record<string, unknown>
  for (const k of REQUIRED) if (!(k in p)) problems.push(`필수 필드 없음: ${k}`)
  if (!Array.isArray(p.task_ids) || p.task_ids.length === 0 || !p.task_ids.every((t) => typeof t === 'string' && /^CW-\d{3,4}(-[A-Z])?$/.test(t))) problems.push('task_ids는 CW-### 목록')
  const s = p.snapshot
  if (!s || typeof s.base !== 'string' || typeof s.head !== 'string' || !SHA.test(s.base) || !SHA.test(s.head)) problems.push('snapshot.base/head는 커밋 SHA')
  else {
    const baseOk = git.isCommit(s.base), headOk = git.isCommit(s.head)
    if (!baseOk) problems.push(`base ${s.base}가 이 저장소에 없음`)
    if (!headOk) problems.push(`head ${s.head}가 이 저장소에 없음`)
    if (baseOk && headOk) {
      if (!git.isAncestor(s.base, s.head)) problems.push(`head ${s.head}가 base ${s.base}의 후손이 아님`)
      else if (Array.isArray(p.file_diff)) {
        const real = [...git.diffNames(s.base, s.head)].sort(), said = [...p.file_diff].sort()
        const missing = real.filter((f) => !said.includes(f)), extra = said.filter((f) => !real.includes(f))
        if (missing.length) problems.push(`file_diff에 빠진 실제 변경: ${missing.join(', ')}`)
        if (extra.length) problems.push(`file_diff에 있지만 실제로 안 바뀐 파일: ${extra.join(', ')}`)
      }
    }
  }
  if (!Array.isArray(p.file_diff)) problems.push('file_diff는 경로 목록')
  const g = p.evidence_grade
  if (!g || typeof g !== 'object') problems.push('evidence_grade는 {등급: [근거]}')
  else for (const k of Object.keys(g)) if (!(GRADES as readonly string[]).includes(k)) problems.push(`모르는 시험 등급: ${k} (쓸 수 있는 것: ${GRADES.join(', ')})`)
  const texts: string[] = []
  const collect = (v: unknown) => { if (typeof v === 'string') texts.push(v); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { texts.push(k); collect(x) } }
  collect(packet)
  for (const [re, what] of LEAKS) if (texts.some((t) => re.test(t))) problems.push(`${what}처럼 보이는 글이 있음 — 패킷에서 빼야 함`)
  return { ok: problems.length === 0, problems }
}

export function realGit(cwd: string): Git {
  const run = (args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const ok = (args: string[]) => { try { run(args); return true } catch { return false } }
  return {
    isCommit: (sha) => ok(['cat-file', '-e', `${sha}^{commit}`]),
    isAncestor: (a, b) => ok(['merge-base', '--is-ancestor', a, b]),
    diffNames: (a, b) => run(['diff', '--name-only', '-z', `${a}..${b}`]).split('\0').filter(Boolean),
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2]
  if (!file) { console.error('쓰는 법: node tools/evidence.ts <packet.json>'); process.exit(2) }
  const r = verifyPacket(JSON.parse(readFileSync(file, 'utf8')) as unknown, realGit(process.cwd()))
  if (r.ok) console.log('패킷이 git과 맞아요 (판정은 검증자가 합니다)')
  else { console.log('패킷 거절:'); for (const x of r.problems) console.log(`  - ${x}`) }
  process.exit(r.ok ? 0 : 1)
}
