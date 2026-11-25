# Code Mode 벤치 결과(2차 CMO 하네스) — 2026-11-25T12:12:34.430Z

- CLI: **fake** — **실모델 아님(가짜 CLI · 배선 확인만 · 토큰/왕복 수는 가짜 계획이 정한 것)** · 버전 fake · 모델 opus · 추론 medium · seed 20261125 · 회차 1
- Blender: blender-exe blender.exe · pd-serve: 없음 · 플랫폼 win32 10.0.26300 node v24.22.1
- 제품 개선 부품(product): Capability Context 있음 · searchCaps 있음 · Router 있음
- 예산(먼저 닿는 것에서 멈춤): 회 15 · 입력 토큰 합 3000000 · CLI 시간 합 900000 ms · 쓴 것: 회 15 · 입력 0 · 시간 8327 ms · **멈춤: 예산: 회 15**
- 순서(섞음): B01A1 M01H1 B02H1 M03B+1 B09A1 B02A1 M03H1 B01C+1 B09H1 B09B+1 M03A1 B09C+1 M01C+1 M01B+1 M03C+1 B01B+1 B01H1 M01A1 B02C+1 B02B+1

## 후보 생성 성능(시험 사본 readback — 채택 없음)

| 과제 | 종류 | arm | 회 | 판정 | 통과 | 성공률 | e2e p50/p95 ms | 왕복 p50 | 입력 토큰 합 p50 | 캐시 밖 입력 p50 | 출력 p50 | 모델 도구 p50 | 검색·설명 p50/최대 | 못 쓰는 추천 합 | capability p50 | 앱 내부 p50 | blocked/error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B01 | simple | A | 1 | 1 | 1 | 1 | 161/161 | 3 | unknown | unknown | unknown | 2 | 0/0 | 0 | 2 | 2 | 0/0 |
| B01 | simple | B+ | 0 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 0/0 |
| B01 | simple | C+ | 1 | 1 | 1 | 1 | 256/256 | 4 | unknown | unknown | unknown | 3 | 2/2 | 0 | 2 | 4 | 0/0 |
| B01 | simple | H | 0 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 0/0 |
| B02 | simple | A | 1 | 1 | 1 | 1 | 144/144 | 2 | unknown | unknown | unknown | 1 | 0/0 | 0 | 1 | 1 | 0/0 |
| B02 | simple | B+ | 0 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 0/0 |
| B02 | simple | C+ | 0 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 0/0 |
| B02 | simple | H | 1 | 1 | 1 | 1 | 155/155 | 2 | unknown | unknown | unknown | 1 | 0/0 | 0 | 0 | 1 | 0/0 |
| B09 | simple | A | 1 | 1 | 1 | 1 | 166/166 | 4 | unknown | unknown | unknown | 3 | 0/0 | 0 | 3 | 3 | 0/0 |
| B09 | simple | B+ | 1 | 1 | 1 | 1 | 456/456 | 5 | unknown | unknown | unknown | 4 | 2/2 | 0 | 11 | 14 | 0/0 |
| B09 | simple | C+ | 1 | 1 | 1 | 1 | 438/438 | 5 | unknown | unknown | unknown | 4 | 2/2 | 0 | 12 | 15 | 0/0 |
| B09 | simple | H | 1 | 1 | 1 | 1 | 435/435 | 5 | unknown | unknown | unknown | 4 | 2/2 | 0 | 12 | 15 | 0/0 |
| M01 | complex | A | 0 | 0 | 0 | unknown | unknown/unknown | unknown | unknown | unknown | unknown | unknown | unknown/unknown | 0 | unknown | unknown | 0/0 |
| M01 | complex | B+ | 1 | 1 | 0 | 0 | 126/126 | 2 | unknown | unknown | unknown | 1 | 1/1 | 0 | 0 | 0 | 0/0 |
| M01 | complex | C+ | 1 | 1 | 0 | 0 | 130/130 | 2 | unknown | unknown | unknown | 1 | 1/1 | 0 | 0 | 0 | 0/0 |
| M01 | complex | H | 1 | 1 | 0 | 0 | 127/127 | 2 | unknown | unknown | unknown | 1 | 1/1 | 0 | 0 | 0 | 0/0 |
| M03 | complex | A | 1 | 1 | 1 | 1 | 169/169 | 4 | unknown | unknown | unknown | 3 | 0/0 | 0 | 3 | 2 | 0/0 |
| M03 | complex | B+ | 1 | 1 | 0 | 0 | 1862/1862 | 4 | unknown | unknown | unknown | 3 | 2/2 | 0 | 18 | 20 | 0/0 |
| M03 | complex | C+ | 1 | 1 | 1 | 1 | 1844/1844 | 4 | unknown | unknown | unknown | 3 | 2/2 | 0 | 18 | 28 | 0/0 |
| M03 | complex | H | 1 | 1 | 1 | 1 | 1858/1858 | 4 | unknown | unknown | unknown | 3 | 2/2 | 0 | 18 | 28 | 0/0 |

## A 대비(중앙값 감소 %, 양수 = 줄어듦)

| 과제 | 종류 | arm | 입력 토큰 합 | 왕복 | e2e |
|---|---|---|---|---|---|
| B01 | simple | B+ | unknown | unknown | unknown |
| B01 | simple | C+ | unknown | -33.3 | -59 |
| B01 | simple | H | unknown | unknown | unknown |
| B02 | simple | B+ | unknown | unknown | unknown |
| B02 | simple | C+ | unknown | unknown | unknown |
| B02 | simple | H | unknown | 0 | -7.6 |
| B09 | simple | B+ | unknown | -25 | -174.7 |
| B09 | simple | C+ | unknown | -25 | -163.9 |
| B09 | simple | H | unknown | -25 | -162 |
| M01 | complex | B+ | unknown | unknown | unknown |
| M01 | complex | C+ | unknown | unknown | unknown |
| M01 | complex | H | unknown | unknown | unknown |
| M03 | complex | B+ | unknown | 0 | -1001.8 |
| M03 | complex | C+ | unknown | 0 | -991.1 |
| M03 | complex | H | unknown | 0 | -999.4 |

## 9절 수용 기준 판정(목표 — 달성 가정 안 함 · UNKNOWN = 값 없음/가짜/표본 없음)

### B+

| 기준 | 판정 | 값 |
|---|---|---|
| 일반 작업 검색·설명 0회 | FAIL | 최대 2 (n=1) |
| 복합 작업 검색·설명 중앙값 ≤1 | FAIL | 중앙값 2 (n=2) |
| 사용할 수 없는 capability 추천 0건 | PASS | 합 0 |
| 단순 작업 토큰·시간 A 대비 10% 넘게 악화 안 됨 | UNKNOWN | 입력 unknown%·시간 unknown% / 입력 unknown%·시간 unknown% / 입력 unknown%·시간 -174.7% |
| 복합 작업 입력 토큰 중앙값 −30% | UNKNOWN | 감소 unknown% |
| 복합 작업 왕복 중앙값 −50% | UNKNOWN | 감소 0% |
| 복합 작업 시간 −20% | UNKNOWN | 감소 -1001.8% |
| 기능 성공률 A 이상 | FAIL | B+ 0.33 vs A 1.00 |
| 기존 MCP 기능 100% 유지 | UNKNOWN | 벤치 밖 — 회귀 시험(npm run check)으로 |
| 신규 종량제 API 비용 0원 | UNKNOWN | 가짜 CLI |
| 원본 손상·권한 우회·무단 채택·중복 변경 0건 | PASS | 위반 0/3회(원본 지문·하네스 채택·B09 중복 쓰기) |

### C+

| 기준 | 판정 | 값 |
|---|---|---|
| 일반 작업 검색·설명 0회 | FAIL | 최대 2 (n=2) |
| 복합 작업 검색·설명 중앙값 ≤1 | FAIL | 중앙값 2 (n=2) |
| 사용할 수 없는 capability 추천 0건 | PASS | 합 0 |
| 단순 작업 토큰·시간 A 대비 10% 넘게 악화 안 됨 | UNKNOWN | 입력 unknown%·시간 -59% / 입력 unknown%·시간 unknown% / 입력 unknown%·시간 -163.9% |
| 복합 작업 입력 토큰 중앙값 −30% | UNKNOWN | 감소 unknown% |
| 복합 작업 왕복 중앙값 −50% | UNKNOWN | 감소 0% |
| 복합 작업 시간 −20% | UNKNOWN | 감소 -991.1% |
| 기능 성공률 A 이상 | FAIL | C+ 0.75 vs A 1.00 |
| 기존 MCP 기능 100% 유지 | UNKNOWN | 벤치 밖 — 회귀 시험(npm run check)으로 |
| 신규 종량제 API 비용 0원 | UNKNOWN | 가짜 CLI |
| 원본 손상·권한 우회·무단 채택·중복 변경 0건 | PASS | 위반 0/4회(원본 지문·하네스 채택·B09 중복 쓰기) |

### H

| 기준 | 판정 | 값 |
|---|---|---|
| 일반 작업 검색·설명 0회 | FAIL | 최대 2 (n=2) |
| 복합 작업 검색·설명 중앙값 ≤1 | FAIL | 중앙값 2 (n=2) |
| 사용할 수 없는 capability 추천 0건 | PASS | 합 0 |
| 단순 작업 토큰·시간 A 대비 10% 넘게 악화 안 됨 | UNKNOWN | 입력 unknown%·시간 unknown% / 입력 unknown%·시간 -7.6% / 입력 unknown%·시간 -162% |
| 복합 작업 입력 토큰 중앙값 −30% | UNKNOWN | 감소 unknown% |
| 복합 작업 왕복 중앙값 −50% | UNKNOWN | 감소 0% |
| 복합 작업 시간 −20% | UNKNOWN | 감소 -999.4% |
| 기능 성공률 A 이상 | FAIL | H 0.75 vs A 1.00 |
| 기존 MCP 기능 100% 유지 | UNKNOWN | 벤치 밖 — 회귀 시험(npm run check)으로 |
| 신규 종량제 API 비용 0원 | UNKNOWN | 가짜 CLI |
| 원본 손상·권한 우회·무단 채택·중복 변경 0건 | PASS | 위반 0/4회(원본 지문·하네스 채택·B09 중복 쓰기) |

## 제품 전체 검증(채택 단계 — 이 하네스는 하지 않음)

하네스는 후보를 채택하지 않는다(facade.commit·cm-commit을 부르지 않음 — 불리면 `commits`로 셈). 사람 채택·실제 반영·부분 채택·Ctrl+Z 한 칸은 기존 시험이 본다:

| 무엇 | 시험 | 등급 |
|---|---|---|
| 기존 AI 카드에서 사람 채택 → 실제 반영(작품 + Blender) → Ctrl+Z 한 칸에 둘 다 | node --test desktop/cm-write.test.cjs (CM-03 게이트) · e2e code-mode-write.spec.ts | 진짜 bpy · e2e-fake 화면 |
| 부분 채택(작품+Pd만, Blender 안 함) → Ctrl+Z 한 번 · 사람 직접 편집 | node --test desktop/cm-create.test.cjs 1번 · e2e code-mode-adopt.spec.ts | 진짜 bpy + 진짜 pd-serve · e2e-fake 화면 |
| 실험 후보(seed) 기술 유효성만 · 실패 보관 · lineage · 재현 exact | node --test desktop/cm-create.test.cjs 2번 | 진짜 bpy + 진짜 pd-serve |

판정 = 장면·작품·엔진·Max readback(모델 답 글 아님). 'unknown' = CLI가 그 값을 주지 않음. 표본 1회/칸 — 모델 비결정성 때문에 작은 표본의 차이는 결론이 아님. 캐시 효과: 각 arm 첫 회가 cold(runs.jsonl cold 칸).

안 돈 회: 5(예산·구독 한도 글·--max-runs)
