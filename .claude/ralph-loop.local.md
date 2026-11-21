---
active: true
iteration: 1
session_id: f4af267c-c07c-5639-a65a-b2fccbaa485a
max_iterations: 40
completion_promise: "NIGHT_ONLY_USER_LEFT"
started_at: "2026-11-21T16:05:09Z"
---

NIGHT-ART-R4(사용자 11-22 00:55 첨부 지시 /mnt/user-data/uploads/d2277884-attachment.txt 전문을 매 반복 먼저 읽음 · "오퍼스 서브에이전트를 적극 사용해 빠르게" · "승인이 필요한건 지금 미리 구두로 승인 … 직접승인이 필요하다면 미뤄두고 나중에 보고"). 순서: (1) 진행 중 전체 검사(/tmp/full-check-p29.log, 가지 claude/ui-r5 @ /home/claude/wt/ui5) 마무리 — 실패는 단독 재실행·바탕 커밋 비교·근본 수정·재검증, 기준 완화 금지 → push → P29 업데이트(package-windows.sh + upd zip + PC run-make-p29, update.ps1 BOM) → PC에서 agent-desktop으로 설치·확인(Renat Table 실행 중이면 업데이트 거절됨 — 닫기가 막히면 USER_ACTION_QUEUE에 적고 다음으로). (2) 실전 작품: 콘셉트·구조·평가 기준 문서(docs/working/ARTWORK_*) 먼저 → 앱 안 Blender(정교한 3D·재질·조명·애니메이션) + TouchDesigner(실시간 효과) + Max 및 Pd(복합 신디시스) + Renat Table 노드·시퀀서·월드 타임라인으로 양방향 상호작용·시간 전개가 있는 오디오비주얼 작품. PC에서 진짜 앱으로 만들고 렌더·오디오·프로그램 간 동작을 구분 검증, 프로젝트 원본·재현법·연결 구조·성능·오류 기록. 데모 수준 금지. (3) 제작 중 결함 → 최소 재현 → 원인(앱/외부/AI/통신) 구분 → 근본 수정 → 회귀 시험 → 작품에서 재실행. (4) R4·Notion 체크리스트 미완료(이미 완료한 것 중복 금지, 우선순위: 핵심 미구현 > 검증 실패 > 체크리스트 > 작품의 구조적 한계 > 성능·안정). 원칙: AGENTS.md READ-STAGE-01·PHILOSOPHY-OPS-01, 포크마다 worktree(/home/claude/wt/<이름>, node_modules 링크 /home/claude/r0/app/node_modules, CW_PW_PORT 분리, CW_PW_CHROMIUM=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell), stash 금지, 합치기 후 관련 시험, main 병합 금지, 종량제 API 금지, 사용자 창 닫기는 하지 않음, 원본 보호. Notion은 수용 조건 충족만 체크. 매 반복 CURRENT_STATE "지금"·TASKS·USER_ACTION_QUEUE·GitHub(Issue #7 인계) 갱신, 상태는 완료/부분/실패/미검증/차단 구분. 같은 오류 3회 실패면 차단 기록 후 다른 독립 작업. 완료 조건: (1)~(4)가 끝나고 남은 것이 사용자 직접 승인·실기기 귀 확인처럼 사용자만 할 수 있는 것뿐일 때.
