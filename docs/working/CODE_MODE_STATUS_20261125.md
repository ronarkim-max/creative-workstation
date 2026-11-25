# CODE-MODE-HYBRID-01 상태표 (정본: CODE_MODE_HYBRID_ARCHITECTURE_20261125.md · 구현 프롬프트 CODE_MODE_IMPLEMENTATION_PROMPT_20261125.md)
사용자 지시 11-25 15:17: "Renat Table의 Code Mode 중심 하이브리드 AI 실행 시스템을 구현하라 … CM-00부터 착수 … 병렬로 돌려". 문서는 docs/code-mode-hybrid-20261125(e35f9de5)에서 가져옴.
기반: claude/ui-r5. 작업 브랜치 claude/cm-* (main 병합 없음).

| 단계 | 상태 | 증거 |
|---|---|---|
| CM-00 인벤토리·기준선·위협 모델·ADR | 착수 | |
| CM-01 broker·registry·결과·journal | 착수 | |
| CM-02 worker+façade(읽기) | 미착수 | |
| CM-03 Blender+Renat write 수직 | 미착수 | |
| CM-04 Pd/TD/Max 어댑터 | 미착수 | (참고: Pd 공통 계층 desktop/patch-control*.cjs·Code Mode patch-control-code.cjs 이미 있음 — 재사용) |
| CM-05 router·lock·reconcile | 미착수 | |
| CM-06 창작 경로 통합 | 미착수 | |
| CM-07 A/B/C 비교·Windows | 미착수 | |
| CM-08 기본값 전환 제안 | 미착수 | |
판정 등급: PASS/PARTIAL/FAIL/BLOCKED/UNVERIFIED. fake CLI·가짜 앱은 실모델·실앱 증거 아님.
