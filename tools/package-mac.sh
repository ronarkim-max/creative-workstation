#!/usr/bin/env bash
# macOS 개발 미리보기 재패키징 (Claude, 2026-11-04).
#
# 이미 검증된 macOS 패키지(공식 Electron 런타임 + 앱 이름/ID, Codex가 f88c3dc에서 만든 것)를 바탕으로,
# 런타임·Info.plist·서명 관련 파일은 그대로 두고 **앱 부분(Resources/app)과 integrations만** 지금 저장소 것으로 바꾼다.
# UI 처리 규칙은 desktop-package.ps1(Windows)과 같다: 루트 경로 → 상대 경로, CSP 넣기, 다른 루트 경로가 있으면 중단.
#
# 쓰기: tools/package-mac.sh <기준 ZIP> <기준 ZIP SHA-256> <app/dist> <새 출력 폴더> <arm64|x64>
#  - 출력 폴더는 새로 만들어야 한다(있으면 중단, 덮어쓰지 않음).
#  - Developer ID 서명·공증은 하지 않는다. Mac 실제 실행은 이 스크립트로 검증되지 않는다.
set -euo pipefail

BASE_ZIP=${1:?기준 ZIP}; BASE_SHA=${2:?기준 SHA-256}; UI_DIST=${3:?app/dist}; OUT=${4:?새 출력 폴더}; ARCH=${5:?arm64 또는 x64}
REPO=$(cd "$(dirname "$0")/.." && pwd)
case "$ARCH" in arm64|x64) ;; *) echo "arch는 arm64 또는 x64" >&2; exit 2;; esac
[ "$(sha256sum "$BASE_ZIP" | cut -d' ' -f1)" = "$BASE_SHA" ] || { echo "기준 ZIP 지문이 다릅니다" >&2; exit 1; }
[ -e "$OUT" ] && { echo "출력 폴더가 이미 있습니다(덮어쓰지 않음): $OUT" >&2; exit 1; }
[ -f "$UI_DIST/index.html" ] || { echo "UI 빌드가 없습니다: $UI_DIST" >&2; exit 1; }
COMMIT=$(git -C "$REPO" rev-parse HEAD); SHORT=${COMMIT:0:7}
[ -z "$(git -C "$REPO" status --porcelain -- desktop integrations app/src)" ] || { echo "커밋되지 않은 변경이 있습니다(출처 커밋을 정확히 적을 수 없음)" >&2; exit 1; }

mkdir -p "$OUT/extract"
unzip -q "$BASE_ZIP" -d "$OUT/extract"
OLD=$(ls "$OUT/extract"); [ "$(echo "$OLD" | wc -l)" = 1 ] || { echo "기준 ZIP 맨 위 폴더가 하나가 아닙니다" >&2; exit 1; }
NAME="Creative-Workstation-Loop-B-$SHORT-macOS-$ARCH"
mv "$OUT/extract/$OLD" "$OUT/$NAME"; rmdir "$OUT/extract"
ROOT="$OUT/$NAME"; APP="$ROOT/Creative Workstation.app/Contents/Resources/app"
[ -f "$APP/main.cjs" ] || { echo "기준 패키지에 앱 엔트리가 없습니다" >&2; exit 1; }

# 앱 부분 바꾸기
rm -rf "${APP:?}/ui"
cp "$REPO/desktop/main.cjs" "$REPO/desktop/package.json" "$REPO/desktop/preload.cjs" "$REPO/desktop/connections.cjs" "$REPO/desktop/connections-shared.cjs" "$REPO/desktop/connections-osc.cjs" "$REPO/desktop/connections-picture.cjs" "$REPO/desktop/connections-td.cjs" "$REPO/desktop/connections-blender.cjs" "$REPO/desktop/connections-live-max.cjs" "$REPO/desktop/connections-mcp.cjs" "$REPO/desktop/library-store.cjs" "$REPO/desktop/link-token.cjs" "$APP/"
cp -R "$UI_DIST" "$APP/ui"
python3 - "$APP/ui/index.html" <<'PY'
import re, sys
p = sys.argv[1]; html = open(p, encoding='utf-8').read()
html = html.replace('"/assets/', '"./assets/').replace('"/favicon.svg"', '"./favicon.svg"')
if re.search(r'(src|href)="/', html): sys.exit('Unexpected absolute resource URL in bundled UI')
csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
html = html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">', 1)
open(p, 'w', encoding='utf-8').write(html)
PY
rm -rf "${ROOT:?}/integrations"
git -C "$REPO" archive HEAD integrations | tar -x -C "$ROOT"

# 출처 커밋만 바꿈(이름·ID·런타임 설정은 기준 패키지 그대로)
python3 - "$ROOT/Creative Workstation.app/Contents/Info.plist" "$COMMIT" <<'PY'
import plistlib, sys
p, commit = sys.argv[1], sys.argv[2]
with open(p, 'rb') as f: d = plistlib.load(f)
if 'CWSourceCommit' not in d: sys.exit('기준 Info.plist에 CWSourceCommit이 없습니다')
d['CWSourceCommit'] = commit
with open(p, 'wb') as f: plistlib.dump(d, f)
PY
# 안내문은 매번 새로 쓴다(옛 검증 결과가 남지 않게). 검증 숫자는 CW_CHECKS 환경 변수로 넘긴다(없으면 "기록 없음").
cat > "$ROOT/READ-ME-FIRST.txt" <<TXT
Creative Workstation — macOS preview ($ARCH)
Source: claude/loop-b, $COMMIT
Runtime: Electron 45.2.1 (기준 패키지와 같은 런타임 파일); macOS 13 or newer.

한국어 실행 안내
1. Apple M 시리즈는 arm64, Intel Mac은 x64 ZIP을 받으세요.
2. Mac에서 ZIP 전체를 압축 해제하세요.
3. Creative Workstation.app을 실행하세요. 설치 프로그램은 아닙니다.
4. 시작 화면에서 '예제로'를 고른 뒤 '이걸로 시작'을 누르면 현재 개발 상태를 둘러볼 수 있습니다.

이 앱 패키지는 개발 미리보기이며 Apple Developer ID 서명·공증을 하지 않았습니다.
macOS가 실행을 차단할 수 있습니다. 운영체제의 보안 보호를 자동으로 변경하지 않습니다.
Apple 안내: https://support.apple.com/en-us/102445
실제 Mac에서 실행 검증하지 않았습니다.

패키징 검사(tools/package-mac.sh): 기준 ZIP SHA-256, 런타임 파일 크기·CRC·권한 기준과 일치,
심볼릭 링크 수, 실행 권한, 앱 코드 = 저장소, UI 경로·CSP.
소스 검사: ${CW_CHECKS:-기록 없음}
외부 TouchDesigner/Blender/Max 실앱 왕복은 이 패키징에서 검증하지 않았습니다.
Electron packaging reference: https://www.electronjs.org/docs/latest/tutorial/application-distribution
TXT

# 묶기: 심볼릭 링크는 링크로(-y), 실행 권한 유지, 시각 고정(재현 가능)
find "$ROOT" -exec touch -h -d '1980-01-01 00:00:00' {} +
(cd "$OUT" && zip -q -r -y -X "$NAME-preview.zip" "$NAME")
ZIP="$OUT/$NAME-preview.zip"
# Linux에서 묶으면 심볼릭 링크 권한이 항상 777로 기록된다 → 기준 패키지의 링크 권한(755)으로 맞춘다(내용·순서는 그대로)
python3 - "$BASE_ZIP" "$OLD" "$ZIP" "$NAME" <<'PY'
import os, shutil, stat, sys, zipfile
base, old, new, name = sys.argv[1:]
want = {i.filename[len(old) + 1:]: i.external_attr for i in zipfile.ZipFile(base).infolist() if stat.S_ISLNK(i.external_attr >> 16)}
tmp = new + '.tmp'
with zipfile.ZipFile(new) as src, zipfile.ZipFile(tmp, 'w') as dst:
    for i in src.infolist():
        rel = i.filename[len(name) + 1:]
        if stat.S_ISLNK(i.external_attr >> 16) and rel in want: i.external_attr = want[rel]
        dst.writestr(i, src.read(i.filename), compress_type=i.compress_type)
os.replace(tmp, new)
PY

# 스스로 검사
unzip -tq "$ZIP" >/dev/null
LINKS=$(unzip -Z "$ZIP" | grep -c '^l' || true)
BASE_LINKS=$(unzip -Z "$BASE_ZIP" | grep -c '^l' || true)
[ "$LINKS" = "$BASE_LINKS" ] || { echo "심볼릭 링크 수가 다릅니다: $LINKS vs $BASE_LINKS" >&2; exit 1; }
unzip -Z "$ZIP" "$NAME/Creative Workstation.app/Contents/MacOS/Electron" | grep -q '^-rwx' || { echo "실행 권한이 없습니다" >&2; exit 1; }
for f in main.cjs preload.cjs connections.cjs connections-shared.cjs connections-osc.cjs connections-picture.cjs connections-td.cjs connections-blender.cjs connections-live-max.cjs connections-mcp.cjs library-store.cjs link-token.cjs package.json; do cmp -s "$REPO/desktop/$f" "$APP/$f" || { echo "$f 가 저장소와 다릅니다" >&2; exit 1; }; done
# 앱 부분·integrations·안내·Info.plist를 뺀 나머지(런타임)는 기준과 파일마다 크기·CRC·권한까지 같아야 한다
python3 - "$BASE_ZIP" "$OLD" "$ZIP" "$NAME" <<'PY'
import sys, zipfile
base, old, new, name = sys.argv[1:]
skip = ('Creative Workstation.app/Contents/Resources/app/', 'integrations/', 'READ-ME-FIRST.txt', 'Creative Workstation.app/Contents/Info.plist')
def table(path, top):
    out = {}
    for i in zipfile.ZipFile(path).infolist():
        rel = i.filename[len(top) + 1:]
        if rel and not rel.startswith(skip): out[rel] = (i.file_size, i.CRC, i.external_attr >> 16)
    return out
a, b = table(base, old), table(new, name)
if a != b:
    diff = sorted(set(a.items()) ^ set(b.items()))[:10]
    sys.exit('런타임이 기준과 다릅니다: %r' % (diff,))
print('runtime entries identical:', len(a))
PY
echo "$ZIP"
sha256sum "$ZIP"
