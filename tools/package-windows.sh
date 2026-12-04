#!/usr/bin/env bash
# Windows 실행본 재패키징 (Claude, 2026-11-05) — package-mac.sh와 같은 방식.
#
# 이미 검증된 Windows 패키지(공식 Electron 45.2.1 런타임 + 앱 이름, desktop-package.ps1로 Codex가 f88c3dc에서 만든 것)를 바탕으로,
# 런타임 파일(exe·dll·pak 등)은 그대로 두고 **앱 부분(resources/app)·integrations·안내문만** 지금 저장소 것으로 바꾼다.
# UI 처리 규칙은 desktop-package.ps1과 같다: 루트 경로 → 상대 경로, CSP 넣기, 다른 루트 경로가 있으면 중단.
#
# 쓰기: tools/package-windows.sh <기준 ZIP> <기준 ZIP SHA-256> <app/dist> <새 출력 폴더> <이름 꼬리(예: Loop-C)>
#  - 출력 폴더는 새로 만들어야 한다(있으면 중단, 덮어쓰지 않음). 코드 서명은 하지 않는다.
#  - 이 스크립트는 Windows 실제 실행을 검증하지 않는다(정적 검사만).
#  - BLEND-EMBED-01(#112): 맨 앞에 `--blender <Blender 휴대용 ZIP>`을 주면 고정 판(아래 BLENDER_VERSION·BLENDER_SHA256)인지 지문을 확인하고
#    resources/blender/에 풀어 묶는다(내장 Blender 실행기 — desktop/blender-sidecar.cjs). ZIP은 integrations/blender-embed/fetch.ps1로 받음.
#    Blender는 GPL-3.0-or-later 바이너리 — 대응 소스 제공 방법·앱과의 경계: docs/working/BLENDER_EMBED_LICENSE_20261117.md.
set -euo pipefail

BLENDER_VERSION=5.3.0
BLENDER_ZIP_NAME=blender-5.3.0-windows-x64.zip
BLENDER_SHA256=3ac567a63d59d9934f7b9213bfb27ba05760e1fb366f8f55c381573ec3eabfa8  # download.blender.org/release/Blender5.3/blender-5.3.0.sha256 (2026-11-17 확인)
BLENDER_ZIP=
if [ "${1:-}" = --blender ]; then BLENDER_ZIP=${2:?Blender ZIP}; shift 2
  [ "$(basename "$BLENDER_ZIP")" = "$BLENDER_ZIP_NAME" ] || { echo "Blender ZIP 이름이 고정 판($BLENDER_ZIP_NAME)이 아닙니다" >&2; exit 1; }
  [ "$(sha256sum "$BLENDER_ZIP" | cut -d' ' -f1)" = "$BLENDER_SHA256" ] || { echo "Blender ZIP 지문이 공식 값과 다릅니다(받다 깨졌거나 다른 파일)" >&2; exit 1; }
fi

BASE_ZIP=${1:?기준 ZIP}; BASE_SHA=${2:?기준 SHA-256}; UI_DIST=${3:?app/dist}; OUT=${4:?새 출력 폴더}; TAG=${5:?이름 꼬리}
REPO=$(cd "$(dirname "$0")/.." && pwd)
[ "$(sha256sum "$BASE_ZIP" | cut -d' ' -f1)" = "$BASE_SHA" ] || { echo "기준 ZIP 지문이 다릅니다" >&2; exit 1; }
[ -e "$OUT" ] && { echo "출력 폴더가 이미 있습니다(덮어쓰지 않음): $OUT" >&2; exit 1; }
[ -f "$UI_DIST/index.html" ] || { echo "UI 빌드가 없습니다: $UI_DIST" >&2; exit 1; }
COMMIT=$(git -C "$REPO" rev-parse HEAD); SHORT=${COMMIT:0:7}; BRANCH=$(git -C "$REPO" rev-parse --abbrev-ref HEAD)
[ -z "$(git -C "$REPO" status --porcelain -- desktop integrations app/src)" ] || { echo "커밋되지 않은 변경이 있습니다(출처 커밋을 정확히 적을 수 없음)" >&2; exit 1; }

mkdir -p "$OUT/extract"
unzip -q "$BASE_ZIP" -d "$OUT/extract"
OLD=$(ls "$OUT/extract"); [ "$(echo "$OLD" | wc -l)" = 1 ] || { echo "기준 ZIP 맨 위 폴더가 하나가 아닙니다" >&2; exit 1; }
NAME="Renat-Table-$TAG-$SHORT-Windows"  # 2026-11-15 이름 변경: 르네트 테이블 = Renat Table
mv "$OUT/extract/$OLD" "$OUT/$NAME"; rmdir "$OUT/extract"
ROOT="$OUT/$NAME"; APP="$ROOT/resources/app"
[ -f "$ROOT/Creative Workstation.exe" ] && [ -f "$APP/main.cjs" ] || { echo "기준 패키지에 exe·앱 엔트리가 없습니다" >&2; exit 1; }
# PK-20 / FUSE-01: 기준 exe의 퓨즈를 읽어 시험용(공식 기본값)인지 배포용(tools/release/bundle.cjs가 끈 것)인지 기록 — 둘 다 아니면 중단(무엇을 묶는지 모름).
# 이 스크립트는 exe를 바꾸지 않는다(아래 runtime_list 확인). 배포용 ZIP을 기준으로 쓰면 그 RELEASE-MANIFEST.json은 지운다(앱 부분이 바뀌어 더는 그 대조가 아님).
FUSES=$(node "$REPO/tools/release/fuses.cjs" read "$ROOT/Creative Workstation.exe") || { echo "기준 exe 퓨즈를 못 읽습니다" >&2; exit 1; }
FUSE_KIND=$(printf '%s' "$FUSES" | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0,"utf8")).kind)')
[ "$FUSE_KIND" = test ] || [ "$FUSE_KIND" = release ] || { echo "기준 exe 퓨즈가 시험용·배포용 어느 것도 아닙니다: $FUSES" >&2; exit 1; }
rm -f "$ROOT/RELEASE-MANIFEST.json"
# 런타임 파일 목록·크기(앱 부분 밖)를 기록해 두고 끝에서 그대로인지 확인
runtime_list() { (cd "$ROOT" && find . -type f ! -path './resources/app/*' ! -path './resources/blender/*' ! -path './integrations/*' ! -name BUILD-INFO.txt ! -name THIRD_PARTY_NOTICES.txt -printf '%p %s\n' | sort | sha256sum); }
BEFORE=$(runtime_list)

# 앱 부분 바꾸기
rm -rf "${APP:?}/ui"
# 데스크톱 코드 = desktop/의 .cjs 전부(시험 *.test.cjs 빼고) + package.json — 목록을 손으로 적으면 새 파일(예: mcp-hub.cjs)이 빠짐(2026-11-09 발견)
DESKTOP_FILES=$(cd "$REPO/desktop" && ls *.cjs | grep -v '\.test\.cjs$')
for f in $DESKTOP_FILES package.json; do cp "$REPO/desktop/$f" "$APP/"; done
cp -R "$UI_DIST" "$APP/ui"
# CM-QJS-PKG-01(PC 12-04: 설치본에서 AI 프로그램(Code Mode)이 늘 "QuickJS 파일이 없어요"로 거절됨 — cm-sandbox.cjs는 resources/app/node_modules에서 찾는데 묶지 않았음):
# 자유 코드 실행기 QuickJS(wasm 한 파일 + 얇은 껍데기 · 약 4MB)를 앱 부분에 함께
rm -rf "${APP:?}/node_modules"; mkdir -p "$APP/node_modules/@jitl"
for q in quickjs-emscripten-core @jitl/quickjs-singlefile-browser-release-sync @jitl/quickjs-ffi-types; do cp -R "$REPO/app/node_modules/$q" "$APP/node_modules/$q"; done
python3 - "$APP/ui/index.html" <<'PY'
import re, sys
p = sys.argv[1]; html = open(p, encoding='utf-8').read()
html = html.replace('"/assets/', '"./assets/').replace('"/favicon.svg"', '"./favicon.svg"')
if re.search(r'(src|href)="/', html): sys.exit('Unexpected absolute resource URL in bundled UI')
csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
html = html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">', 1)
open(p, 'w', encoding='utf-8').write(html)
# PD-11 글꼴: CSS 안 url(/assets/…)도 상대 경로로(file://에서 열므로 절대 경로는 드라이브 뿌리를 가리킴) — 빌드를 --base ./로 하면 이미 상대
import glob, os
for css in glob.glob(os.path.join(os.path.dirname(p), 'assets', '*.css')):
    t = open(css, encoding='utf-8').read()
    if 'url(/assets/' in t: open(css, 'w', encoding='utf-8').write(t.replace('url(/assets/', 'url(./'))
PY
rm -rf "${ROOT:?}/integrations"
git -C "$REPO" archive HEAD integrations ':(exclude)integrations/tests' | tar -x -C "$ROOT"  # 시험(integrations/tests)은 사용자 묶음에 넣지 않음
# BLEND-EMBED-01: 내장 Blender(고정 판, 지문 확인됨)를 resources/blender/에 — Blender 자신의 license/ 폴더·소스 안내를 함께 둠
if [ -n "$BLENDER_ZIP" ]; then
  rm -rf "${ROOT:?}/resources/blender"; mkdir -p "$OUT/bl-extract"; unzip -q "$BLENDER_ZIP" -d "$OUT/bl-extract"
  BL_TOP=$(ls "$OUT/bl-extract"); [ "$(echo "$BL_TOP" | wc -l)" = 1 ] || { echo "Blender ZIP 맨 위 폴더가 하나가 아닙니다" >&2; exit 1; }
  mv "$OUT/bl-extract/$BL_TOP" "$ROOT/resources/blender"; rmdir "$OUT/bl-extract"
  [ -f "$ROOT/resources/blender/blender.exe" ] || { echo "Blender ZIP에 blender.exe가 없습니다" >&2; exit 1; }
  cp "$REPO/docs/working/BLENDER_EMBED_LICENSE_20261117.md" "$ROOT/resources/blender/RENAT-TABLE-BLENDER-SOURCE.md"
fi
# 제3자 고지(Q-26): 앱에 묶인 라이브러리의 라이선스 글
(cd "$REPO/app" && node tools/notices.ts) > "$ROOT/THIRD_PARTY_NOTICES.txt"

cat > "$ROOT/BUILD-INFO.txt" <<TXT
Renat Table (르네트 테이블, formerly Creative Workstation) — $BRANCH
Commit: $COMMIT
Built: $(date -u +%Y-%m-%d)
Runtime: Electron 45.2.1 (same runtime files as the verified base package; only resources/app and integrations replaced)
Fuses: $FUSE_KIND bundle (test = official Electron defaults, release = RunAsNode/NODE_OPTIONS/--inspect off; FUSE-01) $FUSES
Extract the entire ZIP, then run Renat Table.exe. Keep the other files beside it.
실행: ZIP 전체를 압축 해제한 뒤 Renat Table.exe를 실행하세요. 다른 파일도 함께 유지하세요.
TD(한 번만, 그 뒤로는 TD를 켜기만 하면 붙음): 새 TouchDesigner 프로젝트 Textport에
  import os; f = os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'bridge', 'touchdesigner_autostart.py'); exec(open(f, encoding='utf-8').read(), dict(globals(), __file__=f))
  (이 줄은 판이 바뀌어도 같음 — 앱이 켜질 때 그 자리를 지금 판의 다리로 채우고, TD는 열 때마다 그 다리로 바꿈. 한 번만 붙여 넣으면 됨)
  (되돌리기: ui.preferences['general.startupfilemode'] = 0; ui.preferences.save())
Blender(한 번만, 그 뒤로는 Blender를 켜기만 하면 붙음): Blender Python 콘솔에
  import sys; p = r'<이 폴더>\integrations'; sys.path.insert(0, p); import install_blender_autostart as i; i.install(p)
  (blender_bridge.py만 GPL-3.0-or-later)
확인 목록: 저장소 docs/working/REAL_APP_CHECKLIST.md
Embedded Blender: ${BLENDER_ZIP:+$BLENDER_VERSION ($BLENDER_ZIP_NAME sha256 $BLENDER_SHA256, GPL-3.0-or-later, source: https://download.blender.org/source/ — resources/blender/RENAT-TABLE-BLENDER-SOURCE.md)}${BLENDER_ZIP:-none (3D 장면 열기는 따로 설치한 Blender 연결만)}
Source checks: ${CW_CHECKS:-기록 없음}
Not verified here: native Windows launch, real TouchDesigner/Blender/Max round trips (packaged on Linux from the verified base; static checks only). Not code-signed. The exe file was renamed only; its embedded Windows file description still reads the base runtime name.
TXT

[ "$(runtime_list)" = "$BEFORE" ] || { echo "런타임 파일이 바뀌었습니다(중단)" >&2; exit 1; }
for f in $DESKTOP_FILES package.json; do cmp -s "$REPO/desktop/$f" "$APP/$f" || { echo "앱 코드가 저장소와 다릅니다: $f" >&2; exit 1; }; done
! grep -l 'url(/assets/' "$APP"/ui/assets/*.css >/dev/null 2>&1 || { echo "CSS에 절대 경로 글꼴이 남음" >&2; exit 1; }
! grep -l 'url(data:font' "$APP"/ui/assets/*.css >/dev/null 2>&1 || { echo "CSS에 data: 글꼴이 있음(CSP font-src 'self'가 막음)" >&2; exit 1; }
grep -q 'Content-Security-Policy' "$APP/ui/index.html" || { echo "CSP 없음" >&2; exit 1; }

# 이름 변경(2026-11-15): 런타임 대조가 끝난 뒤 exe 파일 이름만 바꾼다(바이트는 그대로). 실행 파일 안 Windows 설명 문자열은 기준 런타임 그대로.
mv "$ROOT/Creative Workstation.exe" "$ROOT/Renat Table.exe"
find "$ROOT" -exec touch -h -d '1980-01-01 00:00:00' {} +
(cd "$OUT" && zip -q -r -X "$NAME.zip" "$NAME")
echo "$OUT/$NAME.zip"
sha256sum "$OUT/$NAME.zip"
