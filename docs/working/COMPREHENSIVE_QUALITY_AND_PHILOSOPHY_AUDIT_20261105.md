# Creative Workstation — 종합 품질·구현 완성도·개발 철학 적합성 감사 및 수정 실행 명세

- **문서 ID:** CW-AUDIT-20261105
- **작성일:** 2026-11-05 (KST)
- **상태:** 독립 읽기 감사 + 이전 두 차례 감사 통합 + 최신 브랜치 변경 반영. **수정 완료 보고서가 아님.**
- **대상 저장소:** [ronarkim-max/creative-workstation](https://github.com/ronarkim-max/creative-workstation) (비공개)
- **비교 기준:** main = 45123624ee8b291c97b4b1ad49cd67223baa4c39; claude/loop-b = ec2e46d79ebe30ecbd0dd4fb5c9297552acee916; claude/loop-c = eebff6708372fc1fe8a847b4f4046e03f4ffbdbe (2026-11-05 재확인 당시)
- **관련 PR:** [#43 외부 프로그램·창작 루프](https://github.com/ronarkim-max/creative-workstation/pull/43) (Draft/미병합), [#48 AI-PRO-01](https://github.com/ronarkim-max/creative-workstation/pull/48) (Draft/미병합), [#49 전문 기술 차용·재발명 철학](https://github.com/ronarkim-max/creative-workstation/pull/49) (Draft/미병합)
- **관련 설계·이슈:** [#39](https://github.com/ronarkim-max/creative-workstation/issues/39), [#40](https://github.com/ronarkim-max/creative-workstation/issues/40), [#43](https://github.com/ronarkim-max/creative-workstation/issues/43), [#44](https://github.com/ronarkim-max/creative-workstation/issues/44), [#45](https://github.com/ronarkim-max/creative-workstation/issues/45), [#46](https://github.com/ronarkim-max/creative-workstation/issues/46), [#47](https://github.com/ronarkim-max/creative-workstation/issues/47) (해당 번호에 이슈와 PR이 함께 존재하는 경우 문맥상 분명히 구별)
- **적용 원칙:** 이 문서는 이미 승인된 결정을 변경·대체하거나 신규 기술·비용·권한·main 병합을 승인하지 않는다. 특히 다른 작업 브랜치의 진행 상황을 임의로 덮어쓰지 않는다.

---

## 0. 문서의 사용법·진실성·판정 규칙

이 문서는 두 번의 감사 내용을 모두 보존한다.

1. **구현 완성도·코드 품질 감사:** 버그, 구현 중 건너뛴 부분, 데이터 손실, 통합 결함, 검증 부족, 운영·CI, UI, 추가 기능 및 제품 완성도.
2. **창작 철학·설계 이념 감사:** AI-native 독립 다매체 창작, 새로운 창작 방법, 열린 창작 단위, 무목적 급진 실험, 결과↔실제 원리, 인간 주도권, AI의 전문 기술 구현, 실시간성 및 최소 복잡성.

### 상태 용어를 혼동하지 않는다

- **확인된 결함 (DEFECT):** 읽은 코드의 작동 순서·인터페이스 계약에 의해 문제 경로가 직접 확인됨. 재현 테스트까지 실행했다는 뜻은 아니다.
- **구조적 위험 (ARCH-RISK):** 지금 단계에서는 실용적이지만 최종 설계로 굳히면 철학 또는 확장성에 충돌할 가능성이 큼.
- **미구현 (GAP):** 승인된 방향의 일부가 아직 없음. 미구현을 곧바로 잘못된 설계로 단정하지 않는다.
- **의미 불일치 (SEMANTIC):** UI·문서의 표현이 실제 재현·처리·원인 추적 능력보다 강하거나, 서로 다른 보증 수준을 혼동함.
- **양호·유지 (ALIGNED):** 현재 설계가 승인 철학을 보존하거나 적절한 기초를 제공함.
- **제안 (PROPOSED):** 감사자가 권장하는 수정이며, 사용자의 새로운 승인과 이미 확정된 설계는 다르다.
- **테스트 구분:** 코드 검사 / 가짜 SDK 또는 mock / 실제 TCP·UDP 루프백 / 브라우저 Playwright / Electron / 실제 Windows TD·Blender·Max / 실제 오디오 출력·장치·공연을 서로 다른 증거 등급으로 기록한다.

**감사 범위의 한계:** GitHub 소스·저장소 문서·PR·일부 이슈를 검토했다. 이 감사 세션에서 클론 빌드, 전체 테스트 실행, Windows 패키징, 실제 TD·Blender·Max·오디오 하드웨어 시험, 모든 파일의 한 줄씩 완전 검증을 시행하지 않았다. 아래의 테스트 개수는 저장소의 자가 기록이며 독립 재실행 증거가 아니다. 특정 소스 경로·줄·상태는 이후 다른 브랜치 커밋으로 달라질 수 있으므로 작업 패킷 착수 전에 재검증한다.

### 우선순위

| 등급 | 의미 |
|---|---|
| **P0** | 사용자 작품의 유실·손상, 실제 적용과 기록의 불일치, 거짓 성공 표시처럼 계속 개발할수록 위험이 누적되는 사안 |
| **P1** | 핵심 창작 가능성·아키텍처·실사용 연결·재현성·검증이 막히는 사안 |
| **P2** | 기능 확장·UX·성능·운영 완성도 중 중기적으로 중요한 사안 |
| **P3** | 제품화 범위 또는 후순위 확장. 성능·철학상 실제 효익 확인 후 결정 |

---

## 1. 반드시 보존할 제품 철학과 기존 확정 결정

### 1.1 존재 이유

인간의 예술적 상상력을 기술 숙련·기성 도구의 기능·매체의 경계에서 해방한다. 음악·영상·3D·빛·공간·센서가 하나의 편집 가능한 작품에서 자유롭게 상호작용한다. 인간은 관찰·상상·해석·선택·정밀 직접 조작의 주체이고, AI는 새로운 생성 규칙·알고리즘·DSP·GPU 도구·UI·스킬을 연구·구현·검증하며 계산적으로 낯선 결과도 제안한다. **Max/TouchDesigner/Blender를 한곳에서 조작하는 편리한 래퍼의 제작이 최종 목표가 아니다.**

### 1.2 양립해야 하는, 서로 대신할 수 없는 원칙

1. **무목적·급진적 실험과 의도 중심 작품 발전은 독립적인 병렬 흐름.** 자유 실험에서 사용자 취향·시장성·일률적 미학 점수로 탐색을 강제 수렴하지 않는다. 실험은 단순 난수화와 다르다.
2. **결과 중심 시작 + 깊은 구조 접근.** 말·그림·소리·물체·움직임·자연 신호·특정 구간·코드·실행 불가능한 구상 등 모든 입구를 허용한다. 창작 절차를 고정한 마법사 방식으로 강제하지 않는다.
3. **포착→원인 조사→해체·변형→다매체 재결합→재발견.** 순서는 예시이며 강제가 아니다. 실제 생성 코드·연결·상태·피드백·자원·조건부 사건·원인 후보까지 추적하고 정확히 알 수 없는 것은 추정·근사로 표시한다.
4. **Composability.** 사용자가 직접 또는 AI와 함께 새로운 종류의 조각, 규칙, 관계, 포트, 바인딩, 상태를 만들고 자유롭게 결합할 수 있어야 한다. 실행 불가능한 설계도 편집용 문서로는 보존할 수 있어야 하며 몰래 단순화하지 않는다.
5. **인간의 통제권·원본 보호.** 작게 안전한 변경은 설정에 따라 즉시, 큰 구조적 변경은 승인, 자유 실험에서는 더 즉각적일 수 있지만 변경 이력·복구·영향범위는 보존한다. 사용자 허락 없이 원본·외부 장치·실제 작품을 파괴하지 않는다.
6. **내부 엔진의 독립성 + 외부 전문 기술의 적극적 이용.** 기존의 알고리즘·라이브러리·프로세스·UI를 공식 문헌과 실제 동작으로 연구하고 연결·차용·변형·독립 재구현·새 발명을 선택한다. 외부 프로그램의 고정 작업 모델을 우리 표현 가능성의 천장으로 만들지 않는다. 라이선스·특허·배포·출처를 검토한다.
7. **매체 동등성.** 음악→영상 후행 반응이라는 단방향 경로를 기본 법칙으로 고정하지 않는다. 상호 모듈레이션·되먹임·충돌·공진과 임의 방향 영향이 가능해야 한다.
8. **실시간·시간·성능 인식.** 사람의 노브/센서 이벤트 fast path와 큰 그래프·코드 변경 준비를 분리한다. 적용 시점, 장치 지연·실측 보정, GPU/CPU 복사·오디오 xrun·프레임 미스, 선택적 최적화의 의미 보존을 고려한다.
9. **GUI/CLI/API/AI가 동일한 작품 원본을 다루어야 함.** 구조화된 계획·dry-run·실행·상태·검증·Undo·스키마 탐색을 재사용한다. AI는 숙련 사용자처럼 원본을 이해·수정하되 단순 UI 자동 클릭이 능력의 상한이 되어서는 안 된다.
10. **무제한의 표현 가능성 + 최소한의 조작 복잡성.** 새로운 개념마다 엔진·패널·서비스·DB를 추가하지 않고 공통 그래프/Fragment/Trace/Library/Skill 계약부터 재사용. 쉬운 UI가 숨은 정밀도 손실·블랙박스화를 정당화하지 않는다.

### 1.3 다시 사용자에게 물으면 안 되는 확정 사항

- Issue #40의 22라운드 사용자 요구 및 CUT-01/D 정밀화, TRAJ-01/02, Replay Contract, 경계 궤적·기록·gap 정책, FRAG-01, UX-SIMPLE-01, MAP-01/02, LOOP-01, TYPE-01, STATE-01, BRANCH-01, BIND-01, CAP-01, CUT-02 등 **승인된 방향은 이미 확정**. 구현 완료와 혼동하지 않는다.
- CAP-01 기본은 **화면에서 물체를 선택해 실제 움직임과 생성 규칙을 뜯는 행위**. 시간 구간 통째 잡기는 우클릭 보조.
- VISUAL-01-Q **A안 승인**: 실제 TD OP·Blender 물체/모디파이어를 고르고 뜯고 꽂고 분기. LIB-EXT 포함.
- TD-WRITE **안전장치 포함 승인**: 전용 TD COMP·Blender 컬렉션 사용, 원래 OP/물체 보호, 기존 값 기록, expression 기본 잠금.
- AUTO-PIC 유지, E4 결과 화면 **2안 몰입**, 구조 화면 **2안 넓게**, 사람 설정값 기억. VISUAL-01 실제 외부 화면 먼저 확인 후 MOCK 제거. main 병합은 Windows 실앱 확인 후.
- **COMBINE-01의 의도:** 앱 UI가 두 화면을 CSS로 겹친 것을 최종 다매체 결합이라 부르지 않는다. 실제 프로그램이 데이터·구조로 연결되어 만들어 낸 하나의 결과를 원한다.
- Laya는 로컬 AI 우선 **후보**이지 확정 설치·채택 아님. 전체 native 엔진 구현 스택·정량 SLA 및 일부 상세 추출 UI는 여전히 설계·검증 대상.
- 사용자 요청은 무엇을 만들고 싶은지 중심으로 받고, Claude·Codex가 구현 방식을 전문적으로 선택하고 근거 기록. 창작 가능성이 줄거나 늘고, 철학 충돌·비가역·안전·main 병합 문제가 있을 때만 추가 확인.

**정본 참고:** [PROJECT_VISION](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-b/docs/working/PROJECT_VISION.md), [DECISIONS_CURRENT](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/DECISIONS_CURRENT.md), [DESIGN_CLAUDE](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/DESIGN_CLAUDE_20261103.md), [AGENTS](https://github.com/ronarkim-max/creative-workstation/blob/main/AGENTS.md), [철학 확장 PR #49](https://github.com/ronarkim-max/creative-workstation/pull/49).

---

## 2. 최신 구현 상태: 오래된 피드백을 그대로 복사하지 말 것

| 영역 | 근거로 확인한 진전 | 아직 확인되지 않은 것/잘못 주장하지 말 것 |
|---|---|---|
| 프로토타입 | main에 UI28+Connect-010이 병합됨. Result/Structure, Dock, 문서·명령·Undo 기반, 라이브러리/실험 UI 있음 | 최신 외부 연동과 오디오가 main에 이미 병합된 것은 아님 |
| 외부 연결 | PR #43/loop-b에 TD/Blender/Max 브리지, 실제 프레임 수신, 일부 구조 조회·값 쓰기·조각·복사본·양방향 신호 | 전체 API 호환, 임의 사용자 작품 전체 왕복, 모든 변경 실제 ACK, Windows 모든 실앱 E2E |
| 실제 영상 결합 | Blender 프레임→앱→TD Script TOP→Composite TOP→TD out_picture의 **실제 데이터 전달 코드가 존재**. UI CSS 합성도 보조 기능으로 존재 | 소스 코드가 있다고 실제 Windows TD 버전·모든 픽셀·프레임·재연결에서 E2E 성공했다고 말할 수 없음. 범용 typed media graph도 아직 아님 |
| 실제 소리 | **새 loop-c에서 Web Audio FM 실제 오디오 생성 추가**. 결과에 연결된 FM 노드별 보이스, 합성·리미터·분석기, 사용자 활성화가 구현됨. 현재 기본 최대 8 voice | 범용 오디오 DSP 엔진·ASIO·장치/채널·sample-accurate timing·임의 오디오 노드 실행·실스피커 청감/Windows 실기 측정·믹싱 정책 확정 아님 |
| 포착·해체·부분 채택 | 외부 OP·Blender 속성, 움직임, 장면 붙이기, 일부 규칙 붙이기, 3-way pull 병합 등 점진 구현 | 모든 외부 상태/피드백/입력 replay, 완전한 closure, 원인 검증, 외부 간 부분 채택은 별개 |
| 디자인 | 22개 레퍼런스 PNG가 별도 브랜치에 존재. E3/E4 설계·선택과 브랜치 반영 진행 | 전 화면 실제 DPI/Windows·멀티모니터/접근성 검증 완료 아님 |
| AI | 기존 Ollama 등 로컬 AI 연결, 좁은 수치·매핑 제안. PR #48에 AI-PRO-01 설계 기록 | 범용 inspect→plan→apply→observe→verify→repair 수행하는 전문가급 제품 AI 완성 아님 |
| 품질 기록 | loop-c CURRENT_STATE 자가 기록: 단위 442, Playwright e2e 63 등. loop-b 상태 문서에는 데스크톱 31 수준의 검사 기록 | 감사자가 테스트 재실행한 수가 아님. 실제 앱 통합·장시간·성능·사용자 워크플로 결과와 구분 |
| 운영 | GitHub Actions 워크플로 실행 조회 당시 **0회**. main 보호 false. 여러 오래된 Draft PR과 상태 문서가 존재 | 자동 CI/브랜치 보호/릴리스 게이트가 갖춰졌다고 추정 금지 |

**새 오디오 반영은 특히 중요하다.** 이전 감사의 “실제 소리 엔진이 없다”는 표현은 loop-c에 대해서는 더 이상 유효하지 않다. 정확한 현재 결론은 **제한적인 실제 Web Audio FM 수직 슬라이스는 생겼지만, 독립 다매체 실행 엔진과 전문 오디오 경로는 아직 확장·검증해야 한다**는 것이다.

### 현재 코드 수준에서 긍정적으로 유지할 것

- 모델·화면 배치·작업공간 분리와 명령/Undo 기반, 구조 검증과 실행 가능성 판정 분리.
- 실행 불가 그래프를 자동 삭제하지 않는 보수적인 모델.
- Mock과 실제 실행을 구분하려는 명시적 라벨.
- Result ↔ Structure 선택·강조와 직접 속성 조작, Context AI/Dock, 초깃값을 사용자에게 강요하지 않는 빈 시작.
- 전용 COMP/Collection 생성, expression 보호, 원본 수정 범위 제한.
- 결과 단계 썸네일 및 제한적 구조 조회, 외부 데이터 수신과 실제 TD 합성의 구별.
- 버전의 3-way 비교·충돌 시 원래 유지·Undo 1회·부분 채택 일부 구현.
- 오디오 출력의 명시적 활성화, 게인 제한·부드러운 변화·리미터.
- 기술 차용과 원리 이해, 라이선스 및 새 창작 행위 평가를 강조하는 PR #49 방향.

---

## 3. 통합 결함·격차 레지스터

**읽는 방법:** 각 ID는 개발 티켓 후보이다. P0는 즉시, P1은 제품 핵심 경로, P2는 중기, P3는 확장. 각 항목의 “최소 수정”과 “근본 해결”을 구별한다.

| ID | 우선 | 판정 | 항목 | 핵심 근거 |
|---|---|---|---|---|
| Q-01 | P0 | DEFECT | 외부 쓰기 명령의 실제 적용 ACK 부재 | desktop/connections.cjs 명령 전송 |
| Q-02 | P0 | DEFECT | 외부 Undo/Redo 이력이 외부 실행보다 먼저 이동 | app/src/app/external-edits.ts |
| Q-03 | P0 | DEFECT/RISK | 수동 JSON 다운로드 중심 저장, 변경 보호·복구 부재 | app/src/app/App.tsx |
| Q-04 | P0 | SEMANTIC | 포착·과거 시점에서 복원의 보증 수준 혼동 | loop/capture.ts, loop/branch.ts |
| Q-05 | P1 | GAP | 통일된 지속 저장·내구성 있는 라이브러리/자산 | loop/library.ts |
| Q-06 | P1 | GAP | typed 작품 그래프와 실제 렌더/연산 불일치 | loop/start.ts, app/result-stage.tsx |
| Q-07 | P1 | ARCH-RISK | 내부 composition과 외부 links의 이중 실행 의미 | model/types.ts, app/links-doc.ts |
| Q-08 | P1 | GAP | 범용 매체 결합·실행 가능한 외부 영상/제어 브리지 | picture-mix.ts, integrations/* |
| Q-09 | P1 | GAP | 실제 TD·Blender·Max 버전에서 E2E/Windows 검증 부족 | integrations/README.md, PR #43 |
| Q-10 | P1 | GAP | 실제 원인/효과/상태까지 포함한 Closure 추출·이식 | external-fragment.ts |
| Q-11 | P1 | GAP | 분기/부분 채택의 외부 상태·의존성·충돌 보증 | branch.ts, merge.ts |
| Q-12 | P1 | GAP | 급진적 실험의 원리 다양성과 의도 발전 분리 | loop/start.ts |
| Q-13 | P1 | GAP | AI 전문 도구 제작·검증·스킬·반복 수정 | app/connections.ts, PR #48 |
| Q-14 | P1 | GAP | GUI/API/CLI/AI 공통 원본·명령·검증 경로 | model/commands.ts, 제품 공개 경계 |
| Q-15 | P1 | GAP | 실시간 fast path, shadow runtime, clock·latency·PERF-01 | model/execution.ts, 각 브리지 |
| Q-16 | P1 | GAP | 실제 오디오 전문성·장치·멀티채널·매체 동등성 | loop-c audio-engine.ts, loop/fm.ts |
| Q-17 | P1 | GAP | CI/릴리스 품질 게이트, PR 상태·브랜치 규칙 | Actions/branches 조회 |
| Q-18 | P1 | RISK | 외부 코드·식·스크립트·로컬 포트 신뢰 경계 | TD/Blender bridge, Electron |
| Q-19 | P1 | SEMANTIC | stub/mock·루프백·실앱 검증 혼동 | CURRENT_STATE/PR README |
| Q-20 | P2 | RISK | 단순 화면 결과와 실제 구조 선택/원인 탐색 연결 한계 | ResultStage, td-structure-view |
| Q-21 | P2 | GAP | UI 디테일·패널 상태·고 DPI·접근성·멀티모니터 | E4, Issue #45/#47 |
| Q-22 | P2 | RISK | 연결 상태·시간·에코·실패 재연결 정합성 | route-runner.ts, use-external-link.ts |
| Q-23 | P2 | GAP | 장시간 성능·프레임 인코딩·백프레셔·자원 상한 | TD saveByteArray, TCP/UDP |
| Q-24 | P2 | GAP | 실제 공연·전시·입력장치·MIDI/Link/센서 워크플로 | PLAN, USER_REQUIREMENTS_INTERVIEW |
| Q-25 | P2 | RISK | 기능마다 별도 상태·저장/매체별 코드 중복 증가 | links-doc.ts, external-history.ts 등 |
| Q-26 | P2 | GAP | 라이선스·외부 전문 기술 차용의 실증과 배포 검토 | PR #49, 브리지/SDK |
| Q-27 | P2 | GAP | 기존 도구 조합과 차별성의 계량 검증 | PROJECT_VISION |
| Q-28 | P2 | RISK | 승인·구현·검증·PR 상태의 오래된 설명 충돌 | DECISIONS_CURRENT, PR/Docs |
| Q-29 | P2 | RISK | 라이브러리·외부 조각 임의 크기 제한의 영구 고착 | MAX_ITEMS, MAX_EXTERNAL_OPS |
| Q-30 | P3 | GAP | 완성된 제품 UX·배포·다중 OS·라이브 운영 모드 | ROADMAP/PLAN |

---

## 4. P0: 작품 보전·정합성·진실성 (최우선 패킷)

### Q-01 — 외부 명령이 실제로 적용됐는지 확인할 수 없음

- **현재 사실:** desktop/connections.cjs의 외부 Picture Server 명령 전송은 TCP 소켓에 명령을 쓸 수 있는지를 기준으로 성공을 반환한다. app/src/app/external-edits.ts는 “sent”를 받으면 변경 히스토리를 기록한다. 네트워크 전송/버퍼 반영은 TD/Blender가 실제 파라미터를 받아 수정하고 새 값을 확인했다는 뜻이 아니다.
- **왜 문제인가:** 끊김, 앱 내부 예외, 지원하지 않는 OP/파라미터, 메시지 파싱 실패, 중복 전송에서 화면과 기록이 갈라진다. 사용자가 잘못된 성공을 믿고 다음 작업을 진행하면 되돌리기 어렵다.
- **최소 수정:** UI 상태를 전송/확인 대기/적용 확인/실패/결과 불명으로 분리하고, 실제 확인 전에는 “성공”·“되돌림 완료”를 표시하지 않는다.
- **근본 해결:** 명령 ID, 대상 세션 ID, 대상 revision, readSet/writeSet, 실행 결과(accepted/applied/rejected/unknown), 필요 시 읽기 재확인, 멱등성 키, 제한된 재시도 정책, reconnect 시 snapshot reconciliation. 명령 로그와 실제 외부 효과가 일치해야 한다.
- **검증:** 정상 적용 ACK; 대상이 거부한 ACK; 명령 전송 후 연결 끊김; 중복 메시지; 재시작 후 재송신; 잘못된 세션/옛 revision; 병렬 명령 충돌. 실제 TD·Blender에서 값·노드가 변경됐는지 다시 읽어 확인. UNKNOWN이면 자동 성공 처리 금지.
- **완료:** 외부 적용 성공을 표시한 모든 명령에는 연결된 실제 실행 증거가 존재하고, 실패 및 결과 불명은 별도로 복구할 수 있음.
- **소스:** [connections.cjs](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/desktop/connections.cjs), [external-edits.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/external-edits.ts).

### Q-02 — 외부 Undo/Redo가 실패해도 히스토리가 이동함

- **현재 사실:** makeUnifiedUndo()의 외부 Undo/Redo는 externalHistory.undo/redo를 먼저 호출하고 비동기 send 결과를 기다리지 않는다. 실패 시 오류 알림만 가능하며 이미 이동한 내부 이력과 외부 프로그램 상태가 불일치할 수 있다.
- **최소 수정:** Undo/Redo pending 동안 동일 대상 명령 직렬화, 외부 ACK 이후 히스토리 확정; 실패는 이력에 남기고 복구/재시도 제공.
- **근본 해결:** command journal 상태기계(prepare→send→applied→commit / rejected / unknown), 명령 및 inverse의 revision precondition, 외부 side effect에 대한 compensating action, 재연결 reconciliation. 원본/분기·앱/외부 실행 순서도 하나의 audit trail에 남긴다.
- **검증:** Undo 대상이 삭제된 경우, 세션 교체, 재연결, 두 번 빠르게 클릭, Redo 중 Undo, 원본과 외부 이력 시계순 섞임, 앱이 ACK 직전에 죽는 경우. **복구 불가능하면 불가능하다고 표시**.
- **완료:** 앱의 Undo 성공 상태와 실제 외부 작품 상태가 일치함. 불확정 상태에서는 새 명령이 조용히 앞지르지 않음.

### Q-03 — 수동 저장·작품 교체 시 작업 유실 위험

- **현재 사실:** app/src/app/App.tsx의 save는 Blob 생성 후 JSON 파일 다운로드. load 및 replaceWork는 별도 DocumentStore를 만들어 현재 작업을 대체한다. 저장되지 않은 변경을 내구성 있게 보전하는 자동 저장/dirty guard/비정상 종료 복원 계약이 없다. load는 2MB 제한을 적용한다.
- **최소 수정:** dirty state, 파일 열기/새로 시작/다시 굴리기/종료 전 변경 보호 확인, 명시적 저장 상태, 기존 데이터 내보내기/가져오기 회귀 검사.
- **근본 해결:** 프로젝트 식별자 기반 지속 저장, 체크포인트 + append-only 작업 기록, 원자적 파일 교체 및 무결성 검사, 충돌·마이그레이션, 세션 crash recovery, 가용 공간/쿼터 오류. 별도 라이브러리·외부 연결 의존성도 일관되게 복구하도록 설계.
- **검증:** 저장하지 않은 수십 번 편집 후 앱 강제 종료, 새 프로젝트 생성 중 종료, 손상된 JSON/옛 schema/큰 프로젝트, 라이브러리 저장 실패, 버전·분기·작품 전환, Windows 재실행. 예전 v2 문서 round trip.
- **완료:** 사용자가 “저장했다/복구했다”는 의미를 신뢰할 수 있고, 새 시작·읽기 작업으로 기존 작업이 예고 없이 유실되지 않음.
- **소스:** [App.tsx](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/App.tsx).

### Q-04 — 포착·재생과 실제 원인/상태 복원의 의미 불일치

- **현재 사실:** loop/capture.ts는 시간, 바람·속도 샘플 및 **잡는 시점의 projectJson**을 CaptureRecord에 저장한다. loop/branch.ts는 그 기록을 새 버전의 구조로 사용한다. TraceRecorder는 제한된 값/위상/revision을 메모리 링버퍼로 기록한다. 외부 TD/Blender에서는 일부 OP·속성 순간값 기록이 있으나 엔진의 모든 상태·피드백 버퍼·외부 입력을 보존하지 않는다.
- **왜 문제인가:** 과거 구간 중간에 구조가 바뀌었거나 비결정적·상태적 실행이 있었다면 현재 방식으로 그 순간을 동일하게 재현했다고 말할 수 없다. 예술가가 포착한 현상을 “왜 발생했는지” 조사할 때 잘못된 원인을 제시할 수 있다.
- **최소 수정:** 화면과 메타데이터에 관찰값 기록/구조 스냅샷/입력 재생/실행 상태 복원/결정적 replay/근사 재구성을 명확히 나누고 능력을 넘는 보증 문장을 수정한다.
- **근본 해결:** Revision-indexed graph snapshots + event/input log + state checkpoints + resource/seed/timebase manifest + gap/희소화/정확도 레이블 + 검증 가능한 replay contract. 구조에서 포착한 선택·Interface/Bindings/Lineage 및 Trace/Evidence를 별도 참조로 관리한다.
- **검증:** 포착 도중 연결 변경, Delay·피드백·난수/시간 의존성, 드롭 프레임, 장치 중단, 이전 상태 반영, 사용자 원본과 분기 결과 비교. Exact/Equivalent/Diverged/Unknown 등을 측정 기반으로만 표시.
- **완료:** 원본이 재현 가능하지 않은 경우에도 편집 가능성을 보존하고, “추정 재구성”을 실제 복원으로 속이지 않음.
- **소스:** [capture.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/capture.ts), [branch.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/branch.ts), [trace.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/trace.ts).

---

## 5. P1: 실제 창작 능력을 가로막는 주요 설계·구현 격차

### Q-05 / Q-29 — 라이브러리가 임시 저장 수준이며 창작 자산 규모가 제한됨

- **증거:** loop/library.ts는 localStorage의 cw.library.v1에 JSON 기록. capture 최대 200개, external 최대 200개. 잘못 읽거나 예외가 나면 빈 라이브러리를 반환하는 경로가 있으며, 꽉 차면 삭제 후 재시도를 요구한다. 외부 조각은 MAX_EXTERNAL_OPS=120, 썸네일 최대 64KiB, 1회 TD snapshot 최대 수 등의 상한이 있다.
- **문제:** 사용자의 발견·조각·원리·작품 라이브러리를 장기적인 창작 기억으로 다루기에는 복구·이식·대용량 아티팩트·종속성 관리가 부족하다. 조용한 빈 반환은 손상 탐지/구조 보전과 어긋날 수 있다.
- **개선:** 데이터베이스 + content-addressed blob/asset store, 참조 무결성·버전 마이그레이션·증분 백업·내보내기·외부 원본/플러그인 의존성 명세. 상한은 안전상 필요한 이유와 처리 경로를 문서화하고 사용자 창작 종류의 영구 상한으로 고착시키지 않는다.
- **완료:** 많은 자산, 파일 복구·이동·버전 업그레이드, 손상 항목 격리, 라이브러리 검색과 프로젝트 간 조각 재사용이 가능.

### Q-06 — 화면에 보이는 그래프가 실제 결과를 완전히 계산하지 않음

- **증거:** loop/start.ts는 Mapper/Delay 노드를 구조에 삽입하지만 Mock Result는 고정된 기본 node ID를 토대로 파생된다. app/result-stage.tsx·app/view.ts는 일부 정해진 경로에서만 파라미터와 움직임을 읽는다. model/execution.ts는 **구조적 실행 가능성의 Mock 판정**이며 실제 DSP/GPU 스케줄러가 아니다.
- **결과:** 사용자가 구조를 바꾸어도 결과에 반영되지 않는 경우가 생기며, “구조를 직접 수정하면 해당 원인이 바뀐다”는 철학을 충족하지 못한다.
- **새 진전:** loop-c의 audio-engine.ts와 loop/fm.ts에서 **결과에 연결된 FM 노드**가 실제 소리를 내는 좁은 수직 슬라이스가 구현됐다. 이를 삭제하거나 “전혀 실행 불가”로 되돌려 말하지 않는다.
- **개선:** 타입/상태/시간/의존성 의미가 정의된 공통 IR/실행계획에서 각 전문 executor(Web Audio 임시 경로, 향후 RT DSP·GPU·외부 앱)를 구동. 그래프 연결 변경→실제 출력 변화→GUI/CLI 동일 결과를 end-to-end로 검증.
- **완료:** 새로운 임의 노드를 추가·연결·우회해도 지원된 연산은 실제 출력이 의미대로 바뀌며, 지원하지 않는 연산은 명확한 미지원 오류를 표시한다.

### Q-07 — 작품의 공통 모델과 외부 연결 목록이 별도로 분화될 위험

- **증거:** Project.composition과 Project.links(외부 TD→Blender routes, mix, blenderToTd)는 서로 다른 구조. LINKS-DOC는 빠른 저장/Undo를 위한 **임시 선택(ASSUMPTION)**으로 문서화되어 있다.
- **중요 구별:** 당장 links를 만들었다고 철학 위반은 아니다. 최종적으로 공통 의존성·타입·상태·시간·캡처·변경 영향 분석에서 외부 신호 경로가 빠지는 것이 위험이다.
- **개선:** 외부 TD/Blender/Max를 실행 capability/노드/포트 또는 참조 가능한 binding으로 모델링할 계약을 설계한다. 필요하다면 기존 links를 이전 버전 호환 뷰/표시 형식으로 유지하되 canonical 실행 의미는 하나로 만든다. 분리된 프로세스·전문 실행기는 유지 가능.
- **완료:** TD 값→Blender 물체→TD 영상→우리 오디오 출력 등 실제 인과 관계를 하나의 작품 구조에서 추적·부분 채택·Undo·복원한다.

### Q-08 — Blender→TD 실제 결합은 진전됐으나 범용 실행 관계는 아님

- **증거:** desktop/connections.cjs의 CWB1 forwarding, integrations/touchdesigner_setup.py의 from_blender Script TOP → Composite TOP → out_picture 경로가 있다. 이것은 **CSS mix-blend-mode로 화면 두 장 겹치기만 하는 것과 다르다.** app/src/loop/picture-mix.ts의 CSS 레이어는 보조 프리뷰 기능.
- **남은 문제:** 경로가 특정 전용 TD 네트워크·RGBA 프레임과 소수 control 채널에 특화. 영상/오디오/이벤트/3D/센서의 타입·시간·단위 변환, GPU zero-copy 가능성, 책임 있는 실패 처리, 양방향 feedback, 사용자 임의 TD 파일 구성을 포괄하지 않는다.
- **개선:** media bridge contract(타입·차원·색공간·alpha·orientation·frame timestamp·sample rate·buffer lifetime·resource owner·backpressure·latency budget·failure state)를 만들고 실제 앱 E2E를 먼저 통과시킨다. TD↔Blender↔Max↔자체 엔진을 임의 방향으로 조합할 수 있는지 수직 시연으로 증명한다.
- **완료:** Blender 출력이 TD 안의 실제 입력으로 도달해 TD 효과가 적용된 결과가 기록되고, 재연결·크기 변경·색/방향·프레임 누락에 대한 동작이 재현 가능하다.

### Q-09 / Q-19 — Mock이 통과했다는 사실을 실제 전문 프로그램 성공으로 확대하지 말 것

- **현재:** 다양한 단위 시험과 fake bpy/TD/max-api, 실제 Node socket loopback, Playwright 흐름이 있다. 실제 Windows TD/Blender/Max에서 각 버전과 코드를 통째로 실행한 증거는 부족하다. 초기 TouchDesigner Execute DAT에서 없는 callbacks 파라미터 사용 문제가 strict fake 재검증 단계에서 뒤늦게 발견·수정된 사례가 있음.
- **개선:** TD·Blender·Max **실제 실행 버전 및 OS를 명시한 smoke**를 각각 구축한다. fresh 전용 프로젝트 설치→실제 입력→실제 출력/구조 조회→값 변경·확인→되돌리기→파일 저장·재오픈→프로세스 종료/재연결. mock/loopback/실앱 라벨 분리.
- **완료:** 핵심 사용자 시나리오의 실제 앱 증거(버전/실행 로그/출력 상태/화면/원본 hash), 실패한 케이스와 미지원 API가 투명하게 남는다.

### Q-10 — 외부 조각의 구조 스냅샷은 아직 완전한 Closure가 아님

- **증거:** loop/external-fragment.ts의 tearExternal은 고른 OP와 선택한 upstream 단계, inputs/refs/일부 pars 및 외부 소켓을 복사한다. source를 TD/Blender로 구분한다. 데이터 형식에 상태 슬롯·effect 서명·resource lifetime·리비전 계보/검증 증거/실행 Replay Contract 전체는 없다.
- **위험:** 피드백 상태나 스크립트·외부 참조의 의미를 갖는 조각이 입력 파라미터 몇 개와 이미지로 환원될 수 있다.
- **개선:** 승인된 CUT-01 정밀화에 맞춰 Fragment / Interface / Bindings / Lineage를 분리하고 Capture/Trace/Evidence는 별도 객체 0..n개로 연결. 편집 가능·실행 가능·재현 가능을 분리. 실제로 관측되지 않은 내부 구조는 “관찰 기반/근사/미확인”으로 표현.
- **완료:** 임의 조각의 의존성 누락·권한/효과·입력·상태 이식 제약을 사용자와 AI가 조사·수정하고 다른 매체로 실험적으로 이식할 수 있음.

### Q-11 — 분기·부분 채택의 범위가 아직 부분적임

- **진전:** loop/merge.ts의 3-way pull 병합, 원래 유지 기본, node 보호, 충돌 UI, Undo 1회. 장면/규칙 붙이기, 외부 전용 공간에 복사본 만드는 작업도 발전.
- **남은 문제:** 외부 TD·Blender 복사본의 부분 채택, 상태 슬롯·실행 중 메모리·노드/효과·입력 종속성·연결 변경과 안전한 splice, A/B 시간 동기 비교, 자원 충돌/순환/피드백 정책 등은 완전하지 않다.
- **개선:** 구조적 diff + 의존성 closure + conflict analysis + preview + 원자적 apply/rollback. 분기 내 독립 실험으로 원본 보존 후 **선택한 성질만** 가져오는 계약을 우선 실현.
- **완료:** 노드·모듈·규칙·상태 및 관계 중 고른 부분을 원본 작품에 적용해도 임의 누락·숨은 재배선 없이 추적·되돌릴 수 있음.

### Q-12 — 무목적 급진 탐색과 의도 중심 발전이 UI/AI 능력 차원에서 미완성

- **진전:** loop/start.ts의 랜덤 구조 변화, 취향 비필터링 표기, 규칙 기반 추천과 실제 AI 추천의 구별.
- **문제:** 급진 탐색이 난수 파라미터·고정 템플릿의 변형에 가까운 동안 “예상 못한 생성 규칙/불가능해 보이는 구조/서로 모순된 관계” 탐색 능력은 미검증. 목적 중심·급진 모드의 탐색 정책이 실질적으로 구분되었다고 단정할 수 없다.
- **개선:** 자유 실험에서 서로 다른 알고리즘·인과 구조·실행불가 후보를 보존하며, 미적 점수 기반 자동 필터링을 피한다. 의도 중심 작품 발전에서는 정밀 제어와 원래 철학의 보존을 확인하고, 서로 선택적 재료·원리만 이식.
- **완료:** 사용자 취향과 무관한 낯선 후보들이 보존되고 인간이 한 성질을 포착해 다른 작품에 가져오는 끝까지의 작업이 성공.

### Q-13 — AI-PRO-01 전문가 제작 능력은 문서 단계

- **현재:** integrations/README.md는 기존 Ollama qwen3:4b-instruct 초기 연결, 제한된 수치 변경/로컬 route 제안을 설명. AI 응답 검증은 값의 범위·개수에 제한. PR #48은 전문 기술 탐색·inspect/plan/execute/observe/verify/repair 구조·기술 평가를 문서화했지만 제품 구현은 아님.
- **목표:** 사용자가 “이 상호작용 현상을 만들어”라 말하면 AI가 기존 도구/공식 문서/사용자의 스킬을 조사하고 실제 패치·DSP·셰이더·3D 관계를 작성하며 실행·관찰·검증·수정, 사용자가 직접 수정 가능한 원본을 제공.
- **개선:** capability registry 및 도구별 schema(availability/precondition/side effects/permissions/latency), inspect→plan→dry-run→apply→observe→verify→undo, 실제 실행 오류 분석, provenance/skill knowledge 재사용. 단순 UI 자동 클릭보다 원본 API·코드 경로를 우선 검토.
- **평가:** 같은 실제 과제로 (A) 기본 모델, (B) 공식 문서/스킬 제공, (C) 결과 관찰·반복수정 agent를 비교. 성공률·구조 정확성·재현/편집·안전·비용/시간. **예술적 결과와 기술적 성공을 별도 평가**, 무목적 실험은 자동 취향 점수로 제거 금지.
- **완료:** TD·Max·Blender 작업을 실제 버전에서 반복 성공시키고 실패·복구·지연을 증거로 보고. 모델 이름/수 많음을 실력으로 착각하지 않음.

### Q-14 — API-first / AI-friendly CLI 계약의 제품 격차

- **현재 양호:** 순수 model/commands, validate, execution, session과 React 바깥의 상태/명령 기반은 공통 인터페이스로 발전시키기에 유리.
- **남은 문제:** 제품 외부에서 작품을 탐색하고 실제 executor까지 제어하는 일관된 CLI·schema·dry-run·plan·error·undo·capability discovery가 충분히 연결된 것은 아니다.
- **개선:** GUI와 에이전트가 동일 도메인 command service를 공유. CLI가 typed 명령·JSON 출력·프로젝트/조각/권한/실행 상태·log/rollback을 제공. AI가 UI를 조작할 수 있어도 GUI만이 유일한 편집 경로가 되면 안 됨.
- **완료:** 같은 project state/command를 GUI·CLI·AI로 실행했을 때 내용·오류·Undo 결과가 동일.

### Q-15 — 실시간·공통 시간·지연·성능 인식

- **승인된 연구 방향:** RT-01 fast path + shadow runtime, TIME-01 prepare→arm→commit와 즉시/박·마디/타임코드/cue 시점, LAT-01 장치·경로 자동 추정 및 loopback/photodiode 보정, PERF-01 typed graph→실행계획 및 비용·지연 인식 선택적 최적화.
- **현재 격차:** React/JS·TCP/UDP·Web Audio·TD/Blender 사이 공통의 실행 시계, read/write set, latency profile, RT-safe 구조 교체, 메모리 소유권 및 전체 cost plan은 아직 프로덕션 보증 수준이 아님.
- **개선:** 오디오 thread의 실시간 제약을 먼저 정의하고 UI/AI/GPU 작업을 분리. clock-domain mapping, buffer timestamp, feedback loop의 delay, scheduling/commit boundary, 회귀 benchmark를 수직 슬라이스에서 검증. 최적화가 예술적 난수·피드백·타이밍의 의미를 변조하면 자동 적용 금지.
- **완료:** 실제 센서·노브→소리/영상 출력의 지연·지터·CPU/GPU/xrun/frame drop을 측정하고 사용자가 제어·설명 가능.

### Q-16 — 실제 Web Audio FM의 진전을 전문 오디오 엔진과 구분

- **현재:** loop-c의 app/src/app/audio-engine.ts 및 loop/fm.ts는 FM 보이스, 연결 기반 선택, voice mix, 게인/리미터/Analyser와 수치 제어를 구현했다. 이는 이전의 mock-only 상태보다 중요한 진전.
- **확장 필요:** 오디오 노드 임의 연결·샘플 기반 출력과 상태·피드백·플러그인·MIDI·ASIO/WASAPI·다중 I/O·샘플레이트·블록 타이밍·오토메이션·공연 안전, 영상/GPU와 상호 시간 동기. “AUDIO-MIX-Q” 등은 기존 문서에 남은 실제 승인 대상.
- **개선:** 먼저 실제 스피커 및 측정 환경에서 FM 수식·스펙트럼·peak/RMS·클리핑·NaN·xrun, mute/enable, 노드 끊김/복구, N voices를 시험하고 그 다음 native RT path 설계를 선택. 외부 Max/DAW 연동은 단계적 수단이지 독립 엔진을 포기하는 근거가 아님.
- **완료:** 소리를 직접 듣고 수정하며 영상/센서와의 관계를 같은 작품 안에 기록·다시 실행 가능.

### Q-17 — CI·브랜치·릴리스 운영

- **현재 확인:** GitHub Actions runs 조회 0건, main protected=false. Draft PR 여러 개와 구현 단계가 서로 다름. 테스트 자가 기록이 있더라도 PR마다 자동 검사·필수 리뷰가 실행된다고 볼 수 없다.
- **개선:** 최소 static lint/type/unit/browser/desktop, 문서 링크·schema migration 검증과 PR check, branch protection 및 main merge gate는 사용자 승인/권한 범위 내에서 설정. 실앱 검사는 자동 CI가 불가능하면 별도 release checklist의 명확한 증거로 유지.
- **완료:** 검증 실패·미검증·미승인 변경이 main/배포를 통과하지 않도록 절차화. 기존 Draft PR을 임의로 닫거나 병합하지 않는다.

### Q-18 — 안전·신뢰 경계 및 외부 코드

- **양호한 점:** Electron의 contextIsolation, sandbox, nodeIntegration 비활성화, IPC origin·입력 제한 등 기존 방어가 있다. 근거 없이 앱 전체를 “보안 없음”이라 평가하지 않는다.
- **남은 문제:** TD expression·스크립트·외부 구조를 읽어 새 네트워크로 복제·실행할 때 원래 코드와 리소스의 신뢰성, localhost 포트의 다른 프로세스 접근, 부적절한 데이터 반출, 무한 재귀·피드백, 잘못된 파일·경로·저장소 항목, 명령 권한 구분.
- **개선:** trusted/observed/untrusted provenance, 코드 실행 권한과 데이터 수신 권한 구분, path/size/rate limits, user-original immutable boundary, 검사 가능한 approval scope, 최소 권한, 부하·중단·로그. “내 컴퓨터에서 온 expression이라 안전하다” 같은 가정 제거.
- **완료:** 악의적/깨진 외부 프로젝트를 열어도 앱이 비밀·장치·원본에 임의 접근하지 못하고 의심스러운 side effect는 승인/격리.

---

## 6. P2/P3: UX·기능 확장·제품 완성도

### Q-20 — 결과를 보고 생성 원리로 내려가는 경로의 깊이

- 선택한 외부 TD의 OP/Blender 객체는 일부 강조·썸네일·수치 조회가 가능. 그러나 픽셀을 클릭했을 때 정확한 원인 OP를 자동 식별한다거나 모든 이미지·소리·시뮬레이션의 원인을 완전 역추적할 수는 없다.
- **정책:** 실제 인과 가능성/후보/관찰 기반 추정을 구별하고, 결과 선택→국소 생성 구조→주변→전체를 단계적으로 열어 준다. 선택하기 어려운 대상은 시점/구간 사건 조회, 요소 목록, AI 원인 후보와 실험으로 접근.
- **테스트:** 특정 OP·장치·피드백을 일부러 바꿔 결과 변화의 원인을 올바르게 찾는지. 단지 화면을 강조했다고 정확한 원인 발견 완료로 표시하지 않는다.

### Q-21 — UI 디자인과 개인화·접근성·멀티모니터

- 기존 선택을 보존: E3 매체 색상과 저밀도 결과/고밀도 구조, E4 몰입 결과 + 구조 넓게, 선택된 패널 배치·도킹·Follow/Pinned·비율 기억.
- **점검할 것:** Win 고 DPI/4K·작은 화면·다중모니터/독립 창, 화면별 viewport 보존(이슈 #45), 키보드 접근/포커스, 색각 이상/Reduced Motion, 고밀도 속성 정밀 편집, Drag/Undo, 코드/식 편집, 단축키 충돌, 터치/펜 지원의 우선순위.
- 22개 레퍼런스는 별도 codex/ui-detail-references-2026-11-03 브랜치에 확인됐으며, 디자인 구현·사용자 실화면 확인을 의미하지 않는다. 기존 디자인의 시각 요소는 변경 대상이되 합의된 배치/시스템은 함부로 변경하지 않는다.
- **완료:** 선택한 실제 결과를 정밀히 조작해 구조까지 살피는 전체 흐름이 창 크기와 화면 구성을 바꾸어도 유지됨.

### Q-22 — 연결 상태·실시간 중계·리커넥션 의미

- app/src/app/route-runner.ts에서 TD channel→Blender set을 UI effect로 중계, watch list·최근 전송값·smoothing/novelty/echo를 관리한다. 실제 “sending”은 Blender 적용 완료가 아니다. 마지막 값만 재전송 생략하는 로직과 reconnect가 함께 작동할 때 값이 틀릴 수 있다.
- **개선:** 실제 applied revision/target state/last observed sample timestamp, idempotent resubscription, session epoch, 재연결 시 마지막 값 재동기화·루프 감지·상태 슬롯, backpressure/drop 지표. UI의 connect/sent/applied/refused/unknown 분리.
- **완료:** 네트워크/프로세스 재시작·값 폭주·연결 전환에도 무한 메아리 없이 상태를 예측할 수 있고 단절의 영향을 사람이 볼 수 있음.

### Q-23 — 성능·메모리·장시간 실행

- TD의 saveByteArray/JPEG 매 프레임, Blender RGBA 전송/Script TOP 복사, Node TCP 프레임 조립·빈번한 JSON 구조 스냅샷은 GPU→CPU 복사·압축·메모리 비용에 영향. 테스트 중 30fps 관찰은 실제 Windows 최종 보증 아님.
- **개선:** frame time p50/p95/p99, GPU→CPU copy/upload, CPU·RAM·VRAM, socket bytes, backlog/drop, clock drift, audio xrun, 1시간/8시간/24시간 soak, 재연결/해상도 전환/장치 변경, 누적 leak·열악한 GPU 대비.
- **완료:** 저사양 환경에서 실패 범위와 단계별 품질 옵션을 명시하고 사용자가 작업 맥락에 맞게 낮은 지연 또는 고품질을 선택할 수 있음. 자동 축약은 표현 의미를 바꿀 때 승인 받음.

### Q-24 — 미래 창작 기능 누락 목록 (기능 이름만 추가하지 말 것)

아래는 사용자 22라운드 요구·기존 연구에 기반한 **제품 범위 후보**이며 모두 구현 완료를 주장하지 않는다.

- **엔진·제어:** 실제 오디오 DSP/신호 분석·스코프/미터, 오디오 인터페이스/다중 채널, MIDI/MPE/OSC/Link/타임코드, 센서 자동 인식·아두이노·카메라/깊이/조명, GPU 그래프/컴파일러, 사용자 정의 코드·DSP/셰이더·stateful module, time/automation/event timeline, 모듈레이션 합성·제어 관계·Feedback Loop, 조건부 사건·장면/큐 전환.
- **창작 도구:** 선택 영역/물체/움직임/이벤트 잡기, 구조/상태/규칙 해체, 원리 가설 비교, 새 생성 도구 직접 작성, AI가 만든 조작기 미리보기→선택→이전 UI 보존/복원, Library/Skill Studio/버전 관리/호환성·테스트, 배치 가능한 조각·외부 소스 이식, 다중 실험 분기·갤러리·동기 A/B·부분 채택.
- **실제 작업/공연:** 공연 모드·장면·Cue·즉시 중지/안전, 전시 모드·무인 복구·장기 기록, 내보내기/실시간 방송, 외부 MIDI Learn/노브·장치 매핑, 원격 조작/폰, 작업 공간 프리셋·멀티모니터·세부 Inspector, 라이브러리 검색/조각 메타데이터/원본 의존성.
- **개발·제품:** AI-friendly CLI·원격 안전 세션·도구 발견, 플러그인/확장 규격·라이선스·버전/마이그레이션, 크로스 플랫폼/한영 UI, 사용자 진단/오류 복구/백업, 전력·성능 모드, 벤치마크와 릴리스 기준.

### Q-25 — 복잡성 누적 위험

- Project.links, external-history, route-runner, td-structure store, UI별 session state는 현재 단계에서 분리 이유가 있지만 기능마다 독립된 저장소·기능 명칭·패널을 무제한 늘리면 사용자와 AI가 전체 작품의 인과관계를 이해하기 어려워진다.
- **개선:** 새 기능이 기존 typed graph / Closure / Capture-Trace-Evidence / Branch / Library / Capability / UI view 중 무엇을 확장하는지 먼저 분석. 같은 책임의 다른 이름을 만들지 않음. 독립 RT thread·보안·자원 격리가 필요한 경우 기술 분리는 정당함.
- **완료:** 사용자가 기능을 이용하려고 배워야 하는 사전 설정·개념·화면 수가 줄면서도 전문 세부 편집은 보존됨.

### Q-26 — 차용·재구현·라이선스·출처

- 연구/활용 대상으로 Max/MSP/Jitter, TD, Blender, Houdini, Ableton, Faust, FluCoMa, Taichi, JAX, 기타 알고리즘·MCP 등을 유연하게 조사하되 **연구 선례 ≠ 채택 승인/재배포 권리**.
- 문서에 해당 프로그램/버전·공식 레퍼런스·작동 원리·차용 부분/수정 부분·성능/정확도·신규 창작 행위를 기록하고 라이선스/특허·플러그인 종속성/최종 배포를 검토.
- TD MCP 등 기존 전문 통합과 자체 브리지를 같은 실제 작품 과제로 비교. 전문 API가 더 강하면 활용하고, 내부 구조를 닫거나 창작 자유를 제한하면 변형·독립 재구현. Blender GPL 코드 무단 포함, 디컴파일, 사용권 미확인 SDK 묶음 배포를 하지 않는다.
- **완료:** 공식 매뉴얼/실제 구현 비교가 기술적 선택의 증거로 남고 법적·실행상 비용과 보존 범위가 보인다.

### Q-27 — 제품의 존재 이유를 실제 과제로 검증

기능 숫자·노드 숫자·AI 모델 숫자를 성공 지표로 쓰지 않는다.

1. **착상→첫 체험:** 말/녹음/물체/움직임/자연현상 중 하나로 시작해 AI가 다매체 구조를 만들고 사용자가 결과에서 즉시 원본을 바꿈.
2. **급진 실험→발견→부분 채택:** 취향 필터 없이 구조적으로 다른 여러 실험을 만들고 사용자가 원리 하나만 분리해 기존 작품에 넣음.
3. **단일 다매체 작품:** 센서·오디오·GPU·TD/Blender 등이 양방향으로 제어/피드백하고 사람과 AI가 동시에 서로 다른 부분을 편집하되 안전하게 적용.
4. **원인/재현성:** 과거 현상 한 부분을 골라 실제 원인·관련 상태를 조사하고 불가능하면 그 한계를 밝힌 후 새로운 매체에 변형 적용.
5. **직접 조작 등가성:** 같은 목표를 GUI, CLI, AI가 다른 인터페이스로 실행해도 작품 의미와 Undo가 동등.

비교 대상은 Max+TD+Blender+AI, 해당 전문 프로그램의 MCP/CLI, 가능하면 ossia score+AI 등. 초기 결과 시간, 창작 행위 가능 여부, 구조 접근·회복률, 안전, 지연, 비용, UX 단계 수, 새 표현의 실제 차별성을 측정.

### Q-28 — 기록·상태의 진실성

- 최근 DECISIONS_CURRENT는 APPROVED와 예전 PROPOSED가 같은 파일에 역사적으로 공존하고, PR 본문과 최신 상태 문서는 갱신 속도가 달라 구현 여부가 일치하지 않을 수 있다. 특히 A안/TD-WRITE/LIB-EXT 같은 승인 사항을 아직 미승인으로 요청하면 중복 질문이다.
- **개선:** 결정 ID별 사용자 상태(approved/proposed/deferred/rejected), 구현 상태(not started/in-progress/merged), 시험 등급(mock/real), 관련 branch/commit/PR·기능 경로·마지막 확인일을 단일 registry로 관리. 본문·아카이브의 과거 기록은 지우지 않고 정본을 최신 사실에 연결.
- **완료:** 요구·근거·승인·코드·테스트·미병합 여부를 바로 찾아보고 같은 의문을 반복하지 않음.

### Q-30 — 제품화 후순위

Windows 패키징/서명/배포와 종속 앱 설치·권한, 언어·접근성, macOS/Linux 범위, 장애 보고, 플러그인/외부 프로젝트 호환, 장기 세션의 공연·전시 신뢰성, 원격 제어·동시 협업 등은 출시 범위와 실제 우선순위를 따로 결정한다. **프로토타입 통과 = 배포 가능 제품**이 아니다.

---

## 7. 창작 철학·설계 이념 감사 (별도 감사 전체 통합)

| ID | 철학 축 | 판정 | 구체 충돌/양호 판단 | 필요한 조치 |
|---|---|---|---|---|
| F-01 | 독립 AI-native 워크스테이션 | **ARCH-RISK / P1** | 외부 앱 자동화/links가 최종 핵심 구조로 고착되면 단순 래퍼가 됨 | UCR/공통 IR 수직 슬라이스와 전문 executor 계약, Q-06/07/08 |
| F-02 | 새 창작 방식의 제시 | **GAP / P1** | 현재 작업은 전문 앱의 기존 조작·신호 라우팅과 Mock 변형 중심. 원리·도구 발명 전 과정 미완 | Q-12/13/27의 실제 작품 실험 |
| F-03 | 열린 Composability | **ARCH-RISK / P1** | NodeKind/PortDomain/CombinePolicy/MotionMaterial의 고정 목록을 영구 타입 천장으로 만들 위험 | 사용자 정의 매체·연산·효과·상태 확장 계약, Q-06/10 |
| F-04 | 실제 생성 원리 포착 | **SEMANTIC / P0** | 프로젝트 스냅샷·속도 기록을 완전한 원인/상태 추출로 해석하면 오류 | Q-04/10의 fidelity label·Trace/Closure |
| F-05 | 자유 실험과 의도 제작의 독립 | **GAP / P1** | 취향 비필터링 의도는 맞지만 난수 기반 범위로 좁음 | 구조적 다양성·실패 보존·선택적 원리 이전, Q-12 |
| F-06 | 인간의 직접 통제·복원 | **DEFECT / P0** | ACK 이전 외부 기록·Undo 이동, 자동 저장 부재 | Q-01/02/03. 성공 상태는 외부에서 확인 |
| F-07 | AI가 새 기술·도구를 만드는 역할 | **GAP / P1** | 현재 AI는 수치/route 제안. 전문가 계획·코드/patch 제작·검증 미실행 | Q-13/14 |
| F-08 | 매체 동등·상호작용 | **GAP / P1** | 실제 Blender→TD 및 Web Audio가 진전됐으나 범용 오디오↔영상↔센서 관계와 시간 실행은 좁음 | Q-08/15/16 |
| F-09 | 결과↔실제 구조 왕복 | **ALIGNED FOUNDATION + GAP / P1** | Result/Structure 탭·외부 구조 강조·썸네일이 존재하나 완전 인과 추적은 아님 | Q-10/20, 선택→국소→전체 추적 |
| F-10 | 원본 보존·다시 실험 | **ALIGNED FOUNDATION + DEFECT / P0** | 전용 COMP/Collection과 3-way merge는 적합, 복구/적용 확인은 부족 | Q-01/02/03/11 |
| F-11 | 쉬움·정확성의 양립 | **ARCH-RISK / P2** | 현재 UI 단순화는 유효하지만 숨은 변환/별도 상태·패널이 쌓이면 사용자가 원인·세부 수정권을 잃음 | Q-20/21/25 |
| F-12 | 차용·변형·재발명 | **ALIGNED POLICY + GAP / P2** | 연구 철학 PR #49 방향은 일치. 실무 적용·비교·라이선스 근거가 기능마다 아직 부족 | Q-26/27 |
| F-13 | API-first·동등한 AI 직접 편집 | **ALIGNED FOUNDATION + GAP / P1** | 순수 모델/명령은 좋은 시작이나 범용 제품 CLI·실행 API 없음 | Q-14 |
| F-14 | 실시간·정확한 변화 | **GAP / P1** | Web Audio/bridges는 부분 경로, shadow runtime/clock/latency/perf 계약 부재 | Q-15/16/23 |
| F-15 | 사실·추정의 구별 | **ALIGNED INTENT + SEMANTIC RISK / P1** | Mock 라벨 및 일부 근사/실앱 미검증 명시는 양호, 완료·복원·적용 언어는 강화 필요 | Q-01/04/19/28 |
| F-16 | 개발 절차·독립 검증 | **GAP / P1** | 문서상 Research→Compare→Design→Implement→Test→Visual Verify→Review→Integrate 확정, 자동 증거·릴리스 게이트 미비 | Q-09/17/19 |

### 철학 감사의 핵심 해석

**외부 도구 이용 자체는 위반이 아니다.** PR #49에 기록된 최근 원칙은 외부 전문 도구·학술 연구·라이브러리·프로세스를 적극 조사하고 유용하면 차용·연결·변형·재발명하도록 요구한다. 따라서 현재 외부 연결 브리지를 폐기하거나 자체 기술만 고집하는 것은 오히려 철학과 어긋날 수 있다. 다만 **외부 프로그램의 기능 제한/데이터 구조/사전 정의 노드 목록이 우리 창작 가능성의 최종 상한이 되어서는 안 된다.**

**현재 프로토타입의 고정 종류는 지금 당장 잘못된 설계라고 단정하지 않는다.** 타입과 예시 신호는 좁은 동작을 검증하기 위한 유효한 수단이다. 그 한계를 **확장 가능한 최종 구조라고 주장**하거나 미래 사용자 정의 개념을 도입할 수 없도록 봉인할 때 구조적 위험이 결함으로 변한다.

**진실한 제한 표시와 적절한 UX 단순화는 창작 자유를 보존한다.** 사용자가 기술적으로 복잡한 원인을 항상 읽도록 강제하지 않되, 원하면 끝까지 접근 가능하게 하고 추정과 관측을 구별하면 된다.

---

## 8. 근본 아키텍처 권고: 패치와 재설계를 구별할 것

### 8.1 최우선 구조 계약 제안 (아직 신규 스택 승인 아님)

1. **Canonical Work/Composition:** GUI·CLI·AI·외부 도구가 참조하는 하나의 프로젝트 의미/변경 모델. layout과 workspace preference는 별도로 유지 가능.
2. **Typed Port + Effects + Time:** signal/control/audio/image/event뿐 아니라 사용자 정의 타입·단위·매체간 변환, state slot, feedback/delay boundary, 출력 시간과 장치 영향 범위까지 표현 가능한 확장 계약.
3. **Fragment/Closure:** fragment + interface + bindings + lineage를 기본으로, trace/capture/evidence와 실행 중 상태 복구는 선택적 별도 참조. 외부 원본을 가진 경우 실제/관찰/추정 등급.
4. **Executor/Adapter:** 네이티브 audio DSP, GPU/visual, event/compute, TD/Blender/Max, 스킬/모델을 서로 다른 실행기로 두되 선언된 효과·상태·시간을 공통 계획에서 조회. 물리적으로 한 스레드가 될 필요 없음.
5. **Command Lifecycle:** inspect→plan/dry-run→prepare→arm→apply→ack/verify→commit 또는 rollback/unknown; 리소스 별 read/write set, authoritative revision, journal, data recovery.
6. **Runtime Observability:** 결과→원인 후보/실제 구조, latency/cost/health, trace/replay fidelity label. 사용자가 원인 조사에서 모델의 추정을 검증할 수 있게 함.
7. **Skill/Capability Registry:** 기존 스킬·연구·도구·새 발명한 모듈/조작기를 재사용 가능한 계약으로 등록. 새 마케팅용 이름마다 별도 앱/엔진을 생성하지 않음.
8. **Simple Default / Deep Detail:** 결과를 고르고 빠르게 수정, 필요할 때만 구조·시간·상태·코드 펼침. 직접·AI 편집이 동등하고 복원 가능.

### 8.2 최소 수정과 근본 해결의 차이

| 현상 | 최소 수정 (즉시 안전) | 근본 구조 (장기 철학 보존) |
|---|---|---|
| 외부 명령 거짓 성공 | status를 sent/unknown으로 올바르게 표시 | ACK/revision/journal/실제 적용 확인 |
| Undo 불일치 | ACK 전 히스토리 이동 금지 | 분산 효과·재연결까지 일관된 command lifecycle |
| 새 시작 시 데이터 소실 | dirty guard | checkpoint+저널+복원+자산 DB |
| 포착한 구조의 의미 혼동 | fidelity label | revision/state/input-aware replay |
| 그래프 출력 불일치 | 미지원 노드/경로 명시 | 실제 typed compiler/executor |
| 외부 연결 분리 | links를 임시 구현으로 문서화 | 공통 작품 그래프·전문 어댑터 |
| 변형 종류 고정 | 기존 예시와 최종 상한을 구별 | 새로운 창작 타입·연산 확장 |
| Mock이 실제인 것처럼 보임 | UI·테스트 라벨 | 실제 제품 수직 시연과 근거 |
| 너무 복잡한 UI | 사용자 보이는 단계 정리 | 공통 개념·능력 계약과 progressive disclosure |

---

## 9. 실행 가능한 세부 개발 패킷 / 우선순위 로드맵

**한 번에 큰 기능을 통째로 구현시키지 않는다.** 각 패킷은 Research → Compare → Design → Implement → Test → Visual Verify → Independent Review → Integrate. 각 완료 결과는 diff/커밋/테스트/실앱 증거/미해결 위험으로 기록한다.

| 순서 | 패킷 | 입력/행동 | 완료 조건 |
|---|---|---|---|
| **0** | BASELINE-VERIFY | 착수 시 최신 main, loop-b/c, Draft PR #43/#48/#49 및 Codex 진행 브랜치 재조회. 이미 고친 항목 제외 | 항목별 미해결/진행/수정/검증 증거 매트릭스 |
| **1** | EXT-ACK-01 | Q-01 외부 명령 ACK·세션·revision 계약. 원본 변경 안전 경계 유지 | 실제 앱 ACK, 실패/UNKNOWN/재시도·멱등 검증 |
| **2** | EXT-UNDO-01 | Q-02 ACK 후 외부 히스토리 전이, 연속 Undo/Redo/충돌·재연결 | 앱+실앱 원본 상태 일치, 실패 시 자동 성공 표시 금지 |
| **3** | PROJECT-RECOVERY-01 | Q-03 dirty guard·내구성 저장·중단 복구 최소 수직 경로 | crash/새로 시작/파일 손상/전환 테스트 |
| **4** | CI-QUALITY-01 | lint/type/unit/e2e/desktop 및 의미·실앱 게이트, docs status | PR 품질 리포트와 미검증 항목 필수 표기 |
| **5** | E5-REAL-APP-01 | PR #43 Windows 패키지 TD/Blender/Max 실제 앱 테스트; COMBINE-01 실제 Blender→TD 출력 확인 | 원본 보호·프레임·구조·Undo·정확한 SDK API 증거 |
| **6** | UCR-DESIGN-01 | 공통 작품 IR/typed ports/effect/time/capability 모델 비교·벤치, 기존 links 마이그레이션 방안 | 아키텍처 대안·철학 충돌·계약 시험; 재작업 승인 지점 명시 |
| **7** | UCR-SLICE-01 | loop-c Web Audio FM + 시각/외부 제어 등 최소 두 매체가 같은 작품 구조대로 실행 | 그래프 편집→두 실제 출력 변화→GUI/CLI 동일 결과 |
| **8** | BRIDGE-SEMANTICS-01 | media/control/event typed bridge, 장치 timebase/latency, 연결 상태 | bidirectional/feedback/재연결/clock drift 시험 |
| **9** | CAPTURE-CLOSURE-01 | CUT/TRAJ/Replay 계약, 구조·상태·의존성, 추정 라벨 | 한 현상을 포착→원인 조사→다른 매체로 해체·이식 |
| **10** | BRANCH-MERGE-01 | 외부 프로그램 포함 분기/동기 비교/부분 채택 | 충돌·리소스·Undo/원본 보호 포함 |
| **11** | AI-PRO-PILOT-01 | 도구 capability 발견/inspect/plan/apply/observe/verify/repair | 실제 TD/Max/Blender 시나리오 A/B/C, 비용·오류·수정률 |
| **12** | EXPLORE-01 | 급진 실험과 의도 발전 별도 정책/사용자 정의 생성 개념 | 미학적 자동 필터 없이 발견·부분 채택 성공 |
| **13** | LIBRARY-SKILL-01 | library DB, asset/lineage/skill/capability 등록 | 장기 보존·이식·마이그레이션·검증된 재사용 |
| **14** | RT-AUDIO-GPU-01 | RT path, 실제 디바이스/센서, typed executor 최적화 | xrun/latency/frame timing/한계·안전 |
| **15** | UX-E5-01 | 22 레퍼런스·E3/E4, 선택/Inspector/고 DPI/다중 모니터 | Windows 실제 조작·접근성·회복성 시험 |
| **16** | PRODUCT-LONGRUN-01 | 성능 장시간·공연/전시·배포/장치·라이선스 | 출품 가능한 반복 신뢰성·복구 증거 |
| **17** | PHILOSOPHY-ACCEPTANCE-01 | 신규 창작 방식 및 외부 도구와 직접 비교 | 차별성·자유도·조작복잡도 수치와 사례 |

**우선순위 주의:** EXT-ACK/UNDO와 RECOVERY는 P0라 즉시 개발하되 UCR-DESIGN은 보안·원본 손상과 무관한 경량 설계 검토를 병행해 이후 임시 구조를 영구 고착시키지 않는다. 기존 loop-c의 오디오 수직 슬라이스를 재사용하며 이미 구현된 3-way merge/실제 TD 합성/외부 조각은 재구현하지 않는다. 로컬/외부 시험이 불가능하면 가짜 SDK로 대체하여 완료 선언하지 않는다.

---

## 10. 반드시 실행할 품질 검증 매트릭스

| 종류 | 성공 기준 | 의도한 장애·반례 |
|---|---|---|
| 문서·데이터 | 기존 v2 project open/save round-trip, 검증 실패 상세, 미래 migration | 손상된 JSON, 중복 node ID, 과도한 파일, 알 수 없는 필드 |
| 명령·Undo | readSet/writeSet 및 atomic command, app/external 동일 revision | stale command, 빠른 연속 Undo, 외부 ACK 손실 |
| 실제 외부 앱 | TD/Blender/Max 버전 기록; 실제 OP·물체의 조회·변경·복원 | 스크립트 API 차이, protected source, 재연결 |
| 미디어 브리지 | 프레임/방향/색/시간 정확, TD 합성 전후 비교 | 해상도 변경, codec 실패, dropped/late frame |
| graph execution | 연결 변경으로 실제 오디오/영상 결과 변경 | 0-delay cycle, 비호환 domain, unsupported op |
| 실시간 | 지연 p50/p95/p99, drift/jitter, xrun, FPS, drop, CPU/GPU/메모리 | 부하·모델 동시 실행·장치 변경·네트워크 지연 |
| capture/replay | fidelity label과 측정 결과 일치 | stateful feedback, random seed 불명, trace gaps |
| branch/merge | 선택한 부분만 채택, 충돌 가시화, 원본 hash 보존 | 양쪽 동시 변경, node 삭제, 외부 효과 |
| AI 전문성 | 목표→실제 코드/패치→관찰→검증→수정 반복 | 잘못된 API, 없는 노드, 오판·과도한 비용 |
| UX 철학 | 결과 직접 선택→구조 확인→세부 변경→Undo; 단계·시간 측정 | 작은 창·고 DPI·키보드·멀티 모니터 |
| 지속성 | autosave·checkpoint·파일 corruption recovery, Library 복구 | process crash, disk full, 강제종료 |
| 배포 | Windows 패키지+실제 전문 앱 설치 버전+보안 경계 | 미설치 외부 앱, 권한 차이, 실행 파일 업데이트 |
| 장시간 | 1/8/24h soak과 안정 종료 후 정상 복구 | 메모리 누수, TCP reconnect, 프레임 누적 |
| 경쟁 기준 | 기존 전문 도구+AI와 같은 과제/조건 비교 | 더 많은 클릭, 창작 불가능, 자유도 손실 |

### 완료 보고의 증거 형식

각 패킷의 보고는 다음 다섯 필드를 포함한다.

- **Implemented by:** 실제 수정 작성자, branch, commit, 변경 파일.
- **Reviewed by:** 독립 검토자, 리뷰에서 확인한 반례·잔여 위험.
- **Verified with:** 실제 실행 도구/버전/OS, 시험 명령, 결과 파일·로그·스크린샷. Mock/loopback/실앱을 분리.
- **Remaining risks:** 안 된 일·불확정·성능·사용자 허락 필요한 범위.
- **Approval pending:** 새 비용/설치/권한/메인 병합/되돌리기 비싼 아키텍처 결정에 한정.

---

## 11. 중복 질문 금지 / 진짜 남은 의사결정

**이미 승인된 내용은 반복 질문하지 않는다.** 아래는 구현 선택지 검증 후에만 실제 사용자 판단이 필요한 후보이며, 대부분은 에이전트가 권장안과 실증 결과를 제시해야 한다.

1. **최종 runtime/executor 배치 및 정량 SLA:** audio RT backend/전문 GPU/외부 adapter, 처리지연/프레임·배포 범위. 실제 benchmark 없이는 단일 정답으로 확정 금지. UCR 전체 스택/스레드가 사용자 최종 채택되었다고 가정하지 않는다.
2. **추출 Cut Inspector의 세부 UX:** 어떤 구조까지 자동 제안하고 어디서 사람이 결합 경계·effect/state를 직접 고르는지. 기본 CAP-01 행동은 이미 승인됨.
3. **실제 오디오 혼합 정책:** loop-c CURRENT_STATE에서 AUDIO-MIX-Q로 분리된 항목의 사용상 선택. 기술 검토·프로토타입 이후 선택지를 좁힌다.
4. **안전·범위 변화:** 외부 원본 실제 쓰기, 로컬 서버 상시 구동, 새 권한/종량제 AI/패키지 설치, 대규모 데이터 변경, main 병합.
5. **최종 시연의 품질 대 자유도의 trade-off:** 사용자가 표현의 핵심 성질을 무엇으로 정의하는지 필요한 경우만 묻는다. “가장 쉬운 UI”를 이유로 의미를 몰래 바꾸지 않는다.

기본 구현 방식, 에러 처리, 데이터 구조 세부는 Claude/Codex가 전문 연구·대안 비교 후 결정하고 기록한다. 불확실하다고 모든 세부를 사용자에게 떠넘기지 않는다.

---

## 12. 개발자·에이전트용 철학 적합성 품질 게이트

**모든 주요 패킷에서 다음 질문에 명확한 증거로 답한다.**

1. 새 기능은 단지 기존 조작을 편하게 만든 것인가, 아니면 기존보다 **새로운 창작 행위**를 열었는가? 두 경우의 가치를 구별했는가?
2. 사용자가 **실제 생성 원리, 상태, 의존성, 시간, 파라미터**를 원하면 직접 확인·변경 가능한가? 블랙박스/관찰/추정의 한계가 표시되나?
3. 노드 종류·매체·자료형·마법 같은 고정 워크플로로 **미래의 새 창작 단위를 막고 있지는 않은가?** 프로토타입 임시 제약은 최종 상한과 구분하는가?
4. 사용자 의도 발전과 취향에 종속되지 않는 급진 실험을 **둘 다 독립적으로 보존**하는가? 실패·괴상한 결과·실행 불가 구조를 필요 없이 지우지는 않나?
5. 원본·작품·외부 장치·라이브러리 및 **Undo/Branch/Partial Merge**가 실제로 안전하고 검증되는가? 전송 성공을 적용 확인과 혼동하지 않나?
6. 단일 작품 안에서 매체가 **상호 원인·결과**로 이어질 수 있는가? 소리→영상 단방향 또는 외부 앱 자체 구조가 최종 한계가 되지는 않나?
7. GUI/CLI/AI가 **동일한 작품 상태/명령/시간**을 사용하며 사람은 AI 없이도 정밀 수정 가능한가?
8. 복잡성을 줄이기 위해 자유도를 희생하거나, 개방성을 명목으로 별도의 엔진·UI·서비스·DB를 중복 생성하지 않았는가?
9. 전문 프로그램/알고리즘을 **공식 자료·내부 원리·실제 예제**로 확인했으며, 연결/재사용/재구현/변형의 대안을 비교했는가? 라이선스·배포 제약을 기록했는가?
10. Mock·strict fake·네트워크 loopback·실앱·실기기·예술적 성공을 **서로 다른 증거**로 취급했는가? 미검증을 완료로 속이지 않았는가?

**실패 판단:** 철학 위반이라는 이유로 임시 프로토타입을 무조건 갈아엎지 않는다. 임시 범위/최종 계약/이행 가능성/되돌리기 비용을 먼저 확인하고, 영구적인 표현 제약을 실제로 고착시키는 선택만 차단한다.

---

## 13. 이전 감사에서 정확히 정정한 부분 / 재검증 지시

1. “현재 실제 오디오 없음”은 **loop-c에 대해 틀림**: 제한적 Web Audio FM 실제 출력이 추가됨. 여전히 전문 RT DSP·다매체 실행기의 완성은 아님.
2. “Blender→TouchDesigner는 CSS 겹치기뿐”은 **loop-b/c 최신 코드에 대해 틀림**: CWB1→TD Script TOP→Composite TOP 경로가 구현돼 있음. 다만 실제 TD/Blender E2E·범용 media graph는 미완.
3. “외부 연결은 전혀 실제 사용 확인이 없다”는 **지나친 주장**: 2026-11-03 사용자가 실제 Windows TD에서 /cw_probe/motion 값 변화를 직접 확인함. 이것이 전체 새 기능·화면·Undo·Blender·Max의 실제 검증은 아님.
4. “캡처→라이브러리→규칙 붙이기→3-way merge 모두 비었다”는 **오래된 상태**: loop-b/c에 일부 구현. 캡처/상태/의존성·외부 merge가 완전하지 않다는 것이 정확한 잔여 격차.
5. VISUAL-01-Q, TD-WRITE, LIB-EXT, AUTO-PIC, E4-RESULT-Q, E4-LAYOUT-Q를 **미승인 질문으로 다시 제출 금지**. 과거 VISUAL01_A_DESIGN.md 머리글의 오래된 PROPOSED 문구보다 최신 DECISIONS_CURRENT를 우선.
6. “코드에는 이미 UCR native 고성능 엔진이 있다”는 주장 금지. model/execution의 Mock 구조 판정 및 loop-c Web Audio FM 수직 슬라이스와 분리.
7. TEST 수치·“E2E”를 실제 Windows 앱 테스트의 대체 증거로 사용 금지. 특히 PR #43의 fake TD API/Playwright 보고와 실제 Windows 원본 편집 확인을 따로 기록.
8. 사용자 과금·설치·권한·합병 승인의 범위를 감사 문서 작성 때문에 확대하지 않는다.
9. 본 문서가 생성된 이후 다른 에이전트가 Q-01 등 수정했다면 **기존 결함을 다시 고치는 대신** 상태와 증거를 최신화하고 독립 리뷰/회귀 테스트로 전환한다.

---

## 14. 소스·근거 인덱스 (개발자가 읽을 정확한 경로)

### 소스 / 최신 개발 브랜치

- [app/src/model/types.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/model/types.ts) — 고정 노드·포트·파라미터·ExternalLinks/Project.
- [app/src/model/execution.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/model/execution.ts) — 실행 가능성 Mock 분석, Feedthrough/Delay/Combine.
- [app/src/model/commands.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/model/commands.ts), [session.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/model/session.ts), [history.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/model/history.ts), [links.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/model/links.ts) — 명령·세션·실행 취소·외부 연결 검증.
- [desktop/connections.cjs](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/desktop/connections.cjs), [desktop/main.cjs](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/desktop/main.cjs), [desktop/preload.cjs](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/desktop/preload.cjs) — 실제 브리지 및 IPC.
- [app/src/app/external-edits.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/external-edits.ts), [app/src/loop/external-history.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/external-history.ts) — 외부 편집·히스토리/Undo.
- [app/src/app/App.tsx](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/App.tsx) — save/load, replaceWork, capture, experiment, Result/Structure.
- [app/src/loop/capture.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/capture.ts), [trace.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/trace.ts), [branch.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/branch.ts), [merge.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/merge.ts) — 캡처/추적/분기/부분 채택.
- [app/src/loop/library.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/library.ts), [fragment.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/fragment.ts), [external-fragment.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/external-fragment.ts) — 자산·속도 조각·외부 구조.
- [app/src/loop/start.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/start.ts), [app/src/app/result-stage.tsx](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/result-stage.tsx), [structure.tsx](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/structure.tsx) — 랜덤 구조·Mock 렌더·구조 UI.
- [app/src/app/audio-engine.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/audio-engine.ts), [app/src/loop/fm.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/fm.ts) — loop-c 새 실제 Web Audio FM.
- [app/src/app/route-runner.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/route-runner.ts), [ai-routes.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/ai-routes.ts), [links-doc.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/app/links-doc.ts) — TD→Blender 실제 값 경로와 AI 변경.
- [app/src/loop/picture-mix.ts](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/app/src/loop/picture-mix.ts), [integrations/touchdesigner_setup.py](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/integrations/touchdesigner_setup.py), [integrations/blender_bridge.py](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/integrations/blender_bridge.py), [integrations/max_receiver.js](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/integrations/max_receiver.js) — 프레임/구조/제어 브리지.
- [integrations/README.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/integrations/README.md) — 실제 검증·미검증 API 가정·설정 안내.

### 설계·감사 기준

- [PROJECT_VISION.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/PROJECT_VISION.md), [DECISIONS_CURRENT.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/DECISIONS_CURRENT.md), [USER_REQUIREMENTS_INTERVIEW.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/USER_REQUIREMENTS_INTERVIEW.md), [PLAN_20261103.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/PLAN_20261103.md).
- [CURRENT_STATE.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/CURRENT_STATE.md), [GAP_UI28_20261103.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/GAP_UI28_20261103.md), [VISUAL01_A_DESIGN.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/VISUAL01_A_DESIGN.md), [DEV_PROCESS.md](https://github.com/ronarkim-max/creative-workstation/blob/claude/loop-c/docs/working/DEV_PROCESS.md).
- [새로운 창작 방식 선언 archive/23](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/23_새로운_창작방식_핵심원리와_작업경험_선언서.md), [철학 목적 archive/22](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/22_프로젝트_목적_예술적방향_개발판단기준_리마인드.md), [현상 포착 archive/24](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/24_현상포착_원리탐구_새표현도구화_창작UX_연구.md), [자유 추출 archive/26](https://github.com/ronarkim-max/creative-workstation/blob/main/docs/archive/26_자유포착경계_선택식_의존성컷_다매체_UX_연구.md).
- [전문 기술 조사·차용·변형 철학](https://github.com/ronarkim-max/creative-workstation/blob/docs/technique-foundry-philosophy-20261104/docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md), [열린 가능성·단순 조작](https://github.com/ronarkim-max/creative-workstation/blob/docs/technique-foundry-philosophy-20261104/docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md) — 별도 Draft PR #49의 사용자 승인 원칙 문서.
- [AI-PRO-01 구현 격차 인계](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_REPO_GAP_HANDOFF_20261104.md), [AI-PRO-01 실험 프로토콜](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md), [AI-PRO-01 아키텍처](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) — 별도 Draft PR #48의 연구 문서.
- [Issue #40 최신 승인 결정](https://github.com/ronarkim-max/creative-workstation/issues/40), [Issue #46 전문 AI 과제](https://github.com/ronarkim-max/creative-workstation/issues/46), [Issue #45 뷰포트/브라우저](https://github.com/ronarkim-max/creative-workstation/issues/45), [Issue #47 비주얼 재설계](https://github.com/ronarkim-max/creative-workstation/issues/47), [PR #43 외부 연동 실구현](https://github.com/ronarkim-max/creative-workstation/pull/43).

---

## 15. 최종 판정 및 다음 행동

**결론 A — 현재 가장 시급한 위험:** 외부 명령 적용 확인 없는 기록·Undo, 내구성 없는 저장·복구, 실제 상태/원인과 재현 가능성의 혼동. 이것은 품질 결함이면서 인간 통제권·정확성·원본 보존이라는 철학과 직접 충돌한다. **Q-01~04부터 수정.**

**결론 B — 가장 위험한 장기 방향:** 초기 Mock 그래프/links/제한된 조각·외부 브리지가 그대로 최종 아키텍처로 굳어, “새로운 창작 원리와 매체를 사용자가 뜯어 만들 수 있는 독립 작품” 대신 기존 프로그램 연결기 또는 고정형 기능 모음으로 남는 것. **Q-06~16의 통합 계약·작품 수직 슬라이스로 방지.**

**결론 C — 지금의 발전도 보존:** 실제 Blender→TD Script TOP 합성, TD/Blender 구조 읽기·외부 조각, 3-way merge, loop-c의 실제 Web Audio FM, 사용자 승인 E4 UI는 모두 재사용 자산이다. 변경 작업에서 근거 없이 삭제하거나 이미 끝난 승인을 반복하지 않는다.

**결론 D — 다음 담당자 작업:** 최신 HEAD를 갱신하고 표의 ID를 이슈/세부 작업 패킷에 대응시켜 **문서→테스트→구현→재검증→Draft PR** 순서로 진행. 실기기 테스트가 불가능한 환경에서는 모의 시험 결과만 정직하게 보고. 신규 비용·설치·파괴적 권한·중요 철학 결정·main 병합은 별도 승인 경계를 지킨다.

**이 문서 자체가 실제 버그 수정이나 CI 구축·Windows 검증·실제 앱 테스트를 수행한 것은 아니다.** 다만 이전 감사 피드백과 철학 감사를 하나의 실행 가능한 기준선으로 통합한다.
