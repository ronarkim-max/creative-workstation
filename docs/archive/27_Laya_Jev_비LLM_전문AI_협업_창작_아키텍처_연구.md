# 27 — Laya·Jev와 비LLM 전문 모델을 적극 활용하는 AI-native 다매체 창작 시스템

- 날짜: 2026-10-30
- 출발 사용자 요구: “야 이거 잠깐 킵해놓고 이 아이디어 어때 laya 쓰자. Llm 만 쓰지 말고 제브나 라야같은 ai도 같이 적극적으로 활용하자”
- 상태: **DL-073 방향 승인** = LLM 독점이 아닌 다중 전문 AI 적극 활용, Laya·Jev 비교/통합 검토. **모델별 실제 배치·벤치마크·기술 스택은 미승인·미구현.**
- 이전 연구 일시 보류: **UX-BOUNDARY-01**의 editable Selection Expression + Observation Boundary / Dependency Cut Inspector 추천 D. **폐기·상세 승인으로 해석하지 않음.** 재개 지점: 문서 26.

## 1. 결정의 이유: 새로운 창작법을 위해 도구 자체에 AI가 다양하게 개입

이 프로젝트는 LLM 채팅 UI에 Max/TouchDesigner/Blender 기능을 덧붙이는 것이 아니라, 인간이 포착한 성질/부분을 자유롭게 해체·변형·새 생성 원리로 발전시키는 프로그램이다. LLM은 계획/추론/코드 제작에 강점이 있지만, 비언어적 감지·영상 세그멘테이션·오디오 임베딩·제어 패턴·저지연 분류에는 특화 모델과 DSP/컴퓨터비전/고전 알고리즘이 필요할 수 있다. 모델 선택은 ‘AI 수 많이 쓰기’가 아니라 실제 창작 과제를 빠르고 정확하게 수행하기 위한 수단.

## 2. 무엇이 사실인가: Jev/Laya 비교

- TypeSafe Jev: System One 모델. 문자열/텍스트 JSON 상태 + typed question → `choice`/`score`/`noul`의 형식 있는 판단과 확률. 자유문장·코드·이미지·영상·오디오를 직접 생성/분석하는 멀티모달 모델 아님. 공식 https://docs.typesafe.ai/introduction
- ConvAI Innovations Laya: non-autoregressive decision model, Jev 계열 문제 형식과 유사. 로컬 실행 가능한 Apache-2.0 공개 가중치. 한국어 지시는 영어 모델이 아닌 `laya-multilingual` 등을 우선 평가. Hugging Face https://huggingface.co/convaiinnovations/laya ; 개발자 https://laya.convaiinnovations.com/ ; GitHub https://github.com/NandhaKishorM/laya
- **중요한 한계**: 후보 답을 미리 주는 판단이므로 열린 창작/미지의 성질/새 알고리즘을 Laya·Jev만으로 생성할 수 없음. Laya 모델 카드상 base checkpoints의 도메인 미세조정 없는 정확도와 confidence overcalibration 문제, 긴 문맥·많은 옵션 한계. 33ms 등의 숫자는 특정 하드웨어/벤치마크 측정이지 우리 앱 end-to-end latency 보장 아님. Laya와 Jev의 정확도 우열도 자체 데이터셋으로 검증.

## 3. 제안하는 다중 AI 구조: 역할/작품 공유, 모델 교체 가능

```text
사용자 작업/비언어 입력/Result View/작품 원본
  ├─ 지각 AI: 오디오 특징/embedding, 영상 mask/trajectory, 3D/센서 feature
  ├─ System One 결정 AI: Laya 기본 실험, Jev 벤치마크/옵션
  │    └─ 정해진 작업 유형 라우팅, 요청 맥락 분류, 낮은 확신시 에스컬레이션
  ├─ LLM·코드 에이전트: 열린 탐색, 계획, 신규 DSP/셰이더/선택식/변환/GUI 개발
  ├─ 생성·학습 AI: 사용자가 선택한 목적/비목적 실험을 위한 생성·변형 모델
  └─ 결정론적 정책·타입·실행 검증: 권한, RT 안정성, GPU/DSP 적합성
           ↓
   동일한 Artwork Graph·Capability Registry·Selection Expression·Fragment·Skill Registry
           ↓
   비실시간 계획/검증 → 안전한 실행 경계 → 오디오/GPU/센서 엔진
```

**정책 구분**: decision model의 분류/위험 점수는 권한 승인 자체가 아니다. 실제 권한은 deterministic policy gate가 통제. 단순 라우팅은 불확실하면 LLM/사용자에게 escalation. 미학적 선호 점수로 자유 실험 후보를 검열하지 않음.

## 4. 실제 창작 경험 예시

사용자: “아까 입자가 주저한 구간만 뜯어내서 음악의 리듬으로 만들고, 원래 구조도 계속 뜯어보고 싶어.”
1. Result View 선택 정보 + 영상 segmentation/tracking/optical flow 등으로 후보 영역/운동 특성을 표시(확정 아님).
2. Laya/Jev는 `capture / inspect_dependency / create_feature / transplant` 같은 **이미 정의된 처리 성격 분류**를 수행할 수 있다. 복합 명령은 분리, 확신 낮으면 LLM이 구조화.
3. LLM/프로그램 분석기가 실제 원본 그래프에 연결된 계산과 관찰된 특성을 분리하고, 필요한 새로운 리듬 생성기/변환 코드를 개발한다. 원본 없는 부분은 근사임을 표시.
4. 사용자는 계속 자유롭게 선택 경계를 바꾸고, 포착한 부분을 결과/원본 알고리즘/측정 feature/새 규칙 중 원하는 표현으로 추출·결합·수정.
5. 저지연 코어 DSP는 모델의 원격 호출·추론을 기다리지 않고, AI 분석은 비실시간 경로에서 실행.

## 5. Laya/Jev 외 모델 후보 (현재 통합 결정 아님)

- **SAM 2/유사 세그멘테이션**: 비디오/이미지 내 사용자가 가리킨 물체를 분리/추적; 그러나 ‘머뭇거림’이 무엇인지/왜 생겼는지는 별개 분석. Meta 공식 https://ai.meta.com/research/sam2
- **CLAP/유사 오디오 임베딩**: 소리와 텍스트의 유사성 표현, 청각적 포착 후보/검색. 음원의 실제 합성 과정까지 복원하지는 못함. LAION https://github.com/LAION-AI/CLAP
- 특징 추출, 스펙트럼·운동·시뮬레이션 분석, 광학 흐름/학습 기반 feature detector, 통계 추론, symbolic regression/시스템 식별 등의 비LLM 방식은 별도 연구. 새로운 알고리즘 생성·구현은 LLM/code agent와 실행 검증 결합.

## 6. Laya 도입 시 우선 테스트할 세 가지 판단 작업

1. **의도와 맥락 라우팅:** ‘결과에서 특정 현상 추출’, ‘원본 노드 변경’, ‘새 변환 알고리즘 생성’ 등 복합 작업/모호한 요청 감지. 복수 태그 지원 필요, choice 하나로 전체를 강제하지 않음.
2. **편집 작업 분류:** 단순 파라미터 변경 vs 구조/코드 수정 vs 공연 중 안전 적용 요구 같은 **작업 성격 추정**. 실제 위험/권한은 별도의 결정론적 시스템이 계산.
3. **AI 스킬 선택 보조:** 후보 skill/tool 적합성 shortlist; 미등록 새로운 스킬 생성 권리를 막지 않음.

자체 한국어·음향·시각 교차매체 예시 데이터셋 생성 후, false routing rate, 실측 latency, calibration/ECE, 에스컬레이션 비율, LLM-only baseline 대비 정확도·비용 측정. 실제 AI API 비용 이외 GPU 메모리·전력·CPU 간섭·GPU 경쟁과 RT 오디오 안정성 평가. Jev API vs self-host Laya를 공통 Adapter로 교체 가능하도록 구성.

## 7. 피해야 할 설계 실패

- Laya/Jev를 **창작자의 미학적 판단**이나 **무목적 실험 결과 승인자**로 사용하지 않기.
- Choice가 미리 정해진 항목만 다루므로 사용자 창작 자유도를 고정 범주로 가두지 않기.
- 불확실한 확률값을 ‘안전하다’는 보장으로 해석하지 않기.
- 30~100ms 수치에 속아 DSP 48kHz 오디오 콜백에서 Laya/Jev 호출하지 않기.
- 시각 mask/오디오 embedding을 원본 생성 알고리즘이라고 혼동하지 않기.
- local/free weights를 개발·운영 비용 0원이라고 오인하지 않기.

## 8. 현 단계의 권고와 재개 지점

**채택된 큰 방향**: 여러 형태의 AI를 적극 활용하는 교체 가능한 AI 모델 아키텍처. **추천, 상세 승인 전**: Laya multilingual을 첫 로컬 의사결정 PoC로, Jev를 비교용/호스팅 후보로 평가. CLAP·SAM 같은 비언어 전문 모델을 창작 포착 실험에 비교 연결.

**원래 주제 킵**: `26_자유포착경계_선택식_의존성컷_다매체_UX_연구.md`의 UX-BOUNDARY-01 D(미승인)에서 재개. 아직 실코드·모델 연결·프로토타입 구현 없음.
