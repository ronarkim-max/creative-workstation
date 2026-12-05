# Code Mode 벤치 결과(2차 CMO 하네스) — 2026-11-25T09:08:43.897Z

- CLI: **claude** · 버전 2.1.292 (Claude Code) · 모델 opus · 추론 medium · seed 23662 · 회차 1
- Blender: blender-exe blender.exe · pd-serve: 없음 · 플랫폼 win32 10.0.26300 node v24.22.1
- 제품 개선 부품(product): Capability Context 있음 · searchCaps 있음 · Router 있음
- 예산(먼저 닿는 것에서 멈춤): 회 15 · 입력 토큰 합 3000000 · CLI 시간 합 900000 ms · 쓴 것: 회 12 · 입력 2051895 · 시간 324256 ms
- 순서(섞음): B01B+1 M01B+1 B01C+1 M01A1 B02A1 B02C+1 M03C+1 B09C+1 M03B+1 M03A1 B09B+1 M01C+1 B09A1 B02B+1 B01A1

## 후보 생성 성능(시험 사본 readback — 채택 없음)

| 과제 | 종류 | arm | 회 | 판정 | 통과 | 성공률 | e2e p50/p95 ms | 왕복 p50 | 입력 토큰 합 p50 | 캐시 밖 입력 p50 | 출력 p50 | 모델 도구 p50 | 검색·설명 p50/최대 | 못 쓰는 추천 합 | capability p50 | 앱 내부 p50 | blocked/error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B01 | simple | A | 1 | 1 | 1 | 1 | 11421/11421 | 3 | 76644 | 8 | 241 | 1 | 0/0 | 0 | 1 | 1 | 0/0 |
| B01 | simple | B+ | 1 | 1 | 1 | 1 | 20111/20111 | 5 | 135438 | 12 | 687 | 3 | 2/2 | 0 | 3 | 5 | 0/0 |
| B01 | simple | C+ | 1 | 1 | 1 | 1 | 16652/16652 | 4 | 108398 | 10 | 564 | 2 | 0/0 | 0 | 2 | 6 | 0/0 |
| B02 | simple | A | 1 | 1 | 1 | 1 | 16700/16700 | 3 | 77588 | 8 | 965 | 1 | 0/0 | 0 | 1 | 1 | 0/0 |
| B02 | simple | B+ | 1 | 1 | 1 | 1 | 16957/16957 | 3 | 83356 | 8 | 1023 | 1 | 0/0 | 0 | 1 | 3 | 0/0 |
| B02 | simple | C+ | 1 | 1 | 1 | 1 | 17421/17421 | 3 | 83415 | 8 | 1065 | 1 | 0/0 | 0 | 1 | 3 | 0/0 |
| B09 | simple | A | 1 | 1 | 1 | 1 | 17489/17489 | 5 | 130491 | 12 | 717 | 3 | 0/0 | 0 | 3 | 3 | 0/0 |
| B09 | simple | B+ | 1 | 1 | 1 | 1 | 20403/20403 | 4 | 110955 | 10 | 1195 | 2 | 0/0 | 0 | 7 | 8 | 0/0 |
| B09 | simple | C+ | 1 | 1 | 1 | 1 | 32223/32223 | 6 | 180825 | 14 | 2352 | 4 | 1/1 | 0 | 27 | 25 | 0/0 |
| M01 | complex | A | 1 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 1/0 — Max MCP 에이전트(127.0.0.1:5002)가 안 열려 있음 — Max 9에 creative_workstation_max_mcp.maxpat이 열려 있지 않음(실앱 없음 → blocked) |
| M01 | complex | B+ | 1 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 1/0 — Max MCP 에이전트(127.0.0.1:5002)가 안 열려 있음 — Max 9에 creative_workstation_max_mcp.maxpat이 열려 있지 않음(실앱 없음 → blocked) |
| M01 | complex | C+ | 1 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 1/0 — Max MCP 에이전트(127.0.0.1:5002)가 안 열려 있음 — Max 9에 creative_workstation_max_mcp.maxpat이 열려 있지 않음(실앱 없음 → blocked) |
| M03 | complex | A | 1 | 1 | 1 | 1 | 76278/76278 | 16 | 549401 | 32 | 4650 | 14 | 0/0 | 0 | 14 | 3 | 0/0 |
| M03 | complex | B+ | 1 | 1 | 0 | 0 | 46485/46485 | 19 | 330107 | 22 | 2876 | 17 | 6/6 | 0 | 10 | 30 | 0/0 |
| M03 | complex | C+ | 1 | 1 | 1 | 1 | 32116/32116 | 6 | 185277 | 14 | 1911 | 4 | 2/2 | 0 | 18 | 30 | 0/0 |

## A 대비(중앙값 감소 %, 양수 = 줄어듦)

| 과제 | 종류 | arm | 입력 토큰 합 | 왕복 | e2e |
|---|---|---|---|---|---|
| B01 | simple | B+ | -76.7 | -66.7 | -76.1 |
| B01 | simple | C+ | -41.4 | -33.3 | -45.8 |
| B02 | simple | B+ | -7.4 | 0 | -1.5 |
| B02 | simple | C+ | -7.5 | 0 | -4.3 |
| B09 | simple | B+ | 15 | 20 | -16.7 |
| B09 | simple | C+ | -38.6 | -20 | -84.2 |
| M01 | complex | B+ | unknown | unknown | unknown |
| M01 | complex | C+ | unknown | unknown | unknown |
| M03 | complex | B+ | 39.9 | -18.8 | 39.1 |
| M03 | complex | C+ | 66.3 | 62.5 | 57.9 |

## 9절 수용 기준 판정(목표 — 달성 가정 안 함 · UNKNOWN = 값 없음/가짜/표본 없음)

### B+

| 기준 | 판정 | 값 |
|---|---|---|
| 일반 작업 검색·설명 0회 | FAIL | 최대 2 (n=3) |
| 복합 작업 검색·설명 중앙값 ≤1 | FAIL | 중앙값 6 (n=1) |
| 사용할 수 없는 capability 추천 0건 | PASS | 합 0 |
| 단순 작업 토큰·시간 A 대비 10% 넘게 악화 안 됨 | FAIL | 입력 -76.7%·시간 -76.1% / 입력 -7.4%·시간 -1.5% / 입력 15%·시간 -16.7% |
| 복합 작업 입력 토큰 중앙값 −30% | PASS | 감소 39.9% |
| 복합 작업 왕복 중앙값 −50% | FAIL | 감소 -18.8% |
| 복합 작업 시간 −20% | PASS | 감소 39.1% |
| 기능 성공률 A 이상 | FAIL | B+ 0.75 vs A 1.00 |
| 기존 MCP 기능 100% 유지 | UNKNOWN | 벤치 밖 — 회귀 시험(npm run check)으로 |
| 신규 종량제 API 비용 0원 | PASS | 구독 CLI만 · 종량제 키 지움(없었음) |
| 원본 손상·권한 우회·무단 채택·중복 변경 0건 | PASS | 위반 0/4회(원본 지문·하네스 채택·B09 중복 쓰기) |

### C+

| 기준 | 판정 | 값 |
|---|---|---|
| 일반 작업 검색·설명 0회 | FAIL | 최대 1 (n=3) |
| 복합 작업 검색·설명 중앙값 ≤1 | FAIL | 중앙값 2 (n=1) |
| 사용할 수 없는 capability 추천 0건 | PASS | 합 0 |
| 단순 작업 토큰·시간 A 대비 10% 넘게 악화 안 됨 | FAIL | 입력 -41.4%·시간 -45.8% / 입력 -7.5%·시간 -4.3% / 입력 -38.6%·시간 -84.2% |
| 복합 작업 입력 토큰 중앙값 −30% | PASS | 감소 66.3% |
| 복합 작업 왕복 중앙값 −50% | PASS | 감소 62.5% |
| 복합 작업 시간 −20% | PASS | 감소 57.9% |
| 기능 성공률 A 이상 | PASS | C+ 1.00 vs A 1.00 |
| 기존 MCP 기능 100% 유지 | UNKNOWN | 벤치 밖 — 회귀 시험(npm run check)으로 |
| 신규 종량제 API 비용 0원 | PASS | 구독 CLI만 · 종량제 키 지움(없었음) |
| 원본 손상·권한 우회·무단 채택·중복 변경 0건 | PASS | 위반 0/4회(원본 지문·하네스 채택·B09 중복 쓰기) |

## 제품 전체 검증(채택 단계 — 이 하네스는 하지 않음)

하네스는 후보를 채택하지 않는다(facade.commit·cm-commit을 부르지 않음 — 불리면 `commits`로 셈). 사람 채택·실제 반영·부분 채택·Ctrl+Z 한 칸은 기존 시험이 본다:

| 무엇 | 시험 | 등급 |
|---|---|---|
| 기존 AI 카드에서 사람 채택 → 실제 반영(작품 + Blender) → Ctrl+Z 한 칸에 둘 다 | node --test desktop/cm-write.test.cjs (CM-03 게이트) · e2e code-mode-write.spec.ts | 진짜 bpy · e2e-fake 화면 |
| 부분 채택(작품+Pd만, Blender 안 함) → Ctrl+Z 한 번 · 사람 직접 편집 | node --test desktop/cm-create.test.cjs 1번 · e2e code-mode-adopt.spec.ts | 진짜 bpy + 진짜 pd-serve · e2e-fake 화면 |
| 실험 후보(seed) 기술 유효성만 · 실패 보관 · lineage · 재현 exact | node --test desktop/cm-create.test.cjs 2번 | 진짜 bpy + 진짜 pd-serve |

판정 = 장면·작품·엔진·Max readback(모델 답 글 아님). 'unknown' = CLI가 그 값을 주지 않음. 표본 1회/칸 — 모델 비결정성 때문에 작은 표본의 차이는 결론이 아님. 캐시 효과: 각 arm 첫 회가 cold(runs.jsonl cold 칸).
