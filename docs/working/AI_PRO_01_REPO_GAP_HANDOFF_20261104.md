# AI-PRO-01 — GitHub 현재 구현과 새 AI 전문성 설계 간 차이 / 실행 인계

**2026-11-04 조회 기준.** 현재 코드 실행·실앱 검증은 하지 않았다. GitHub 파일, Issue, PR 메타데이터를 읽고 기술적 격차를 기록. 이 파일의 결론을 다른 브랜치의 최신 변경보다 우선하지 않는다.

## 1. 참조 정본과 상태

- Repo: https://github.com/ronarkim-max/creative-workstation (private, default `main`)
- [AGENTS.md](../../AGENTS.md): 실제 창작·매체 동등성·원인 구조 접근·원본 보존·사용자 결정 경계·개발 프로세스.
- [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7): 이전 인계·제약. **최신 Issue #40보다 오래됨**.
- [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40): 최신 승인 철학과 사용자 요구/22라운드 인터뷰, 기존 문서 충돌 해결.
- [Issue #30](https://github.com/ronarkim-max/creative-workstation/issues/30): AI 및 Max/TD/Blender 실제 연동 개발 시작의 승인 범위.
- [PR #43](https://github.com/ronarkim-max/creative-workstation/pull/43): `claude/loop-b`→`main`, **draft/open/unmerged**(2026-11-04 조회); 42 commits, 91 files changed, base `45123624…`, head `e60ecc93…` 당시. 이 값들은 시점 한정.
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46): 이번 AI-PRO-01 제안/연구 범위.
- [integrations/README.md](../../integrations/README.md), [CURRENT_STATE.md](CURRENT_STATE.md), [DECISIONS_CURRENT.md](DECISIONS_CURRENT.md)와 PR #43 브랜치의 최신 파일을 실제로 확인하여 진행.

## 2. PR #43에서 이미 진행된 기능 (중복 작업 주의)

| 기존 기능 | 현 소스/PR 설명의 구현·검증 | 다음 AI 설계에서 필요한 차이 |
|---|---|---|
| TD/Blender/Max 신호 연결 | localhost OSC, 앱-외부 왕복 등 | 자연어에서 **새 도구 동작의 탐색/선택/검증** |
| TD 결과 화면 | JPEG TCP 7421 프레임 수신, 품질 선택 | 결과가 사용자 목표/시간 동작을 충족하는지 평가 |
| Blender 결과 화면 | RGBA TCP 7422 | 다양한 실제 장면/렌더 정확성·성능 검사 |
| TD 실구조 조회 | OP, 연결, 일부 식/파라미터, 단계 썸네일 | 범용 노드 생성/GLSL·오류/cook time/문서 자동 조회 |
| Blender 실구조 조회 | 객체/모디파이어/드라이버/부모 관계 | Geometry Nodes/시뮬레이션·기타 장면의 깊은 의미 접근 |
| TD 값 변경·조각 꽂기·분기 | 제한된 CWC1 명령, 앱 Undo/복사본 사용 | 범용 생성·명령 계획/상태 충돌·검증된 복원 범위 |
| Blender 값 변경·조각 꽂기·분기 | 제한된 객체/모디파이어 조작·복사본 | 모든 bpy API 지원이나 완전 Undo 아님 |
| 라이브러리·시간 기록 | 외부 구조 일부의 추출/저장·시점 버전 | CUT/TRAJ 전체 계약/상태 이식·재현 증거까지 검증 |
| UI/디자인·Mock 루프 | Result/Structure, mock과 실제 외부 화면 공존 | 실제 작업을 AI가 처음부터 제작하는 수직 슬라이스 |

**검증 진실성:** PR 본문은 단위·Playwright·데스크톱·가짜 bpy/TD/max-api 시험을 기록하지만, “TD의 꽂은 움직임 보내기 사용자 확인” 외 **실제 TD/Blender/Max 안에서 기능 전부를 검증하지 못했다**고 적고 있다. 2026-11-04 브랜치 상태 문서에는 단위 400, E2E 45 등의 최신 자체 시험 수가 기록된다. **우리 쪽에서 이번 턴에 재실행한 결과가 아님**.

### PR #43의 알려진 위험

- 실제 TD/Blender/Max SDK 문서와 코드의 경계: 테스트 double이 허용해 놓고 실제 SDK가 거절하는 경우.
- TD `saveByteArray` 매 프레임 CPU/GPU 비용 미측정.
- 실제 Windows EXE 재패키징·실앱 전 기능 테스트 필요.
- 결과를 보고 구조를 찾는 과정의 일부는 외부 프로젝트의 완전한 인과 그래프가 아니라 제한된 구조 스냅샷.
- undo의 앱 명령 로그와 외부 프로그램 변경/디바이스 side effect 복구는 분리 검증.
- 기존 승인된 MOCK 제거 및 UX 미결정은 AI-PRO 설계를 이유로 무단 확정하지 않음.
- PR #43 최신 내용에 맞추어 위 목록을 다시 읽고 수정할 것. 코드 구현 여부를 단순히 PR 본문만으로 결론 내리지 말 것.

## 3. 공식 TDMCP 대 자체 브리지 조사 작업

공식 TDMCP 문서 https://docs.derivative.ca/MCP 는 OP 생성/연결, DAT/GLSL 작성, 파라미터 설정, 이미지·CHOP·DAT/geometry 관찰, 오류/cook time, 공식 도움말 조회, TouchDesigner undo를 명시한다.

우리 자체 브리지는 현상/구조·작품 라이브러리 통합에 특화해 만들어지고 있다. 단순히 “공식 MCP가 더 많으므로 교체”도, “자체 브리지로 이미 충분”도 근거 없음.

**비교 및 별도 검증할 것:** 실제 TD 프로젝트와 앱 버전, tool-list 차이, 셰이더/노드 생성 성공, 스냅샷 질·재현성, Undo 원본 보호, FPS 영향, AI의 문서 조회 정확도, 한 작업의 총 실행 시간/호출/실패율, 라이선스/상업 배포 위험. TDMCP Shared Use License는 TDMCP 자체 재배포를 제한; 제품에 파일/코드 통째 복사 불가(세부 법적 검토 필요). 호환 또는 독립 브리지 개발은 가능성 검증 대상.

## 4. 구현 시작 전 선행 사안 / 작업 패킷

| 패킷 | 범위 | 산출물·검증 | 결정 게이트 |
|---|---|---|---|
| P0-A (지금) | PR #43 실제 코드 기준 기능 감사, 공식 SDK 비교 | Capability 매트릭스/불확실성/출처 | 읽기 전용 |
| P0-B (지금) | 실행 계약/데이터 구조 초안과 기존 CUT/TRAJ/TYPE 비교 | 아키텍처 초안+반론 | 사용자 창작 행위 변화 없음 |
| P0-C (지금) | TD A/B/C 평가 기준·측정 방식 설계 | 반복 가능 실험 명세 | 실험 실행 전 권한/비용 확인 |
| P1 | 작은 도구 registry/discover/inspect/plan·스냅샷 계약 mock 테스트 | 별도 코드 브랜치+Draft PR | 실제 제품 변경 범위 확인 |
| P2 | 지원 TD 버전·전용 .toe에서 실앱 시험 | 실제 로그/동영상/패치/렌더/프로젝트 | 설치·실앱·새 과금 승인 확인 |
| P3 | 검증된 실행/반복 개선 통합 | 동일 조건 A/B/C 개선 증거 | 전문가급 과장 금지 |
| P4 | Blender/Max·양방향 통합 | 원본·Undo·피드백·상태/시간 회복 | 위험/비가역 승인 |

## 5. 모델·effort·작업 절차

이슈 #46에서의 권장: 전문 아키텍처 조사/설계 Claude Opus 5.5 **Medium 이상**, 독립 비판적 리뷰 Codex **High**(접근 가능할 때). AGENTS.md에 기재된 “Opus Low 자동 하향 금지”, 기존 구독·호출 예산·API 종량제 금지 조건을 지킨다. 이 권장 자체가 모델 호출을 이미 수행했다는 뜻이 아니다.

Research → Compare → Design → Implement → Test → Visual Verify → Independent Review → Integrate. 큰 작업을 한 번에 완료라고 표기하지 않는다. 각 패킷마다 변경 경계, 재현/벤치, 구현자, 검토자, 실제 시험 여부, 남은 위험과 승인 필요사항을 명시.

## 6. 변경 금지/승인 필요

- PR #43 및 병렬 브랜치에 임의 커밋·강제 push·merge/rebase하지 않음.
- main 직접 push/자동 병합 금지, 기존 연구/사용자 원본 덮어쓰기 금지.
- 새 설치, API 키/권한, 유료 API 활성화, 서비스 등록, 방화벽/인터넷 수신 확대, 타 프로그램의 사용자 원본 변경은 승인 없이 시행 금지.
- 개인 프로젝트에 대한 소유권/편집 자유와 사용자 미학 선택을 AI가 제한하지 않는다.
- 우리 앱에서 “되돌림 성공”이라 표시하려면 외부 앱까지 복구 확인한 구간만 해당 사실을 말한다.

**정확한 인계 문구:** 문서 기록과 설계 초안은 GitHub에 보존됨. 전문 AI 실행 엔진 구현, 전문가 수준 성능 검증, 공식 MCP 제품 통합, PR #43 실제 프로그램 전체 시험, main 병합은 아직 이 AI-PRO 문서 작업으로 완료된 것이 아니다.
