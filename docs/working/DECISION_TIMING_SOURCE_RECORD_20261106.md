# 결정을 유예하는 원칙 — 사용자 원문 및 기존 근거 보존 (2026-11-06)

> **이 문서의 역할은 요약이 아니라 출처·원문 보존 색인이다.** GitHub의 기존 archive·Issue·댓글·PR 원문은 수정·삭제하지 않고 그대로 둔다. 이 파일은 이번 사용자 요청 원문을 추가하고, 중요한 직접 인용 및 전체 원본 위치를 연결한다.
>
> 표기 원칙: 직접 사용자 발언 = 직접인용, GitHub 이슈 작성자가 정리한 설명 = 대화 원본의 복사본이 아닌 2차 기록. 인용하지 못하는 과거 채팅을 만들어 채우지 않는다.

## A. 이번 사용자 요청: 직접 사용자 원문 그대로

### 2026-11-06, 이번 결정 유예 요청
> 근데 이런건 지금 당장 결정하기 어려운 부분도 있잖아 직접 적용시킬 단계가 되야지 결정이 가능한것도 있고. 이부분 고려해서 계획에 추가해줘 원문도 보존하면서 요약본도 생성해. 

**근거:** 이 ChatGPT 대화의 현재 사용자 메시지. GitHub 링크가 없는 원본 발화이므로 이 파일에 있는 그대로 기록. 상태: **USER_REQUESTED WORKFLOW**; 특정 조작기·기술·미학 결정에 대한 USER_APPROVED가 아니다.

### 2026-11-06, 원문 대조 요구
> 예전에 논의를 이미 한것도 섞인거같은데? 깃허브에 요약본 말고 기록된 원문도 다 읽은거야? 요약본에는 없는 내용이 있을수 있어서

**근거:** 동일 ChatGPT 대화의 직전 사용자 메시지. 사용자 의도: 최초 요약/계획보다 당시 결정과 후속 정정의 원문을 우선 대조하라는 요청.

### 2026-11-06, 분류를 요청한 최초 예시
> 우리가 구상은 했는데 아직 어떻게 구체적으로 사용할지 결정하지 못한게 뭐가있지? 예를들면 특이한 파라미터를 사용해 조작하게 하자. 노브나 슬라이더 말고 특이한 노브나 슬라이더 등등을 쓰자 라고는 했는데 구체적으로 어디에 쓸지는 생각을 안해봤잖아 이런쪽으로 아직 구체적인 계획이 없는걸 깃허브 보고 정리해서 알려줘

**근거:** 동일 ChatGPT 대화의 앞선 사용자 메시지. **'아직 구체적인 응용 위치를 정하지 않았다'**와 **'지금 무조건 결정하자'**는 다른 요구임을 구별할 것.

## B. 후속 정정이 기존 요약보다 우선하는 대표 원문

### B-1. AI 호출 단위의 사용자 직접 정정 — Issue #33
[첫 번째 사용자 원문이 기록된 댓글](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557897267):

> 근데 AI 호출 버튼을 노드랑 파라미터에 넣는 것보다 그것도 좋은데 좀 특정한 구달이 안에다 넣는 게 좋지 않을까? 예를 들어서 파티클을 조정하는 그 구달이 안에다가 AI 호출을 넣고 오디오의 어느 부분을 조절하는 그 구달이에다가 AI 호출을 넣고 이런 식으로 하는 게 나을 것 같은데.

[뒤의 사용자 정정이 기록된 댓글](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557927113):

> 작업 영역보다 좀 더 세부적으로 나눠가지고 AI를 집어넣어도 좋을 것 같아. 근데 노드 파라미터같이 그런 조작할 수 있는 최소 단위에다가 AI를 넣는 거는 좀 아쉬운 것 같아.

**판정:** 'AI 호출 기본 위치를 결정 안 했다'는 최초 목록 해석 오류. 의미 있는 기능 묶음이라는 원칙은 기존 결정. 실제 기능 목록과 실사용 조작성만 G2.

### B-2. 사용자가 구현 방법까지 세세하게 승인할 필요는 없다는 원문 — Issue #40
[2026-11-02~03 공동 설계의 기록](https://github.com/ronarkim-max/creative-workstation/issues/40) 중 사용자 원문 인용:

> 디테일하게 구현방식을 나한테 묻지 말고 내가 원하는게 뭔지 구체적으로 나한테서 뽑아내서 구현은 너랑 코덱스가 알아서 하는걸로 하자

> 니가 항상 최적의 방안을 추천해

**판정:** UI 내부 코드와 임시 기술 판단은 AI가 자율적으로 진행하고, 실제 창작 자유·체험·철학·고위험/비용이 걸린 결정만 필요한 시점에 제시.

### B-3. '무거우면 나중에' 판단하겠다는 원문 — Issue #40
[Issue #40 본문 CUT-01 표](https://github.com/ronarkim-max/creative-workstation/issues/40):

> 일단 니가 추천하는대로 하고 나중에 너무 무겁다 싶으면 c로 바꾸는걸 고려하자

**판정:** 추출 구조의 '너무 무거움'은 사전 추측으로 경량화할 근거가 아님. 실제 성능·사용 마찰을 측정한 이후 G3에서 검토.

### B-4. 외형 간소화와 창작 가능성 보존 — Issue #40 댓글
[2026-11-04 사용자 원문 포함](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6628949718):

> 가능성은 활짝 열어도 돼. 자유롭게 활짝 열어놓도 돼. 너무 복잡해지게 만들지는 말자. 지금 이것만 보고서 복잡하다고 할 수는 없지만 뭔가 나중에가 걱정이 되기 때문에.

**판정:** '프로그램이 이미 복잡하다'는 현재 진단이나 기능 축소 허가가 아니다. 자유도·정밀 편집은 보존하되 실제 UI 검증 단계에서 과잉 노출/중복을 줄인다.

### B-5. 도미노식 후속 구상을 사용자에게 반복 추인받지 않음 — 2026-11-05
[직접 사용자 발언을 보존한 운영 헌장](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md):

> 계속 이정도 퀄리티로 설계하면서 내가 다음이라고 하지 않아도 계속 다음걸 구상할 수 있지? 내가 멈추라 할때까지 이정도 퀄리티 유지하면서 구상해서 깃허브에 정리까지 해놔.

**판정:** 증거가 있어야 할 기술적 최종 선택을 앞당기지 않으면서도, PROVISIONAL AI 설계와 테스트 가설 연구는 계속할 수 있다.

## C. 기존 원문을 통째로 확인하는 출처 목록

이하 파일은 **원문을 축약해서 여기로 옮긴 것이 아니다.** 아래 경로가 원본이며, 이번 작업은 원본을 수정하지 않는다. 링크에는 본 작업 시작 당시 main 커밋 SHA를 고정해 나중의 문서 수정과 혼동하지 않도록 한다.

**과거 세부 설계/채택·보류 기록**
- [00_새대화_인계안내.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/00_새대화_인계안내.md) — 변경/정정 누적, 2026-10-29 결정 연결.
- [01_프로젝트_연구보고서_전체맥락.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/01_프로젝트_연구보고서_전체맥락.md) — 이전 설명의 맥락.
- [02_프로토타입_설계명세서_협의용.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/02_프로토타입_설계명세서_협의용.md) — 13.6~13.13 조작기와 UI 생성, 13.25~13.38 스킬/분기 확정.
- [03_의사결정기록_연대기_채택보류폐기.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/03_의사결정기록_연대기_채택보류폐기.md) — 직접 승인·보류·이전 OPEN이 최신 DL로 해결된 이력.
- [04_구현현황_프로토타입범위_검증계획.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/04_구현현황_프로토타입범위_검증계획.md) — 당시 시험 계획. 2026-11-06의 실제 최신 구현 증거는 아님.
- [05_공식매뉴얼_비교조사_레지스터.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/05_공식매뉴얼_비교조사_레지스터.md) — 공식 선례·실제 자체 검증 구별.
- [06_비정형_창작조작_공식선례_탐색.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/06_비정형_창작조작_공식선례_탐색.md) — 개별 적용 전 연구 후보.
- [07_세부_파라미터_컨트롤_패턴_카탈로그.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/07_세부_파라미터_컨트롤_패턴_카탈로그.md) — 특이한 노브·슬라이더·제스처의 패턴. 제품별 기본 적용 승인과 다름.
- [08~28 전문](https://github.com/ronarkim-max/creative-workstation/tree/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive) — 스킬/분기/엔진/변환/성능/창작/현상 포착/전문 AI의 원문 상세 연구. 특히 09 파일에서 초기에 '미승인'이라고 쓴 부분은 후반 DL-061 승인 업데이트와 함께 읽어야 한다.

**사용자 승인과 최신 정정의 이슈·댓글 원본**
- [Issue #7 전체](https://github.com/ronarkim-max/creative-workstation/issues/7) — 초기/후속 승인, UCR 2026-11-02 승인 댓글, 2026-11-05~06 인계, 부분 구현과 실제 시험 등급.
- [Issue #33 전체](https://github.com/ronarkim-max/creative-workstation/issues/33) — AI 호출 위치의 두 차례 사용자 정정.
- [Issue #39](https://github.com/ronarkim-max/creative-workstation/issues/39) 및 [Issue #40 전체](https://github.com/ronarkim-max/creative-workstation/issues/40) — 22라운드 사용자 인터뷰, 2026-11-02~03 결정과 CAP-01 후속 정정.
- [Issue #44 전체](https://github.com/ronarkim-max/creative-workstation/issues/44), [#45](https://github.com/ronarkim-max/creative-workstation/issues/45), [#47](https://github.com/ronarkim-max/creative-workstation/issues/47) — 디자인 레퍼런스 원본, 보기 독립/구조 세밀화 보류/브라우저, 전체 시각 리디자인.
- [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46), [PR #48](https://github.com/ronarkim-max/creative-workstation/pull/48) — AI 전문성/외부 기술·연구 원문(일부 Draft·PROPOSED).
- [PR #49](https://github.com/ronarkim-max/creative-workstation/pull/49), [PR #51](https://github.com/ronarkim-max/creative-workstation/pull/51) — 2026-11-06 main 병합된 조사·차용·도미노 설계 철학.
- [PR #43](https://github.com/ronarkim-max/creative-workstation/pull/43), [PR #50](https://github.com/ronarkim-max/creative-workstation/pull/50), [PR #52](https://github.com/ronarkim-max/creative-workstation/pull/52) — Draft 브랜치의 실제 변경, 감사와 시험 기록. main에 모두 병합되었다고 가정하지 않는다.

**최신 작업 문서**
- [DECISIONS_CURRENT.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DECISIONS_CURRENT.md) — **요약**이므로 위 원문과 후속 댓글을 대체하지 않음.
- [USER_REQUIREMENTS_INTERVIEW.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/USER_REQUIREMENTS_INTERVIEW.md) — 인터뷰 답과 후속 해석·정정 대조.
- [PLAN_20261103.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/PLAN_20261103.md) — 구 계획. 이 원문은 삭제하지 않고 이번 작업에서 새 운영 규칙을 덧붙임.

## D. 원문/요약 불일치가 생길 때

1. 최신 사용자 직접 발언 및 실제 승인 증거를 최우선.
2. Issue 댓글의 '사용자 원문'이 구체적이라면 최초 이슈 본문·계획의 일반 설명보다 우선.
3. archive 본문 중 초창기 OPEN은 후속 승인·정정으로 SUPERSEDED될 수 있다.
4. 구현 테스트에 적힌 임시 가설은 사용자 승인과 구별.
5. 이번 요약/계획이 원문과 다르면 원문을 고치지 말고 **새 정정 + 이유 + 정확한 출처**를 추가.
6. 사용자 전체 과거 대화의 완전한 원시 로그가 GitHub에 없을 수 있다. 추정한 복구 문구를 '원문'이라고 쓰지 않는다.

**원문 보존 검증:** 이 작업은 docs/archive 기존 파일과 Issue 원문을 덮어쓰지 않는다. 상기 고정 SHA로 이전 내용을 재확인할 수 있다. 이번 요청의 ChatGPT 메시지는 A절에 발화 그대로 보존한다.
