# Work 조율형 Opus 응답 보존

사용자 요청: 개발 속도 병목 진단 및 실제 개선, 품질 기준 유지. Opus 유지. 2026-11-01.

`pro-stream-provider.mjs`는 Work가 명시적으로 호출하는 adapter다. 기존 task-runner의 prepare 경로를 자동 전환하지 않는다. 기존 Pro 인증 검증·환경 정리·모델 도구 금지·MCP 제한·1턴·세션 미보존을 유지한다.

변경:
- 사용자 승인 한도: 1회 최대600초, Task당 예약 누적900초, 최대3회. 따라서600초 예약 후 다음 호출에는300초만 배정. 실패STOP·자동retry없음.
- 명시적 사용자 예외가 있는 Issue22의 call2만 기존STOP을 보존하고 허용할 수 있다. `resumeIssue22`는 trusted Work 전용이며 일반 이슈/모델입력으로 선택하지 않는다. 이후 같은예외 재사용불가.
- stream-json의 text delta만 partial 파일에 보존. 생각 내용/system 이벤트/인증정보/stderr 원문은 저장하지 않는다. 한글 UTF8 경계를 처리한다.
- 첫 이벤트·첫 사고신호·첫 텍스트·전체시간·입출력bytes를 기록한다. 원인별 서버/추론/네트워크 시간 자체를 완벽히 구분하는 계측은 아니다.
- 실패한 부분응답은 자료일 뿐 성공으로 반환하거나 소스에 적용하지 않는다. 성공 JSON과 실제 Opus modelUsage 확인 후 기존 manifest/path/content/check 검사를 거친다.
- 모델 반환은 여전히 완전한 JSON 코드 산출물이다. 중단 후 토큰 단위 자동 이어쓰기나 세션 자동재개를 구현했다고 주장하지 않는다.

호스트5개 무과금 시험: 누적예산, STOP차단, timeout 후partial보존, final 파싱, UTF8분할/생각내용미저장. 실제시간단축 여부는 모델 실행기록으로 별도 확인한다.

Issue22의 참고 context는 전체설계+기존구현48646bytes에서 필요한 타입/API/seed6260bytes로 줄였다. 명령수용조건과시험기준은 그대로. 첫 event345ms/첫 사고신호1537ms 관찰. 최종실행시간은 Issue22 최신 기록을 확인한다.

이 adapter도 Claude CLI 전체를 OS격리하지는 않는다. 구독토큰은 기존CLI만 사용하고 복사하지 않지만 전체Claude egress격리 해결을 의미하지 않는다. 생성코드실행은 기존 credential-free/network-off check 안에서만 수행한다.

## 固定 설계 구현의 현재 설정
Opus는 유지하고 effort를 low로 조정했다(모델 선택/비용/권한 확대 아님). 동일 수용 조건과 Work 독립 검증 유지. Issue25 실제 호출263505ms, 첫text173839ms, 기존시험+fast-check1000회+독립400회Undo/Redo 통과. Issue22 medium505483ms와는 다른 작업이므로 통제된 성능 비교나 보장이 아니다. 현재의 명시적 Work driver는 이 설정과 같은 로컬 adapter를 사용한다. 실패 후 자동 재시도 금지는 그대로다.
