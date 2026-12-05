# 3차 실모델 판(CMO) — PC 11-25 21:34~21:48 · 구독 claude CLI(claude-opus-5-5) · medium · 1회/칸 · 7회
P52(dd61571) · 진짜 Blender(앱 설치본 blender.exe) · 진짜 Max 9(5002 · 벤치용 에이전트 패치) · 종량제 키 지움 · 예산 상한 15회·300만·15분 중 **7회 · 입력 2,365,937 · CLI 599 s** 사용(남은 입력으로 다음 M01 한 회가 상한을 넘어 2단계는 안 함)
| 과제 | arm | 판정 | 왕복 | 입력 토큰 합 | CLI ms | 검색·설명 | Router 추천 → 실제 길 |
|---|---|---|---|---|---|---|---|
| B01 | H | PASS | 3 | 76,884 | 9,942 | 0 | direct → 직접 도구 |
| B02 | H | PASS | 3 | 77,632 | 12,099 | 0 | app-code → 직접 도구(execute_code) |
| B09 | H | PASS | 5 | 137,595 | 14,944 | 0 | code-mode → 직접 도구 |
| M01 | A | PASS | 22 | 695,749 | 298,571 | 0 | — (직접 도구만) |
| M01 | B+ | FAIL | 13 | 425,974 | 52,482 | 4 | code-mode → code-mode (작품 후보 길 없음 — arm 정의상 예상) |
| M01 | C+ | PASS | 8 | 246,514 | 34,208 | 2 | code-mode → code-mode |
| M01 | H | PASS | 21 | 705,302 | 176,810 | 0 | code-mode → **직접 도구**(추천을 따르지 않음) |
원자료: h-runs.jsonl·h-summary.md(H 4회) · m01-runs.jsonl·m01-summary.md(M01 A·B+·C+).
