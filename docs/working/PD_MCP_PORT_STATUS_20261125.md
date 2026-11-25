# PD-MCP-PORT-01 상태표 (정본 가이드: PD_MCP_PORT_GUIDE_20261125.md)

시작 11-25 14:20. 브랜치: claude/pd-survey · claude/pd-engine · claude/pd-dsptest → claude/ui-r5로 합침.

| 결과물(가이드 11절) | 상태 | 증거 |
|---|---|---|
| 1 실제 작동 Pd MCP | 시작 | |
| 2 Max MCP 전체 기능 대응표 | 시작 | |
| 3 Max↔Pd 객체 호환 DB | 시작 | |
| 4 Pd용 AI 조작 Skill | 시작 | |
| 5 MCP·CLI/Code Mode 공통 백엔드 | 시작 | |
| 6 Renat Table 통합 | 미착수 | |
| 7 자동 DSP 검증 | 구현·진짜 엔진 검증(의도 검사기 8종(AM·링 하나) + 건강·무음, 예제 9 통과·틀린 9 실패, wasm·계측 네이티브 비트 동일) — 자동 고침 루프·Windows 네이티브 미확인 | [PD_DSP_TEST_20261125.md](PD_DSP_TEST_20261125.md) · `app/tools/pd-dsptest*` · 시험 22 |
| 8 실제 패치 실행·성능 결과 | 미착수 | |
| 9 Max MCP와 비교표 | 미착수 | |
| 10 설치·사용 가이드 | 미착수 | |
| 11 미구현·한계 | 미착수 | |
| 12 후속 계획 | 미착수 | |

규칙: 코드·Mock 통과만으로 완료 아님(실제 Pd 엔진 실행 결과 필요). 기존 Max 연동 삭제 금지. 오디오 스레드에 AI·네트워크·파일 I/O 금지. PC 새 설치(Cyclone·ELSE 등)는 사용자 승인 후.
