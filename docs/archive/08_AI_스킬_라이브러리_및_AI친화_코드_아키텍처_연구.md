# 08 — AI 스킬 라이브러리·AI 친화적 코드 아키텍처 연구 (2026-10-29)

**상태:** 사용자 승인 원칙 DL-056·DL-057 기록 및 구현 제안 검토. 구체 형식·기술 스택·스킬 목록·스킬 자동 생성/활성화는 **아직 미승인**. **실제 앱·런타임 스킬 코드 미구현**.

## 1. 사용자 원문 의도와 확정 범위

- **DL-056 승인:** AI 자유 실험 원본을 유지하고 변형 분기·동기화 비교·원하는 객체/파라미터/시간 구간·규칙만 부분 채택·재분기한다(기존 제안 E안). 모든 알고리즘의 합병·외부 앱의 완전한 Undo를 보장하지 않음.
- **DL-057 승인된 설계 요구:** 사용자가 AI를 많이 활용해 프로그램을 조작할 것이므로, 개발 기간에 **복잡하고 반복적인 작업을 사전 스킬로 충분히 확보**하고, 코드·명령·문서를 **AI가 탐색·이해·실행·수정하기 쉽게** 구성한다.
- 사용자가 아직 승인하지 않은 사항: 스킬 포맷·디렉터리, 라이브러리 크기·우선순위, 자동 실행/자동 학습, 실행 엔진, 모델 공급자, 구체 언어·프레임워크, CLI 문법.
- 개발자 AI가 이 프로그램을 **구현·유지보수**하는 스킬과, 작품을 만들 때 **앱 내부를 조작**하는 창작 스킬은 **별개의 이용자·권한·실행 환경**으로 구별한다. 예술적 자유 실험과 의도 중심 제작 분리 정책은 그대로 유지.

## 2. 2026-10-29 공식 선례 [DOCUMENTED]

| 선례 / 공식 문서 | 문서상 확인 가능 내용 | 우리에게 시사점 / 한계 |
|---|---|---|
| [OpenAI Build Skills](https://learn.chatgpt.com/docs/build-skills) | Agent Skills `SKILL.md`, 메타데이터로 탐색한 뒤 본문·참고 파일 점진적 로드; 스킬 과다 시 초기 리스트가 축약/일부 생략될 수 있음. 검증 및 명확한 트리거 권장. | 많은 스킬을 무조건 프롬프트에 싣지 않는다. 라이브러리 탐색/색인·품질 평가가 핵심. 특정 Codex 한도는 우리 앱의 숫자 제약과 동일하지 않음. |
| [OpenAI Customization](https://learn.chatgpt.com/docs/customization/overview) | AGENTS.md 상시 개발 지침, 스킬은 재사용 워크플로, MCP는 외부 접근으로 역할 분리. | 기본 코딩 규약·스킬·실제 앱 API를 따로 설계. |
| [Anthropic Skills](https://support.claude.com/en/articles/12512176-what-are-skills) | 명령/스크립트/리소스를 폴더로 묶고 해당 상황에 따라 필요한 스킬을 로드. MCP/프로젝트 정보와 구별. | 다중 AI 호스트에 이식 가능한 스킬 설계 후보. 특정 호스트 지원 차이는 실측. |
| [VS Code Agent Skills](https://code.visualstudio.com/docs/agent-customization/agent-skills) | SKILL.md 및 스크립트, 명시·암시 호출, 중복/설치/검증, 사용 패턴을 스킬로 변환; 탐색되었다고 실행 선택을 보장하지 않음. | 개발자가 기록한 성공 사례→후속 스킬 초안→테스트 및 승인 흐름 가능. |
| [MCP 2026-07-28 Tools](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx) | 도구 메타데이터·입출력 스키마를 통한 discovery/call 모델. | 스킬 텍스트가 GUI 조작을 우회해 무제한 시스템 권한을 얻는 수단이 아님. |
| [REAPER ReaScript](https://www.reaper.fm/sdk/reascript/reascript.php) | Lua/Python/EEL 스크립트, REAPER Actions·API 호출, 단축키/OSC/MIDI 연결. API를 통해 복잡한 작업 절차 재사용. | 기초 명령과 복합 스크립트 분리의 전문 제작 도구 선례. |
| [Blender Python Operators](https://docs.blender.org/api/current/bpy.ops.html) | Operator context·poll 검사·Undo 및 bpy 데이터 API. | 스킬 실행 전 대상/컨텍스트/실행 가능 상태 검증 필요. |

## 3. 제안 아키텍처 [HYPOTHESIS]

```text
사용자 GUI / 전역·맥락형 AI / 개발자 AI
                 │
    Skill Discovery & Retrieval (검색/선택/버전)
                 │
    Skill Runner (입출력·전제조건·절차)
                 │
       공통 Typed Command/API/CLI
                 │
Policy (Read/Write/Effect, D+E) + Validation + Plan/Dry Run
                 │
    Project State / Graph / Media Engine / 외부 어댑터
                 │
 Revision + ChangeSet + Variant + Logs + Undo 가능한 범위
```

- **Primitive/Capability:** 실제 의미 있는 원자적 명령: `graph.connect`, `parameter.inspect`, `variant.create`, `preview.render`, `change.review`, `revision.commit`. 이것들은 예시 이름일 뿐 **CLI 확정 아님**.
- **Skill/Workflow:** 원자 명령을 순서/조건/예외 처리로 결합하는 절차; 하드코딩된 명령 묶음만이 아니라 자연어 작업 분해를 보조. 스킬 파일은 기본 권한 검사 코드를 직접 대체하지 못함.
- **Agent:** 사용자 의도와 현 상황에서 스킬 선택, 미지원 구간은 기본 API로 탐색·구현할 수 있음. 스킬이 없는 창작을 막아서는 안 됨.
- **Developer Skills:** 저장소 코드베이스 테스트·새 모듈 등록·엔진/브리지 추가·성능 회귀 측정 등을 위한 AI 개발 작업; 작품 런타임 변경 명령과 권한 분리.
- **Runtime Creative Skills:** 예술 작품 내 모듈·신호·다매체 데이터·변형 생성과 변경 검토. 실행 시 DL-048~053의 공통 권한 엔진을 통과.

## 4. 코드가 AI에게 쉬워지기 위한 최소 계약 [HYPOTHESIS]

1. **단일 상태·명령 모델:** GUI/AI/CLI/MCP가 동일한 명령, 고유 object ID, 불변 버전 참조 사용. GUI 동작을 AI가 마우스로 모방할 필요 없음.
2. **타입·단위·범위:** 포트 유형, 파라미터 범위/단위/기본값/스케일, 노드 capability, 외부 효과, 정확한 오류 코드를 API 스키마로 노출. `NaN`, invalid range, offline device는 명확한 진단.
3. **자기 기술과 탐색:** 목록·검색·스키마/예제·상태 조회·도움말·supported capability를 기계가 읽을 수 있는 구조(JSON 등)로 제공. 숨은 전역 상태/확인 없는 UI 내부 API를 최소화.
4. **실행 계약:** `plan → validate → optional dry run → apply → verify → record`. 요청 범위·쓰기 권한·실행 환경·효과 예측을 분리. 불가역 외부 출력에 대해 무조건 Undo 가능이라고 표시하지 않음.
5. **버전·변형:** 원본/실험 variant의 안정적인 ID, ChangeSet, 의존성 목록, selective merge 충돌 보고와 추적. 생성 결과 이미지와 실제 편집 가능한 원본 구조 모두 저장.
6. **개발 구조:** 경계가 명확한 소규모 모듈, 모듈별 README/설계 계약, deterministic test fixtures, 스키마와 테스트 동기화, 코드 리뷰·컴파일·테스트 자동화. DSP 오디오 콜백은 비동기 UI/AI 호출·디스크 I/O와 분리.
7. **운영 관측:** structured error/log/trace, replay 가능한 fixture, skill ID/version과 base revision 및 실제 실행 명령 기록.
8. **보안:** 스킬·외부 문서·AI 작성 스크립트는 불신 입력. 도구 권한 검사와 코드 실행 샌드박스가 독립. 외부 장비 안전정지와 AI 중지 분리.

## 5. 개발 과정에서 사전 축적할 스킬 — 예시 후보 [HYPOTHESIS]

| 범주 | 우선 스킬 후보 | 기대 결과 / 검증 |
|---|---|---|
| AI 개발 지원 | `new-node-contract`, `register-parameter-schema`, `generate-inspector`, `test-graph-change`, `analyze-realtime-dsp-regression`, `add-external-adapter` | 신규 기능이 타입·GUI·API·Undo·단위 테스트까지 같은 규격으로 등록되는지 검증 |
| AI 창작 기초 | `find-selected-structure`, `route-sensor-to-parameter`, `build-modulation-matrix`, `generate-procedural-motion`, `connect-motion-to-sound`, `build-light-sound-relation` | 연결 확인, 단위/시간 동기화, 실제 시뮬레이션/오디오 테스트 |
| 비교·채택 | `fork-experiment-variants`, `render-synchronized-previews`, `select-and-merge-changes`, `diagnose-merge-conflict` | 원본 유지, id/version 충돌 검출, 부분 채택 성공 및 실패 처리 |
| 품질·안전 | `inspect-signal-graph`, `debug-silent-audio`, `detect-feedback-loop`, `audit-output-device-scope`, `check-reproducibility`, `rollback-supported-changes` | 실제 출력·장비·외부 명령은 Undo 완전성 별도 명시 |

*목록은 우선순위 협의용이며 실제 개발 기간에 더 많이 누적할 수 있다. 단순한 `set-value` 호출 자체를 모두 별도 스킬로 만드는 것은 비효율적: 그런 작업은 기본 API로 충분하다.*

## 6. 스킬 라이프사이클·등록 메타데이터 제안 [HYPOTHESIS]

- 등록: `id, name, description/trigger, version, owner/provenance, requiredCapabilities, supportedAppVersion, inputs/outputs, sideEffects, read/write/effectScope, undoGuarantee, dryRunSupport, dependencies, tests, knownLimitations` 등 **앱 내부 메타데이터 후보**. 공식 Agent Skills SKILL.md 필수 표준 필드가 아니라 우리 앱이 추가 검토할 별도 계약임.
- 작성: 숙련자가 검증한 복합 작업/문제 해결 기록을 간결한 스킬 후보로 변환. AI가 패턴을 발견했다는 이유만으로 즉시 공용 스킬 자동 등록 금지.
- 활성화: `draft → sandbox-tested → approved/published → deprecated/revoked` 상태 관리 후보. 개발용 코드/스크립트에는 별도 버전 잠금.
- 배포/실행: 스킬 카탈로그에서 필요한 메타데이터만 검색 → full instructions/references를 수요 시 로드 → 필요한 capability를 조회 → 먼저 계획과 검증 → 권한을 얻은 실행. 일단 수백 개 스킬을 모든 대화에 그대로 집어넣지 말 것.
- 결과 평가: discovery precision/recall, 잘못 호출률, 태스크 성공률, 토큰·호출량, 복구 성공률, 버전 호환 실패, 실시간 렌더/XR/오디오 안정성, AI의 불필요한 미학적 최적화 여부.
- 실제 `Agent Skills` 오픈 표준 폴더를 **개발자 작업용**으로 고려하되, **앱 내부 최종 사용자용** 스킬의 포맷/실행 방식은 해당 호스트 제약에 구속하지 않고 추후 사용자 검토 및 프로토타입으로 판단.

## 7. DL-056 E안과 연결해 검증할 작은 시나리오 [HYPOTHESIS]

1. 사용자: '이 센서의 요동을 빛·소리로 다르게 변형한 3개 실험을 만들어줘.'
2. AI는 graph와 capability를 조회, `fork-experiment-variants`, `route-sensor-to-parameter`, `render-synchronized-previews` 등 후보를 필요한 때 선택한다.
3. 서로 다른 실험 A/B/C가 독립 버전으로 보존되고, AI의 호출과 실제 ChangeSet이 각 버전과 연결된다.
4. 사용자: 'A의 음색만, C의 조명 움직임만 본 작품에 가져와.'
5. `select-and-merge-changes`는 종속성·WriteScope·EffectScope·버전 충돌을 검사한다. 충돌 시 단순 덮어쓰기 대신 해결 안내.
6. 검증: 원본 보호, 두 매체 동기 프리뷰, 실제 병합 이후 결과, 재현성/Undo 가능 범위. 외부 장비 출력은 필요 시 별도 승인/실행 계층.

## 8. 미결정 설계 질문과 다음 단계

- 스킬 축적: 개발자 사전 구축만 vs 사용자 명시적 생성 vs '이번 복합 작업을 스킬로 저장할까요?'라는 AI 제안. 추천은 사전 제공 + 사용자 명시적 저장 + 성공 사례에서 승인 전 초안 추천. **승인 전 자동 등록·자동 실행 금지**.
- 스킬 발견 UX: 자연어 자동 제안, 명시적 검색, 구조 편집기 내부 후보, 기능별 폴딩. 목록 노출은 최소, 상세 확장.
- 스킬의 granular scope, 개발/런타임 배포, 다중 엔진 스킬 dependency / 안전 모델, 테스트 표준, 로그·Undo 기록 구조 모두 미정.
- 당장 수백 개 스킬을 쓰기 전에 최소 command contract와 5~10개 대표 스킬로 end-to-end 성공/실패를 검증하는 것이 추천이며, 이는 사용자 승인된 양적 목표를 거부하는 뜻이 아니라 **스킬 폭증 시 발견·충돌·버전 문제를 먼저 해결**하기 위한 연구 제안이다.


## 9. 사용자 확정 DL-058 — 스킬 축적 3경로 (2026-10-29)

- **APPROVED:** ① 충분한 기본 내장 스킬 사전 제작 ② 사용자 직접 스킬 생성 또는 작업 절차 저장 ③ AI가 반복 가치가 있는 복합 작업을 스킬 초안으로 제안해 **검증한 뒤 사용자 승인으로 등록**. 기존 8장의 결론이 결정됨.
- **구별:** 스킬 초안 저장, 등록·활성화, 작품 변경 실행 승인은 서로 다른 행위. AI 제안 초안은 사용자 등록 승인 전 자동 공용 배포·실행하지 않음. 사용자 작성 초안이 스스로 호출할 수 있는 범위는 추후 결정.
- **발견 UX 공식 선례:** [VS Code Agent Skills](https://code.visualstudio.com/docs/agent-customization/agent-skills)는 프로젝트/사용자 스킬과 자동 선택 및 명시 호출, 필요할 때만 상세 로딩을 제공. [VS Code Command Palette](https://code.visualstudio.com/docs/editing/getting-started/editor-tutorial)는 여러 명령을 fuzzy search로 찾음. [Houdini Tab menu](https://www.sidefx.com/docs/houdini/basics/tabmenu.html)는 현재 네트워크 컨텍스트에서 노드와 도구를 검색.
- **UX-03 미승인 후보:** AI 자연어에서 관련 스킬을 자동 탐색(A), 별도 스킬 명령 팔레트(B), 선택 노드/객체에 관련된 스킬 퀵 메뉴(C), **공통 카탈로그를 세 경로로 호출(D, 추천)**. 자동 탐색과 자동 실행을 혼동하지 않으며 범위·권한·지원 환경을 노출.
- **기술 검증:** typed `SkillMetadata/Registry` 검색 + `SkillInvocation` 계획/권한 요청 + `SkillRunner` 호출, 테스트/버전/효과 기록. 실제 형식·검색 모델·메뉴 디자인·스킬 런타임 미확정·미구현.


## 10. 확정 DL-059 — 네 가지 스킬 탐색·실행 경로

- 사용자 `ㄱㄱ` 승인: AI 자동 관련 스킬 찾기, 명시적 명령 검색창, 객체/노드/시간 구간 선택을 따른 맥락형 메뉴, 즐겨찾기·작업공간 고정을 함께 제공. 사용 경로만 다르고 동일한 스킬 ID 및 실행 정책을 공유. 발견 및 선택 행위로 작품 수정 권한을 자동 부여하지 않음.
- 특정 스킬 규격·카탈로그 검색 방식·선택 UX/호출 전제조건·실제 코드 미정. `02` 13.30, `03` DL-059 참조.

## 11. UX-04 [OPEN] — 스킬 작성·테스트·관리 스튜디오 연구

- 공식 매뉴얼 비교: VS Code Agent Skills(수동/AI 생성 및 테스트), Node-RED(기존 연결 구조를 Subflow 추출), n8n(부분 실행·고정 테스트 입력·이력 디버깅), ComfyUI(템플릿 모델 의존성 확인, UI 포맷과 API 포맷 차이), GitHub Actions(입출력 계약과 버전 고정). URL `05` 11장 및 신규 `09_스킬_제작_테스트_관리_UX_비교연구.md`.
- 연구 권고(미승인): 자연어 명세/실행 기록/템플릿/직접 작성으로 스킬 초안 만들기. 기본 편집: 목표, 언제 호출할지, 대상·범위, 타입화된 입력/출력, 예상 효과, 필요 권한·의존성, 절차. 고급 편집: 지침·스크립트/그래프/코드. 격리 테스트 기록 확인 후 사용자 승인·등록. 업데이트 시 version pinning, 복원, 비활성화, 사용 중 참조 확인.
- 스킬 유형 구분 필요: (a) AI 지침·판단 중심 (b) 명시적 단계 파이프라인 (c) 실행 코드. 데이터 모델을 통일하더라도 재현성, 테스트 가능성, 샌드박스, 권한 및 안전 보증은 다를 수 있음. 분류 기준 및 런타임 미결정.

## 12. DL-060 확정 — 공통 Skill Studio 제작·등록 UX

- 사용자 `ㄱㄱ`로 UX-04 D안을 승인: AI 대화/기존 실행기록/템플릿/직접 작성의 제작 경로를 공통 Studio에서 통합하고, 스킬 목표·입출력·호출 조건·수정 범위·권한·의존성·절차를 검토. 격리 검증/사용자 등록/버전 관리/복원 및 필요시 고급 코드·스크립트·그래프 직접 편집. 지침형/절차형/코드형은 같은 UI에서도 서로 다른 검증·재현성. 실제 백엔드 표준/프레임워크는 미결정.

## 13. UX-05 미승인 권고 — 스킬 단계별 신뢰·버전 참조

- [VS Code Skills](https://code.visualstudio.com/docs/agent-customization/agent-skills)는 수동 호출과 AI 자동 사용을 각각 검증하라고 명시; 단지 발견/설치되는 것과 작동 여부를 구분. [GitHub Actions reusable workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)는 SHA 지정으로 호출 대상 안정성을 확보하는 사례. 둘 다 우리 runtime 설계의 **선례일 뿐, 동일한 구현은 검증되지 않음**.
- **추천 후보 D:** 초안 작성과 격리 테스트/사용자 등록/공유 또는 외부 라이브 기능이 필요한 스킬의 별도 운영 검증을 구분. 명시적 사용자 승인 DL-058과 정책 엔진 DL-048~053 일치. 테스트 미완료 스킬도 편집/격리 연습은 가능하지만 다른 프로젝트 자동 호출이나 실제 장비 조작을 정당화하지 않음.
- **추천 후보 V-C:** 스킬 ID와 변경 불가능한 revision hash/ID를 분리, 프로젝트/실행 기록에는 정확한 revision 참조를 저장. 업데이트는 diff/테스트 상태/호환성/외부 영향 설명 후 명시적 선택. 기존 스킬을 삭제/폐기해도 이미 열려 있는 프로젝트의 의존성 관리/복원 방안은 별도 결정.
- 기술 가설: SkillTestSuite(발견 정확도, 기능 회귀, 권한, 의존성), SkillRevision(immutable content address), SkillActivation(deployment scope, eligibility), TestEvidence(revision/env/fixtures/trace), runtime policy gate. 명칭·형식 확정 아님.


## 14. DL-061 확정 — 검증 단계별 활성화와 프로젝트별 revision 고정

- D안 승인: 스킬 유형/위험도/실행 환경별 테스트, 초안·격리 테스트·검증 범위 명시·승인 등록의 단계적 활성화. 실행 당시 실물 출력 위험은 별도 승인·차단.
- V-C 승인: 프로젝트가 참조하는 스킬 개정본을 고정; 새 개정본은 차이·호환성·검증 결과를 비교한 다음 사용자 선택으로만 해당 프로젝트에 반영. 스킬 자체의 이전 버전 복귀는 이미 수행한 작품 변경 Undo와 다름.
- 실용적 기술 가설: content-addressed revision, explicit dependency/capability report, `SkillTestResult`에 환경·버전·지원 범위, `ProjectSkillBinding`에 revision 참조, 실행 로그에 agent/model/host/다른 도구 버전 기록. 모델/환경이 달라지면 같은 스킬이라도 동작이 달라질 수 있다. 스키마와 pinning 범위는 미승인.
- `09` 및 `03 DL-061` 참조. 실구현 없음.


## 15. COMP-01 AI 자율성의 상한 및 확장 계약 (2026-10-29, 가설)

- AI 자율성을 단순히 '미리 만든 스킬 수'로 측정하지 않는다. GUI 기본 기능과 AI 공통 typed API가 일치하고, AI가 미리 정의된 스킬이 없어도 API 조합/사용자·AI 생성 코드·모듈·셰이더·UI로 확장 가능하며 실행 결과를 스스로 확인할 수 있어야 함.
- `CapabilityRegistry`/파라미터 스키마/권한·실행 컨텍스트/버전/로그/타입 오류, `ExtensionPackage`/격리 빌드·테스트/실시간 안전 교체, `ExternalAdapter` capability negotiation은 **추천 가설**, 실코드 없음.
- 외부 Ableton/TouchDesigner/Resolume 등의 API 경계를 AI의 권한으로 넘을 수는 없음. 임의 코드 실행은 CPU/실시간/악성 코드·저작권·외부 장치 권한 문제가 있어 별도 시험. 자유 실험의 미학적 비제약과 시스템 권한 비제약을 혼동 금지.
- 조사 `11_호환성_자율성_보장범위_아키텍처_검증연구.md`.


## 16. ALT-01 자체 엔진 교체를 염두에 둔 AI 친화 아키텍처

- 사용자 요구: 외부 연동이 실사용을 막으면 Max/TD형 **기능을 독자 구현**해 AI CLI로 깊게 제어할 수 있는 비상 경로 보존. AI는 이미 있는 앱 UI만 흉내내는 대신 타입화된 작동 계약으로 자체 알고리즘/패치/영상 노드를 제작·검증할 수 있어야 한다.
- **AI-friendly stable seam:** `CapabilityRegistry` / `GraphModel` / `ExecutionBackend` / `TypedCommand` / `SkillRunner` / `PolicyEngine` / `Revision` 경계를 권장. 외부 어댑터와 내부 엔진을 바꾸어도 스킬·프로젝트/GUI·CLI가 가급적 유지되어야 함. 실시간 상태/원본 동기화의 차이는 capability에 명시.
- 전면 Max/TD 클론이나 특정 언어/엔진 선택은 미승인. 후보/벤치마크/라이선스는 `12_외부도구_대체_AI우선_자체엔진_비상계획.md`.


## DL-065 파생 — AI가 독립 엔진을 직접 확장하는 개발 스킬

- ArtCraft식 자체 Max/TD형 재구현을 우선 설계하는 만큼, 개발용 스킬은 `새 오디오/이벤트/GPU/데이터 노드 만들기 → 타입 스키마·AI CLI·Inspector 자동 등록 → 타이밍/RT/성능/권한 테스트 → 사례 패치 생성 → 문서화 → 검토`로 구성하는 안을 평가.
- ArtCraft PhotoCraft의 공식 `AGENTS.md` https://github.com/storytold/photocraft/blob/main/AGENTS.md 는 AI 구현자에게 기술적 제약과 코딩 규칙을 명시하는 사례. 우리 프로그램도 언어·프레임워크를 아직 정하지 않은 상태에서 **규칙·자동 발견·검증 계약 먼저 정리**할 필요.
- 코드량 증가/AI 생성 성공을 기능 완성으로 간주하지 않고 실제 DSP/GPU/센서 테스트를 통과해야 한다. 세부 `13_ArtCraft식_AI기반_독립재구현_주전략.md`.


## DL-073 전문 AI 다중 모델 협업 방향 추가 (2026-10-30)
- 모델별 전문 작업: Jev/Laya typed intent/routing/skill candidate triage(판단), 시청각 특성 포착 AI(지각), LLM(열린 탐색/신규 DSP·셰이더·UI·스킬 구현), 기초 수치 알고리즘/생성 모델(변형), deterministic compiler/policy(안전).
- `ModelProviderAdapter`/`DecisionTaskSchema`/`PerceptionFeatureContract`/`EscalationPolicy`/`ModelBenchmarks`는 추가 후보 구성요소이며 세부 기술 승인 전. Laya 한글 입력엔 multilingual 모델을 벤치마크하고 Jev도 교체 가능한 Provider로 평가.
- **AI 스킬 개방성 유지**: 라우터가 사전에 준비한 후보 스킬만 허용하지 않고, 사용자와 AI가 새 기능을 코드로 직접 제작하는 자유 보장. 모델 출력으로 permissions 확장 금지.
- 상세 `27_Laya_Jev_비LLM_전문AI_협업_창작_아키텍처_연구.md`.
