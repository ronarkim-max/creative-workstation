/**
 * check:outside 실행기 — 데스크톱 시험(node --test ../desktop/*.test.cjs)을 **이 실행만의 임시 폴더**(TMPDIR)에서 돌리고 끝나면 지운다.
 * 까닭(11-15 확인): 데스크톱 시험 여럿이 os.tmpdir()에 만든 폴더를 지우지 않아 /tmp에 cw-* 폴더가 수천 개(28GB) 쌓였고,
 * 전체 검사 도중 디스크가 가득 차 화면 시험이 ENOSPC로 실패했다. 시험 하나하나를 고치는 대신 실행 단위로 치운다(시험 내용은 그대로).
 * 인자는 node --test에 그대로 넘긴다. 끝 코드는 node --test의 끝 코드.
 *
 * 파일 단위 시간(11-25 pd-ext-gen 30초 실패 고침): node는 `--test-timeout`을 시험 하나뿐 아니라 **파일 전체**(파일 = 바깥 시험 하나)에도 건다.
 * 그래서 시험마다 timeout 180000을 넣어도 파일 전체가 30초를 넘으면 파일째 잘렸다. 30초는 멈춘 시험을 빨리 잡는 기본값이라 모두 늘리지 않고,
 * 머리 2KB 안에 `cw-outside-file-timeout: <ms>`(30000~1800000)를 적은 파일만 따로 그 한도로 돌린다(그 파일 안 시험의 기본 한도도 그 값 —
 * 시험마다 적은 timeout이 있으면 그것이 먼저). junit 결과는 한 파일(--test-reporter-destination의 .xml)로 합친다. 실패는 숨기지 않음(둘 중 하나라도 실패면 실패).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MARK = /cw-outside-file-timeout:\s*(\d+)/
const MIN = 30000, MAX = 1800000

/** 머리에 적은 파일 한도(없으면 null) */
export function fileTimeout(file: string): number | null {
  let head = ''
  try { head = readFileSync(file, 'utf8').slice(0, 2048) } catch { return null }
  const m = MARK.exec(head)
  if (!m) return null
  const v = Number(m[1])
  return Number.isFinite(v) && v >= MIN && v <= MAX ? v : null
}

/** 인자 → { 보통 실행 인자, 오래 걸리는 파일 묶음(한도별) } — 파일이 아닌 인자(--…)는 두 실행 모두 그대로 */
export function splitArgs(args: string[], timeoutOf: (f: string) => number | null = fileTimeout) {
  const isFile = (a: string) => !a.startsWith('--') && /\.test\.c?[jt]s$/.test(a)
  const flags = args.filter((a) => !isFile(a))
  const files = args.filter(isFile)
  const slow = new Map<number, string[]>()
  const normal: string[] = []
  for (const f of files) { const t = timeoutOf(f); if (t === null) normal.push(f); else slow.set(t, [...(slow.get(t) || []), f]) }
  return { flags, normal, slow }
}

/** 같은 flags에서 --test-timeout과 .xml 받는 곳만 바꿈 */
export function slowFlags(flags: string[], ms: number, xmlOut: (p: string) => string): string[] {
  const out: string[] = []
  for (let i = 0; i < flags.length; i++) {
    const a = flags[i]
    if (a.startsWith('--test-timeout')) { out.push(`--test-timeout=${ms}`); if (a === '--test-timeout') i++; continue }
    if (a.startsWith('--test-reporter-destination=') && a.endsWith('.xml')) { out.push(`--test-reporter-destination=${xmlOut(a.slice('--test-reporter-destination='.length))}`); continue }
    out.push(a)
  }
  if (!out.some((a) => a.startsWith('--test-timeout'))) out.push(`--test-timeout=${ms}`)
  return out
}

/** node junit 두 개를 하나로(<testsuites> 안쪽을 이어 붙임) */
export function mergeJunit(main: string, extra: string): string {
  const inner = (x: string) => { const a = x.indexOf('<testsuites'), b = x.lastIndexOf('</testsuites>'); if (a < 0 || b < 0) return ''; return x.slice(x.indexOf('>', a) + 1, b) }
  if (!main.includes('</testsuites>')) return extra
  const at = main.lastIndexOf('</testsuites>')
  return main.slice(0, at) + inner(extra) + main.slice(at)
}

function main() {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'cw-outside-run-'))
  let code = 1
  try {
    const env = { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir }
    const { flags, normal, slow } = splitArgs(process.argv.slice(2))
    const xmlDest = flags.find((a) => a.startsWith('--test-reporter-destination=') && a.endsWith('.xml'))?.slice('--test-reporter-destination='.length)
    const codes: number[] = []
    if (normal.length || !slow.size) codes.push(spawnSync(process.execPath, ['--test', ...flags, ...normal], { stdio: 'inherit', env }).status ?? 1)
    for (const [ms, files] of slow) {
      const part = (p: string) => p.replace(/\.xml$/, `.slow-${ms}.xml`)
      console.log(`\n# check:outside — 오래 걸리는 파일 ${files.length}개(파일 한도 ${ms} ms, 머리 cw-outside-file-timeout): ${files.map((f) => f.split('/').pop()).join(', ')}`)
      codes.push(spawnSync(process.execPath, ['--test', ...slowFlags(flags, ms, part), ...files], { stdio: 'inherit', env }).status ?? 1)
      if (xmlDest && existsSync(part(xmlDest))) {
        const merged = mergeJunit(existsSync(xmlDest) ? readFileSync(xmlDest, 'utf8') : '', readFileSync(part(xmlDest), 'utf8'))
        writeFileSync(xmlDest, merged)
        rmSync(part(xmlDest), { force: true })
      }
    }
    code = codes.find((c) => c !== 0) ?? 0
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  process.exit(code)
}

if (process.argv[1] && /run-outside\.ts$/.test(process.argv[1])) main()
