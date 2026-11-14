# Windows 확인 인계 — `claude/structure-wiring-01` (UA-20261111-005)

사용자 결정(2026-11-11 19:02): Windows 확인은 **사용자 PC의 Claude Code 세션**이 한다. 기존 작업 폴더는 건드리지 않고 **새 확인 폴더**에서. 접근이 거절된 경로는 돌아가지 않는다.
이 문서는 클라우드 세션이 쓴 **절차**다 — 클라우드에서는 Windows를 못 돌려 아래 명령을 실행해 보지 못했다(순서·인자는 `.github/workflows/windows.yml`에서 그대로 옮김. 다르면 워크플로가 정본).

## 왜 꼭 Windows에서
- `desktop/connections.cjs`를 7개 모듈(`connections-*.cjs`)로 나눴다. Linux 데스크톱 시험 179개 중 175 통과·4 건너뜀이고 `package-files.test.cjs`가 require를 확인하지만, **묶은 exe가 실제로 켜지고 연결 다리가 사는지**는 Windows에서만 알 수 있다.
- 알림 줄 세우기(NOTICE-QUEUE-01)·알림 하나만 status(NOTICE-ONE-STATUS)는 화면 동작이라 실행본에서 한 번 눈으로.

## 절차 (PowerShell, 새 폴더에서)
```powershell
# 0) 새 폴더 — 이미 있으면 멈춘다(기존 것을 덮지 않음)
$root = "$env:USERPROFILE\cw-verify-structure-wiring"; if (Test-Path $root) { throw "이미 있음: $root" }
git clone --branch claude/structure-wiring-01 --single-branch https://github.com/ronarkim-max/creative-workstation $root
Set-Location $root; git log --oneline -1          # 보고에 이 커밋을 적는다

# 1) 앱 검사·빌드
Set-Location app; npm ci
npx vitest run --reporter=default --reporter=json --outputFile=.check/unit-windows.json
npm run build

# 2) 공식 Electron 45.2.1(지문은 묶기 스크립트가 확인) — 내려받기는 사용자 PC 규칙에 따라 승인 뒤
Set-Location $root
$zip = "$env:TEMP\electron-v45.2.1-win32-x64.zip"
Invoke-WebRequest "https://github.com/electron/electron/releases/download/v45.2.1/electron-v45.2.1-win32-x64.zip" -OutFile $zip
$out = "$env:TEMP\CW-structure-wiring-$(git rev-parse --short HEAD)"      # 새 폴더여야 함
./desktop-package.ps1 -RuntimeZip $zip -ExpectedSha256 7C342AEE45D5B4CCAFE5DFE9037028796B082735A576E21E2B4E2D8422EBB727 -UiDist app/dist -OutputDirectory $out

# 3) 묶은 exe: 부팅 단계 → 켜 보기(preload·IPC) → 실패 주입
Set-Location app; $env:CW_EXE = Join-Path $out 'Creative Workstation.exe'; $env:CW_OUT = $out
node e2e-electron/boot-probe.cjs "$env:CW_EXE" --timeout 45000 --log "$PWD/.check/boot.jsonl"
npx playwright test -c e2e-electron/playwright.electron.config.ts
node e2e-electron/fault-inject.cjs "$out" --out .check/fault-inject.json

# 4) 데스크톱 시험(Windows에서 — 실제 electron.exe가 있으면 건너뜀 없이)
Set-Location ..\desktop; node --test --test-concurrency=1 *.test.cjs
```

## 눈으로 볼 것 (agent-desktop 먼저 — `CLAUDE.md` PC 앱 조작 도구)
1. 묶은 `Creative Workstation.exe`가 켜지고 시작 카드가 보인다(모듈 없음 오류 창이 없다).
2. 연결 상태(TouchDesigner · Blender · Ableton · Max)가 전과 같은 글로 보인다 — 프로그램이 꺼져 있으면 "연결 안 됨" 쪽, 켜져 있으면 연결됨. **조용히 빈칸이면 실패**(`connections-*.cjs` 로딩 문제일 수 있음).
3. 실제 프로그램이 켜져 있으면 한 걸음씩: TD 그림 받기 · Blender 구조 보기 · 값 하나 잇기(`REAL_APP_CHECKLIST.md`의 해당 줄).
4. 알림: 연달아 두 번 뜯기 → 알림이 같은 자리에서 차례로 두 번 뜬다(둘 다 읽힌다 · 겹쳐 보이지 않는다).

## 보고에 적을 것
커밋 · 각 단계 통과/실패(로그 끝 몇 줄) · 건너뛴 것과 이유 · 실제 프로그램으로 본 것/못 본 것. 실패하면 고치지 말고 그대로 보고(이 브랜치의 고침 횟수: NOTICE-ONE-STATUS 1/3, 나머지 0/3).
확인 폴더 `cw-verify-structure-wiring`과 `%TEMP%\CW-structure-wiring-*`는 끝나고 사용자가 지운다(세션이 지우지 않음).
