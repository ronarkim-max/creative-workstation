# PK-16-mac-package — macOS 포장 목록이 손으로 적혀 새 desktop 모듈이 빠짐 (B3 이어받은 작업자, 2026-11-09)

대상 파일: `tools/package-mac.sh`(PK-01 작업자 A 소유) — 고치지 않고 요청만.

**문제:** 32행 `cp "$REPO/desktop/main.cjs" … "$REPO/desktop/link-token.cjs" "$APP/"`와 103행 `for f in main.cjs preload.cjs connections.cjs library-store.cjs link-token.cjs package.json`가
손으로 쓴 목록. `main.cjs`가 부르는 `./boot-log.cjs`, `connections.cjs`가 부르는 `./mcp-hub.cjs`가 **이미** 빠져 있고(기존 결함 — Windows에서 같은 사고가 있었음, `desktop/package-files.test.cjs` 머리말),
이번 PK-16 (b)의 `./source-intake.cjs`도 빠진다 → macOS 묶음은 시작하자마자 "Cannot find module"로 죽을 것(이 클라우드에서 mac 묶음을 만들어 보지는 않음 — 코드 읽기로 판단, UNVERIFIED).

**제안(Windows 스크립트와 같은 방식):**
```sh
# 32행 대신
DESKTOP_FILES=$(cd "$REPO/desktop" && ls *.cjs | grep -v '\.test\.cjs$')
for f in $DESKTOP_FILES package.json; do cp "$REPO/desktop/$f" "$APP/"; done
# 103행 대신
for f in $DESKTOP_FILES package.json; do cmp -s "$REPO/desktop/$f" "$APP/$f" || { echo "$f 가 저장소와 다릅니다" >&2; exit 1; }; done
```
+ `desktop/package-files.test.cjs`에 `tools/package-mac.sh`도 손 목록이 아닌지 보는 줄(지금은 ps1만 봄).
**시험:** `package-files.test.cjs` 확장 · mac 묶음 만들기(가능한 기계에서) 뒤 앱 시작.
