---
name: codex-verify
description: 구현·수정 작업을 끝낸 직후, 커밋하기 전에 Codex CLI로 독립 검증(PASS/FAIL)을 받고, FAIL이면 고쳐서 재검증하는 순환. 구현 작업이 끝날 때마다 자동으로 사용한다.
---

# Codex 검증 순환

Claude가 구현하고, Codex(읽기 전용)가 기준 대비 검증한다. 통과하면 다음 작업으로 넘어간다.
Codex가 직접 Claude에게 명령하는 것이 아니라, 이 스킬을 따르는 Claude가 Codex의 판정을 보고 다음 단계를 진행한다.

## 언제
구현·수정을 끝낸 직후, 커밋하기 전에.

## 절차
1. 이번 작업의 기준을 `.verify/criteria.md`에 쓴다. 사용자 지시 원문, 수용 조건, 승인·미확정·범위 밖 항목, AGENTS.md가 가리키는 관련 문서 경로. 모르는 것은 지어내지 말고 '확인 필요'로 적는다.
2. 실행한다: `powershell -ExecutionPolicy Bypass -File .claude/skills/codex-verify/verify.ps1`
3. 출력된 `VERDICT: PASS` 또는 `VERDICT: FAIL`을 확인하고, 상세는 `.verify/codex-report.md`를 읽는다.
4. FAIL이면 지적 항목을 고치고 2번으로 돌아간다. 최대 3회. 3회 후에도 FAIL이면 멈추고 남은 지적을 사용자에게 보고한다.
5. PASS이면 현재 브랜치에 커밋한다. 메시지에 "Codex 검증 통과"를 적는다.

## 금지 (AGENTS.md 우선)
- push, main 병합, PR 병합 금지. 사용자 승인이 있을 때만 한다.
- 검증 보고서를 고쳐서 통과시키지 않는다. Codex는 읽기 전용으로 실행된다.
- 기준에 없는 새 범위로 확장하지 않는다.
- 기준이 모호하면 구현을 이어가지 말고 사용자에게 묻는다.

## 다음 작업
PASS 후 사용자가 준 작업 목록(또는 AGENTS.md의 현재 수행 작업)에 다음 항목이 있으면 1번부터 반복한다. 목록이 없거나 모호하면 멈추고 사용자에게 묻는다.