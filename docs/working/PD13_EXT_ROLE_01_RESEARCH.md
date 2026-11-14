# PD-13 EXT-ROLE-01 — Houdini·Unreal·Resolume 조사 (2026-11-09 새벽, Claude Opus 5.5)

상태: **조사 문서(EXT-ROLE-01 단계)** — 설치·연결·구현은 아직 없음. 판정은 PROPOSED(사용자 결정 전).
읽은 원문: 마스터 플랜 PD-13 절 전문(CW-EXT-ROLE-DEDUP·EXT-ROLE-01→03·EPL-01) · 결정 NIGHT-INSTALL-01("무료인 것만 설치하고 유료는 조사 문서만") · 아래 공식 자료.

## 0. 왜 설치를 못 했나(정직)
- **Houdini Apprentice(무료)**: 받기에 SideFX 계정 로그인이 필요(공식 FAQ). **Unreal(무료)**: Epic Games 계정 + 런처 로그인이 필요.
- 계정 만들기·로그인은 사람의 계정 동작이라 Claude가 대신하지 않는다(밤샘 승인 NIGHT-EXT-01에서도 "계정은 안 함"). → **아침에 사용자 결정**: 계정으로 로그인해 받아 둘지, 아니면 조사만으로 둘지.
- Resolume은 유료(데모는 워터마크) — 결정대로 조사 문서만.

## 1. 기존 4종에 없는 가치가 있나 — 후보별 요약
| 후보 | 공식으로 확인한 바깥 연결 | 우리 4종(Blender·TD·Max·Live)과 겹침 | 고유하게 열 수 있는 창작 | 걸림 |
|---|---|---|---|---|
| Houdini(Apprentice) | Python(hou 모듈)·HDA, Houdini Engine은 Apprentice 자산을 못 씀 | Blender 지오메트리 노드·TD SOP와 절차적 생성이 겹침 | **대규모 절차적 시뮬레이션**(FLIP 유체·Vellum·Pyro)과 그 노드 그물을 "구조"로 뜯기 — Blender보다 깊은 원리 노출 | Apprentice: 1080p 렌더 제한, 다른 형식으로 내보내면 워터마크, 비상업, 3rd-party 렌더러 안 됨, 기계 하나에 묶임 |
| Unreal Engine | Remote Control(Beta): Blueprint/Python에 노출된 함수 호출·속성 읽기/쓰기, HTTP(REST 비슷)·WebSocket, 패키지 빌드는 기본 꺼짐(`-RCWebControlEnable`) · 에디터 Python | TD 3D·Blender EEVEE 실시간과 겹침 | **대규모 실시간 인터랙티브 3D 장면**(넓은 공간·물리·Lumen 빛) — 설치·전시용 | Beta 기능, 무거움(GPU·디스크), Epic 계정, 수익 기준 로열티 |
| Resolume Arena/Wire | REST API(Swagger, 환경설정 → Webserver) · 7.26부터 **로컬 MCP 서버**(Arena: 작곡판 읽기·고치기 — 파일·소스·효과·레이어·열; Wire: 노드 만들기·잇기·값·ISF 셰이더) · OSC | TD의 영상 합성·출력과 크게 겹침 | **공연 영상 운영·다중 출력(프로젝션 매핑·LED)** — 실제 무대 운영의 안정성 | 유료(데모 워터마크). MCP는 "공연 중보다 작곡 만들기용"이라고 공식이 말함 |

## 2. 권장(PROPOSED)
1. **Resolume = 보류(조사만)**: 고유 가치는 "실제 공연 출력 운영"이고 그건 PD-14/15 공연 단계에서 필요해질 때 재평가. 지금 TD로 같은 창작 과제가 됨. 7.26 MCP는 연결 비용이 낮아 그때 1순위 어댑터.
2. **Houdini = 가장 유력한 A/B 후보**: "실제 생성 원리를 뜯는다"는 우리 핵심과 가장 맞음(노드 그물이 곧 원리). 다만 Apprentice 제한(비상업·워터마크)이 작품 결과물에 걸림 → A/B는 "원리 추출" 과제로만(렌더 결과는 판단에 쓰지 않음).
3. **Unreal = 보류**: 대규모 공간 작품이 생길 때. 지금 작품 규모에선 TD·Blender로 충분, 비용(무게·계정·Beta)이 큼.

## 3. EXT-ROLE-02 A/B 계획(설치가 결정되면 — Houdini부터)
- 같은 과제: **작품 1의 3D 표면 출렁임**을 (A) 지금 경로(앱 form3d + Blender) / (B) Houdini SOP·Vellum로 만들고, 각각에서 **구조(노드·식·연결)와 결과를 함께 뜯을 수 있는지**(AI-STRUCT-CORE) 비교.
- 잴 것: 노출되는 원리의 깊이(노드 수·매개변수·식이 우리 구조로 오는가), 지연(값 왕복 ms), 편집 가능성(우리가 바꾼 값이 Houdini 원본에 되돌아가는가), 실행 취소·원본 보호, 운영 비용(설치 크기·켜는 시간).
- 차별이 없으면 연결하지 않음(마스터 플랜 규칙).

## 4. 아침에 사용자가 정할 것
- Houdini Apprentice: SideFX 계정으로 직접 받아 설치해 줄지(또는 받아만 두면 Claude가 설치·시험) / 조사로 끝낼지.
- Unreal: 지금은 보류 권장 — 동의하는지.

## 출처
- SideFX Apprentice FAQ: https://www.sidefx.com/faq/apprentice/ · Apprentice 제한: https://www.sidefx.com/faq/question/apprentice-restrictions/
- Unreal Remote Control: https://dev.epicgames.com/documentation/de-de/unreal-engine/remote-control-for-unreal-engine
- Resolume REST API: https://resolume.com/article/132 · Resolume 7.26(MCP·REST): https://resolume.com/blog/34484

Philosophy fit: 넓힐 후보를 "고유 창작 가능성"으로만 거름(겹치는 도구는 안 붙임 — 단순한 조작 원칙). 줄인 것 없음. 설치는 계정 문제로 사용자 결정 대기.
