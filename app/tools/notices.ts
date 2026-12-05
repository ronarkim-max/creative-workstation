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
const MIT_BODY = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`
const seen = new Map<string, { name: string; version: string; license: string; text: string | null }>()
for (const dir of dirs) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; version: string; license?: string; private?: boolean; author?: unknown }
  if (pkg.name.startsWith('@types/')) continue // 타입 정의는 번들에 들어가지 않음
  const key = `${pkg.name}@${pkg.version}`
  if (seen.has(key)) continue
  const isLicense = (f: string) => /^(licen[cs]e|copying)(\.|$)/i.test(f)
  // PD-11: 글꼴 패키지(pretendard)는 라이선스 글을 dist/ 안에 둔다
  const sub = ['', 'dist'].find((d) => { try { return readdirSync(join(dir, d)).some(isLicense) } catch { return false } })
  const file = sub === undefined ? undefined : join(sub, readdirSync(join(dir, sub)).find(isLicense)!)
  // PD-11: 라이선스 파일을 싣지 않은 작은 MIT 패키지(cmdk·sonner가 끌어옴: client-only·react-remove-scroll-bar)는
  // package.json의 license·author로 표준 MIT 글을 만들고 그렇게 만든 글이라고 밝힌다(원문 파일이 아님)
  const author = typeof pkg.author === 'string' ? pkg.author : `${pkg.name} contributors`
  // 위쪽 어디에도 없으면 우리가 모아 둔 원문(tools/license-texts/<이름>.txt — 상위 저장소에서 가져온 진짜 글, 출처 줄 포함)
  const vendored = join(here, 'tools', 'license-texts', `${pkg.name.replace('/', '__')}.txt`)
  const vendoredText = !file && existsSync(vendored) ? readFileSync(vendored, 'utf8').trim() : null
  const made = !file && !vendoredText && pkg.license === 'MIT' ? `(패키지에 라이선스 파일이 없어 package.json의 "license": "MIT"로 만든 표준 MIT 글)\n\nMIT License\n\nCopyright (c) ${author}\n\n${MIT_BODY}` : null
  seen.set(key, { name: pkg.name, version: pkg.version, license: pkg.license ?? '(표시 없음)', text: file ? readFileSync(join(dir, file), 'utf8').trim() : vendoredText ?? made })
}
const list = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
const out = ['Creative Workstation — 제3자 고지 (THIRD PARTY NOTICES)', `패키지 ${list.length}개`, '']
for (const p of list) out.push('='.repeat(72), `${p.name} ${p.version} — ${p.license}`, '-'.repeat(72), p.text ?? '(라이선스 파일 없음 — 확인 필요)', '')
// PD-LIBS-01: 앱 안 Pure Data 엔진(pd-lite.wasm — Pure Data·libpd·cyclone·ELSE를 C에서 함께 지음)의 고지. npm 패키지가 아니라 위 목록에 안 잡힌다.
// 글은 engine/puredata-lite/libs/notices.py가 고정 커밋 소스의 라이선스 파일에서 만든 것(저장소에 둠 — 빌드가 같이 갱신).
const pdNotices = join(here, '..', 'engine', 'puredata-lite', 'libs', 'THIRD_PARTY_NOTICES.txt')
if (existsSync(pdNotices)) out.push('', readFileSync(pdNotices, 'utf8').trim(), '')
else { out.push('', '(앱 안 Pd 엔진 고지 파일 없음 — 확인 필요: engine/puredata-lite/libs/THIRD_PARTY_NOTICES.txt)'); process.exitCode = 1 }
process.stdout.write(out.join('\n') + '\n')
if (list.some((p) => !p.text)) process.exitCode = 1
