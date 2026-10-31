# 28 — Laya 우선 도입 및 전문 AI 후보 포트폴리오 (2026-10-30)

## 상태/사용자 의도
- **Laya 우선 사용 선호**: 사용자는 로컬 실행·네트워크 의존성 축소·지연 절감 가능성을 이유로 Jev보다 Laya를 우선적으로 고려함. 이는 설치/성능검증/최종 채택 승인과 다름.
- LLM을 제외하는 것이 아니라 **판단 AI + 지각 AI + 생성 AI + 새로운 도구를 코딩하는 AI + 사용자 시연으로 배우는 AI + 비목적 탐색 알고리즘**의 공용 시스템을 지향.
- 이전 26 UX-BOUNDARY-01 관찰/의존성 추출 선택 D안은 일시 킵, 미승인 그대로 유지.

## 우선 후보 (실제 설치/검증 전)

| 계층 | 후보 | 구체 역할 | 실행 및 사실/주의 |
|---|---|---|---|
| 판단/라우팅 | **Laya multilingual** | 사전에 알려진 툴 선택/짧은 작업 분류/전문 AI 호출 | 로컬 322M, 자체 T4 약 32.8ms/question, CPU 등에서 다르게 측정. 선택지 밖 새로운 창작법은 LLM/사용자에게 에스컬레이션. Apache 2.0 https://huggingface.co/convaiinnovations/laya |
| 청각 검색·인식 | **LAION CLAP** | 텍스트/소리 embedding 유사도 → 비언어 소리 선택 후보, 유사 재료 검색 | 원본 DSP 인과를 복원하거나 sample-level time locator 아님. 구간 탐색은 sliding window + DSP 특징. 저장소 CC0, weights별 별도 확인. https://github.com/LAION-AI/CLAP |
| 영상 포착 | **Meta SAM 3** | 객체의 mask/track, 클릭·텍스트·예시 기반 영상 공간 추출 | 객체 선택이지 '머뭇거림' 생성 원인 인식은 아님. 특수 SAM License와 무거운 GPU 요구. https://ai.meta.com/research/sam3 |
| 학습 가능한 사운드 생성 | **IRCAM RAVE** | 훈련한 사운드의 잠재공간을 연속 조작하고 신경망 실시간 악기 설계 | Windows VST 베타, streaming export, 학습 VRAM 큰 모델 있음. latent axes의 예술적 의미는 자동으로 보장되지 않음. https://github.com/acids-ircam/RAVE |
| 구조적으로 조작 가능한 신경합성 | **Magenta DDSP** | 오실레이터·필터·노이즈 신호처리 구조를 미분 가능한 학습 그래프와 결합 | 관찰 데이터에서 파라미터 학습/변형. 신호처리 그래프와 훈련 모델 매개변수의 의미를 엄격히 구분. Apache 2.0 code. https://github.com/magenta/ddsp |
| 특정 소리 분리 | **AudioSep** | 자연어 기준 원하는 오디오 구성 분리 | 32kHz STFT/일부 분리 성능 한계, 아티팩트·원본 재구성 아님. https://github.com/Audio-AGI/AudioSep |
| 공간·3D 재료 | **VGGT** | 이미지에서 깊이, 카메라 자세, 포인트 맵, 3D 궤적 추정 | procedural 3D 원본 재현 아님; 원본 체크포인트 비상업, commercial 1B checkpoint 따로 확인. https://github.com/facebookresearch/vggt |
| 생성/스케치 | **ACE-Step 1.5** | 음악 오디오 생성/참조/부분 재생성/음악 요소 생성 | 오디오 파일의 원본 DSP/노드 구조가 자동 제공되는 것 아님. 버전·모델별 VRAM 상이, 배포 라이선스 검증. https://github.com/ace-step/ACE-Step-1.5 |
| DSP/셰이더 코드 제작 | **Qwen3-Coder 계열 + cloud coding AI** | 새 연산/시뮬레이션/GUI/스킬 작성 → 테스트 → 등록 | Qwen3-Coder-Next는 MoE 활성 파라미터 3B지만 총 80B 가중치, 4bit GGUF ~48GB. 일반 GPU에서 항상 로컬 적합한 모델 아님. https://github.com/QwenLM/Qwen3-Coder |
| 소수 시연으로 센서-표현 매핑 | **Wekinator형 interactive ML** | 사용자가 '이렇게 움직이면 이런 소리' 예시 몇 개를 보여주면 작은 모델을 학습 | 꼭 특정 사전학습 모델을 쓸 필요 없음: 회귀/분류/동적 시간 왜곡 등 가벼운 학습 파이프라인. https://learn.hoou.de/mod/book/view.php?chapterid=1278&id=4849 |
| 비목적 탐색/다양성 확장 | **MAP-Elites / Novelty Search (pyribs)** | 여러 독립적 생성 후보·성질 공간을 넓게 탐색 | 엄밀히 '사전훈련 AI 모델'이라기보다 탐색 알고리즘. 사용자 미학 점수 자동 최적화하지 말 것. https://docs.pyribs.org/en/stable/readme.html |
| 라이브 음악 참고 | **Magenta RealTime 2** | MIDI/오디오/텍스트 기반 실시간 신경 음악 연주 | 공식 로컬 최적화는 2026-06 기준 **Apple Silicon**, Windows PC의 기본 실행 엔진 후보로 바로 가정하면 안 됨. 공식 control latency 약 200ms(특정 HW), 40ms frame. https://magenta.withgoogle.com/magenta-realtime-2 |

## 제품 핵심 아키텍처 제안 — 미승인

```
[인간/작품/실제 소리/영상/센서]
    -> Selection + Feature Registry (관찰 결과/확인된 원본/추정 분리)
    -> Laya: 필요한 기존 전문 기능의 좁은 라우팅 판단
        -> CLAP / SAM3 / AudioSep / VGGT: 포착/특징/분리
        -> RAVE / DDSP / ACE-Step: 생성 및 음향 변형
        -> Wekinator-style small ML: 시연 기반 연속 모듈레이션
        -> pyribs: 다양성 및 새로운 현상 탐색
        -> coding agent: 없는 기능의 DSP, shader, UI, transform 코드 작성
    -> typed fragment/parameters/graph/Provenance
    -> Safe Compile/Test/State Sync -> RT DSP/GPU/IO
```

**반드시 지킬 원칙**: (1) 전문 AI 모델은 플러그인/Provider 형태로 교체 가능, (2) 하나의 UI 선택/작품 그래프 공유, (3) Laya는 미학적 가능성의 검열/전권 결정자가 아님, (4) 비싼 추론은 실시간 오디오 콜백과 격리, (5) inference 모델의 mask/embedding/예측 결과를 원래 생성 알고리즘이라고 혼동하지 않기, (6) 모델/체크포인트 사용권과 추론·훈련 GPU 경합과 latency 계측, (7) 사람의 포착→해체→새 원리화 자유를 상위 기준으로 삼기.

## 실험 제안 / 우선순위 (아직 사용자 승인 전)
- P1 Laya-multilingual 한국어 크리에이티브 라우팅 vs 작은 LLM/규칙형 baseline 정확도·응답·GPU 점유 비교.
- P2 CLAP(소리) + SAM3(시각)로 사용자가 포착한 시간·공간 부분의 후보 표시; 원본 구조와 inference 분리.
- P3 RAVE/DDSP에서 신호의 한 성질을 조작 가능한 연속 제어 포트로 변환, 다른 매체 파라미터에 연결.
- P4 Wekinator형 시연 학습 및 pyribs novelty diversity 실험으로 **말로 설명 어려운 행동/예술적 목적 없는 탐색**을 구현.
- P5 필요해지면 AudioSep, ACE-Step, VGGT, 코딩 에이전트 확장. 고해상도 생성 모델은 저지연 core 밖 백그라운드/오프라인에서 처리.

**검증 미완**: 실제 사용자의 하드웨어, 실행 시간/VRAM, 모델 성능, 작품 결과는 미측정. 현재 AI 모델 설치·실행이나 프로그램 코딩 시작하지 않았음.
