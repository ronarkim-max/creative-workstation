/**
 * 제3자 고지(품질 감사 Q-26): 앱에 묶여 배포되는 라이브러리(개발용 제외)의 이름·버전·라이선스·라이선스 글을 모은다.
 * MIT·ISC·BSD는 배포할 때 저작권 고지와 라이선스 글을 함께 넣어야 한다. 화면에 출력만 한다(파일을 쓰지 않음):
 *   node tools/notices.ts > THIRD_PARTY_NOTICES.txt
 * 라이선스 글이 없는 패키지는 "(라이선스 파일 없음 — 확인 필요)"로 표시하고 끝 코드 1.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Windows(WIN-BUILD 첫 실행에서 찾음): URL.pathname은 "/D:/…"라 폴더로 못 쓰고, npm.cmd는 셸 없이 못 켜며(Node 보안 수정), 줄 끝이 \r\n
const here = fileURLToPath(new URL('..', import.meta.url))
const win = process.platform === 'win32'
const dirs = execFileSync(win ? 'npm.cmd' : 'npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: here, encoding: 'utf8', shell: win }).trim().split(/\r?\n/).slice(1)
const seen = new Map<string, { name: string; version: string; license: string; text: string | null }>()
for (const dir of dirs) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; version: string; license?: string; private?: boolean }
  if (pkg.name.startsWith('@types/')) continue // 타입 정의는 번들에 들어가지 않음
  const key = `${pkg.name}@${pkg.version}`
  if (seen.has(key)) continue
  const isLicenseFile = (f: string) => /^(licen[cs]e|copying)(\.|$)/i.test(f)
  // 라이선스 글 찾는 순서: 패키지 맨 위 → dist/(예: pretendard는 dist/LICENSE.txt) → tools/license-texts/(묶음에 글이 없는 패키지는 저장소 원문을 받아 보충, 파일 머리에 출처)
  const top = readdirSync(dir).find(isLicenseFile)
  const dist = existsSync(join(dir, 'dist')) ? readdirSync(join(dir, 'dist')).find(isLicenseFile) : undefined
  const supplement = join(here, 'tools', 'license-texts', `${pkg.name.replace('/', '__')}.txt`)
  const path = top ? join(dir, top) : dist ? join(dir, 'dist', dist) : existsSync(supplement) ? supplement : null
  seen.set(key, { name: pkg.name, version: pkg.version, license: pkg.license ?? '(표시 없음)', text: path ? readFileSync(path, 'utf8').trim() : null })
}
const list = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
const out = ['Creative Workstation — 제3자 고지 (THIRD PARTY NOTICES)', `패키지 ${list.length}개`, '']
for (const p of list) out.push('='.repeat(72), `${p.name} ${p.version} — ${p.license}`, '-'.repeat(72), p.text ?? '(라이선스 파일 없음 — 확인 필요)', '')
process.stdout.write(out.join('\n') + '\n')
if (list.some((p) => !p.text)) process.exitCode = 1
