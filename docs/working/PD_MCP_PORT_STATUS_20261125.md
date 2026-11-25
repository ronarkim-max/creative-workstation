# PD-MCP-PORT-01 상태표 (정본 가이드: PD_MCP_PORT_GUIDE_20261125.md)

시작 11-25 14:20. 브랜치: claude/pd-survey · claude/pd-engine · claude/pd-dsptest → claude/ui-r5로 합침.

| 결과물(가이드 11절) | 상태 | 증거 |
|---|---|---|
| 1 실제 작동 Pd MCP | 시작 | |
| 2 Max MCP 전체 기능 대응표 | 초안 완료(A) — 진짜 엔진 확인 0건 | `docs/working/PD_MCP_FEATURE_MAP_20261125.md`: 설치된 Max MCP 갈래(ersatzben) 32도구 + 앱 Max 기능 8 + 가이드 필수 19항목 각각 6분류·대응 방법 · 외부 저장소 11개 커밋·라이선스(직접 clone해 읽음) · 공개 Pd MCP 4개 비교 |
| 3 Max↔Pd 객체 호환 DB | 초안 완료(A) — 159개, 예제 verified 0 | `integrations/pd-port/objects.json`(+`objects.schema.json`·`check_names.py`) · 이름은 pure-data/cyclone/ELSE 소스로 기계 확인 · Max 입출구는 docs.json과 맞댐 · 시험 `integrations/tests/test_pd_port_objects.py` 5개 통과 |
| 4 Pd용 AI 조작 Skill | 초안(A) — 조작 인터페이스 절은 B 대기 | `integrations/pd-port/skill/SKILL.md`(기존 `.claude/skills/pure-data`와 겹치지 않게: 주소·동적 패칭·실행 순서·신호·트랜잭션·Max 지식 이전) · 근거 표시 [src]/[doc]/[?] · `[run]` 0건 |
| 5 MCP·CLI/Code Mode 공통 백엔드 | 시작 | |
| 6 Renat Table 통합 | 미착수 | |
| 7 자동 DSP 검증 | 시작 | |
| 8 실제 패치 실행·성능 결과 | 미착수 | |
| 9 Max MCP와 비교표 | 미착수 | |
| 10 설치·사용 가이드 | 미착수 | |
| 11 미구현·한계 | 미착수 | |
| 12 후속 계획 | 미착수 | |

규칙: 코드·Mock 통과만으로 완료 아님(실제 Pd 엔진 실행 결과 필요). 기존 Max 연동 삭제 금지. 오디오 스레드에 AI·네트워크·파일 I/O 금지. PC 새 설치(Cyclone·ELSE 등)는 사용자 승인 후.

결과물 5 곁가지(A): `integrations/pd-port/maxpat2pd.py`(.maxpat→.pd/FUDI, 못 옮긴 상자는 `max/<이름>`으로 자리·선 유지) + 시험 8개 — RECONSTRUCTED, 진짜 Pd에서 연 것 0건(B·C).
