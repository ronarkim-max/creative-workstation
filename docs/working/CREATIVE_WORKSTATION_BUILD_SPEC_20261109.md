# Creative Workstation — 의도 보존형 완성 개발 정본

**Version:** 1.0 / 2026-11-09 (KST)  
**문서 목적:** 이전 설계·결정·실제 코드·공식 기술자료를 연결하여, 개발자가 이 문서를 **시작점이자 검증 가능한 실행 명세**로 삼고 기능을 구현하도록 한다.  
**저장소:** `ronarkim-max/creative-workstation` (비공개)  
**검토 기준:** Product plan PR #61 `4b41159a...` / 제품 구현 PR #65 `a54467e3...` / Windows CI `42531850951`(실패: `tools/cw.test.ts`의 capabilities 명령 목록 기대값 불일치, 854/855 unit 통과) / 기존 전수감사 `GITHUB_FULL_AUDIT_20261108.md`.  
**한계:** GitHub의 모든 원문·댓글·이미지 22개의 개별 내용을 이 보고서 작성 과정에서 새로 재판독했다고 주장하지 않는다. 이미 구축된 `MASTER_SOURCE_CROSSWALK_20261107.md`와 전수감사 20개 결과표를 **의무적 원문 추적 레지스트리**로 참조한다. 테스트 통과 여부는 GitHub 기록의 시험 증거와 실제 사용자 컴퓨터에서 재현한 실기기 증거를 구분한다. 이 문서 작성 자체로 사용자 승인이 필요한 기술·설치·유료 서비스·main 병합이 승인되지 않는다.

> **2026-11-09 최신 사용자 개발 방식 CW-ITERATIVE-WHOLE-01:** [전체 기능군을 같은 제품에서 반복 고도화하는 통합 시연 중심 계획](ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md). 아래 PK-00~20은 요구·개발 소유·검증의 추적 ID이며 **번호별 100% 순차 구현 게이트가 아니다**. AI/소리/영상/선택/분해/이식/분기/외부 프로젝트 학습/새 계산/UI/복구 등 모든 핵심 기능군의 좁지만 실제 작동하는 사용자 경로를 먼저 연결하고 매 순환 함께 고도화한다. 아래 종료 조건·원문·안전 규칙은 모두 그대로다.

## 문서 읽는 법 및 상태 기호

- **[U] USER_APPROVED**: 이미 사용자가 명시적으로 채택한 요구·개발 철학. 관련 최신 정정이 더 우선한다.
- **[I] IMPLEMENTED**: 코드가 존재함. 자동시험, 실기기 검증과는 별개.
- **[T] TESTED**: 지정 시험에서 관찰됨. `unit`, `e2e-browser`, `loopback-fake`, `real-app`, `human-UAT`를 구별.
- **[P] PROPOSED**: 이 문서가 제안하는 세부 설계. 사용자의 상위 의도를 구현하기 위한 권고안이며 새 확정 결정이 아님.
- **[D] DEFERRED/GATED**: 아직 결정하거나 측정할 때가 아니거나 비용·보안·배포 등의 승인 게이트가 있음.
- **[R] REJECTED**: 이미 배제된 설계. 별도 사용자 정정 없이 되살리지 않음.
- **[X] UNVERIFIED**: 자료·시험·실행 근거가 없거나 확인하지 못함. 성공으로 계산하지 않음.

**권위 우선순위:** 최신 사용자 명시적 발언/정정 > `AGENTS.md` 및 사용자 승인 > `DECISIONS_CURRENT.md` 최신 결정 > 최신 Product-First 마스터 플랜과 작업별 crosswalk > 최신 코드와 실기기 증거(기능 현황 판단) > 옛 문서/예제/이전 초안. *규범적 의도*의 최상위는 사용자 결정이고, *실제로 동작하는가*는 코드·시험·실기기 증거로만 판단한다. 이 둘을 섞지 않는다.

---

# I. 이 프로그램은 왜 존재하는가

## 1. 최상위 제품 선언

> 사용자는 작품의 소리·그림·3D·공간·움직임·자연/인공 데이터·상호작용 중 **어디서나 시작**한다. AI와 직접 조작으로 작품을 만들고, 결과의 임의 부분 또는 현상을 포착하여 실제 생성 구조·상태·시간·원인 후보를 확인한 뒤 **뜯고, 변형하고, 다른 부분/매체/작품에 연결하여 새로운 결과를 만든다.** 기존 소프트웨어나 스킬 목록 밖의 계산 원리가 필요하면 AI·사용자가 새 계산/도구를 개발하고 검증해 축적한다. 사용자의 창작 자유는 기본 모드나 고정된 노드 목록에 갇히지 않는다.

[U] 필수 미학/UX 원칙: **가능성의 경계는 열고, 기본 조작은 짧게, 내부 전문적 깊이는 끝까지 접근 가능하게**. AI를 필수 관문으로 만들지 않는다. 흥미로운 우연·미완성·실행 불가 실험을 취향 점수로 자동 폐기하지 않는다. 복잡도는 표현 능력을 축소하지 말고 내부 책임을 통합해 낮춘다.

### 1.1 제품이 해내야 하는 창작 행위

1. **생성**: 자연어 지시, 직접 연주/드로잉, 실제 자연 데이터, 외부 프로젝트, 기존 작품 중 어느 입력이든 하나의 살아 있는 결과로 발전시킨다.
2. **선택**: Result에서 눈으로 보거나 귀로 들은 현상, 시공간 영역, 생성 관계, 상태 변화, 시간 구간을 지정한다.
3. **설명·추적**: 원본에서 실제 확인한 구조, 실행 중 관측한 기여, 실험으로 지지한 인과 가설, AI의 추정을 **서로 다른 등급**으로 보여준다.
4. **해체**: Fragment가 단순 동영상/오디오 샘플이 아니라 가능할 때는 실행 가능한 생성 법칙과 의존성·상태·외부 입력·자원·시간 정보를 보존한다.
5. **변형·합성**: 조각 내부 값/식/알고리즘/상호작용/시간을 바꾸고 소리↔3D↔영상↔센서/빛 등 다른 대상을 구동한다.
6. **재사용·확장**: 작품, 실험/Branch, 개인 Skill, Principle/Knowledge, 새 Generator/Capability로 발전시키되 한 번의 시연을 불변의 정답으로 강제하지 않는다.
7. **직접 제어**: 노드 그래프, 수식/DSP, 원본 외부 앱의 지원되는 구조, 지연/타이밍, 상세 원인, Undo/복구에 접근할 수 있다.

### 1.2 반드시 피해야 하는 가짜 완성

- 영상/오디오를 화면에 띄우지만 생성 원인과 연결된 편집 경로가 없는 ‘미디어 플레이어’.
- 실제 Blender/TouchDesigner/Max/Live를 단순 조작·자동화하지만 작품의 상태와 의존성을 이해하거나 해체하지 못하는 ‘MCP 런처’.
- 기존 템플릿을 랜덤화해 AI 생성이라 부르는 ‘프리셋 생성기’.
- 샘플/숫자 하나를 복사하면서 알고리즘/관계 자체를 이식했다고 부르는 것.
- 테스트 1,000개, 성공한 데모 하나, PR 병합 수로 제품 전체 완성을 주장하는 것.
- 기능마다 별도 ‘AI 엔진·창작 엔진·분석 엔진·Skill 엔진’을 발명해 사실상 같은 그래프·상태·시간/계보를 중복 구현하는 것.
- 외부 엔진을 쓰는 작품만 허용하거나, 반대로 내부 엔진만 허용하도록 창작 경로를 고정하는 것.

## 2. 충돌한 설계를 화해시키는 정식 규칙

**[U]** 초기 `DL-065`는 독립 앱 고유의 생성 능력·자기 코드/데이터와 외부 도구의 종속성 최소화를 강조했다. **[U]** 이후 `MESH-01`, `FOUR-01`, `BACKGROUND-BUILD-01`은 Max/TD/Blender/Live가 **실제로 계산하는 외부 엔진 기반 작품**을 요청했다. 둘 중 하나를 삭제하지 않는다.

**[P] 통합 결정 제안 — 엔진 선택은 작품 속성이지 제품 정체성이 아니다:**
- 공통 **Artwork Graph / Edit & Evidence Layer**는 앱이 소유한다. 실제 DSP·3D·합성·시뮬레이션의 *실행자*는 그 작품/노드별로 내부 Web Audio/GPU/CPU 또는 외부 전문 프로그램 중에서 정한다.
- 외부 전문 프로그램으로 이미 계산된 결과를 앱에서 **중복 계산 금지**(CW-EXT-ROLE-DEDUP). 다만 검증을 위한 오프라인 참조 실행은 `verification replica`로 별도 라벨링할 수 있으며 라이브 작품의 중복 실행이 아니다.
- 작품의 `primary_visual_engine`, `primary_audio_engine`, `authoritative_state_owner`, `clock_domain`은 분명히 한다. 모든 앱을 반드시 켤 필요 없다.
- 외부 엔진이 구조를 공개하지 않는 부분은 `OBSERVABLE_ONLY`로 표시하고 재구성 후보를 ‘실제 원본’인 것처럼 포장하지 않는다.
- 앱은 구조·변형·선택·계보·시간·권한을 통제하므로 단순 외부 프로그램 앞단 UI로 전락하지 않는다.

**승인 상태:** 위 병존 자체는 기존 합의들을 존중하는 해석이다. 이 구체 프로토콜/스키마는 [P]이고 개발 시작 시 `DECISIONS_CURRENT`에 **해석 충돌→잠정 구현 근거**로 기록하되 사용자의 미승인 항목을 확정 처리하지 않는다.

## 3. 최종 제품 수용 시험: 무엇을 만들 수 있어야 하는가

**UAT-A / AI 창작:** 빈 작품 → 자연어로 물리/소리/3D/영상 관계 요청 → 실제 AI/도구가 실행 가능한 생성법·구조를 작성 → 결과의 실제 PCM/프레임/상태 출력 → 인간이 한 식과 관계를 바꿔 결과가 달라짐. 가짜 AI 답·JSON 유효성 검사는 대체하지 못한다.

**UAT-B / 결과 해체·이식:** A의 시각 대상·움직임/소리 이벤트 선택 → 원인·상태·출처·추정 확인 → 실제 법칙과 바깥 의존성을 함께 Fragment로 추출 → 수정 → B의 다른 매체·다른 작품에 이식 → 실제 최종 미디어 결과 변화 → 원본 보호·Undo·저장·재열기·재현/차이 명시.

**UAT-C / 기존 목록 밖 자유:** 기존 NodeKind·정형 프리셋으로 표현되지 않는 계산 규칙을 AI/사용자가 만들고 안전하게 실행·편집·실험. 성공/실패 후보 보존, 임의 미학 점수로 강제 필터링하지 않음. 제스처/시연을 재사용 가능한 개인 도구로 발전시킴.

**UAT-D / 외부 프로그램 살아 있는 작품:** 실제 Blender·TD·Max/Live에서 만든 조각의 구조를 Result ↔ 외부 프로젝트에서 왕복. 실시간 연결·시계·상태·Undo·손실/정지·재연결을 실기기에서 확인. 시스템 중단 시 원본을 훼손하지 않음.

**UAT-EPL / 원리 학습:** 타인이 아닌 사용자가 권한을 갖고 가져온 실제 `.maxpat`, `.toe`, `.blend` 파일 중 최소 두 종류를 읽고 실행 구조+결과+개입 실험으로 원리를 추론; 가설의 증거 등급을 표시; 재사용 가능한 Fragment/Principle/Skill/Generator로 축적; 새 작품에 변형 적용. 파일 확장자만 읽고 텍스트 요약한 것은 실패.

**UAT-F / 사용성:** 기본 동작은 Result의 ‘선택 → 원인 → 뜯기 → 바꾸기 → 연결’로 짧고 깊은 정보는 필요할 때 펼침. 결과/구조 화면과 듀얼 모니터 동작을 검증하되 시각 스타일은 사용자 승인 디자인 규칙을 지킴.

---

# II. 현재 구현·증거와 가장 큰 결함

## 4. 코드 기준선 및 버전 고정

- **제품 구현**: PR #65, `claude/pd-00-02-first-artwork`, 감사 시 HEAD `a54467e3a2e97a2bc2b95d02e192b7a29bff8b7e` [I]. 이 PR은 PR #63 `cw/p3-p7` 위에 쌓인 Draft이며 main이 아님.
- **계획 정본**: PR #61, `docs/master-execution-plan-20261106`, HEAD `4b41159a552537e002f61a730e33134730d23f92`. CW 101개, PD-00~15+PD-08A, 22라운드 인터뷰, 설계 원문 출처표. 이 브랜치의 문서가 코드 브랜치에 없을 수 있으므로 병합했다고 간주하지 않음.
- **최신 변화**: 위 HEAD `a54467e3`에서는 Shadow 준비→arm→commit의 앱 연결과 박·마디 경계 예약이 새로 추가됨. 과거 감사의 ‘모델만 있음’을 갱신해야 하나, 실제 DAW/오디오 경계 실측은 여전히 별개 [X].
- **Windows 검증**: 이전 HEAD `4d26252`의 GitHub Actions `42530649643`는 타입/단위/빌드/묶기 뒤 패키징된 Electron 앱의 Playwright `electron.launch`에서 60초 타임아웃으로 실패. 이후 최신 `a54467e3`의 Windows run `42531850951`는 **별개 문제로 `tools/cw.test.ts`의 capabilities 명령 목록 기대값이 실제 등록 명령과 어긋나 unit 854/855 통과, 1개 실패**하여 뒤 단계가 실행되지 않았다. 두 실패 원인은 구분해야 한다. CI 실패를 사용자 PC 수동 실행 성공으로 덮지 않는다.
- **증거 유형**: `unit`(계산 법칙), `e2e-browser`(UI+WebGL/WebAudio), `loopback/fake-sdk`(브리지 시뮬레이션), `real-app`(Windows 실제 TD/Blender/Max/Live), `human-UAT`(사용자 목표에 따른 자유 작업)를 구별.

## 5. 결함 레지스터 및 처리 방침

| ID | 실제 관찰/근거 | 우선 | 끝나야 하는 구체 조건 |
|---|---|---:|---|
| DEF-01 | Electron Windows CI 실행 timeout | P0 | 원인 구별 후 동일 SHA Windows 새 패키지 자동실행 통과; 로그·스크린샷 첨부 |
| DEF-02 | Blender MCP 짓기 후 이미지 스트림 복귀 불능 | P0 | build 이전/이후 동일 인스턴스에서 이미지·구조 스트림 회복, 재연결·리셋 30회 |
| DEF-03 | Live 반복 쓰기 시 응답 없음, 안전상 쓰기 비활성 | P0 | 관찰 루프/쓰기 재진입 분리 후 실제 Live 10분 재현, 기존 Set 원본 보전 |
| DEF-04 | Result의 외부 객체/영상 합성 요소 직접 pick 불가 | P0 | TD Render Pick·Blender ray/ID와 공통 Selection 결과를 연결; 모르는 부분은 미확인 |
| DEF-05 | Result에서 소리 구간/이벤트·음색 원인 직접 pick 미흡 | P0 | 오디오 구간/이벤트→PCM/연결/원인 후보·시간 스냅샷·Fragment |
| DEF-06 | 조각 경계에 시간 궤적·외부 입력/상태 완전 보존 부재 | P0 | trace/record/slot/effect와 Closure 경계 패킷, 복구 차이를 정량화 |
| DEF-07 | 실제 다른 작품/다른 매체 재조립 제약 | P0 | B로 재바인딩→다른 도메인 결과 변화, Undo/저장/재열기 |
| DEF-08 | AI 새 법칙은 제한 식 언어·도구 목록 중심 | P1 | 코드/AST/호스트 실행 능력 후보 선택·격리·성능 시험+사람 코드 수정 |
| DEF-09 | AI가 실제 출력·의도·현상 관찰하는 범위 좁음 | P1 | PCM/이미지/시계/상태/증거를 소스에 연결한 관찰-수정 루프 |
| DEF-10 | 외부 프로젝트 원리 분석 EPL-01 미구현 | P1 | 실제 .maxpat/.blend(.toe) 스냅샷+개입+원리+이식 세로슬라이스 |
| DEF-11 | 실시간 경로/외부 루프 owner·clock·backpressure 불안정 | P0 | owner 한 명·rate/ack·상태 복원·loop 안정성/지연 측정 |
| DEF-12 | 분기 비교는 초기 시계 재계산·외부 입력 0 | P1 | 정확/재구성/근사/미검증 출력별·구간별 명시, 실측/녹화 재생 |
| DEF-13 | 외부 MCP 쓰기 원본 보호·부분 실패 복구 취약 | P0 | 복사본→준비→diff→apply/commit→ack→undo/compensation |
| DEF-14 | 기술 중복 계산·고정 프로그램 역할 가능성 | P1 | 작품별 primary executor, 중복 계산 검사/예외 로그, 단일 출처 |
| DEF-15 | 디자인/장면/패널/Skill Studio의 UX 격차 | P2 | 실제 사용자 제스처 수/오류/복구 가능성 평가 및 고해상도 화면 |
| DEF-16 | 라이선스·권한·종량제·문서간 상태 충돌 | P0 | 패키지 고지/권한 시험, 결정/코드/증거 동기화 |

**상태 주의:** `NO-PAID-API-01`의 구독 CLI 환경 변수 제거, MIDI Learn, Shadow 예약, RESULT-TIMELINE 같은 항목은 기존 감사에서 미구현이었더라도 최신 브랜치에 구현되었을 수 있다. *작업 시작 시* HEAD 코드로 재검증 후 이미 해결된 DEF는 `VERIFIED-ON-SHA`로 닫으며 다시 구현하지 않는다.

## 6. 첫 72시간이 아니라 첫 ‘개발 게이트’: 실기기/CI를 정렬하는 순서

1. GitHub PR #61/#65 최신 SHA와 `main` 차이를 기록. 필요한 문서만 **읽기 전용**으로 재사용, main merge 금지.
2. `app/package.json`, workflow YAML, `desktop/`와 `integrations/`의 현재 실행 경로 확인. `npm ci`→타입→lint→unit→fake/loopback→Playwright→Windows exe → 실제 PC 순서로 테스트 증거 분류.
3. Windows CI는 **최신 capabilities CLI unit regression을 먼저** 수정(명령 등록 실제 기준과 CLI 목록 기대값을 비교, 임의 snapshot 완화 금지). 또한 이전 Electron timeout도 미해결이므로: `Electron` 바이너리 시작, 실제 메인 프로세스 정상 여부, Inspector URL 제공, preload 적용, 창 생성, 메인 프로세스 치명적 오류를 별도 단계로 기록. Playwright 공식 문서의 `nodeCliInspect` fuse 제약 확인. 60초만 180초로 늘리는 수정은 원인 확인 전 금지.
4. Blender `execute_blender_code` 전후 같은 인스턴스의 포트/hello/프레임 시퀀스와 Blender의 GPU/UI 상태 기록; 코드를 작은 배치로 분리하고 `bpy` 호출은 메인 스레드에서만. 창 최소화·씬 재생성·MCP 초기화 단계를 분리해 인과를 확인.
5. Live 반복 쓰기 문제: observation callback의 재진입, `set` 중 다시 값 알림, API 메인 스레드의 지연 여부를 계측. 안전한 별도 테스트 세트와 테스트 parameter에만 쓰기, 실패 시 쓰기 비활성 상태 유지.
6. 중단 시 외부 값 복구·원본 파일 쓰기 여부, 임시 파일/포트 정리를 확인. 이 단계는 새로운 전면 리디자인/AI 모델 추가보다 우선.

---

# III. 구현 아키텍처: 하나의 작품, 여러 실행기, 단일 증거/편집 경로

## 7. 공통 데이터와 실행기 경계 [P]

**유지할 것:** 현재 `app/src/model/{types,commands,execution,expr,validate}.ts`, `app/src/loop/{sim-live,cut,library,branch,skill,ai-plan,ai-observe}.ts`, `app/src/app/{result-stage,fragment-bench,structure,inspector}.tsx`의 의미론. 이를 폐기해 v4 전면 재작성하지 않는다.

**추가할 것:** 모델과 어댑터에 ‘어떤 현상이 어떤 실행자/상태/시각/원인과 연결되는가’에 대한 명시적 계약. 인터페이스는 아래 형태를 **안전한 vNext 초안**으로 시작하며, 실제 코드의 `GraphNode`, `ExternalBinding`, `Project`와 충돌하면 adapters로 변환한다. 기존 `v3` 저장 파일을 조용히 깨는 마이그레이션 금지.

```ts
// 예시 제안 스키마: 그대로 붙여넣기 전 기존 model/types.ts 대조 필수
export type EvidenceGrade =
  | 'SOURCE_VERIFIED' | 'RUNTIME_OBSERVED' | 'EXPERIMENT_SUPPORTED'
  | 'RECONSTRUCTED' | 'HYPOTHESIS' | 'UNAVAILABLE';
export type Access = 'NATIVE_EDITABLE'|'ADAPTER_ADDRESSABLE'|'OBSERVABLE_ONLY'|'BAKED_ONLY';
export type TimeDomain = 'audio-samples'|'project-beats'|'video-frames'|'monotonic-ms'|'external-clock';
export interface OwnerRef {
  engineId: string; instanceId: string; projectId: string;
  projectVersion: string; objectPath?: string; immutableId?: string;
  access: Access; readPermission: boolean; writePermission: boolean;
}
export interface Provenance {
  sourceRef: string; sourceHash?: string; adapterVersion: string;
  evidence: EvidenceGrade; observedAt?: string; conditions?: Record<string,string>;
}
export interface ArtifactSignal {
  id: string; domain: 'control'|'audio'|'image'|'geometry'|'event'|'relation'|'state';
  unit?: string; timeDomain: TimeDomain; sampleRate?: number; frameRate?: number;
  owner: OwnerRef; provenance: Provenance; mutable: boolean;
}
export interface TemporalWindow {
  from: number; to: number; domain: TimeDomain; clockId: string;
  sampleAccuracy?: 'exact'|'bounded'|'estimated'|'unknown';
}
```

**왜 필요한가:** 모든 매체를 무조건 숫자(0~1)로 바꾸면 `audio`의 샘플·채널, `image`의 프레임과 색공간, `geometry`의 객체 ID/좌표, `relation`의 그래프 구조, `event`의 정확한 순서가 사라진다. 공통 그래프는 **매체의 차이를 지우는 표준화**가 아니라 ‘서로 이식할 때 바뀌어야 할 가정’을 명시하는 표준화여야 한다.

**실행 책임 분리:**

| 층 | 책임 | 허용되지 않는 일 |
|---|---|---|
| Product UX | Result/Structure/Selection/Inspector/Library/Branch의 동일 작업 경험 | UI에 숨은 직접 파일 쓰기·원본 자동 교체 |
| Artwork Model | typed graph, source/ref, state slots, dependencies, time, revisions, action log | 호스트 앱의 사적 UI 구현을 그래프의 절대 의미론으로 고정 |
| Planner/Compiler | 타입/시간/효과 검증, 계산 owner 선정, 브리지/latency 비용, execution plan | 불가능한 계산을 조용히 0으로 대체하고 성공 표시 |
| Executor Adapter | WebAudio/GPU/CPU/Live/Max/TD/Blender의 명시 범위 연산 | UI에 없는 권한 상승·외부 원본 덮어쓰기 |
| Capture & Evidence | selection→trace→provenance, time record, confidence, diffs | 상관관계를 확정 인과로 과장 |
| AI Orchestrator | discover→inspect→plan→preview→apply→observe→validate→revise→record | AI가 원본/앱 UI/권한을 사전 승인 없이 교체 |
| Security & Persistence | file copy, sandbox, permissions, transaction, backups, audit | `eval`/MCP에서 외부 파일·인터넷·비밀을 무제한 허용 |

## 8. 실행기 능력 모델: ‘할 수 있음’과 ‘실제로 됨’을 별개 관리 [P]

기존 `capability` 목록을 확장한다. 정적 선언(`declared`)이 있더라도 실제 버전/하드웨어/권한/프로젝트에서 성공한 테스트(`verified`)를 함께 기록하지 않으면 ‘지원함’으로 표시하지 않는다.

```ts
interface CapabilityRecord {
  id: string; engineId: string; versionRange: string; platform: string;
  operations: ('inspect'|'pick'|'read-state'|'edit'|'render'|'capture'|'export'|'undo'|'code')[];
  inputDomains: string[]; outputDomains: string[]; timing: TimeDomain[];
  resourceCosts?: { cpu?: string; gpu?: string; memory?: string; latency?: string };
  reversible: 'native-undo'|'compensating'|'snapshot-only'|'none';
  gate: 'readonly'|'preview'|'user-confirm'|'prohibited';
  verification: { level: 'declared'|'unit'|'fake'|'real-app'|'human-uat';
    sha: string; observedAt: string; environment: string; evidencePath: string };
}
```

**정책:** 외부 앱 전부를 상시 구동하지 않음. 작품 그래프가 실제 필요한 executor만 시작. Houdini(절차적 시뮬레이션), Unreal(대규모 상호작용 3D), Resolume(무대 출력)은 유일한 가치와 비용·성능을 먼저 비교한 뒤 범위 지정. 중복 앱을 목적 없이 늘리지 않는다. 기존 4개(Max·TD·Blender·Live)는 기본적으로 **이용 가능**하되 모든 작품의 필수 전제 아님 [U].

## 9. 실제 시간 모델과 지연 계약 [P]

전역 `Date.now()` 하나를 DAW beat·시뮬레이션 state·GPU frame·audio sample의 공통 시계로 간주하면 안 된다. 시간은 각 domain에서 측정한 raw time을 보존하고, **계측된 매핑**으로만 변환한다.

```text
ClockDomain { id, unit, epoch, rate, running, source, uncertainty }
ClockSync   { fromClock, toClock, offset, drift, measuredAt, confidence, method }
TimedEvent  { payload, sourceTime, receiveMonotonic, seq, owner, lineage }
LatencyEdge { sourceClock, targetClock, p50, p95, jitterP95, method, observedAt }
```

- 오디오: AudioWorklet의 `currentFrame`/sampleRate 또는 네이티브 오디오 엔진의 샘플 프레임이 주인. `process()` 내부는 buffer 길이를 조회하며 하드코딩된 128 샘플 가정 금지(현재 블록 크기는 128이나 향후 변경 가능) [WEB-06].
- Ableton: Live API와 별도로 **Ableton Link**는 tempo·beat·phase 정렬을 위한 선택 경로. *song position, 개별 MIDI 노트, 오디오 샘플 자체를 Link가 자동 전송한다고 주장하지 않음*. 정밀 오디오 왕복/플러그인·Link Audio의 호환성은 설치 Live 버전과 라이브러리를 실제 측정하고 별도 승인한다 [WEB-09, WEB-10].
- 영상: `frameId`, frame capture time, frame received time, render time, source resolution, colorSpace, alphaPremultiplied, format, dropped frame sequence를 기록. 입장과 출력 FPS를 구분.
- 외부 센서/노브: 장치 발생 시각이 없다면 **받은 시각**으로 저장하고 정확한 원래 발생 시각으로 표시하지 않는다.
- 실시간 Fast Path(노브/이벤트)는 연속 코드를 매번 컴파일하지 않는다. Shadow Runtime은 prepare→arm→commit을 기준 박자/프레임/명시 시점에서 수행. 실패·늦음은 cancel/defer/apply-now를 *미리 설정된 정책과 사용자 확인*에 따라 선택한다. 최신 앱 구현의 `shadow-apply.ts`와 충돌 여부 확인.
- 외부 앱 간 값의 폐회로는 algebraic zero-delay loop가 아니라 경로 지연이 있는 동적 계. 따라서 `loop gain`, update period, smoothing, echo suppression, stale-data cut, anti-windup, state restoration을 각각 측정한다.

### 9.1 권장 측정 시나리오

1. Live CC→앱→TD: 1,000 이벤트 간 receive-to-output·latency p50/p95/p99, drop/duplicate count.
2. TD→Blender→TD: 시간에 따라 ramp/impulse/step, 한 프레임의 시계 표시로 loop delay와 변동 추정; 한 경로를 중지·재개해 overshoot/불안정 여부.
3. 실제 오디오: 오디오 루프백/기기 프로필과 인터페이스 latency, buffer xrun 15분 측정. 설정 변경 전후 같은 조건 비교.
4. 외부 렌더: 1080p/최종 비율의 60초·10분 프레임 시퀀스, p95 처리 시간, mem/GPU usage, JPEG 전송 대비 공유 텍스처 후보 비교.

**성능 숫자는 `PERF-01` 목표로 임의 ‘달성’ 표시하지 않는다.** 서로 다른 GPU/오디오 장치의 하드리밋은 사용자 컴퓨터의 실측에 따른다. 안전한 상한은 명시 오류/권장 축소 옵션과 함께 제공하되 미학적 가능성의 영구 최대치로 굳히지 않는다.

## 10. 외부 그림 전송 및 단일 Result 합성 [P]

현재 TD/Blender JPEG 캡처를 앱 결과에 가져오는 경로는 기초다. 외부 프로그램 작품을 실제로 ‘하나의 완성된 결과’로 보이게 하되 매체 구조와 선택 메타데이터는 유지한다.

**후보 비교 순서:**

1. (즉시) 현재 JPEG 경로의 프레임 유효성·구조 스트림 동기화·reconnect·프레임 stale 정책을 먼저 정상화.
2. (고유 효과가 확인되면) Windows에서 **Spout/공유 GPU 텍스처** 전송 후보의 실제 송신 가능성 확인. TouchDesigner의 `Syphon Spout In TOP`은 Windows Nvidia/AMD GPU와 동일 컴퓨터 전송 경로를 지원하나, **Blender/앱이 바로 Spout sender를 제공하는지**는 별도 구현·실측이 필요. 이것만으로 모든 화면을 자동 zero-copy라고 주장 금지 [WEB-05].
3. 하나의 compositing owner(예: 실제 TD)가 권한과 비용 상 합당하면 최종 화면 담당. 시각 요소의 source identity/UV/camera/transform/depth를 **sidecar selection manifest**로 전달. 원래 이미지/픽셀 좌표와 클릭 좌표의 stretch/crop/letterbox 계산을 동일하게 사용.
4. GPU 공유가 불가능하거나 위험/배포 문제가 있으면 JPEG/PNG/raw ring-buffer 경로를 유지하고 실제 품질·지연을 표기. 프레임 무소식 시 ‘마지막 그림’과 ‘현재 살아 있는 그림’을 명확히 구분. 검은 배경을 실영상으로 가장하지 않는다.
5. `Result`는 사용자에게 기본적으로 최종 작품 하나. 내부 레이어·버전/소스·깊이·매핑은 Structure와 Inspector에서 요청할 때 표시. 매체별 창 3개 강제 금지.

### 10.1 스트림 프로토콜(초안)

```text
FrameEnvelope {
 session, owner, sourceProjectHash, frameId, producedAt, clockId,
 width, height, pixelFormat, transfer, colorSpace, alpha,
 cameraId?, viewMatrix?, projectionMatrix?, selectionManifestId?,
 sourceRevision, payloadChecksum
}
FrameAck { session, frameId, receivedAt, decodedAt, displayedAt, state }
```

- 버전/해시/seq와 explicit heartbeat를 사용해 ‘이전 세션의 화면이 새 프로젝트 그림인 척 재등장’하는 문제 방지.
- `latest-frame-wins`와 bounded queue 정책. 밀린 프레임을 30초 동안 소비하는 것보다 최신 프레임 반영이 낫다. 단 영상 녹화/증거 저장은 드롭 없이 별도 경로.
- 그림 출력 `owner`가 변경되었을 때 stale manifest를 무효화해 클릭 대상/프레임 불일치 방지.

## 11. Result에서 물체·영역·현상 직접 선택 [P]

**유지:** `result-stage.tsx`의 WebGL/입자 동일 투영 기반 pick, `object.ts`, `object-ui.tsx`, `SimLive` 상태 선택, `trace`/`closure`의 기초. 확장 대상은 새 `SelectionAdapter`이며 시각 엔진마다 새 UI를 만들지 않는다.

```ts
interface SelectionQuery {
  surfaceId: string; frameId: number; sourceRevision: string;
  uv: [number,number]; screenRect?: [number,number,number,number];
  time?: TemporalWindow; mode: 'point'|'area'|'event'|'relation';
}
interface SelectionCandidate {
  owner: OwnerRef; primitive?: string; worldPosition?: [number,number,number];
  normal?: [number,number,number]; uv?: [number,number]; depth?: number;
  contribution: 'direct'|'through-transform'|'inferred';
  provenance: Provenance; causality: 'identity'|'dependency'|'correlation'|'hypothesis';
}
interface SelectionReply { queryFrameId: number; candidates: SelectionCandidate[];
  isComplete: boolean; unavailableReason?: string }
```

**Blender 전략:** render/camera의 실제 `view/projection` 변환을 이용해 scene ray를 계산하고 evaluated geometry 대상으로 pick. `Object.ray_cast`는 오브젝트 로컬 공간으로 좌표를 변환해야 하며 evaluated mesh/Depsgraph를 고려한다. 지오메트리 노드/인스턴스, 곡선, 파티클 등은 단순 Mesh ray 만으로 모든 원본을 식별할 수 없으므로 evaluated-to-original mapping과 별도 object/instance ID pass를 실험한다 [WEB-02, WEB-03]. 핸들을 재생성하면 선택 ID가 바뀔 수 있어 `source revision + persistent path/UUID + instance lineage`를 함께 사용.

**TD 전략:** 실제 Render TOP/Render Pass TOP의 3D geometry에는 **Render Pick DAT**를 적용. 공식 API는 normalized u,v의 geometry path·position·normal·UV·instance id를 반환한다. 그러나 모든 TOP이 3D Render TOP은 아니다. Glow/Feedback/Compositing 결과의 한 픽셀은 다중 upstream 기여를 가질 수 있어 ‘단일 원인’ 선택은 불가능할 수 있다 [WEB-01]. 이때 source/channel provenance map, 해당 합성 operator들의 upstream dependency, 실제 bypass 기반 기여 실험을 제공.

**Max/MSP·오디오:** 소리는 픽셀 pick이 아니라 `time range + frequency band? + channel + event/voice id`로 선택. 주파수 대역은 관측 특징이지 곧바로 원본 발진기 ID가 아니다. 가능한 경우 모듈/트랙/voice 출력 tap과 timestamped trace를 원인 후보에 매핑하고, 불가능하면 반사실적 mute/parameter A/B를 해 추정 등급으로 보여준다.

**동작 순서:** ① 사용자가 화면/소리에서 현상을 고름 → ② pick adapter가 실제 ID가 있는 대상을 우선 반환 → ③ 원인 후보 graph upstream 탐색(미디어 합성·time/state 포함) → ④ 선택 UI에는 ‘확실/관찰/실험 지지/추정’ 라벨 → ⑤ 구조·코드·상태·기여도 실험을 펼침 → ⑥ Capture/Fragment.

**실패 수용:** 특정 픽셀/오디오 순간이 하나의 고유한 생산 노드를 가리키지 않을 수도 있다. 이런 경우 `multiple candidates`, `unavailable`, `baked-only`, `insufficient trace`를 명시하고 편집 가능한 조각만 제시. AI가 임의로 유일한 원인을 지어내지 않음.

## 12. 선택·포착·뜯기·재조립: 경계의 정확한 의미 [P]

**세 개를 반드시 구별** (Issue #40 CUT-01/FRAG-01/UX-SIMPLE-01):

- `Selection Boundary`: 사람이 어느 화면/시간/현상을 골랐는가. **무엇을 포함할지 아직 확정하지 않는다.**
- `Dependency Boundary`: 생성하려면 어떤 노드/입력/상태/자원이 실제 필요한가. 명시 cut한 것만 외부 socket.
- `Fragment Boundary`: 편집 가능한 계산과 재생 가능한 상태, 외부 인터페이스, Lineage, 충실도 계약이 포함된 결과물. 단순 샘플/화면 기록은 `baked fragment`의 한 형태일 뿐.

### 12.1 Fragment 구성요소 최소 계약

```ts
interface CreativeFragment {
  id: string; originProject: string; originHash: string;
  selection: SelectionQuery; observedPhenomenon?: string;
  executableGraph?: unknown; codeAssets?: unknown[];
  captureState: { slots: unknown[]; at: TemporalWindow; fidelity: string };
  boundary: { inputs: unknown[]; outputs: unknown[]; externalEffects: unknown[];
    resources: unknown[]; requiredClocks: string[]; cutPolicy: string };
  sourceTrajectories?: { binding: string; samplesOrEvents: string;
    recordedWindow: TemporalWindow; unknownRanges: string[] }[];
  provenance: Provenance[]; externalDependencies: unknown[];
  fidelityByOutput: { outlet: string; window: TemporalWindow; grade: string;
    comparedAgainst?: string; errorMeasure?: number }[];
}
```

**상태 의미:** Snapshot(정해진 시각의 현재 값)과 Trajectory(범위 동안의 입력/상태 변화)는 다르다. 스냅샷만으로 시간에 따라 바뀌는 입력 관계를 복원할 수 없고, 궤적만으로 물리 시뮬레이션의 숨은 상태(속도·위상·random state)를 반드시 복원할 수도 없다. 둘 다 명시적으로 다룬다. 숫자를 1e-4 반올림했으면 exact라고 표기하지 않는다.

**기본 UX:** 보이는 현상을 고르고 ‘뜯기’를 누르면 가능한 closure를 자동 제안하며 **분리 시 매번 바인딩/상태 선택을 강요하지 않는다**. 기존 사용자 승인 기본값 ‘포착 시점 상태 스냅샷’을 최신 코드에서 대조(기존 감사의 `object-ui.tsx` 기본 ‘담지 않음’ 지적 재확인). 전문가가 펼치면 `include/exclude`·state slots·input trajectory·uncertain origin·resource를 상세히 바꿀 수 있다.

### 12.2 Boundary trajectory 구현 절차

1. `TraceRecorder`와 `recording.ts`의 timestamp+값+gap/exact/held/interpolated 개념을 `boundary input per socket`으로 일반화. 원본 raw series와 보간법을 분리.
2. 생성 구조의 stateful node마다 `serializeState`/`restoreState`/`stateVersion`, `seed`, `clockId`를 등록. 구현 불가능하면 fidelity를 `UNVERIFIED`로 표시.
3. `cutFragment`가 socket을 만들 때 `sampled/recorded/not available` 상태와 포착 시간 범위를 담고 해시 연결.
4. 조각 작업대의 preview는 현재 고정 0 또는 constant만 사용하는 경로와 `trajectory replay` 경로를 구분해 제공. 선택의 기본은 확실한 기록이 있으면 기록; 없으면 **근사**를 명시.
5. 동일 입력+상태로 baseline과 cut→paste 작품을 재렌더한 뒤, 도메인별 정확도 측정. audio: peak/RMS/waveform delta, event: timestamp delta, image: pixel/feature difference, state: numeric diff + error bounds. 목표값은 작품별로 정의.
6. `ClosureInterface`의 signal/type/unit/time/state/effect/permission/resource mismatch는 적용 전 오류로. silent conversion·silent 0 금지.

### 12.3 다시 잇기/다른 매체 변환

`Rebind`는 단순 `out`→`in` 연결이 아니다. 각 포트가 입력 도메인/의미/단위/시간/범위/상태/효과를 선언해야 한다. `energy → FM modulation`, `particle neighbors → oscillator topology`, `MIDI events → motion trigger`처럼 **값/구조/사건의 변환을 구별**한다.

```text
MappingPlan {
 fromFragmentOutlet, toTargetPort, relation: value|structure|event|state,
 unitConversion, clockConversion, rangeMapping, interpolation,
 missingInputPolicy, latencyPolicy, effectPolicy,
 qualityReport, previewId, approvalPolicy
}
```

- `MAP-02`: 기본 범위는 기존 사용자 결정 ‘관찰 범위 → 대상 선언 범위’를 우선하되 관찰이 부족하면 무단 확정하지 않고 제한/예외 표시. `route-ui.tsx`의 현 구현과 최신 결정을 대조.
- 숫자 입력이 아닌 geometry/relation/texture/video/audio 연결에서는 scalar 매핑 UI를 억지로 사용하지 않는다. 가능한 매체 어댑터/구조 편집 경로 제시.
- 동시간 양방향 feedback은 delay/state boundary를 확인하고 0-delay loop는 명시적으로 막거나 Delay 삽입 후보 제공. 사용자가 선택하지 않은 연결/보정을 자동 채택하지 않는다.
- 원본 A와 다른 작품 B 각각에서 `[capture→modify→assemble→A/B→Undo→save→reopen]` 인수 시험 실행. B의 노드 ID가 달라도 role/type/port/semantic binding으로 재결합. 불일치 후보는 거절 사유 표시.

---

# IV. AI: 의도 → 실제 능력 → 새로운 창작 원리

## 13. AI 오케스트레이터의 기초 동작 [P]

AI를 ‘채팅 봇 + 구조 JSON’으로 한정하지 않는다. 다만 검증되지 않은 LLM 출력이 직접 외부 원본과 실행 환경을 수정하게 해선 안 된다. **현재 `ai-plan.ts`/`ai-observe.ts`/CLI/Ollama·Claude·Codex 경로를 재사용**한다.

```text
Human Intent / Result Selection / External Project / Gesture
  → Context Router (작품·time·selection·available capabilities·permissions)
  → Discover & Inspect (필요한 스킬/프로그램/소스/테스트)
  → Plan (구조·코드·실험 후보; 직접 변경과 변경 제안 구별)
  → Compile/Validate (타입·효과·외부 의존·resource·허가)
  → Preview on isolated branch / test copy
  → Observe REAL outputs (PCM, frames, state/event traces, performance)
  → Explain differences, revise (max retries bounded, no aesthetic scoring)
  → User Adopt / Partial Adopt / Reject / Keep Experiment
  → Commit graph + provenance + undo/compensating actions
  → Optional Skill/Principle/Generator extraction
```

**모델 라우팅:** 구독 CLI/로컬 AI/승인된 전문 모델의 availability, cost, capability, privacy, latency를 *작업 단위로* 선택. 여러 모델을 항상 띄우는 방식 금지. Laya·DDSP·RAVE·CLAP·MAP-Elites는 각각 목표가 다른 **후보 기술**이지 설치만 하면 정답이 되는 필수 구성 요소가 아님. 각 후보는 현재 작업의 시간/품질/창작 자유/비용 대조 시험 후 채택. 사전 사용자 동의 없는 종량제 API 0.

### 13.1 현재 AI 관찰에 추가해야 할 것

- `PCM`: 실제 audio executor가 낸 샘플/채널/time base, envelope/peak/RMS/FFT, 오류/clip/xrun. *분석기가 추출한 특성*과 사용자 주관적 의미 구분.
- `Video/3D`: 실제 frame+frame ID+camera metadata+object/instance ID/depth/selection provenance; 3D 원본/수정 전후 차이.
- `Time/State`: 선택 구간의 raw event, sampled trajectory, state snapshot, clock alignment, latency.
- `Control/Relations`: 실행자의 실제 dependency graph, port/provenance, relation changes, recent owner writes.
- `Failure`: input stale, wrong port direction, invalid expression, target unsupported, permissions, resource budget, mismatch, no real-model result.

**예제:** “나뭇잎이 모일수록 Max에서 금속성 소리가 커지고, 그 소리가 나뭇가지 흔들림에 되먹임하도록” 요청. AI는 소리 주파수·잎 개수를 조절할 수 있는 *확인된 포트*를 찾고 인과 고리를 제안, 실패하면 실제 Max/Blender 값과 오디오/렌더 증거로 수정. 사용자는 한쪽 연결의 발생 규칙만 뜯어 임의 새 법칙으로 바꿀 수 있어야 한다.

## 14. 기존 노드 목록 밖 새 코드·계산 능력 [P/GATED]

**기존 사실:** `expr.ts`의 제한 식 언어(입력·시간·상태)와 AudioWorklet 기반 샘플별 식 소리 실행은 존재한다. **새 코드 실행기**는 일반 JS/GLSL/WASM/외부 프로그램 스크립트의 권한·리소스·배포·안정성을 별도 설계해야 한다. `CODE-NODE-Q`를 승인된 것처럼 처리하지 않는다.

**권장 단계:**

1. **Expression IR v1**: 지금 AST와 테스트 유지. 노드 kinds 밖 새로운 식/상태/관계 생성까지 허용, 구조-실행 결과-Undo 검증.
2. **Typed Program IR v2**: algebraic scalar/vector/matrix, state update, deterministic PRNG, event transforms, graph topology, buffers, time domains, pure functions. 코드 상한은 환경별 자원 예산의 임시 정책이며 예술적 유형 고정 목록이 아님.
3. **실행기 후보 시험**: (A) 제한된 WASM 모듈, (B) 격리된 Worker/Utility process에서 JS, (C) 전문 DSP에서 `gen~` 또는 허용된 DSP DSL, (D) GPU backend의 검증된 shader/compute. **안전성·CPU worst case·메모리·재현·설치/배포**를 측정해 해당 도메인에 적합한 것만 사용. 예: AudioWorklet 실시간 스레드에서 arbitrary fetch/eval, blocking I/O, 무한 루프 허용 금지.
4. **Preview compiler**: 실제로 코드를 실행하기 전 parse/type/resource/effect/permission 검증, 테스트 입출력, failure simulator, bounded runtime. 인수 시험 도중 방해받지 않는 isolated process와 kill switch.
5. **Promotion**: `experimental → tested-on-fixture → real-app-verified → user-registered`. 검증 안 된 것도 실험 후보로는 저장 가능하지만 기본 작품에서 말없이 안전하다고 주장하지 않는다.

**기술 비교 선례:** Max `gen~`는 내부 DSP 패치를 최적화된 신호 처리 루틴으로 컴파일할 수 있지만 이 기술을 그대로 내부 앱에 삽입하는 것은 API/배포·라이선스·코드 이식의 문제가 있어 ‘원리 연구 및 외부 실행기’로 먼저 검증 [WEB-11]. WebAudio AudioWorklet는 실시간 처리의 분리된 스레드와 블록 인터페이스를 제공하나 임의 LLM 코드의 안전한 격리를 자동 보장하지 않는다 [WEB-06].

### 14.1 생성법의 상태/효과 명세 예시

```text
GeneratedKernel {
 language, sourceHash, source, signature,
 inputs [domain/unit/time], outputs [domain/unit/time],
 stateSlots [{ type, init, serialize, restore }],
 deterministic: yes|conditional|no, effects [read-file, network, device, gpu, audio],
 budgets { cpuMs, memoryMiB, allocationsPerCallback, maxIterations },
 tests { fixtures, adverseInput, fuzz, longRun, audioRealtime },
 provenance { prompt, model, revision, sourceRefs },
 adoptionStatus
}
```

**금지:** JS의 `eval`이 안 쓰인다는 사실만으로 모든 실행기에서 메모리/시간/네트워크 제약이 해결됐다고 가정하는 것. 메인 프로세스에 외부 코드 실행 권한을 무제한 노출하는 것. 실제 사용자 작품을 미검증 커널로 직접 덮어쓰는 것.

## 15. 기존 프로젝트를 실제로 이해해 능력으로 전환(EPL-01) [U 방향 / P 구현]

**입력:** 사용자 권한 아래 가져온 `.maxpat`, `.blend`, `.toe`, 오디오/영상·코드·시연. `.toe`는 공개 JSON 파일처럼 임의 파싱하지 않고 실제 TD에서 열고 API로 조사한다. `.blend`는 Blender가 소유한 Python API/Depsgraph를 통해 평가 상태와 원본 차이를 조사한다. `.maxpat`의 저장된 텍스트와 런타임 객체 사이에는 차이가 있을 수 있으므로 저장 버전/변경 여부를 명시(실제 Max 테스트에서 숫자 상자 인자가 실시간 JS로 읽히지 않았음) [WEB-04, WEB-02].

**정확한 Vertical Slice:**

1. 사용자 원본을 **읽기 전용·해시**로 보존하고 별도 분석 사본 생성. 버전, 플러그인, 외부 에셋/경로, 권한/비용/라이선스 식별.
2. 접근 가능한 객체/포트/파라미터/코드/연결/시계·상태/화면·오디오를 `SourceSnapshot`으로 추출. 그래프만 보지 말고 실제 실행 관찰.
3. 사용자가 Result의 특징(예: “Max 사운드의 불규칙한 반복 패턴”)을 지정. 구조에서 관련 후보를 조회하되 출력 하나에 원인 하나를 강제하지 않는다.
4. **복제 분기**에서 후보 노드/값 하나씩 끄거나 바꾸어 출력이 어떻게 달라지는지 실험. TD는 공식 문서대로 bypass/cook/Info CHOP 등의 실측을 활용; 단순 이벤트 콜백은 직접 인과를 알려주지 않음을 인정 [WEB-07].
5. 추출 가설을 `evidence=SOURCE_VERIFIED/RUNTIME_OBSERVED/EXPERIMENT_SUPPORTED/RECONSTRUCTED/HYPOTHESIS`로 나눔. 동일 결과를 낳는 여러 후보 알고리즘을 보존.
6. `Principle`에 수식/상태 변환/적용 조건/반례/실험을 기록. `Fragment`에 편집 가능한 연산+Closure/Trace, `Skill`에 재현 가능한 작업 절차, `Generator`에 검증 가능한 새 계산 능력을 별도 링크로 저장. 동일 지식의 출처/버전은 하나.
7. B 작품의 서로 다른 도메인에서 재현·변형해 **실제 결과**로 증명. 안 되는 영역과 손실/재구성 부분을 표시.
8. 기존 원본 A는 해시로 변화 없음 확인. 별도 캐시/임시 실행체는 사람이 통제해 삭제/재실험 가능.

### 15.1 3개 프로그램별 1차 분석기 구현 세부

**Max**: `.maxpat` JSON 구조의 box, patchline, nested patcher, named subpatchers, arguments, send/receive, abstraction/external references 조사. 런타임 JS `Patcher.applydeep`는 서브패처 탐색에 유용하나 별도 파일, 플러그인 내부, DSP 신호를 모두 직접 추론하지는 못함 [WEB-04]. 샘플 대상: `* 0.5 → mtof`를 우리 수식에 역이식하고 원본 Max/우리 구현의 입력-출력 100개를 비교. 그 다음 `gen~`/상태/Delay/feedback 포함 후보로 확대.

**Blender**: 원본 scene graph, object transforms, material/Geometry Nodes, animation/drivers, depsgraph `evaluated_get`의 평가 결과, 텍스처/에셋, simulation cache를 구분. 라이브 값 변경은 Blender 메인 스레드의 `bpy.app.timers`와 작업 큐에서 처리(백그라운드 Python thread가 직접 `bpy` 접근하는 방식 금지) [WEB-03, WEB-08]. 샘플: 성장 속도/노드 기반 파형의 관계를 파악하고 기하 생성 규칙을 다른 3D 대상/오디오 mod로 이식. 표면 결과만 취득한 경우 가설·재구성 라벨.

**TouchDesigner**: `/cw_probe`만이 아니라 승인된 프로젝트 복사본에서 OP tree와 CHOP/TOP/DAT/SOP/COMP/Routing/Expression/Feedback/cook state를 조사. Python API와 Info CHOP/cook count, bypass intervention으로 실제 기여를 측정. TOP 최종 화소의 수많은 업스트림 후보를 표시. `Render Pick DAT`는 Render TOP 3D 선택에만 적용. 일반 TOP comp는 원인 후보·반사실적 비교로 해결 [WEB-01, WEB-07].

### 15.2 Source / Principle / Skill 저장 구조

```text
KnowledgeRecord {
 principleId, sourceArtifactHash, sourceVersion, adapterVersion,
 claim, mathOrAlgorithm, prerequisites, applicability,
 evidence[]: { operation, before, after, environment, grade },
 counterexamples[], alternativeExplanations[],
 linkedFragmentIds[], linkedSkillRevisions[], linkedGeneratorIds[],
 rightsAndLicenses, lastRevalidatedAt
}
```

**데이터베이스를 새로 4개 만들지 않는다.** 기존 `Library/Skill/Branch`에 공통 content-addressed provenance 및 typed records를 확장하고 저장 형식/파일 백엔드는 `CW-204 LIB-STORE-Q`의 최신 사용자 승인과 기존 파일 저장 방식을 재검토하여 결정. 메모리 캐시는 결코 유일한 영구 원본이 아니다.

---

# V. 안전한 실제 실행: 외부 앱·원본·AI 권한·복구

## 16. 외부 앱 조작의 트랜잭션 원칙 [P]

**목표:** MCP 한 번이 성공한 것과 사용자 작품이 안전하게 계속 편집되는 것은 다르다. 모든 외부 변경에는 `prepare → validate → stage → user authorization → commit → observe/ack → journal/undo`를 적용한다. 실시간 knob Fast Path와 고비용 scene/code build의 권한/시간 정책은 분리.

```text
ExternalOperation {
 opId, targetOwner, inputProjectHash, expectedRevision,
 readSet, writeSet, requiredPermissions,
 stagingCopy, actionPlan, predictedEffects, estimatedCost,
 rollbackPlan, timeout, idempotencyKey,
 ack { actualRevision, observedOutputHash, status, error },
 audit { who, when, purpose, sourceRefs, result, fidelity }
}
```

**(A) Scene/patch build**

1. 외부 앱 프로젝트가 사용자 원본인지 앱이 생성한 시험 장면인지 식별. 사용자 원본이면 기본 **사본**으로 실행; 직접 수정에는 별도 명시적 승인.
2. `readSet`·`writeSet`을 선언하고 현재 원본 hash/Revision을 읽어 경합 확인. Blender 씬·TD 네트워크·Max patcher별 ‘고유 작성자’ 획득.
3. `staging`에 변경을 적용. 원본을 건드리지 않고 예상 변경 구조(diff), 지연/리소스 영향과 외부 코드 실행·에셋 접근을 검증.
4. 승인된 범위에서 commit. 멱등성 key로 중복 실행을 막음. 적용 후 **다시 읽어** 정확히 목표 값이 쓰였는지 확인.
5. 실패 때 원상 복구 수단이 존재하면 compensating action 수행. 원본/native undo로 복원 불가하면 ‘돌아간 척’ 하지 않고 복사본 보존+사용자 알림. 외부 UI의 native undo는 버전/프로그램마다 범위가 다름.
6. 이벤트/실제 상태/이미지·오디오/에러를 audit에 연결. `MCP-UNDO-01/COPY-01`에 이미 구현된 부분부터 통합, 중복 Undo 엔진 금지.

**(B) 연속 제어값 전달**

- 앱이 쓴 값과 사람이 외부 UI에서 손으로 쓴 값이 충돌하면 `last writer wins`를 무조건 적용하지 않는다. 값 owner, source, timestamp, priority, touch override/hold 정책이 있어야 한다.
- `read→write→read` 피드백은 고정 주기 polling 만으로 재현성을 보장하지 않음. sequence/ACK와 경계에서의 `edit lease`, observation callback echo filtering, bounded rate, reconnect session ID 사용.
- 루프 중단 시 *외부 값 복구* 정책: **원래 값/원래 automation/source**를 미리 snapshot, 중단 시 사용자 변경이 없으면 CAS(expect current)로 복구. 그사이 사람이 수정했으면 덮지 말고 알림·선택 제공.

### 16.1 Blender 그림 복귀 문제: 정확한 진단 프로토콜

1. 성공/실패 각각 동일 버전 Blender·같은 .blend 사본·동일 브리지 코드로 재현. 짓기 전 `BridgeSession/port/hello/scene/frame counter` 기록.
2. `mcp_hub.py`→MCP `execute_blender_code` 호출을 ① 자료 생성 ② geometry nodes ③ material ④ viewport/state 전환으로 나눠 실행. **어느 단계에서 프레임 카운트가 멈추는지** 이진 좁히기.
3. `bpy` 상태 갱신과 그림 취득을 같은 메인 스레드의 안전한 예약 지점에 두고, 원격 I/O는 별도 프로세스/큐. Blender Python thread에서 직접 `bpy` 접근 금지 [WEB-08].
4. Blender가 ‘실행 중’, 브리지 TCP가 ‘연결 중’, 새 JPEG가 ‘생성됨’, 앱이 ‘디코드/표시함’ 네 개 상태를 별도 텔레메트리로 기록. 모두 `connected` 한 배지로 뭉개지 않음.
5. `scene` 교체/저장/렌더 엔진 전환 때 이전 depsgraph/camera/scene pointer가 무효화될 수 있으므로 새 object/scene handle을 다시 조회. 잘못된 핸들에 대한 예외 및 스택 기록.
6. `reconnect`는 기존 session listener 정리·포트 release·hello renegotiation·frame counter reset 후 idempotent 수행. 30회 반복 중 resource leak/port busy 없음을 확인.
7. Blender 최소화/배경 창에서 화면 취득이 가능한지 실제 드라이버/GPU 별 확인; 불가능하면 ‘화면 보이지 않을 때 정지’를 사용자에게 명시하고 offscreen render/공유 렌더 경로를 별도 평가.

### 16.2 Ableton Live hang: 실제 이유 구분과 수리

**확인된 공식 제약:** Live API는 Live의 메인 스레드에서 실행되며 메시지를 deferred 처리한다. `live.observer`의 spontaneous notification 중 Live Set을 수정할 수 없고, `deferlow` 등으로 분리해야 한다 [WEB-10]. 이것이 이전 hang의 확정 원인이라는 뜻은 아니다. **재진입·주기·응답 지연을 실제 계측해서 가설을 검증해야 한다.**

1. Live 빈 새 시험 Set/두 트랙/한 MIDI CC만 사용. 사용자 기존 Set을 복제하거나 원본에서는 쓰기 금지.
2. `cw_live.js`, `cw_max_net.js`, `mesh-runner.ts`의 `observe callback`·`set`·TCP response, Live thread timing에 trace IDs 추가. actor가 호출 주체인지, 이 호출의 반사 콜백인지 분리.
3. LiveAPI의 값 관찰 중 같은 파라미터 write 요청이 들어오면 `enqueue`만 수행; 별도 deferred scheduler에서 batch/coalesce한 뒤 한번에 적용. Max 문서에 명시된 notification 중 변경 금지 준수.
4. 작은 step: 0.2Hz→1Hz→2Hz→4Hz(시험 조건, 영구 상한 아님), 각 단계 10분 실기기 관찰. 읽기 전용·쓰기 전용·읽기+쓰기·외부 앱 그림 부하 중 원인 분리.
5. Live가 `remote controlled/automated/armed`한 파라미터는 write capability/충돌 여부 검사. 거부/미지원이면 읽기만 유지하고 오류와 사용자 우회 경로를 보여줌.
6. `CW LIVE WRITE SAFE`를 다시 켜는 것은 hang 재현 검사, Ctrl+Z/원본 상태 보전, device disconnect recovery가 통과한 뒤. 실패하면 계속 read-only.
7. 오디오 신호를 Max/Live에서 실제 생성한다면 UI 값 수 Hz 제어를 샘플 정확한 오디오 경로로 가장하지 않는다. native DSP/Max for Live plugin/오디오 bridge 설계와 분리.

### 16.3 Windows CI Electron timeout 수리

- `app/e2e-electron/smoke.spec.ts`, `tools/package-windows.sh`, Electron main/preload, GitHub workflow 확인.
- `electron.launch` 호출 이전의 파일 존재/hash/version, 실행 권한, 실행 명령을 로그로 기록. 초기 프로세스 `pid`가 생기는지, inspector socket이 열린 다음 Playwright가 ElectronApplication handshake를 완료하는지 분리.
- **Playwright 공식 문서**는 Electron launch timeout 때 `nodeCliInspect` fuse가 false인지 확인하라고 명시 [WEB-13]. 이 리포지토리의 런타임 패키징과 fuse 설정을 진단하되, 보안 fuse를 영구 느슨하게 만들기 전에 test-only 실행 방식과 제품 위협 모델을 함께 검토.
- `main start`, `ready`, `window created`, `did-finish-load`, `preload`, `renderer ready`, `bridge ready`의 structured log. 무한 로딩/접근 권한 거부/포트 점유를 별개 failure code.
- 성공 기준: clean runner, 동일 SHA, cold/warm launch, 새 사용자 프로필, 창 보임, 구조와 결과 화면 및 bridge no-crash. Windows native smoke와 Chromium browser e2e 모두 통과. 그다음 smoke, fake-sdk, ZIP artifact를 끝까지 업로드.
- ‘timeout 숫자만 늘림’은 **진단 결과가 명확히 느린 boot를 지지할 때만** 선택. 무한 대기의 증거를 숨기는 변경 금지.

## 17. 보안·배포·권한 경계

- Electron renderer `nodeIntegration=false`, `contextIsolation=true`, sandbox, 제한된 contextBridge/IPC payload 검증, origin/sender 확인, CSP와 불필요한 외부 URL 차단을 현 코드에서 점검 [WEB-12]. 모든 `ipcRenderer` API나 파일 시스템을 renderer에 raw expose 금지.
- AI가 실행하는 Claude/Codex 구독 CLI는 API key/vendor env를 원칙적으로 전달하지 않으며, **명시적 유료 API 허가를 별도로 받은 사용자만** 경로를 사용할 수 있다. `NO-PAID-API-01` 환경 제거 구현과 실제 subprocess environment regression을 확인. `CW_ALLOW_PAID_API=1` 같은 내부 플래그를 일반 UI의 우발적 입력으로 활성화하지 않음.
- MCP hub는 localhost라도 인증·capability token·command allowlist·execution budgets·audit를 사용. TD TDMCP/Blender 코드 실행은 프로젝트 사본/권한 범위를 명확히; 위험한 `execute_code`는 읽기 전용 단계와 preview를 선행.
- 외부 원본 `.blend/.toe/.maxpat`에 대한 쓰기는 파일/앱 내부 상태 변경이 모두 포함됨. 변경 전 snapshot/copy/expected revision/rollback. 실시간 손짓 변경은 권한/Undo에 다르게 취급.
- 타인 코드·이미지/폰트·GPL/서드파티 SDK는 소스 사용권과 배포 형태에 따라 고지. Blender `bpy` API를 호출하는 사실만으로 앱 전체 GPL 여부가 결정된다고 주장하지 말고 사용 코드/링크/배포 실물을 검토. `BORROWING_LEDGER`, `THIRD_PARTY_NOTICES`, `LICENSE-BLENDER-Q`와 패키지 검사로 증명.
- 추출한 개인 작품·원리·AI 모델 컨텍스트를 외부 클라우드로 전송하기 전에 작품별 데이터 접근과 모델 경로·비용·보존 정책을 표시. 학습/재사용의 동의 범위를 기록.

---

# VI. 실제 개발 순서: 제품 완성 수직 슬라이스

## 18. 의존성 중심 WAVE 정의

다음 순서는 기존 PD-00~15와 CW-001~101을 **대체하지 않는다.** Product-First `W0~W6`을 실질적인 인수물로 재배치한 것이다. 스프린트 명칭은 작업 관리 도구이고 창작자가 따라야 하는 고정 모드/순서가 아니다.

| WAVE | 기능적 결과 | 선행 게이트 | 해당 기존 PD/CW |
|---|---|---|---|
| W0 신뢰 기준선 | 새 exe/실기기 bridge/원본 보호/통합 scene 실행 | 최신 SHA · CI · no-paid API | PD-00, PD-12~14, CW-200~209, CW-400~408 |
| W1 실제 결과 선택 | 외부 3D·TD 시각·소리 현상에서 실제 원인 후보로 | W0 실행·선택 ID | PD-01,03,06,08,13 / CW-500~503 |
| W2 생성법 해체·이식 | 궤적/상태 포함 Fragment를 B 작품으로 이동 | W1 selection/trace | PD-04,05,06,09 / CW-504~508,604~606 |
| W3 AI 새 능력 | 실제 관찰에서 새 계산/코드 생성·수정·실행 | W0 sandbox, W1/2 evidence | PD-02,07,10,12 / CW-700~707,800+ |
| W4 EPL 원리 획득 | 외부 .maxpat/.blend/.toe에서 원리 추론·검증·축적 | W1/2/3의 evidence·fragment | PD-07,10,13 + EPL-01 |
| W5 표현과 편집 완성 | Result/Structure/AI/조각/Skill UI에서 전문 편집과 간결 제스처 | W1~4 실제 사용 | PD-09~11,15, CW-UI |
| W6 전체 완성 증명 | UAT-A/B/C/D/EPL/F, 장시간·성능·원본/배포 | W0~5 증거 | PD-06,14,15 + 전체 CW 회귀 |

**핵심:** W0의 안전·안정성이 통과할 때까지 새 외부 쓰기 경로를 무조건 열지 않는다. 그러나 W1 selection UI의 테스트용 readonly 구현, W3의 compile-time AI 계약 설계 등 위험 없는 작업은 병렬 수행 가능하다. 한 WAVE가 100% 완료되기 전 다음 WAVE의 연구·프로토타입을 모두 막는 워터폴 개발 금지.

## 19. 개발 패킷 규격

**작업 명령 한 개는 아래 14개를 포함해야 한다.** 이것이 Claude/Codex에게 그대로 전달할 수 있는 최소 완료 단위.

```text
PACKET-ID / linked PD/CW/GAP/DL
USER ACTION & expected creative result (1~3 문장)
AUTHORITATIVE SOURCES (정확한 branch/issue/comment/section)
CURRENT CODE LANDMARKS (실제 파일·함수)
PRECONDITIONS & permissions/cost gates
BEFORE behavior (fail reproducible)
CHANGE (scope/target, data contract, UI, adapter)
ALTERNATIVES & why not
INVARIANTS (original, undo, time, fidelity, effect, AI rights)
TESTS: unit / property / fake / browser e2e / real-app / human-UAT
REQUIRED EVIDENCE files: source, diff, PCM/frames, logs, trace, SHA
FAILURE/ROLLBACK path, no silent fallback
PERFORMANCE & LICENSING
EXIT GATE: concrete observable success, remaining unknowns
```

**프로세스 의무:** 현재 HEAD 최신 기준 확인 → 해당 crosswalk 원문/정정 직접 읽기 → 설계상 충돌·미결정 기록 → 필요 공식 문서/선례 조사 → 작은 수직 슬라이스로 실제 사용자 행위 구현 → 독립 검증 → 실기기(필요하면) → 문서·정본 상태 갱신. `README_START_HERE`의 ‘아직 코드 없음’ 같은 오래된 문장을 제품 현황으로 인용하지 않는다.

## 20. 실제 구현 패킷 상세 (PK-00~PK-20)

아래는 기존 `PD/CW`에 올라타는 **작업 지시 초안 [P]**이다. 기본 파일 위치는 HEAD의 해당 모듈을 의미한다. 없는 새 파일은 `proposed:`로 표시. 각 패킷의 결론은 ‘문서/테스트 추가’가 아니라 실제 사용자 창작 행동과 실행 데이터.

### PK-00 — 최신 소스/결정 진실성 자동 검사
- **문제:** plan PR #61, code PR #65, archive/comment, branch-only 설계가 분산돼 있고 예전 감사 결과가 코드 최신 상태를 대표하지 않음.
- **파일:** `AGENTS.md`, `CLAUDE.md`, `docs/working/README.md`, `CURRENT_STATE.md`, `DECISIONS_CURRENT.md`, `STATUS_REGISTRY.md`, `TASKS.md`, `CW_SOURCE_ROUTING_MATRIX_20261107.md`, `MASTER_SOURCE_CROSSWALK_20261107.md`.
- **변경:** `scripts/source-gate.(ts|py)`(proposed)를 만들어 각 작업 PACKET의 source paths/ref, commit SHA, 승인 등급, human evidence location을 검증. 수동/자동 충돌 표를 생성. 인용이 오래됐거나 source를 읽지 않았으면 `UNREAD` 표시; 코드 자체를 자동 되돌리지 않음.
- **검사:** PLAN links 모두 유효한지, 다른 브랜치 파일 접근 가능한지; close된 issue를 무조건 완료로 간주하지 않는지; 사용자 기각안이 ‘새 기본안’에 들어오면 경고.
- **성공:** 새 Claude 세션 1개가 같은 패킷을 맡아도 필수 원문과 최신 실제 코드·권한을 놓치지 않는다.

### PK-01 — Windows CLI capabilities regression과 exe 자동 실행 문제 해결 [P0]
- **파일:** `app/e2e-electron/smoke.spec.ts`, `desktop/*`, `tools/package-windows.sh`, Actions workflow.
- **구현:** 먼저 최신 `tools/cw.test.ts`의 `capabilities` 기대 명령 개수(13)와 실제 등록 명령 개수(14) 차이를 `model/commands.ts`·CLI 능력 목록에서 비교하고 누락된 새 명령의 설명/예제·실제 실행 계약이 빠졌는지 고친다. 시험 기대값만 지워 통과시키지 않는다. 이어서 §16.3의 단계별 boot/handshake probe, fuse 진단, deterministic smoke. 실행/창/renderer/bridge phase마다 오류 코드. 실패 artifact는 원인 확인용 profile+logs+trace를 3일 넘게 보관하는 보존 정책 검토.
- **실패 주입:** preload 없애기, 잘못된 UI root, 포트 점유, 1번 cold launch 중도 종료, path 공백. 비정상 종료 원인 추적.
- **종료:** 같은 SHA Windows CI 연속 3회 통과, 사람 PC clean ZIP 열기·첫 화면·실제 작품 실행.

### PK-02 — Blender MCP 후 영상 복귀/재연결 [P0]
- **파일:** `desktop/mcp-hub.cjs`, `integrations/mcp_hub.py`, `integrations/blender_bridge.py`, `app/src/app/external-picture.tsx`, `desktop/connections.cjs`.
- **구현:** session heartbeat, stream state machine(`building`, `connected-but-no-frames`, `stale`, `disconnected`, `recovering`, `ready`), scene/context 변화 감지, before/after frameId, idempotent reconnect. 원본을 건드리지 않은 사본 장면 빌드.
- **시험:** 실제 Blender에서 scene switch, heavyweight Geometry Nodes, 창 가림/최소화, 포트 끊기, `MCP world tree` 30회. 프레임 시계/선택 ID 고유성·성능 기록.
- **종료:** build가 성공한 뒤 동일 Result에 신규 프레임이 들어오고, 실패 후 자동 복구하거나 정확한 수동 이유 표시. 원본 저장 불변.

### PK-03 — Live read/write hang 원인 규명 [P0]
- **파일:** `integrations/live-max/cw_live.js`, `cw_max_net.js`, `app/src/app/mesh-runner.ts`, `app/src/loop/live-input.ts`.
- **구현:** callback read→write 직접 재진입 차단, deferred queue/unique op ID/write echo suppression, writable parameter policy, abort/rollback. stop 시 원래 값 CAS 복구. `LIVE_WRITE_SAFE` 해제는 실제 통과 후.
- **시험:** fake-scheduler(알림 중 write 금지 재현), loopback, 실제 Live 12.x test Set/10분/그물 2중 루프, USB MIDI 조작·automation 동시에.
- **종료:** hang 0, 원본 Set 수정 없음, disconnect 시 write safely off, 읽기만 하는 기존 경로 불변.

### PK-04 — 공통 엔진·상태 owner 및 증거 계약 [P0]
- **파일:** `app/src/model/types.ts`, `execution.ts`, `validate.ts`, `app/src/loop/mesh.ts`, `tree-work.ts`, `four-program.ts`, `app/src/app/route-runner.ts`; proposed `model/provenance.ts`, `loop/executor-contract.ts`.
- **구현:** §7~9 `OwnerRef`, time/port/effects/capabilities, primary executor/duplicate execution detection, missing data `null+reason`, source revision/ack. 기존 typed graph와 v3 파일 하위 호환.
- **시험:** 코드가 없는 외부 값에서 0을 지어내지 않는지, 중복 컴퓨팅 경고, owner 없는 제어경로, 0-delay cycle/상태 경로, load/save 역호환 property tests.
- **종료:** world tree와 W1 내부 작품 모두 하나의 그래프 계약으로 설명되되 계산 owner는 실제 다른 것으로 보임.

### PK-05 — 결과 선택용 Frame/Selection Manifest [P0]
- **파일:** `app/src/app/result-stage.tsx`, `external-picture.tsx`, `app/src/loop/object.ts`, `td-structure.ts`; proposed `loop/selection-contract.ts`.
- **구현:** `frameId, camera, render region, letterbox/crop, source revision, owner→primitive ID`와 `SelectionQuery/Reply` 표준. 현재 `pickThrough`와 TD 합성 프레임 좌표 복원을 유지/확장.
- **시험:** 동일 프레임 앞뒤·rescale/retina/ultrawide, stale frame click, offscreen/occlusion, 픽셀에 두 개 기여, unknown/unavailable.
- **종료:** 결과 클릭의 실제 owner ID와 근거 등급이 검사 가능. 잘못된 매체가 클릭되지 않음.

### PK-06 — Blender 실제 물체 선택과 원본 경로 [P0]
- **파일:** `integrations/blender_bridge.py`, proposed `integrations/blender_pick.py`, `app/src/loop/trace.ts`, `object-ui.tsx`.
- **구현:** actual camera ray→world ray→per-object local ray, evaluated depsgraph/instance hit, original object map. object transforms, modifiers, geometry-nodes inputs, driver/source links에 원인 후보 연결. object read-only 상태 표시.
- **시험:** occluded 2개 mesh, modifier-deformed surface, Geometry Nodes instance, animated transform, multi-camera, scene rename, unsupported curve/mat.
- **종료:** 실제 Blender 결과에 선택한 가지가 그 가지의 Blender object/Geometry Nodes 수정 후보를 보여 주고, unsupported는 거짓 단정 없이 표시.

### PK-07 — TouchDesigner 합성 결과의 대상 및 원인 선택 [P0]
- **파일:** `integrations/touchdesigner_setup.py`, `touchdesigner_refresh_bridge.py`, `app/src/loop/td-structure.ts`, `result-stage.tsx`; proposed `integrations/td_pick.py`.
- **구현:** Render Pick DAT 사용 가능한 Render TOP은 geometry path/instance ID. 그 외 TOP은 upstream chain+Render/Effect provenance 기록, pixel region/probe/controlled bypass로 기여 후보 제공. `render pick` 대상과 단순 `TOP pixel`을 구분.
- **시험:** Render TOP 3D pick, Feedback TOP→Bloom TOP, compositing 2 sources, alpha/crop, 동적으로 변경되는 OP path, protected network.
- **종료:** 사용자가 최종 TD 작품의 화면을 클릭하면 ‘어느 실제 TD OP와 Blender source가 관여했는지’ 근거 수준으로 확인.

### PK-08 — 실제 소리/시점·구간 선택 [P0]
- **파일:** `app/src/app/audio-engine.ts`, `app/src/loop/expr-voice.ts`, `ai-observe.ts`, `app/src/loop/recording.ts`, `result-stage.tsx`; proposed `loop/audio-selection.ts`.
- **구현:** PCM/AudioWorklet의 sample clock, channel/voice/tap provenance, 2D time-frequency 관심 영역(`start/end/frequency/window`), 이벤트 markers, dynamic audio graph source 후보. 비선형 믹스 결과에서 정확한 고유 분해 불가한 경우 inverse hypothesis 구분.
- **시험:** two voices overlap, glitched transient, FM vs ring, noise, source silent/disconnected, varying tempo, audio device suspended. 선택 구간과 실제 샘플의 timestamp 대조.
- **종료:** 사용자 ‘이 소리의 이 순간’을 선택해 원인 후보/파형·소리 규칙을 열고, 해당 법칙을 fragment로 뜯어 다른 소리에 연결.

### PK-09 — Fragment 상태와 input trajectory 완전성 [P0]
- **파일:** `app/src/loop/{cut,closure,recording,sim-live,trace,library}.ts`, `app/src/app/fragment-bench.tsx`; proposed `loop/trajectory.ts`.
- **구현:** `StateSnapshot`→slot-based versioned records, boundary sockets→time-domain raw input recordings, missing ranges, clock maps, external effect/resource declarations. 기본 상태 캡처의 최신 승인 여부 대조. stop/restart·역할 변경시 state invalidation.
- **시험:** 상태 있는 3D form/particle/osc, random seed 변경, 사라진 외부 입력, 입력 이벤트 gap, old revision, roundoff 1e-4, 0으로 대체한 경로의 fidelity 경고, corrupted trajectory file.
- **종료:** 조각을 단독 실행할 때 원래 출력의 정확 재현 가능/불가능 구간을 수치·증거 등급으로 보여줌. 원본과 다른 결과를 silently exact 표시하지 않음.

### PK-10 — 다른 작품/매체에 실질적 이식 [P0]
- **파일:** `app/src/loop/{cut,assembly,branch,skill,library}.ts`(assembly 실제 위치는 git 재확인), `app/src/app/fragment-bench.tsx`, `merge-ui.tsx`.
- **구현:** semantic/typed roles, outlet→target(정밀 units, domain/time, access/effect), preview before apply, `buildAssembly` with state and source trajectories, `ConflictPlan`(required/optional, aliases, missing). source A와 target B가 다른 IDs/scene/runtime이어도 재바인딩 가능. 외부 앱 writer single-owner 원칙.
- **시험:** A=Blender world-tree surface energy; B=Max audio oscillator FM/filter or TD flow, 재생 시간과 데이터가 연결된 결과 차이. Undo/Redo one step, 저장/재열기 원본 ID/같은 새 source hash, 구형 file migration.
- **종료:** 미리 만들어놓은 W1 프로젝트가 아닌 새 A/B 프로젝트에서 사용자 눈/귀로 실제 결과 변화 인수.

### PK-11 — 분기·부분 채택·충실도 검증 [P1]
- **파일:** `app/src/loop/{branch,branch-compare,merge,recording}.ts`, `app/src/app/version-tree.tsx`, `merge-ui.tsx`.
- **구현:** `comparison snapshot`과 `same seed re-render` 및 `recorded replay`, `live external observed`를 세 mode로 구분. 출력/구간별 `EXACT/BOUNDED/EQUIVALENT/DIVERGED/UNVERIFIED`, 버전 변경 diff와 필요한 dependency closure, partial adoption. 상태 있는 live scene은 원본 프로젝트와 0 입력 재생을 동일시하지 않음.
- **시험:** 같은 초기 조건/다른 seed, 비결정 라이브, Live/MIDI recorded gap, 충돌하는 코드 양쪽 수정, 다른 parent·child 버전의 부분 선택. 예술적 후보 순위 자동 강제 없음.
- **종료:** 사용자가 B의 일부만 A에 채택 후 실제 PCM+frame+object state가 원하는 것만 변화했음을 확인.

### PK-12 — AI 관찰·계획·수정·검증 루프 확장 [P1]
- **파일:** `app/src/loop/{ai-plan,ai-observe,pd02-ai}.ts`, `app/src/app/{ai-routes,panels}.tsx`, `desktop/connections.cjs`; proposed `loop/evidence-observer.ts`.
- **구현:** 실제 PCM/video/state/time/selection evidence bundle, function-level hints/port direction, tool capability proposal, bounded retry, structured failure. `qwen3:4b` 실패는 모델을 무조건 탓하기보다 도구가 주는 topological target schema, output feedback, model capacity와 분리 A/B.
- **시험:** hallucinated port, disconnected output, all-zero, silent clip, app video stale, unauthorized output, model unavailable, erroneous high-level instruction. 실제 Claude CLI/Ollama 2종 경로에서 동일 fixture 비교.
- **종료:** 새 모델 답이 수정 루프에서 창작 가능한 실제 결과를 제공하고 AI가 관찰 근거를 문서화. fake answer만으로 `real-ai` 판정 금지.

### PK-13 — 안전한 새 DSP·관계·시각 계산법 [P1/GATED]
**[U 2026-11-09 EPL-OPEN-CORPUS-01]** 커뮤니티의 실제 공개 프로젝트에서 검증된 원리를 새 계산법 연구·변형의 입력으로 사용하되 출처·권리를 보존하고 무단 코드 복제를 피한다. [상세 수집·검증 계획](COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md).

- **파일:** `app/src/model/expr.ts`, `app/src/loop/expr-voice.ts`, `app/src/app/audio-engine.ts`, `model/execution.ts`; proposed `runtime/kernel-ir.ts`, `runtime/kernel-sandbox.*`.
- **구현:** `CODE-NODE-Q` 별 권한 게이트. Type/IR/constraints/AST/test, pure/stateful effect, deterministic seed/state, timeout and memory ceiling; audio callback allocation/loop restriction. WebAudio 실시간과 외부 Max/gen~/Blender/TD executor를 선택 가능하게(하나로 강제하지 않음).
- **시험:** NaN/∞, growing state, allocation flood, invalid graph, CPU stall, malformed external shader, different sample rates, transient high-frequency input, unauthorized network/file access. real audio xrun/15 min.
- **종료:** AI와 사람이 **미리 준비된 NodeKind에 없던 연산**을 안전하게 만들고 소리/그림/상태에 실제 사용, 원리/코드/Undo 추적.

### PK-14 — 자동 기여/인과 검증 도구 [P1]
- **파일:** `app/src/loop/{trace,ai-observe,branch-compare}.ts`, `app/src/app/inspector.tsx`; proposed `loop/intervention.ts`.
- **구현:** upstream candidate explanation + isolated A/B perturb/bypass/mute + conditions, variance, confidence, non-identifiability. TD의 Info CHOP/cook/bypass, Blender evaluated object, Max output tap/Live parameter read를 각 adapter에서 사용.
- **시험:** 원인 하나/다중 원인/상호작용/숨은 cache, short-term versus long-term effects, feedback loop, delayed response, mirrored parameter correlation. 후보 평가 취향과 ‘기여 있음’ 판정 구별.
- **종료:** 예: ‘블렌더 나무의 이쪽 잎이 흔들리는 이유’를 사용자에게 소스와 실험 근거로 설명하고, 실제 제어할 법칙이 무엇인지 제공.

### PK-15 — EPL-01 `.maxpat` 분석→능력 획득 [P1]
**[U 2026-11-09 EPL-OPEN-CORPUS-01]** 사용자 레퍼런스 제공을 기다리지 말고 커뮤니티 제작 Max/Max for Live 프로젝트(.maxpat/.amxd)를 찾아 합법적으로 확보하고 실제 Max/Live에서 검증한다. 기존 fixture는 보조 시험이다. [상세 수집·검증 계획](COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md).

- **파일:** `integrations/live-max/*`, `app/src/loop/max-to-expr.ts`, `external-fragment.ts`, `skill.ts`; proposed `integrations/source-intake/max.ts`.
- **구현:** 단독 .maxpat+subpatch+abstraction/externals 의존성 수집, 런타임/저장본 일치 여부, 경로/parameter/code 구조, 입력 하나 바꿔 출력 차이 측정, 해당 변환을 typed graph/Expr 또는 Max native patch generator로 이식.
- **시험:** scale→mtof 기존 성공 케이스 + feedback+delay/unknown external 거절 케이스, floating saved/unsaved Max box, sample-vs-control difference.
- **종료:** 사용자가 제공한 새 patch의 선택한 생성 관계를 A 외부에서 이해·검증하고 B 다른 작품의 소리/시각 모듈에 변형 적용.

### PK-16 — EPL-01 `.blend`/`.toe` 분석→능력 획득 [P1]
**[U 2026-11-09 EPL-OPEN-CORPUS-01]** 공식 데모만이 아니라 개인 창작자·공개 저장소의 실제 .blend/.toe/.tox 프로젝트를 직접 확보하고 사본·실앱에서 검증·추출해 다른 작품에 적용한다. [상세 수집·검증 계획](COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md).

- **파일:** `integrations/blender_bridge.py`, `touchdesigner_setup.py`, `app/src/loop/external-fragment.ts`, `app/src/loop/skill.ts`; proposed `integrations/source-intake/{blender,td}.py`.
- **구현:** read-only/source copy intake, depsgraph/source mapping, OP/state snapshot, evidence-hashed controlled interventions, `Principle` storage, state/effect/resource boundary. TD `.toe`를 구조화 텍스트라고 오인해 파일 직접 parse 강제 금지.
- **시험:** Blender Geometry Nodes growth and driver, TD Feedback TOP and CHOP filter, linked external image/asset missing, unsupported protected nodes. 원본 파일 sha 불변.
- **종료:** 2개의 원본에서 서로 다른 알고리즘을 추출해 실제 새 작품 B에 사용; false positive 원인 단정 0.

### PK-17 — 제스처→Skill·Knowledge·Generator 연결 [P1]
**[U 2026-11-09 EPL-OPEN-CORPUS-01]** 외부 창작자 프로젝트에서 추출한 원리를 출처·권리·증거·적용 범위·검증 실패와 함께 재사용 지식/Skill/Generator로 축적한다. 사례 수집만으로 학습 완료 선언하지 않는다. [상세 수집·검증 계획](COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md).

- **파일:** `app/src/loop/{skill,library,branch}.ts`, `app/src/app/skill-tools.tsx`; proposed `loop/skill-evidence.ts`.
- **구현:** 이미 기록된 command replay와 generalized roles를 재사용. `demonstration`에서 stable invariant를 가설로 만들고 다른 사례/다른 작품에서 시험해 등록. `Skill`(작업 절차), `Principle`(원리), `Generator`(코드) 구분. Skill Studio에서 권한/조건/분기/테스트/버전/휴지통/복원.
- **시험:** 한 번만 시연한 나쁜 일반화, 다른 node IDs/ports, conflicting parameter ranges, skill revision pinned in artwork, external app not installed, updated skill after old artwork, AI 무단 UI 교체.
- **종료:** 사용자가 조각 재조립 방법을 저장해 B/C 작품에 다시 쓰고 실제 결과 검증 및 원본 보전.

### PK-18 — 외부 쓰기 트랜잭션·되돌리기 [P0]
- **파일:** `desktop/mcp-hub.cjs`, `integrations/mcp_hub.py`, `desktop/connections.cjs`, `app/src/app/external-edits.ts`, `app/src/loop/external-history.ts`, `app/src/app/mesh-runner.ts`.
- **구현:** §16의 `prepare/copy/check/apply/ack/compensate`, read/write sets, CAS, idempotency and conflict; native undo unavailable scenario; journal owner/per-asset and exposure in Result.
- **시험:** network loss after write/before ack, conflicting human change, file readonly, crash mid-batch, duplicate click, modified project revision, TD/Blender/Max real-app undo differences.
- **종료:** 새 작품 변경 성공 후 Undo/Redo and reopen, 실패/중단 시 원본 해시와 외부 프로그램 상태 차이 정직 보고. 자동 복구가 사람 작업을 덮지 않음.

### PK-19 — UI/DX 일체형 편집·성능 [P2]
- **파일:** `app/src/app/{App,panels,result-stage,structure,inspector,fragment-bench,design}.tsx/css`, `theme-crisp.css`, `theme-v2.css`, `version-tree.tsx`.
- **구현:** 기존 Result/Structure/Split/패널 배치 유지 + 최신 PD-11 디자인 규칙(각진 조절기 B 기본/매체 색의 의미/촘촘한 구조 화면) 반영. selected-result→local structure→full graph; 필요한 시간선만 나타나게, default playback 방해 없음. floating tools/작업공간/패널별 위치/초점·듀얼 모니터·툴팁/컨텍스트 도움. AI UI 제안은 비교/채택 전 무단 교체 불가.
- **시험:** 1100×700, 1440×900, 1920×1080, 듀얼 Windows DPI 100/150%, keyboard-only/accessibility, high-contrast, 2시간 세션, real compound artwork. 실제 사용자가 시작 버튼을 누르지 않고도 선택/원인/분리/연결 작업을 발견할 수 있는지 확인.
- **종료:** 표현 능력을 낮추지 않고 핵심 행동에 필요한 클릭·분리된 화면의 왕복 비용 감소. 전후 비디오/사용성 로그 보존.

### PK-20 — 검증·배포·최종 제품 수용 [P0/P1]
**[U 2026-11-09 EPL-OPEN-CORPUS-01]** 사용자가 제공하지 않은 공개된 실제 프로젝트 A로 창작 기술을 검증하고, 독립 작품 B로 이식해 결과·원본 보전·권리·복구까지 확인한다. 공식 데모/fixture만 통과하면 미완료다. [상세 수집·검증 계획](COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md).

- **파일:** `docs/working/{DEV_CHECKS,REAL_APP_CHECKLIST,CURRENT_STATE,STATUS_REGISTRY,TASKS}.md`, GitHub Actions, `tools/package-windows.sh`.
- **구현:** 의미 있는 사용자 시나리오 golden project 3종(내부 첫 작품, 실제 외부 세계수, 새로 가져온 EPL 프로젝트) 고정. evidence packet(SHA, source assets, captured PCM/frame/scene, logs, tested OS/version, before/after comparison, undo, open/save). CI는 속도 개선하되 시험 의미/범위 축소 금지.
- **시험:** UAT-A/B/C/D/EPL/F + 오래된 프로젝트 migration, 장애 복구, 외부 앱 재연결 30회, 우회/악의적 입력, no-paid API, 원본 hash, 패키지 라이선스, 긴 작업, GPU/오디오 다른 기기.
- **종료:** 모든 최상위 수용 시나리오에서 **사용자 직접 창작 행위**가 가능하다는 증거. 문서·스크린샷/모의 응답·테스트 수만으로 완료 불가.

---

# VII. 시험 방법과 계량: ‘정말 작동한다’를 어떻게 증명할까

## 21. 증거 등급과 구현된 것의 구별

| 등급 | 실제 의미 | 이 등급만으로 확정할 수 없는 것 |
|---|---|---|
| E0 설계 | 문서/프로토콜/의도 | 코드 또는 실행 |
| E1 unit | 타입/수식/명령/작은 동작 | 실제 화면·오디오·외부 앱 |
| E2 browser-e2e | Chromium WebGL/WebAudio/UI 실제 브라우저 | 물리 GPU/Windows 스피커/외부 앱 |
| E3 fake-sdk/loopback | **실제 브리지 코드**를 가짜 TD/Blender/Max/Live API로 시험 | 전문 앱의 실제 버전/성능/권한 |
| E4 real-app | 실제 Windows 전문 앱 + 실제 입력·화면·소리/값 | 장시간 창작 및 사용성, 다른 PC |
| E5 human-UAT | 사용자가 미리 정한 답이 아닌 작품에서 자유롭게 창작·수정·복구 | 미래 모든 작품의 무결성 |

‘모든 테스트 977개 통과’ 같은 합계는 E1~E3의 규모를 나타내는 보조값이지 E5의 대체가 아니다. **E4/E5는 실행 당시 SHA/앱·GPU·오디오 버전/입력 파일/원본 해시/실제 결과와 연결**해야 한다.

## 22. 의미론별 자동 시험

- **Graph invariant:** 모든 연결의 type/domain/unit/time/port direction, 0-delay cycle/State boundary, change command equals UI equals CLI equals AI applied document.
- **Storage invariant:** parse→serialize→parse, old v3→new version 마이그레이션, malformed source reject, dual user edits, fragment state/trajectory checksums, library content-addressed dedup.
- **External invariant:** current revision expected; fail-after-write/ack lost/host restart/undo; root file no overwrite; exactly one writer; event ordering; finite values; permission token TTL/port origin.
- **Audio:** offline PCM sample comparison, AudioWorklet byte-level/signal properties, exact vs approximate label, clip detection, output silence semantics, resource budgets, xrun.
- **Visual:** pixel and semantic object ID, pick vs frame/revision, letterbox/crop, misregistered depth camera, frame freshness/gaps, source blend.
- **EPL:** source known causal graph in fixture; deliberate confounder/feedback; ability transfer success; hypothesis not auto promoted; original read-only hash.
- **UX:** no hidden destructive automation, direct manipulation and AI proposal coexist, fallback accessibility, user-selected fragment path.

## 23. 실제 통합 수용 작업표

### 23.1 UAT-01 — 아무 준비 없이 작품을 만든다

**상황:** 빈 작품에서 “바람이 나뭇가지를 움직이고 그 진동이 소리의 리듬을 흔들도록” 요청. 사용자 컴퓨터가 지원하는 엔진 중 실제 사용 가능한 것만 선택한다.

- 실제 AI 경로/도구 이름/모델·승인·비용 상태 표시, 미사용 모델 오기 금지.
- 프로젝트에 executable graph/code/state/owner/time/capability metadata 저장.
- Result에 *실제 렌더 프레임* + *실제 PCM 오디오* 출력; 외부 앱 미연결이면 명시 fallback.
- 구조에서 한 식·관계를 바꾸면 실제 영상/소리가 달라짐.
- 실행 취소·저장·재열기 후 동일 조건에서 재현 또는 정확한 차이 표기.

### 23.2 UAT-02 — 진짜 외부 영상 부분을 뜯는다

**상황:** Blender world tree→TouchDesigner bloom 합성 결과. 사용자가 나무의 특정 가지 또는 빛 번짐 부분을 고른다.

- 나뭇가지: Blender 원본 object/geometry/driver/Nodes 후보와 근거 표시.
- 빛 번짐: 단일 유일 원인이라고 주장하지 않고 TD bloom/feedback/upstream Blender source 등의 후보와 실험/추정 등급 표시.
- branch/snapshot/trajectory/clock/tex resources 포함 fragment를 생성.
- B 작품의 다른 3D 또는 Max 소리에 연결하고 실제 출력이 변함.
- 사용자 작품 A의 원본 파일 hash 불변, 실패 후 고장난 외부 연결 자동/수동 복구.

### 23.3 UAT-03 — 소리의 일부를 뜯어 시각화한다

**상황:** Max 또는 내부 소리에서 일정 구간의 미세한 템포 밀림, 글리치, FM 음색 전이를 고른다.

- `time window + audio source/voice + observed features` 기록; origin이 불확실하면 candidate labels.
- 실제 이벤트/계산법/상태를 포함하는 조각과 baked audio만 남는 조각 구별.
- 조각의 타이밍 관계를 TD particle response, Blender 3D movement 또는 다른 sound algorithm에 변환.
- original run과 변형 run을 지정 시간대 비교; latency와 다른 clock 기준 기록.

### 23.4 UAT-04 — 기존 작품으로 새로운 제작 기술을 얻는다

**상황:** 새 `.maxpat`(불규칙한 생성 규칙) 또는 `.blend`(절차적 성장)가 들어온다.

- source/asset/dependency/license snapshot 및 원본 hash 저장.
- 정적 연결과 동적 결과/상태 관찰, 개입 실험 2종 이상.
- 한 원리에 대해 **검증된 것과 가설**을 분리한 자료 생성.
- AI가 한 가지 대안 원리를 제안하고 실제 B 작품에 적용.
- Procedure Skill/Principle/Executable Generator 중 무엇이 생겼는지 상태 표시. 다른 작품에서 실행할 때 원본 경로/외부 플러그인 필요 조건 명확히.

### 23.5 UAT-05 — 공연·전시 실패에서 안전하게 복구한다

**상황:** 결과 표시 중 TD 또는 Blender가 꺼지거나 Live가 재연결되고 스피커 장치가 바뀐다.

- 화면의 마지막 프레임이 현재 실시간으로 움직이는 그림인 척 보이지 않음.
- 오디오 출력의 안전한 mute/ramp와 사용자 비상 정지; 시간/장치 재협상.
- 외부 프로그램/원본 파일/손으로 만진 노브가 앱의 stale write로 덮이지 않음.
- 다시 연결할 때 journal/expected revision으로 어느 작업까지 완료됐는지 구별.
- 원본과 사용자가 저장한 안정된 버전으로 복원 가능.

## 24. 정량 기준을 사용하기 전에 설정할 원칙

**미리 설정할 수 있는 안전/정확도 불변식:** 원본 해시 불변, silent unauthorized write 0, unknown이 성공으로 표시되는 사례 0, 테스트에서 알림 중 write 금지, read-only 능력이 쓰기 권한으로 승격되지 않음, 실행 취소 한 작업 단위 유지, 에러 시 데이터 유실 없음.

**하드웨어가 있어야 정할 목표:** 실제 오디오 latency/xrun, Win GPU frame-time, Blender/TOP 1080p fps, 최대 상태 snapshot 크기, AI 툴 호출 시간, 연속 외부 parameter rate, 대형 프로젝트 런타임 메모리. 값을 임의 절대치로 적어 사용자 창작 실험의 예술적 상한으로 만들지 않는다. 실측 후 제품 프로필과 주어진 작품의 resource budget에 묶는다.

## 25. 배포·장기 검증 체크

- Windows clean profile, 경로에 한글/공백, 권한 없는 폴더, 네트워크 차단/중단, 다른 PC.
- Install dependency graph: 앱 자체만 시작 가능, 필요한 외부 도구가 없을 때 Result/AI/Fragment의 미지원 범위 명시.
- 모든 바이너리/패치/스크립트/오픈소스 코드·폰트·이미지의 정확한 라이선스·상표/제3자 고지.
- API 키가 없을 때 비용 발생 0; 구독 CLI가 비활성일 때 강제 모델 다운로드·설치 0.
- Replay artifact는 테스트마다 동일 SHA와 input hash, 모델/seed/환경 버전 기록; provider model output 비결정성 있는 경우 exact output 요구 대신 작업 결과 기능적 수용 기준.
- GitHub workflow 실패 로그·실기기 결과/PCM/frame/scene hash를 문서 근거와 연결, 오래된 artifact 링크 만료 대비 작은 human-readable summaries를 repo에 남김.

---

# VIII. 결정 충돌·미결정 관리: 임의로 확정하지 말 것

## 26. 변경 가능한 가설과 사용자의 승인이 필요한 결정

| 결정 ID | 지금 알 수 있는 사실 | 현재 문서의 권고안/처리 | 승인 게이트 |
|---|---|---|---|
| ADR-01 엔진 역할 | 자체 계산 작품 W1과 외부 프로그램 그물 MESH-01이 둘 다 실제 코드를 가짐 | 공통 Artwork/Trace/Undo + 작품별 계산 주인 분리. 둘 중 어느 하나도 폐기하지 않음 | 기존 결정 해석; 마스터 정본에 사용자 의도와 충돌 기록 |
| ADR-02 CODE-NODE-Q | 수식 및 Worklet은 실재, arbitrary JS/WASM/GLSL executor 미완성 | typed IR→격리 sandbox 후보 별 측정 후 선택 | 보안/비용/배포·새 임의 코드 실행 방식 사용자 확인 필요 |
| ADR-03 Blender Python/라이선스 | bpy/MCP 실행 코드 사용, 초창기 clean-room 원칙 존재 | 원본 프로젝트는 읽기/사본 기반. 독립 구현과 외부 API 사용 공존; 재배포 법률·라이선스 별도 실증 | proprietary/GPL 포함 코드·배포 형태 확정 전 확인 |
| ADR-04 Shadow late | 최신 `a54467e3` 경계 적용 구현 존재 | 늦으면 기본 다음 경계 이월, 사용자가 언제나 취소·즉시 선택 가능(현재 코드 확인) | 과거 DL-069 정책과 최신 코드 비교해 기록 |
| ADR-05 외부 원본 쓰기 | 원본 보호·Undo 결정 존재, 일부 MCP에서 완전 transaction 아님 | 사본 기본, 원본 수정은 명시 승인·diff/rollback 필요 | 외부 파일 직접 수정은 세션별/작품별 승인 |
| ADR-06 Laya 및 특화 AI | 다중 유형 AI 방향 승인, 설치/모델 선택은 미승인 | 필요 작업 한정 후보 실험, 성능·비용·재현성 대조 후 도입 | 설치/다운로드/API 사용 별도 |
| ADR-07 Houdini/Unreal/Resolume | 역할 중복 제거 방향 승인 | 차별성이 생기는 실제 작품의 과제로 수직 slice 비교. 상시 실행 0 | 설치/계정/유료 기능/배포 권한 별도 |
| ADR-08 외부 프로젝트 자동 분석 | EPL-01 방향 사용자 승인, 세부 기술 제안 단계 | 허용된 원본을 사본에서 정적+동적 개입 실험. 내부 지식 도구 중복 신설 금지 | 사용자 데이터/저작권/클라우드 공유 범위 |
| ADR-09 저장 형식 | 현재 v3와 native 외부 앱 문서가 함께 존재 | 차이 보존하는 additive schema migration + upgrade copy; unknown 필드 보존 | 호환성 파손이 불가피할 때 사용자 확인 |
| ADR-10 UI 깊이와 기본 | Result/Structure 유지, 시각 디자인 전체 교체 방향 승인 | 기본은 짧은 조작, context-dependent expert panel, CSS/상태 독립 | 구조 변경/AI UI 무단 교체 금지 |
| ADR-11 시각 GPU/교환 | 현재 WebGL2+TD/Blender JPEG, Spout 후보 존재 | current stable path 유지, 성능 측정·라이선스/송신기 확인 후 GPU 전송 시험 | GPU API 전체 전환은 제안, 확정 아님 |
| ADR-12 오디오 정밀 동기 | AudioWorklet/Max/Live 다르게 실행 | frame/sample/beat clocks 별도, time mapping + 실제 IO 측정 | 네이티브 DSP/VST3/Link Audio 선택별 선행검증 |

**대기 상태를 코드가 삭제하는 이유로 사용하지 않는다.** 결정 전에도 readonly 분석, mock 테스트, source trace, 사본의 변형, 공개 공식 API 조사 같은 위험하지 않은 작업은 진행할 수 있다. 사용자의 미학적 선택이 필요한 사항은 과잉 구현 전에 실제 작품을 체험할 수 있는 선택지를 보여주되 그 선택을 사용자에게 강제하는 새 복잡한 설정 화면을 먼저 만들지 않는다.

## 27. 하지 말아야 할 ‘문서 완성’과 잘못된 업무 분담

- 101개 CW와 16개 PD의 체크박스를 일괄 `DONE`으로 수정하는 것.
- 마스터 플랜을 이 문서의 복사본으로 덮어쓰며 원문·기각·결정 ID 추적을 삭제하는 것.
- Claude가 구현한 결과를 동일한 Claude가 작성한 설명만 보고 승인하는 것. 독립 테스트/코드 검토/실사용 검증이 필요.
- AI가 화면을 보고 평가한 ‘아름답다’는 주장으로 algorithm correctness/원본 integrity/창작 가능성 판정하는 것.
- 복잡도를 줄인다며 깊은 코드/상태/관계를 숨기는 것; 또는 기능을 분리했다는 이유만으로 새 독립 엔진/DB/사용자 모드를 만드는 것.
- 외부 MCP 쓰기를 안전하다고 단정하고 임의 외부 파일 원본을 수정하는 것.
- 실제 자연 데이터를 seed MOCK 입력으로 대체하면서 ‘실제 자연 분석’을 완료라고 표시하는 것.
- 기존 사용자가 배제한 대안을 최적화·성능 명분으로 몰래 부활시키는 것.

---

# IX. 원문을 빠뜨리지 않기 위한 GitHub Source Map

## 28. 모든 개발 패킷 공통 필독 기준 [U]

**자체 선별한 요약만 읽지 마라.** 아래 주소는 출처를 찾아가는 진입점이며, 각 패킷은 `MASTER_SOURCE_CROSSWALK_20261107.md`가 지정한 *원문 일부/댓글/관련 파일/결정 ID*를 전문 확인해야 한다. 이 문서가 29개 archive/22장 사진/168댓글의 개별 내용을 대신하지 않는다.

1. [S-01] **GitHub repo**: https://github.com/ronarkim-max/creative-workstation (비공개, 해당 계정 권한 필요).
2. [S-02] **Product-First 마스터 플랜 / PR #61**: https://github.com/ronarkim-max/creative-workstation/pull/61 — 최신 PD-00~15, PD-08A, 101 CW, UAT-A/B/C, 정책.
3. [S-03] **실제 제품 코드 / PR #65**: https://github.com/ronarkim-max/creative-workstation/pull/65 — 실제 W1~W4·AI·외부 앱·UI·테스트, main 미병합.
4. [S-04] **P3~P7 아래쪽 의존 브랜치 / PR #63**: https://github.com/ronarkim-max/creative-workstation/pull/63 — 상태/실행기/창발적 입자·시간/포착·분기·AI.
5. [S-05] **마스터 실행 계획 원문**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_EXECUTION_PLAN_20261106.md
6. [S-06] **CW·PD별 원문 섹션 추적표**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_SOURCE_CROSSWALK_20261107.md
7. [S-07] **CW별 상세 source matrix**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/CW_SOURCE_ROUTING_MATRIX_20261107.md
8. [S-08] **제품 완성 청사진 W0~W6**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/PRODUCT_COMPLETION_BLUEPRINT_20261107.md
9. [S-09] **추가 발견 조건 GAP 44개**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_FOUND_REQUIREMENT_GAPS_20261107.md
10. [S-10] **90개 사용자 문장 단위 trace**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_INTERVIEW_90_ITEMS_TRACE_20261107.md
11. [S-11] **168개 GitHub 댓글 인벤토리**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_168_GITHUB_COMMENTS_TRACE_20261107.md
12. [S-12] **73개 결정 ID별 책임**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_DECISION_BY_DECISION_TRACE_20261107.md
13. [S-13] **전체 자료 원본 위치 인벤토리**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_GITHUB_SOURCE_INVENTORY_20261107.md
14. [S-14] **사용자 인터뷰·디자인 정본 #40**: https://github.com/ronarkim-max/creative-workstation/issues/40 — 본문과 17개 관련 댓글의 후속 정정.
15. [S-15] **프로젝트 철학**: https://github.com/ronarkim-max/creative-workstation/blob/main/docs/working/PROJECT_VISION.md
16. [S-16] **열린 자유/단순 UX**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md
17. [S-17] **전문 기술 연구·차용·변형 철학**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md
18. [S-18] **EPL-01 외부 원본 프로젝트 학습**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/EXTERNAL_PROJECT_PRINCIPLE_LEARNING_20261108.md
19. [S-19] **MCP·Tripo·vork 통합/권한 개편**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md
20. [S-20] **Ableton/Max 긴급 연동 상세**: https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/PD08A_ABLETON_MAX_INTEGRATION_20261107.md
21. [S-21] **최신 전수감사 및 20개 하위 결과표**: https://github.com/ronarkim-max/creative-workstation/blob/claude/pd-00-02-first-artwork/docs/working/GITHUB_FULL_AUDIT_20261108.md , `docs/working/audit-20261108/result01.md`~`result20.md`.
22. [S-22] **실제 구현 상태/실기기 로그**: https://github.com/ronarkim-max/creative-workstation/blob/claude/pd-00-02-first-artwork/docs/working/CURRENT_STATE.md
23. [S-23] **실제 Windows·전문 프로그램 시험목록**: https://github.com/ronarkim-max/creative-workstation/blob/claude/pd-00-02-first-artwork/docs/working/REAL_APP_CHECKLIST.md
24. [S-24] **판별/검사 체계**: https://github.com/ronarkim-max/creative-workstation/blob/claude/pd-00-02-first-artwork/docs/working/DEV_CHECKS.md
25. [S-25] **초기 Decision Log 원문**: `docs/archive/03_의사결정기록_연대기_채택보류폐기.md` (main, 정확한 기존 경로를 `MASTER_SOURCE_CROSSWALK`에서 열기).
26. [S-26] **외부 역할 중복 정리**: `docs/working/EXTERNAL_TOOL_ROLE_DEDUP_20261108.md` (master plan 브랜치; 실제 읽을 때 파일/링크 검증).
27. [S-27] **통합 UX 구상**: `docs/working/UX_V0_SPEC.md`, `CONCEPT_MAP.md`, `UCR_DESIGN_01.md`, `DESIGN_SYSTEM_V2_PD11.md`, 외부 UI 원본 이미지 22장(저장소의 실제 SHA 기록).
28. [S-28] **설계 계승**: `docs/working/DOMINO_001~` 및 각 Draft PR #54~59, archive 내 전문, #7 프로젝트 인계; 상태가 `PROPOSED`인 사항을 자동 사용자 승인으로 격상하지 않음.
29. [S-29] **최근 CI 실패 4d26252**: https://github.com/ronarkim-max/creative-workstation/actions/runs/42530649643 — Windows `electron.launch` 60s timeout.
30. [S-30] **최신 Shadow 구현 commit a54467e3**: https://github.com/ronarkim-max/creative-workstation/commit/a54467e3a2e97a2bc2b95d02e192b7a29bff8b7e

### 28.1 원문→패킷 대응(확장용)

| 핵심 출처 | 구현 패킷 | 반드시 비교할 개념 |
|---|---|---|
| S-02/05/06/07/08 | PK-00~20 전부 | PD 책임·구체 CW·정정·UAT |
| S-14/15/16/17 | PK-04~19 | 창작 자유/UX-SIMPLE-01/FRAG/CUT/MAP/AI 무단 변경 금지 |
| S-18 (EPL) | PK-14~17 | 파일원본→구조·상태·개입→Principle/Generator |
| S-19/20 | PK-02/03/13/18 | 외부 MCP/Live/Max/권한·비용·원본 안전 |
| S-21/22/23/24 | PK-01~20 | 코드로 됐는가/실기기 됐는가/남은 결함 |
| S-25/26/27/28 | PK-04/09/10/17/19 | 기각안/디자인/도미노/타이밍·실험·분기 |

## 29. 공식 기술자료 — 구현 판단과 근거를 연결하는 목록

각 자료는 2026-11-09 검색/검토 시점에 해당 출처가 제공한 기능·제약을 바탕으로 정리했다. 실제 프로젝트/앱 설치 버전별 호환은 **현장 재검증**해야 한다. 외부 API 문서의 샘플 코드는 참고이며 붙여넣기 사용/재배포 라이선스는 별도 확인한다.

- **[WEB-01] TouchDesigner Render Pick DAT** — https://docs.derivative.ca/Render_Pick_DAT : Render TOP의 geometry 표면을 픽셀 u/v에서 선택, geometry path/world position/normal/instance id 등의 출력. 일반 후처리 TOP의 모든 기여 원인을 직접 찾는 API가 아님. 적용: PK-07.
- **[WEB-02] Blender Object.ray_cast** — https://docs.blender.org/api/current/bpy.types.Object.html : evaluated geometry를 오브젝트 로컬 공간 ray로 탐색. 적용: PK-06.
- **[WEB-03] Blender Depsgraph** — https://docs.blender.org/api/5.3/bpy.types.Depsgraph.html : modifier/animation 평가된 값과 원본 datablock 차이, evaluated_get. 적용: PK-06/16.
- **[WEB-04] Cycling '74 Max JS Patcher** — https://docs.cycling74.com/apiref/js/patcher/ : apply/applydeep로 서브패처 구조 탐색. 런타임/저장 `.maxpat` 소스의 차이 고려. 적용: PK-15.
- **[WEB-05] TouchDesigner Syphon Spout In TOP** — https://docs.derivative.ca/Syphon_Spout_In_TOP : Windows 동일 컴퓨터 공유 텍스처 입력, GPU 제한/송신기 지원 확인. 적용: PK-02/05.
- **[WEB-06] MDN AudioWorkletProcessor.process** — https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletProcessor/process : 실시간 오디오 렌더 블록, 현재 128 프레임이나 고정 크기 가정 금지. 적용: PK-08/13.
- **[WEB-07] Derivative TD Troubleshooting** — https://docs.derivative.ca/Troubleshooting_in_TouchDesigner : Info CHOP/cook/bypass로 실제 계산·기여 조사, trigger callback이 원인을 직접 알려주지는 않음. 적용: PK-07/14/16.
- **[WEB-08] Blender Python threading and timers** — https://docs.blender.org/api/main/info_gotchas_threading.html 와 https://docs.blender.org/api/4.3/bpy.app.timers.html : `bpy` 비스레드 안전, 큐·메인 스레드 타이머의 안전한 실행. 적용: PK-02/16.
- **[WEB-09] Ableton Link features** — https://help.ableton.com/hc/en-us/articles/209776125-Link-features-and-functions-FAQ : tempo/beat/phase 동기, MIDI note/개별 오디오 데이터를 대체하지 않음. 적용: PK-03/04.
- **[WEB-10] Live API observer and overview** — https://docs.cycling74.com/reference/live.observer 와 https://docs.cycling74.com/userguide/m4l/live_api_overview/ : main thread/deferred notifications, spontaneous notification 안에서 Live Set 변경 제한. 적용: PK-03.
- **[WEB-11] Max gen~** — https://docs.cycling74.com/reference/gen~/ : signal DSP 생성, 내부 Gen patch compiled native routines. 재구현/직접 삽입의 라이선스와 host integration은 별개. 적용: PK-13/15.
- **[WEB-12] Electron security** — https://www.electronjs.org/docs/latest/tutorial/security : context isolation, node integration off, sandbox, IPC sender validation/CSP. 적용: PK-01/18.
- **[WEB-13] Playwright Electron launch** — https://playwright.dev/docs/api/class-electron : packaged Electron launch와 `nodeCliInspect` fuse timeout troubleshooting. 적용: PK-01.
- **[WEB-14] GitHub workflow logs** — https://docs.github.com/en/actions/how-tos/monitor-workflows/use-workflow-run-logs : 실패 job/step/log/artifact 근거 보존. 적용: PK-20.
- **[WEB-15] Ableton Live 12 Max for Live** — https://www.ableton.com/en/manual/max-for-live/ : Live API/Max for Live 기능 범위. 실제 Live edition/version의 가용 기능 확인. 적용: PK-03/15.
- **[WEB-16] Ableton Live 12 synchronization** — https://www.ableton.com/en/manual/synchronizing-with-link-tempo-follower-and-midi/ : 설치 버전에 따른 Link Audio 기능 등 최신 변경 확인. ‘모든 Link 장치가 audio를 보낸다’는 주장은 금지. 적용: PK-04/08.
- **[WEB-17] TouchDesigner Web Server DAT** — https://docs.derivative.ca/Web_Server_DAT : WebSocket/HTTP/바이너리 지원, 인증·보안 설정의 책임이 제작자에게 있음. 적용: PK-02/18.

---

# X. 실제 작업 인계 및 문서 지속 관리

## 30. Claude/Codex 작업 시작 메시지(복사해 사용)

> `ronarkim-max/creative-workstation`의 기존 모든 결정과 구현을 유지하면서 Creative Workstation의 실제 창작 완성도를 높인다. `CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md`를 개발 실행 지시로 읽고, 먼저 최신 `main`, PR #61(master plan), PR #65(actual implementation), `AGENTS.md`, `DECISIONS_CURRENT.md`, `MASTER_SOURCE_CROSSWALK_20261107.md`, Issue #40의 담당 원문·후속 댓글, `GITHUB_FULL_AUDIT_20261108.md`의 해당 조각을 확인해라. 문서에 `PROPOSED`로 적힌 세부 설계를 사용자 승인이라고 해석하지 마라. 이미 구현된 것은 다시 만들지 말고 SHA+실제 테스트로 검증해라. **최우선은 Result에서 실제 외부/내부 작품을 선택→원인·상태·시간 추적→해체→변형→다른 작품에 재조립하고 실제 영상/소리가 바뀌는 전체 사용자 경험**이다. 코드/실기기/원본/Undo/보안/성능을 검증하고 현 단계에서 필요한 작은 PK 단위로 구현하라. 문서 업데이트·테스트 수로 완료를 선언하지 마라. 외부 쓰기/설치/유료 API/main 병합은 원래 승인 경계를 지켜라. 사용자 의도에 어긋나거나 복잡도만 증가하는 새 엔진/모드를 만들지 말고 기존 graph/closure/branch/skill/AI executor의 공통 구조를 먼저 활용하라. 각 PK에 필요한 공식 레퍼런스와 부작용·반례를 조사하고, 작업 완료 시 실제 Result/PCM/frame/graph/AI/Undo/실기기 증거, 미완성/추정 및 다음 작은 패킷을 보고하라.`

### 30.1 모델·effort 선택 기준(운영 권고)

- **복합 아키텍처·기존 철학과 충돌·새 코드 실행기/외부 state 보존·AI 설계 검토**: 현재 연결 환경에서 신뢰 가능한 상위 추론 모델의 High 수준 노력도. 사용자 결정과 실제 테스트를 우선하고 모델 이름 자체로 품질을 가정하지 않음.
- **분리된 구현 패킷·국소적 버그·브리지 계측**: 비용 효율적인 코딩 모델의 Medium 수준 노력도, 테스트와 실제 증거가 필수.
- **독립 검증/반례 탐색**: 구현 담당과 다른 모델·세션에서 읽기 전용 리뷰. 상대방 요약을 근거로 통과 선언하지 않음.
- 현재 `AGENTS.md`의 Opus 최소 effort/모델 정책 등 **사용자 구체 결정은 이 일반 권고보다 우선**. 자동으로 Low로 강등하거나 사용자가 허락하지 않은 모델·유료 API 전환 금지.

## 31. 패킷 완료 보고서 샘플

```md
# PK-xx Completion / YYYY-MM-DD / branch / commit SHA
## User scenario performed
## Source read: GitHub path#section, issue/comment, version
## Changed files and why
## Code path: selection → executor → resulting signal → state → undo
## Evidence: source fixture/project, raw recording, rendered PCM/frames, screenshots, logs
## Tests: unit / browser / fake / real-app / human (PASS/FAIL/SKIP + exact environment)
## Permissions, external changes, original hashes, compensating steps
## Known limitations; no disguised MOCK; timing/latency/CPU measurements
## Philosophy fit: what new creative action became possible, what remained accessible
## Potential regressions / rejected alternatives checked
## Acceptance gate result and next smallest PK
```

**검증한 SHA 없이 `DONE` 불가.** 개발용 임시 스크린샷만 남기고 실제 프로젝트/소스가 누락되면 최종 인수 증거로 불충분. 작업 파일을 이전 사용자 원본 위에 덮어쓰지 않는다.

## 32. ‘이 문서만 보면 만들 수 있는가’에 대한 정확한 조건

이 문서는 **필요한 아키텍처·문제별 해결 방향·실행 데이터 계약·코드 위치·작업 순서·테스트·원문 참조를 제공하는 구현 정본**이다. 하지만 외부 프로그램 버전별 동작, 29개 archive와 168개 댓글의 모든 세부 정정, 사용자 제공 실제 프로젝트 원본·22개 UI 사진, 컴퓨터의 GPU/오디오 장치 특성까지 문서 한 파일로 대체하거나 현재 검증 완료로 단정하지 않는다.

따라서 개발자는 **이 문서를 단독 지시문으로 쓸 수 있지만**, 여기 적힌 `SOURCE GATE`가 명시한 담당 원문과 실제 코드를 읽고, 사용자의 새 정정·실기기 결과에 따라 국소적으로 설계를 업데이트해야 한다. 이것이 모든 요구를 놓치지 않기 위한 검증 가능한 방법이며 ‘더 긴 문서 하나가 모든 미래 문제를 자동 해결한다’는 주장보다 정확하다.

### 32.1 수정 원칙

1. **기존 결정 보존:** 원문 archive와 PR/issue 기록을 삭제하거나 수정하지 않는다. 최신 정정/새 설계는 링크와 supersedes 관계를 추가한다.
2. **상태와 구현 비교:** source of truth는 `APPROVED`, implementation/CI/human evidence는 별도 레지스터.
3. **작은 실제 결과:** 계획과 서류에 시간을 전부 쓰지 말고 사용자 작품 단위로 실제 코드를 만든다.
4. **복잡도 비용:** 새 기능·서비스·메뉴·엔진의 중복을 증명 없이 늘리지 않는다. 기존 closure/graph/skill/branch로 합치는 경우도 오디오 realtime·보안 별도 경계는 유지.
5. **창작 자유:** 새 알고리즘·결과 일부·시간 구조·분기를 다룰 수 있는 권한이 한 단계라도 줄면 제품 철학 회귀로 분류.
6. **정직한 한계:** 못 읽는 원본, 추정에 머문 인과, 미재현 상태, 가짜 모델, 미검증 실기기, 미확인 라이선스를 표시.

---

# XI. 최종 개발 완료 점검표

- [ ] UAT-A: AI 실제 모델이 빈 작품에서 새로운 다매체 작품을 만들고 코드/사용자 편집이 실제 결과를 바꾼다.
- [ ] UAT-B: Result에서 임의 영상·3D·오디오 현상을 선택하고 원인·상태·시간을 보며 실제 생성법을 뜯어 다른 작품에 이식한다.
- [ ] UAT-C: 기존 기능 목록에 없는 계산 원리·상호작용을 안전하게 작성하고 새로운 표현에 쓴다.
- [ ] UAT-D: 실제 Blender/TouchDesigner/Max/Live 연결 중지/실패/원본/Undo/재연결이 안전하다.
- [ ] UAT-EPL: 가져온 프로젝트의 알고리즘을 근거·개입 실험으로 이해해 재사용 가능한 능력으로 축적하고 다른 작품에 적용한다.
- [ ] UAT-F: 핵심 창작 행동의 단순한 UX와 언제든 접근 가능한 전문 편집 깊이를 동시에 갖춘다.
- [ ] 외부 앱/내부 엔진의 역할·중복 계산·시간/지연·권한/효과를 실제 사용자 작품에서 검증한다.
- [ ] 각 기능은 문서/코드/자동시험/실기기/사용자 수용을 서로 다른 등급으로 기록한다.
- [ ] Windows 배포본·비용/보안/제3자 권리·복구 및 장기 실행을 통과한다.
- [ ] 모든 PD/CW/Gap/DL에는 source map 연결·구현 상태·기각/미승인·진행 결과가 남는다. **완료할 수 없는 조건을 침묵으로 지우지 않는다.**

**한 문장으로 판정:** **‘새로운 것을 만들 수 있는가’와 ‘만들어진 것의 실제 발생 원리까지 자유롭게 뜯고 다시 창작할 수 있는가’를 동시에 충족해야 이 워크스테이션이 완성이다.**