// PK-19(2026-11-09): 접근성 "기본 동작"으로 토글 단추(aria-pressed)가 실제로 바뀌는지 — 사람 손 대신 화면 읽기 프로그램·agent-desktop이 쓰는 길.
// Windows UIA Toggle()·Invoke()·LegacyIAccessible.DoDefaultAction은 Chromium에서 모두 같은 렌더러 동작(kDoDefault)으로 간다.
// Linux에서는 AT-SPI Action.DoAction(0)이 그 같은 kDoDefault다 → 이 기계(Linux)에서 실제 Electron 45.2.1(사용자 실행본과 같은 판)로 재현.
// Windows UIA 층 자체는 여기서 시험 못 함(UNVERIFIED) — 그쪽은 pk19-uia-toggle-probe.ps1.
//
// 실행(저장소 뿌리에서, X 없는 기계면 xvfb-run):
//   cd app && npx vite build --base ./ --outDir <임시>/ui && cp ../desktop/*.cjs <임시>/   (시험 파일 *.test.cjs는 빼도 됨)
//   xvfb-run -a node app/tools/pk19-a11y-action.mjs <임시>/main.cjs [electron 실행 파일]
// 필요: dbus-daemon·gdbus(이 클라우드에 있음), Electron 리눅스 판(기본 ~/.cw-ci-electron/linux/electron). 새 설치 없음.
// 결과: 단추마다 "DoAction 전 → 후"(DOM aria-pressed와 AT-SPI PRESSED). 하나라도 안 바뀌면 종료 코드 1.
import { _electron } from 'playwright-core'
import { execFileSync, spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

const [mainCjs, electronBin = resolve(homedir(), '.cw-ci-electron/linux/electron')] = process.argv.slice(2)
if (!mainCjs) { console.error('사용: node pk19-a11y-action.mjs <main.cjs> [electron]'); process.exit(2) }
// 부작용 없는 토글만(소리·외부 잇기는 뺌). 보기 단추는 결과↔구조를 바꾸므로 마지막에.
const SAFE = ['라이브러리', '작품 목록 도구 전환', '속성 도구 전환', '도구 계속 보이기', '구조']

const bus = spawnSync('dbus-daemon', ['--session', '--fork', '--print-address=1'], { encoding: 'utf8' }).stdout.trim()
if (!bus) { console.error('dbus-daemon을 못 켬'); process.exit(2) }
const gdbus = (dest, path, method, ...args) => {
  const r = spawnSync('gdbus', ['call', '--address', bus, '--dest', dest, '--object-path', path, '--method', method, ...args], { encoding: 'utf8', timeout: 10_000 })
  return (r.stdout || r.stderr || '').trim()
}
const app = await _electron.launch({ executablePath: electronBin, args: ['--no-sandbox', '--force-renderer-accessibility', mainCjs], env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: bus, AT_SPI_BUS_ADDRESS: bus, ACCESSIBILITY_ENABLED: '1' } })
let failed = 0
try {
  const page = await app.firstWindow(); await page.waitForLoadState()
  await page.evaluate(() => { localStorage.setItem('cw.keepTools.v1', '0'); location.search = '?start=example' }).catch(() => {})
  await page.waitForTimeout(2500)
  const dom = (n) => page.evaluate((n) => [...document.querySelectorAll('[aria-pressed]')].find((e) => (e.getAttribute('aria-label') || e.textContent || '').trim() === n)?.getAttribute('aria-pressed') ?? 'none', n)
  // AT-SPI에 나온 앱 찾기 → 트리를 걸어 이름별 경로
  const names = [...execFileSync('gdbus', ['call', '--address', bus, '--dest', 'org.freedesktop.DBus', '--object-path', '/org/freedesktop/DBus', '--method', 'org.freedesktop.DBus.ListNames'], { encoding: 'utf8' }).matchAll(/:1\.\d+/g)].map((m) => m[0])
  const dest = names.find((n) => gdbus(n, '/org/a11y/atspi/accessible/root', 'org.a11y.atspi.Accessible.GetChildren').includes('accessible/'))
  if (!dest) throw Error('AT-SPI에 앱이 안 나옴')
  const paths = new Map(), seen = new Set()
  const walk = (p, d = 0) => {
    if (d > 60 || seen.has(p)) return; seen.add(p)
    const name = /<'(.*)'>/.exec(gdbus(dest, p, 'org.freedesktop.DBus.Properties.Get', 'org.a11y.atspi.Accessible', 'Name'))?.[1] ?? ''
    if (SAFE.includes(name) && !paths.has(name) && gdbus(dest, p, 'org.a11y.atspi.Accessible.GetRoleName').includes('toggle')) paths.set(name, p)
    for (const k of gdbus(dest, p, 'org.a11y.atspi.Accessible.GetChildren').matchAll(/'(\/org\/a11y\/atspi\/accessible\/[^']+)'/g)) walk(k[1], d + 1)
  }
  walk('/org/a11y/atspi/accessible/root')
  const pressed = (p) => { const v = Number(/uint32 (\d+)/.exec(gdbus(dest, p, 'org.a11y.atspi.Accessible.GetState'))?.[1] ?? 0); return (v >> 20) & 1 ? 'true' : 'false' } // ATSPI_STATE_PRESSED = 20
  for (const n of SAFE) {
    const p = paths.get(n)
    if (!p) { console.log(`없음   ${n} (AT-SPI 토글 단추로 안 나옴)`); failed++; continue }
    const before = await dom(n), axBefore = pressed(p)
    const r = gdbus(dest, p, 'org.a11y.atspi.Action.DoAction', '0')
    await page.waitForTimeout(800)
    const after = await dom(n), axAfter = after === 'none' ? '-' : pressed(p)
    const ok = after !== before // 'none' = 그 단추가 사라짐(예: 구조로 바뀌어 "도구 계속 보이기"가 없어짐) — 바뀐 것으로 침
    if (!ok) failed++
    console.log(`${ok ? '바뀜  ' : '그대로'} ${n}: DOM ${before}→${after} · AT-SPI ${axBefore}→${axAfter} · DoAction ${r}`)
  }
} finally { await app.close() }
process.exit(failed ? 1 : 0)
