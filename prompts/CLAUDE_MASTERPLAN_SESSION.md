# 마스터플랜 기반 Claude 세션 시작 프롬프트 (2026-11-07, 사용자 요청 작성)

새 Claude 대화/세션의 첫 메시지로 그대로 붙여 넣는다. 마스터플랜은 현재 main이 아니라
브랜치 `docs/master-execution-plan-20261106`에 있다(main 병합 시 경로 문구만 갱신).

```
저장소: ronarkim-max/creative-workstation (GitHub, private)

이 프로젝트는 내 의도가 왜곡되지 않게 하려고 문서를 아주 많이 정리해 뒀다. 전부 한 번에 읽을 수 없어서, 읽는 순서와 할 일 순서를 마스터플랜에 모아 놨다. 아래 순서대로 진행해라.

[1단계: 마스터플랜 먼저 (코드 수정 금지)]
- 브랜치 docs/master-execution-plan-20261106 의 docs/working/MASTER_EXECUTION_PLAN_20261106.md 를 처음부터 끝까지 읽어라. main에는 없다.
- 읽고 나서 짧게 정리해라: 작업 순서(P0~P11), 지금 어느 단계인지, 내가 직접 해야 하는 일(G2/G4/G5 게이트 등).

[2단계: 정본 원문 읽기]
- 마스터플랜 §0, §1이 지정한 정본을 요약이 아니라 원문 전문으로 읽어라: AGENTS.md(PHILOSOPHY-OPS-01, READ-STAGE-01), CLAUDE.md, docs/working/README.md, PROJECT_VISION.md, DECISIONS_CURRENT.md, DECISION_REQUESTS.md.
- 현재 상태는 TASKS.md, STATUS_REGISTRY.md, CURRENT_STATE.md로 확인해라.
- 최신 사용자 발언이 오래된 요약이나 초안보다 우선한다.

[3단계: 이번에 할 작업 고르기]
- 마스터플랜의 선행 순서에서 첫 번째 미검증 작업(CW-번호)을 고른다.
- 문서의 [ ] 표시만 믿지 마라. 최신 브랜치(claude/loop-c, loop-d 등), PR, 코드를 직접 확인해라. 이미 끝났으면 RECONCILED/ALREADY DONE으로 처리하고 중복 구현하지 마라.
- 왜 그게 다음인지 근거를 대라.

[4단계: 그 작업의 디테일과 맥락 깊게 읽기]
- 그 작업이 다루는 USER_APPROVED 원문, 관련 설계 문서, 인터뷰, docs/archive, 리서치를 깃허브에서 직접 찾아 전문으로 읽어라.
- 규칙, 수치, 예외와, 그 결정이 나온 배경까지 이해해라.
- 읽은 문서와 안 읽은 문서를 구분해서 솔직히 말해라. 훑기만 했으면 훑었다고 말해라.

[5단계: 이해 확인 후 구현]
- 구현 전에 아래 네 가지를 나에게 보여라: ① 이 작업에서 내 의도(네 말로) ② 지켜야 할 제약과 승인된 결정 ③ 문서에 없어서 네가 가정한 것 ④ 내가 정해야 하는 것.
- 내가 맞다고 하면 작은 브랜치와 작은 커밋으로 구현해라. main 병합은 금지, Draft PR로 올려라.
- 완료 보고는 마스터플랜 §3의 증거 패킷 형식(task_ids, snapshot, sources_read, baseline, file_diff, test_run, evidence_grade, outstanding 등)으로 써라.

[규칙]
- 승인된 철학과 결정은 네 판단으로 바꾸지 마라. 바꾸고 싶으면 제안만 해라.
- 비용 발생, 설치, sudo, 인증정보 복사, 상시 서비스, main 병합은 내 명시 승인이 있어야 한다.
- 모르는 건 추측하지 말고 모른다고 해라.
- 실제로 돌아가는 것과 Mock/가짜 연결을 항상 구분해라. 실행하지 않은 명령을 실행했다고 쓰지 마라.
- 답은 짧게, 결론부터.
```

작업 번호를 직접 지정할 때는 위 프롬프트 끝에 마스터플랜 §3의 "한 번의 작업 지시 형식" 문장을 붙인다.
