# AI-PRO-01 — 전문가형 AI 자율 창작 아키텍처 초안

> **PROPOSED / 설계 검토 대상 / NOT IMPLEMENTED.** 기존 승인 구조를 대체하지 않는다. 목적: AI가 전문 창작 도구를 *직접* 조작하고 결과·원인·상태를 관찰하면서 수정하여, 사용자가 결과와 실제 생성 구조를 모두 다룰 수 있는 독립 워크스테이션.

## 1. 왜 필요한가

“프롬프트→이미지”와 “프롬프트→전문 프로그램의 편집 가능한 프로젝트”는 다르다. TD 노드의 시각 출력, Blender 형상·모디파이어, Max DSP 패치, 오디오/비디오 신호의 시간 변화와 외부 효과를 함께 제어해야 한다. 현재 PR #43은 **연결·결과 수신·실제 구조의 제한적 관찰·일부 수정** 위주이고, 범용 자연어에서 새로운 전문 그래프를 자율 제작하는 엔진이 확인되지는 않았다.

AI 모델 단독 실행, 도구 연결, 자율 품질 관리의 효과를 구분한다. 모델·도구·전문 지식/스킬·검증 루프를 추가한 것이 언제 도움이 되는지 **실험으로 반증 가능하게** 설계한다.

## 2. 상위 흐름 (사용자 입장)

창작 의도(텍스트/직접 편집/자연 신호/결과 포착/급진 실험) → AI가 현재 작품과 외부 앱 상태를 읽음 → 가능한 실제 작업 후보(계획/제약/결과 예상)를 만듦 → 전용 사본/분기에서 실행 → 영상·오디오·구조·성능/오류를 관찰 → 기술적으로 필요한 재작업 → 실제 편집 가능한 구조·기록·근거를 결과/구조 UI와 라이브러리에 남김 → 사용자가 원하면 조각의 원인과 상태를 추출·해체·조합·부분 채택.

사용자가 AI 지시 없이 직접 전체 그래프/코드/노브를 편집하는 경로는 그대로. AI는 필수 관문이 아님.

## 3. 권장 공통 모듈

1. **Creative Orchestrator**: 현재 모드(무목적 실험/의도 발전), 목표, 사용자 제약, 전문 도구 선택. 단일 orchestrator를 첫 baseline으로 삼고 복수 전문 에이전트는 측정 후 도입.
2. **Capability Registry / Tool Discovery**: 앱 ID/버전/기능/허용 입력·출력 타입/시간 도메인/단위/지연·비용/현재 연결 상태/읽기·쓰기·실행 권한/취소·Undo 지원/증거 범위. “명령을 보낼 수 있다”와 “실제 수행·확인 가능”을 별도 표현.
3. **Knowledge/Skill Registry**: 공식 문서(버전/URL/취득일), 검증된 패턴, 사용자 작성/AI 추출 스킬, 라이선스/신뢰/호환 조건과 회귀 시험. 명세나 API를 추측으로 채우지 않음; 불명은 불명으로 둠.
4. **Planner & Graph Compiler**: 기존 typed 작품 그래프, `Interface/Bindings/Lineage`, 포트/효과 선언, 시간 적용점, 외부 의존성, 읽기/쓰기 세트, 자원/지연, 충돌을 포함한 작업 계획. `plan`과 `commit` 별도.
5. **Executor / Adapter**: 전용 시험 장면/복사본에서 실제 노드/코드 생성, 값 변경, 렌더, 파일 저장. 프로토콜 송신의 성공과 외부 앱 적용 확인을 분리. `prepare→arm→commit` 및 RT fast path와 shadow runtime 원칙 준수.
6. **Observer / Evidence Collector**: 프레임·오디오·스펙트럼·OP/Modifier·그래프 엣지·에러·cook time·CPU/GPU·클럭·작업 로그, 실제 출처/버전/해시/샘플 및 관찰 시간 구간 기록. 직접 확인 vs 유추 vs 미검증으로 명시.
7. **Validator / Evaluator**: 타입/단위/권한/순환/지연/안전/리그/형상/전문 SDK 불변 조건을 자동 검사; 미학·의미·독창성은 인간 선택 및 (의도 모드에서만) 사용자 정의 기준으로 평가. 점수로 실험을 예쁜 결과에 몰아넣지 않음.
8. **Revision/Undo/Branch/Artifact Store**: 적용 결과가 보존된 프로젝트 객체·편집 가능 그래프·스냅샷/궤적·외부 효과 보상 수단·원본 불변 여부/되돌리기 가능 범위·라인리지·검증 라벨.
9. **Budget & Safety Guard**: API 요금·계산 시간·VRAM/CPU·네트워크·사용자 파일 위험·무한 반복 제한, 권한과 완료 조건. 실제 연주/공연 작업의 실시간 스레드에 장시간 LLM·스크린샷 캡처 루프 넣지 않음.

## 4. 공통 API/CLI의 동작 계약 (초안)

`discover → inspect → plan → preview/dryRun → apply → observe → validate → revise → record/branch/undo`.

- `discover`: 프로그램·버전·capabilities·모든 설정의 출처/신뢰도.
- `inspect`: 불변 revision, 읽을 대상 구조·상태·시간 구간·관찰 가능성.
- `plan`: 작업 목표, 노드/파라미터 readSet-writeSet, 실행 조건, 예상 효과/리스크·출력·예산.
- `preview`: 프로젝트 변경 없고, 생성될 연산·새 그래프/연결/예상 부작용 표시. 불가능한 도구에서는 `unsupported` 반환.
- `apply`: revision 재확인, 사전 검사, 권한/승인 경계, idempotency key, 취소/타임아웃; 원본과 무관한 복제/분기부터.
- `observe`: 외부 앱이 실제 수락했는지, 결과 프레임/오디오, 실제 그래프·원인/시간 변화; 추정 결과를 성공으로 기록 금지.
- `validate`: 기술적 진단(하드 실패/경고)과 목표 품질/예술적 판단의 별도 결과.
- `revise`: 관찰된 실패 원인에 대응하는 국소 수정. 예산 내 반복, 무작위 무제한 retry 금지. 무엇을 변경했는지 보존.
- `record`: provenance, 재현성/환경, undo 대상, 스킬/모델 버전, 사용자 선택 가능한 분기.

**사용자 승인 경계:** 기존 #40에서 확정된 “작은 변경 즉시, 큰 구조 변경 승인(급진 실험 시 맥락별 설정)” 방향을 존중. 임의로 모든 작업 승인을 요구하거나 새 시스템이 항상 자동 적용한다고 확정하지 말 것. 비가역/장치 출력/외부 파일·권한·과금은 추가 통제.

## 5. 최소 의사-계약 예제 (설계 샘플, 실제 동작 아님)

~~~json
{
  "v": 1,
  "request": {
    "mode": "intent_development",
    "goal": "자연적 소용돌이와 기계 격자가 상호 변형되는 실시간 작품",
    "constraints": ["editable_structure", "original_unchanged", "live_fps_measure"]
  },
  "target": {
    "app": "touchdesigner",
    "version": "detected_at_runtime",
    "project": "CW_test_copy",
    "revision": "revision_123"
  },
  "capability": "create_and_wire_ops",
  "plan": {
    "readSet": ["scene_revision", "existing_output"],
    "writeSet": ["CW_generated/*"],
    "effects": ["new_OPs", "output_route_in_copy"],
    "dryRun": true,
    "commitBoundary": "user_approved_or_configured",
    "idempotencyKey": "plan_001",
    "timeoutMs": 30000
  },
  "execution": {
    "status": "proposed",
    "undo": "delete_generated_copy_and_restore_routing",
    "externalDeviceOutputsEnabled": false
  },
  "evidence": {
    "required": ["real_OP_graph", "sample_frames", "cook_times", "errors", "tool_version"],
    "fidelity": "unverified_until_real_app_test"
  }
}
~~~

숫자/속성은 **예시이며 제품 확정 스키마/SLA 아님**. 원본/사본 상태와 기술 검증이 확인되지 않으면 “verified” 표시 금지. `undo`는 로컬 히스토리와 외부 사이드 이펙트 복구를 구분.

## 6. 기존 사용자 결정과 연결

- **CUT/TRAJ**: 실제 편집 가능한 Fragment/Interface/Bindings/Lineage + Capture/Trace/Evidence 분리; 미검증/Exact/Equivalent/Diverged/재현 불가의 진실성. UI 표본 이미지가 그래프 대체 아님.
- **AI-MOD**: 생성 결과가 그래프 또는 읽을 수 있는 소스 코드 노드와 effect/state 서명으로 남음; 검증 전 격리 실행과 검증 후 RT 단계 구분.
- **MAP/LOOP/TYPE/STATE**: 타입·물리 단위·도메인/주기·공개된 bridge/지연·상태 슬롯·부작용 계약.
- **BRANCH**: 원본 유지, revision fork, 3-way/부분 채택 경로. 격리·읽기 전용 리소스 참조와 장치 출력 기본 차단.
- **RT-01/TIME-01/LAT-01/PERF-01**: LLM은 RT 밖에서 plan/observe, 실시간 신호 경로를 막지 않음; prepare→arm→commit, 지연 측정/보정, 비용·실시간 한도.
- **두 동등 창작 흐름**: 무목적 급진 탐색은 기술 안전 외 미적 수렴 없음; 의도 발전은 사용자가 원하는 특징에 대한 점검/수정 제공.

이 문서로 기존 결정의 세부를 재승인하거나 현재 미구현인 엔진을 구현했다고 표기하지 말 것.

## 7. TDMCP vs 현재 자체 브리지 — 중요한 미검증 차이

| 기능 | TDMCP 공개 문서상 기능 | PR #43 자체 브리지 (보고/코드 기반) |
|---|---|---|
| OP 생성/연결/편집 | 지원 | 제한된 TD 조각/버전 복사 및 값 변경, 범용 생성 미확인 |
| GLSL/DAT 작성 | 지원 | 자연어 기반 범용 작성 기능 미확인 |
| 문서 검색/get_docs | 지원 | 자체 앱 내 통합 미확인 |
| 출력 관찰/에러/cook time | 지원 | JPEG/구조/단계 미리보기, 일반적 오류/cook time은 미확인 |
| Undo | TD undo 스택 반영(공식) | 제한된 변경의 앱 undo/compensation |
| 제품 재배포 | Shared Use License 제약 | 자체 브리지의 코드/외부 SDK 사용 조건 별도 검토 |
| 실앱 검증 | 공식 공개 베타·문서 | PR #43의 일부 동작 외 나머지 실제 TD 미확인 |

**권고:** 공식 MCP를 **검증 기준/실험 장치**로 살펴본 후 우리 자체 구조와 보완·연결 방식을 비교한다. 라이선스 제약을 무시해 제품에 통째 복사하지 않는다. PR #43를 덮어쓰지 않는다.

## 8. 주요 실패 조건/완료 판정

실패: 응답만 성공하고 실제 앱 상태 불변, 사용자 프로젝트 변형, 출력만 생성·원인 구조 누락, 오디오 xrun/NaN, FPS 한도 초과, 기존 FX/장치 출력 재전송, 실행 취소가 UI 기록만 돌리는 데도 원상 복구라 주장, 사용자 취향을 급진 실험에 강제, 검증 불가능한 프로젝트를 “완성” 표기.

성공 조건: **실제 앱에서 편집 가능한 프로젝트 생성, 구조와 출력 일치, 상태·시간·오류·성능 관찰, 수정과 재실행, 원본 보호, 한계 라벨, 사람이 임의로 해체/결합할 수 있는 경로**. 전문성 평가의 구체 지표는 별도 파일 참조.

## 9. 미확정/승인 필요

- 제품에 공식 TDMCP를 어떤 방식으로 활용할지(독립 설치형 호환·브리지 개발·라이선스).
- 자율 AI가 다룰 수 있는 사용자 작품의 변경 범위, 외부 장치/파일 비가역 side effect.
- 실제 실앱 테스트에 필요한 설치·유료 API/추가 서비스 사용.
- 긴급 구조 변경/RT 반영의 구체 사용자 경험(기존 승인과 충돌하는 경우만).
- 개별 도구별 완전 프로젝트 호환 범위, SLA, 실행 언어, GPU 스택 같은 되돌리기 비싼 선택.

**첫 개발 패킷:** 기능 감사 → 초안 계약 mock 구현/테스트 → TD 전용 파일럿 A/B/C 비교 → 검증된 부분만 모델/도구 불변 인터페이스로 고정. 아직 라이브 제품 구현은 시작되지 않음.
