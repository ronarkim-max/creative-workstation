# 차용·라이선스 기록부 (BORROWING LEDGER)

품질 감사 Q-26 대응(2026-11-05, Claude 작성). PR #49 철학 "전문가 기술을 조사·차용·변형·재발명" — **연구 선례 ≠ 채택 승인 ≠ 재배포 권리**. 이 표는 무엇을 어디서 빌렸고 배포할 때 무엇을 지켜야 하는지 한곳에 모은다.
※ Claude는 변호사가 아님. 아래 "배포 전 확인"은 법률 검토 대신이 아니라 확인할 목록.

## 1. 앱에 묶여 배포되는 코드 (`app` 실행 의존, 개발용 제외)
| 패키지 | 라이선스 | 지킬 것 |
|---|---|---|
| react · react-dom · scheduler · use-sync-external-store | MIT | 저작권 고지 + 라이선스 글 포함 |
| @xyflow/react · @xyflow/system · classcat · zustand | MIT | 같음 |
| immer | MIT | 같음 |
| d3-color · d3-dispatch · d3-drag · d3-interpolate · d3-selection · d3-timer · d3-transition · d3-zoom | ISC | 같음 |
| d3-ease | BSD-3-Clause | 같음 + 이름을 홍보에 쓰지 않음 |
- 생성: `cd app && node tools/notices.ts > THIRD_PARTY_NOTICES.txt` (19개, 시험 `tools/notices.test.ts`가 직접 의존 전부·라이선스 글 있음을 확인).
- **배포 전 할 일**: 이 고지 파일을 패키지에 넣기(아직 패키지 스크립트에 없음).
- 데스크톱 런타임 Electron(MIT, 안에 Chromium 등 고지 `LICENSES.chromium.html`): `desktop-package.ps1`·`tools/package-mac.sh`가 런타임 압축을 통째로 풀어 고지 파일이 같이 들어감 — **배포 전 실제 패키지 안에 있는지 확인**.
- 개발 도구(Playwright Apache-2.0, TypeScript Apache-2.0, Vite·Vitest·oxlint·jsdom·fast-check MIT)는 배포물에 들어가지 않음.

## 2. 생각·규격만 빌린 것 (코드 복사 없음)
| 무엇 | 출처 | 우리 쪽 | 위치 |
|---|---|---|---|
| FM 합성 | J. Chowning, JAES 1973 | 반송파·변조파 비율·변조 지수 식만, 구현은 Web Audio | `app/src/loop/fm.ts` |
| Web Audio API | W3C 표준(브라우저 내장) | OscillatorNode·GainNode·Analyser·리미터 | `app/src/app/audio-engine.ts` |
| mulberry32 난수 | 공개(퍼블릭 도메인으로 널리 쓰임) | 결정적 바람 신호 | `app/src/loop/signal.ts` |
| 3-way 병합 | diff3 생각(공통 조상 기준) | 노드·값 단위로 새로 구현 | `app/src/loop/merge.ts` |
| OSC 1.0 | opensoundcontrol.org 규격 | 최소 인코딩(float 하나) | `desktop/connections.cjs` |

## 3. 외부 프로그램과 잇는 스크립트 (사용자 컴퓨터의 그 프로그램 안에서 돎)
| 스크립트 | 쓰는 API | 라이선스 위험 | 상태 |
|---|---|---|---|
| `integrations/touchdesigner_setup.py` | TD 공개 Python API(td 모듈) | TD는 상용 — 우리는 사용자 설치본의 공개 API만, 디컴파일·재배포 없음 | 문제 확인 안 됨 |
| `integrations/blender_bridge.py` | Blender Python API(bpy) | **Blender 공식: bpy를 쓰는 스크립트를 공개(배포)하면 GPL 호환 라이선스로 공유해야 함** ([blender.org](https://www.blender.org/?p=658)). 앱 본체는 TCP/UDP로만 이야기하는 별도 프로그램 | **결정: 이 스크립트만 GPL-3.0-or-later**(2026-11-05 승인, 파일 머리 SPDX) · 배포 때 GPL 전문 동봉 |
| `integrations/max_receiver.js` · `creative_workstation.maxpat` | Max 공개 API(Node for Max / max-api) | Max는 상용 — 사용자 설치본 API만 | 문제 확인 안 됨 |
- clean-room 원칙 유지: Blender 소스 코드 복사 없음, TD·Max 디컴파일 없음(DL-065).

## 4. 아직 없는 것
- 저장소 전체 라이선스(LICENSE 파일) 없음 — 공개·배포 방식이 정해질 때 사용자 결정.
- 이미지·폰트: 앱은 시스템 글꼴만 사용(외부 글꼴 파일 없음) — 새로 넣으면 여기에 추가.

## 4b. 조작 방식 차용 (코드 아님)
- **VCV Rack 선 다루기(EDGE-VCV, 2026-11-07, 사용자 요청 "VCV에서 선 연결하는 방식을 훔쳐오자")** — 차용한 원리: 꽂힌 선의 끝(플러그)을 집어 다른 입력에 꽂으면 옮겨지고, 빈 곳에 놓으면 빠진다. 근거: VCV Rack 변경 기록(git.kx.studio VCVRack/Rack CHANGELOG — Ctrl+클릭 선 복제(1.0), 입력 쌓기(2.5), 포트 메뉴) + 일반 사용법. **코드·그림은 가져오지 않음**(React Flow의 다시 잇기 기능 위에 우리 명령 `edge.disconnect`+`edge.connect` 한 거래로 독립 구현). 바꾼 점: 찬 단일 입력에 옮겨 꽂으면 교체(VCV 2.5는 쌓아 더함 — 우리 입력은 단일/여럿 결합 정책이 명시라 단일은 교체), 종류가 다른 입력에도 꽂히되 구조 판정이 이유를 말함(실행 불가 구조 보존 원칙), 모든 조작 실행 취소 한 번. 아직 안 한 것: Ctrl+끌기로 선 복제, 포트에 마우스를 올리면 이어진 선 밝히기, 선 색.

## 5. 결정 요청 (사용자, 아직 묻지 않음 — `DECISION_REQUESTS.md`)
- **LICENSE-BLENDER-Q**: 배포할 때 `blender_bridge.py`를 어떤 라이선스로? 권장: **그 스크립트만 GPL 호환 라이선스(GPL-3.0-or-later 또는 MIT 같은 GPL 호환 허용형)로 따로 공개**, 앱 본체는 네트워크로만 잇는 별도 프로그램으로 유지. 배포 전에만 필요(지금 개발은 영향 없음). 되돌리기 비쌈(공개 후).
