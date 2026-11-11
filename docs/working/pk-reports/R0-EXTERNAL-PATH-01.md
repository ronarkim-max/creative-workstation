# R0-EXTERNAL-PATH-01 — 실제 Windows CW + 설치된 Blender로 실제 그림·구조·선택 경로 (2026-11-11 02:37~02:42Z)

Implemented by: Claude Opus 5.5 (워커, 제품 코드 안 바꿈) · Reviewed by: 대기(Codex) · Verified with: agent-desktop 네이티브 조작·스크린샷 + 소스 한 줄 확인
계약: `outputs/orca-supervision-20261110/R0-EXTERNAL-PATH-01-CONTRACT.md`(sha 588bfa36…) 전문.

## 읽은 원문 (EP01 소스 게이트)
- 읽음(전문): 계약, 핸드오프, `AGENTS.md`(세션 문맥에 전문), `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 전체(A~H·R0~R4), `REAL_APP_CHECKLIST.md` 40~110행(2B·2C 전부 + 3·3A 머리), `integrations/blender-start.ps1`.
- 일부만: `REQUIREMENTS-INDEX.md` 1~30행(PK-00~14 목록) — 나머지 미독.
- 안 읽음: Issue #7 최신 인계·b017ecd/7ee55db 원문, PK02/06 보고서, integration README, PROJECT_VISION 등 철학 전문(이 세션에서 다시 읽지 않음 — 20분 기한). 이 미독은 판정을 사용자 철학으로 확정하지 않는 이유이기도 함.
- 과거 실기기 증거(2C, 295eff8 실행본, 2026-11-09)와 **지금 관찰**(아래, 7801266-dirty 실행본)을 구별함.

## EP01 지금 상태 (관찰)
- 기준: HEAD 78012666e882…, 기존 더러운 파일 그대로(손대지 않음).
- 실행 중 CW: `outputs/r0-state-feedback/native/CW-r0-state-feedback-7801266-dirty/Creative Workstation.exe`(pid 45776 외 3, 10:32 시작, 서명 없는 로컬 실행본 — 출시 인증 아님).
- 시작 전 실행 앱: CW·Orca·WebToPdfDe만. **Blender·TD·Live·Max 꺼져 있었음** → 사용자 미저장 작업을 닫거나 바꿀 일 없음.
- 설치: `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`(sha256 f141a3c5…), `C:\Program Files\Derivative\TouchDesigner` 있음. agent-desktop 1.2.0(접근성 granted).

## EP02 실행한 실제 경로 (Blender만 — TD는 시간상 안 켬)
| 단계 | 한 것 | 관찰 | 증거 |
|---|---|---|---|
| 1 | 기존 승인 `blender-start.ps1`과 같은 인자로 Blender를 **새 공장 장면**(`--factory-startup`) + 다리 **작업용 사본** `outputs/r0-external-path/blender_bridge.task-copy.py`(원본과 해시 같음 1fd10c82…)로 켬 | Blender pid 117028 | blender-01.png |
| 2 | CW 결과 화면 | 상단 "Blender 실제 화면 · 로컬 AI·외부 연결 사용 가능", "Blender 실제 화면 · 초당 9~10장" — 실제 Blender 뷰포트(큐브·카메라·조명) | cw-01-before.png, cw-04-result.png |
| 3 | "이 화면을 만드는 실제 구조 보기" | 구조 › Blender 실제 구조: CW_Probe·Cube·Light·Camera → Scene, "물체·모디파이어 5개 · 받은 시각 11:38:17" | cw-02-structure.png |
| 4 | 결과 › "Blender 화면을 눌러 실제 물체…보기(읽기만)" → 큐브 앞면 클릭 | **"고른 것 · Blender Cube"** · 읽기만(Blender 안 바꿈) · 맞은 물체 Cube 면 4(원래 메시 면, 그 장과 같은 장면) · 재질 Material 셰이더 노드 2개 "어느 노드인지 아직 몰라요" · 그 장 46ms 전 · 프레임 1 · 원근 · 맞은 자리 (1, -0.147, -0.392) — 큐브 앞면 x=1과 맞음 | cw-05-pick-cube.png |
| 5 | 고른 패널의 "구조에서 보기" | 구조 › Blender 실제 구조 탭은 열림. **그러나 Cube가 선택되지 않음** — 옆 칸 "물체·모디파이어를 고르면…", Inspector "결과 또는 구조에서 대상을 선택하세요" | cw-06-trace-structure.png |
| 6 | 구조 그래프에서 Cube 노드를 손으로 누름 | `/Cube OBJ · MESH` Location 0,0,0 · Rotation 0 · Scale 1 (실제 Blender 값, 공장 큐브와 맞음). 값 칸은 고칠 수 있지만 **아무 값도 바꾸지 않음** | cw-07-manual-cube-node.png |

결론: **결과의 실제 Blender 그림 → 실제 물체 선택(Cube 면 4, 좌표 대응) → 실제 구조 /Cube 값**까지 네이티브로 실제 동작(OBSERVED). 끊긴 곳 한 군데: 5단계 "구조에서 보기"가 고른 물체로 데려가지 않음 → 사람이 그래프에서 다시 찾아 눌러야 함.

원인(소스 확인, 실행 추적 아님): `app/src/app/App.tsx:826` — `onShowPath={() => { structureTabRequest.open('blender'); setView('structure') }}`가 `BlenderPickPanel`이 넘기는 경로 인자(`object-ui.tsx:210` `onShowPath!(at)`)를 **버림**. 제품 결함(환경·승인 문제 아님).

TD 합성 경로(T-a~T-c)는 이번에 **실행하지 않음(UNVERIFIED now)** — 과거 2C 증거만 있음.

## EP03 원본·쓰기
- Blender·TD·Live·Max에 값 보내기·짓기·저장 없음. TD 보내기 패널의 "3D 물체 움직임" 체크는 원래 켜져 있던 상태 그대로(건드리지 않음, TD가 꺼져 있어 받을 곳 없음).
- 다리 원본 해시 전후 같음(`evidence/hashes-before/after.txt`). 제품 소스·desktop·integrations 변경 없음. 공유 라이브러리 안 씀.
- 네이티브 동작: Blender 실행 1회, CW 클릭 6회(agent-desktop click 1 + `mouse-click --headed` 5). 강제 종료 없음 — Blender·CW 켜 둔 채로 둠(공장 장면, 저장 안 함).

## EP04 준비도 지도 (지금 관찰 기준, C/D 중심)
| 군 | 지금 | 근거 |
|---|---|---|
| C 외부 엔진 그림 | L1 실제 | Blender 실제 화면 초당 9~10장 (지금 관찰) |
| C 실제 구조 읽기 | L1 실제 | 물체 5개·값 (지금 관찰) |
| D 결과→물체 선택 | L1 실제 | Cube 면 4·좌표 (지금 관찰) |
| D 선택→구조 추적 | **끊김** | 5단계 |
| C TD 합성·D TD 원인 | 과거만 | 2C T-a~T-c(295eff8), 지금 미실행 |
| C Blender MCP 짓기 성공 | UNVERIFIED | 2C B2-1: 공장 장면에 MCP 애드온 꺼짐 — 켜도 되는지 사용자 질문 대기 |

### 다음 제품 고침 제안 (하나) — R0-PICK-TRACE-01
- 사용자 행동: 결과에서 Blender 물체를 누르고 "구조에서 보기" → 그 물체가 구조에서 선택·보임 → 바로 값 확인/편집(기존 확인·되돌리기 길).
- 원인 등급: 증상 OBSERVED(네이티브), 원인 SOURCE(App.tsx:826 인자 무시).
- 최소 소유: `app/src/app/App.tsx`(onShowPath 한 곳 — 총괄 단일 작성자 파일이라 Codex 계약 필요), 구조 화면 Blender 그래프의 선택 상태를 받을 길(BlenderStructure 쪽 선택 prop), 새 시험 1~2개.
- 초안 AC: (1) 고른 경로가 구조 화면 Blender 실제 구조에서 선택되고 옆 칸에 `/Cube` 값이 바로 보임 (2) 경로가 구조에 없으면 선택 없이 "구조에 아직 없어요" 이유 표시(지어내지 않음) (3) 값은 자동으로 안 바뀜·읽기만 유지 (4) 우리 구조 탭 선택에 영향 없음.
- 시험/증거: unit(경로→선택), e2e-fake 한 개, **네이티브 증거**: 이번과 같은 공장 Blender에서 1→5단계 스크린샷.
- 사용자 게이트: 없음(읽기·화면 이동만, 외부 쓰기 없음). FIX-OR-FEATURE-01: 기존 기능 안 결함이라 "코드로 해결" 후보 — 사용자 확인은 총괄이 판단.
- 사용자 대기열 후보(이미 있는 질문 재확인): Blender MCP 애드온을 공장 시험 장면에서 켜도 되는지(MCP 짓기 성공 경로 B2-1) — 영향: C 짓기 성공 경로 미검증 유지, 대안: 위 PICK-TRACE 먼저.

Philosophy fit: 넓힌 것 없음(진단만). 제안은 결과→실제 생성 구조로 가는 "정직한 추출"·직접 편집 경로의 끊긴 한 발을 잇는 것 — 줄이는 것 없음.
Remaining risks: TD 경로 지금 미검증 · 철학 전문 이번 세션 미재독 · 원인은 소스 판독(디버거 추적 아님).
Approval pending: 없음(코드 고침은 Codex 새 계약 필요).
