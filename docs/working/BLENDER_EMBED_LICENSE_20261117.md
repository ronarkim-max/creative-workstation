# 내장 Blender 실행기 — 라이선스·소스 제공·경계 (BLEND-EMBED-01, GitHub #112)

> 작성 2026-11-17 (Claude, 갈래 A). **법률 자문이 아님** — 배포 전에 사람이 확인한다. 이 문서는 배포본 `resources/blender/RENAT-TABLE-BLENDER-SOURCE.md`로도 들어간다.
> 앞선 사용자 결정: LICENSE-BLENDER-Q(2026-11-05 사용자 승인) — Blender 안에서 bpy를 쓰는 스크립트만 GPL-3.0-or-later, 앱 본체는 별도 프로그램.

## 무엇을 묶나
- **Blender 5.3.0 Windows x64 휴대용 ZIP**(공식 `https://download.blender.org/release/Blender5.3/blender-5.3.0-windows-x64.zip`,
  425,299,259 바이트, SHA-256 `3ac567a63d59d9934f7b9213bfb27ba05760e1fb366f8f55c381573ec3eabfa8` — 같은 폴더 `blender-5.3.0.sha256`에서 2026-11-17 확인).
  **고치지 않은 공식 바이너리 그대로** `resources/blender/`에 푼다(`tools/package-windows.sh --blender`, 지문이 다르면 멈춤). 받기: `integrations/blender-embed/fetch.ps1`.
- Blender ZIP 안의 `license/` 폴더(Blender·포함 라이브러리 라이선스 글)를 그대로 둔다.
- 우리 쪽 GPL 코드: `integrations/blender_sidecar.py`(사이드카) · `integrations/blender_bridge.py`(분석 재사용) — 둘 다 `SPDX-License-Identifier: GPL-3.0-or-later`, 소스 그대로 배포본 `integrations/`에 들어감(컴파일하지 않음 = 받은 파일이 곧 소스).

## Blender 라이선스(공식 페이지 https://www.blender.org/about/license/ , 2026-11-17 읽음 — 요지 의역)
- Blender는 GNU GPL 자유 소프트웨어: 어떤 목적으로든 쓰고, 배포하고, 고친 판을 배포할 수 있다. 고친 것을 공개 배포하면 그 소스도 공개해야 한다.
- 소스 대부분은 GPL-2.0-or-later, 일부(Cycles 등)는 Apache-2.0 같은 허용 라이선스이고, **바이너리 배포 라이선스는 GPL-3.0-or-later**.
- Blender Python API를 쓰는 공개 스크립트는 GPL 호환 라이선스여야 한다 → 우리 사이드카·브리지 스크립트가 GPL-3.0-or-later인 이유.
- Blender로 만든 결과(그림·영상·.blend)는 만든 사람 것 — 사람 작품 파일·렌더에는 GPL이 붙지 않는다.

## 대응 소스(corresponding source) 제공 방법
1. **Blender 바이너리**: 고치지 않은 공식 판이므로 같은 판의 공식 소스를 가리킨다 — `https://download.blender.org/source/`의 `blender-5.3.0.tar.xz`(96,142,896 바이트) · 포함 라이브러리 소스까지 든 `blender-with-libraries-5.3.0.tar.xz`(2,454,963,464 바이트) — 둘 다 2026-11-17 목록에서 확인 — 와
   `https://projects.blender.org/blender/blender` 태그 `v5.3.0`. 배포본 `BUILD-INFO.txt`에 판·지문·소스 주소를 적는다(package-windows.sh가 씀).
   **남은 일(사람 확인):** GPL-3.0 6절은 바이너리를 배포하는 쪽이 소스를 "같은 곳에서" 또는 서면 제안 등으로 제공하라고 한다. 우리가 배포본을 올리는 곳(GitHub Release 등)에
   **같은 판 소스 묶음 사본을 함께 올리는 것**을 권장안으로 둔다(공식 사이트 링크만으로 충분한지는 이번에 GNU FAQ를 읽지 못해 확인 못 함 — 아래).
2. **우리 GPL 스크립트**: 배포본 `integrations/`에 원문 그대로(= 소스). 저장소에도 같은 파일.

## 앱 본체와의 경계(왜 앱 전체가 GPL이 되지 않는다고 보는가 — 설계 근거, 법적 결론 아님)
- 앱(Electron·화면·`desktop/*.cjs`)은 Blender·bpy를 **불러들이지(link/import) 않는다.** `desktop/blender-sidecar.cjs`가 Blender를 **다른 프로세스**로 켜고
  표준 입출력의 **줄 JSON**(요청·답 형식 `app/src/loop/blend-sidecar.ts`)으로만 이야기한다. 같은 방식이 기존 TCP/UDP 브리지(LICENSE-BLENDER-Q)에도 쓰였다.
- 앱과 사이드카가 나누는 것은 명령·장면 자료(노드 이름·값·메시 숫자)뿐이고 서로의 내부 자료 구조를 공유하지 않는다.
- GNU GPL FAQ의 "단순 집합(mere aggregation)" 항목(파이프·소켓·명령줄 인자로 이야기하는 별개 프로그램)과 "바이너리와 소스를 다른 곳에 두기" 항목을 근거로 적으려 했으나
  **2026-11-17 이 세션에서 gnu.org 페이지를 받지 못했다(사이트 오류).** 그 인용은 비워 두고, 배포 전 사람이 https://www.gnu.org/licenses/gpl-faq.html 의 해당 항목을 확인한다.

## 켜는 방식(안전)
공식 명령줄 문서(https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html , 5.3 매뉴얼, 2026-11-17 읽음):
- `--background`(창 없음) · `--factory-startup`(사람 홈의 startup.blend를 읽지 않음) · `--disable-autoexec`(파이썬 드라이버·시작 스크립트 자동 실행 끔) · `--python <파일>` · `--`(그 뒤 인자는 sys.argv로).
- `BLENDER_USER_CONFIG`·`SCRIPTS`·`DATAFILES`·`EXTENSIONS`·`RESOURCES`를 우리 임시 폴더로 → 사람 Blender 설정·애드온을 읽지 않음.
- 사이드카 안에서도 `.blend`를 `use_scripts=False`로 열고, 열 때마다 자동 실행 차단 여부를 답에 적음(`autoexec {"preference": false, "blocked": true}`).
