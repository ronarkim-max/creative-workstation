# 증거 패킷 (CW-009) — Claude → ChatGPT 검증 인계 한 장

마스터 플랜 §3 필드를 JSON 하나로. 작업(Task) 하나 또는 연속 묶음마다 `docs/working/evidence/<Task들>.json`.
사용자가 **Task ID와 PR(또는 브랜치)만** 알려 주면 검증자가 이 파일을 읽고 git과 대조해 PASS / CONDITIONAL / FAIL을 스스로 매긴다.

## 필드 (모두 필수)
`task_ids` · `snapshot{branch, base, head, pr}` · `sources_read` · `baseline` · `file_diff` · `design_compare` · `test_run` · `evidence_grade{등급: [근거]}` · `artifacts` · `safety` · `outstanding` · `verdict_requested`
- 시험 등급 이름: `unit` · `e2e-fake` · `fake-sdk` · `loopback` · `real-app` · `user-tried`(뜻은 `STATUS_REGISTRY.md`). 다른 이름은 거절.
- 넣지 않는 것: 토큰·키, 사용자 기기 경로(`C:\Users\…`, `~/Downloads` 등), 개인 파일 내용.
- 판정은 넣지 않는다(검증자 몫). Claude 자기 판정을 적고 싶으면 `verdict_requested`에 질문으로.

## 검사 (기계)
`cd app && node tools/evidence.ts ../docs/working/evidence/<파일>.json` — 기록이 있는 clone에서.
- 필수 필드, base/head가 진짜 커밋, head가 base의 후손, `file_diff` = `git diff --name-only base..head`(빠짐·더함 모두 거절), 등급 이름, 비밀·경로.
- 시험: `tools/evidence.test.ts`(음성 5가지: SHA 한 글자 바꿈 · base/head 뒤바꿈 · 파일 빠뜨림/더함 · 필드 없음/모르는 등급 · 토큰·사용자 폴더).
- 실제 확인(2026-11-07): `evidence/CW-007-008.json` 통과, head SHA 끝 한 글자를 바꾼 사본은 "이 저장소에 없음"으로 거절.

## 한계
- 이 검사는 **패킷이 git과 맞는지**만 본다. 시험이 실제로 통과했는지는 검증자가 `test_run`의 명령을 다시 돌리거나 CI로 확인한다.
- real-app 근거(사진·로그)는 패킷에 경로 대신 "어디에 있는지"(Issue 댓글 링크 등)로 적는다.
