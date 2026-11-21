# 실전 작품 ART-TIDEWELL-01 「조수정(潮水晶) — Tidewell」 콘셉트·구조·평가 기준

> 근거: 사용자 첨부 지시(2026-11-22 00:55, `/mnt/user-data/uploads/d2277884-attachment.txt`) 2절.
> 이 문서는 **제작 전에** 고정한 콘셉트·구조·평가 기준이다. 결과 보고는 맨 아래 "검증 기록"에만 쌓는다.
> 상태 표기: 완료 / 부분 / 실패 / 미검증 / 차단. VM(클라우드)에서 확인한 것과 PC(진짜 TD·Max·설치본)에서 확인한 것을 섞지 않는다.

## 1. 콘셉트
지하 소금 동굴의 한 방. 고인 염수 위로 **소리의 압력에 반응해 결정이 자라고, 침묵 속에서 녹는다.**
결정은 소리를 듣기만 하지 않는다. **자란 결정의 표면적과 모양이 다시 동굴의 공명(소리)을 바꾼다.**
그래서 소리와 형태가 서로를 길러 내는 하나의 생태가 된다. 빛은 염수 수면의 굴절(커스틱)과 결정 내부 산란으로만 들어온다.
미학: 차갑고 느린 시간, 미세한 소리 입자, 광물성의 투명함. 음악은 '곡'보다 '장(場)'이고, 박은 물방울과 결정 균열의 틱이다.

## 2. 시간 구조 (월드 타임라인 하나 · 72 BPM · 64마디 ≈ 3분 33초)
| 장 | 마디 | 소리 | 형태·빛 |
|---|---|---|---|
| I 핵(Nucleation) | 1–12 | 드문 물방울 틱(앱 시퀀서), 아주 낮은 모달 공명(Pd) 한두 개 | 어둠, 결정 씨앗 하나, 수면 커스틱만 희미하게 |
| II 부착(Accretion) | 13–32 | 모달 공명 뱅크가 결정 면적을 따라 늘어남(Pd), FM 금속성 배음(Max) | 결정이 가지 치며 자람(GN), 내부 산란·분산 빛, TD 커스틱·잔상 |
| III 범람(Brine Flood) | 33–48 | 그래뉼러 폭풍(Pd), FDN 잔향이 넓어짐(Max), 앱 베이스 드론 | 결정이 녹고 다시 맺힘, 카메라가 내려가 수면 아래로, TD 피드백·굴절 왜곡 최대 |
| IV 침전(Sediment) | 49–64 | 공명이 하나씩 빠지고 낮은 드론과 마지막 틱 | 카메라가 천천히 떠오르며 빛이 꺼짐, 결정은 남은 모양으로 굳음 |

장 경계·연속 변화는 **월드 타임라인 레인**(Renat Table)이 쥐고, Blender 프레임(24fps)·TD·Max·Pd가 같은 시계(`/cw/world/*`, `[r cw_time]` 등)를 따른다.

## 3. 프로그램별 역할과 양방향 고리
- **Blender(앱 안 내장 Blender)**: Geometry Nodes 결정 성장 구조(성장·분기·녹음 입력을 노출), 염수 수면, 동굴 벽. 재질: 결정(투과·분산·내부 볼륨), 염수(굴절·흡수), 암염 벽(변위·거칠기). 조명: 수면 아래 커스틱용 스폿 + 체적 안개 + 차가운 림. 카메라 4장 이동 키프레임.
- **TouchDesigner**: Blender 그림 위에 수면 커스틱(GLSL), 결정 잔상·피드백, 오디오 분석(대역별 에너지)으로 반짝임·굴절 왜곡, 최종 합성.
- **Pure Data(앱 안 Pd 트랙)**: 모달 공명 뱅크(결정 면적·성장값 → 기본 주파수·감쇠), 그래뉼러 물소리, 장 전환 제어.
- **Max**: FM 금속 배음 + 피드백 딜레이 네트워크(FDN) 잔향, 결정 굴절률/TD 밝기 → 잔향 크기·감쇠.
- **Renat Table**: 시퀀서(물방울 틱·드론 편곡), 노드(신호 다듬기·연결), 월드 타임라인(장 구조), 모든 프로그램의 구조를 한 화면에서 고침.

양방향 고리(작품의 핵심 — 하나라도 실제로 흐르지 않으면 '부분'):
1. 소리 → 형태: 틱 트랙 엔벌로프 → GN `Growth` 입력(결정이 박마다 맺힘).
2. 형태 → 소리: Blender 평가 면적 → Pd `[r cw_area]` 모달 기본 주파수 / 앱 FM 변조 지수.
3. 소리 → 빛: 앱 소리 신호(sound) → TD 커스틱 세기·잔상.
4. 빛·형태 → 소리: TD(또는 Blender) 값 → Max 잔향 크기. (TD → 앱 값 길이 없으면 그것이 이 작품이 찾은 구조적 한계 → 3절 결함으로 고침)
5. 시간 → 전부: 월드 타임라인 레인 → GN `Dissolve`·조명 세기·카메라·Pd 장 번호·Max 잔향.

## 4. 평가 기준(제작 전 고정)
| # | 기준 | 통과 조건 | 확인 방법 |
|---|---|---|---|
| E1 | 형태 완성도 | 결정이 절차적으로 분기·성장하고 재질·빛이 기본값이 아님(투과·분산·체적), 4장 카메라가 다름 | 진짜 Blender 렌더 4장(각 장 대표 프레임) 직접 봄 |
| E2 | 소리 완성도 | 사인파 하나가 아닌 층: 모달 뱅크(≥12 모드)·그래뉼러·FM·FDN, 클리핑 없음(true peak < −1 dBTP), 장마다 스펙트럼이 다름 | 진짜 libpd/엔진 WAV 렌더·측정(피크·LUFS·장별 중심 주파수) |
| E3 | 양방향 | 3절 고리 1~5가 각각 값이 실제로 흐름(입력 바꾸면 반대편 측정값이 바뀜) | 고리마다 바꿔 보고 측정(VM: 1·2·5 · PC: 3·4) |
| E4 | 시간 전개 | 장 경계에서 소리·형태·빛이 함께 바뀜, 같은 시계 | 월드 타임라인 위치별 측정 |
| E5 | 직접 편집 | 완성본에서 GN 노드 값·재질 노드·Pd 패치·시퀀서 클립·레인을 Renat Table에서 고쳐 결과가 바뀌고 실행 취소로 돌아옴 | e2e/진짜 종단 + PC |
| E6 | AI 조작 | 진짜 Claude(구독 CLI)에게 Renat Table로 이 작품의 일부(예: 장 III 추가·수정)를 시키고 결과를 부분 채택 | PC(설치본 P29) |
| E7 | 성능·안정 | 실시간 재생 중 오디오 끊김 0, 메모리 증가 없음(10분), 저장→종료→다시 열기 복구 | VM 측정 + PC |
| E8 | 재현성 | 저장소의 원본(빌드 글·패치·.cw 프로젝트)만으로 다시 만들 수 있음 | 깨끗한 폴더에서 다시 짓기 |

## 5. 원본 위치(만들어지는 대로)
`integrations/artworks/tidewell/` — `blender/`(bpy 빌드 글·.blend), `pd/`, `max/`, `td/`(TD 빌드 글), `project/`(Renat Table 프로젝트), `renders/`·`audio/`(결과물은 크면 저장소 밖, 해시만).

## 6. 검증 기록
(아래에 날짜·상태·근거로 쌓음)

### 2026-11-22 Blender 부분 (VM · 진짜 Blender 5.3 = PyPI bpy · 브랜치 `claude/art-blend`)
읽은 원문: 사용자 지시 첨부 전문(`d2277884-attachment.txt`) · 이 문서 1~5절 · `AGENTS.md` · `PROJECT_VISION.md` · `integrations/blender_sidecar.py`(open/read/edit/evaluate/frame/render) · `blender_struct_edit.py` 머리말 · `app/e2e/assets/blend/make_blend.py` · `app/src/loop/beat-area-example.ts`.

**원본(재현 가능)** — `integrations/artworks/tidewell/blender/`
- `build_tidewell.py`: 빈 장면에서 bpy만으로 `tidewell.blend`를 지음(1.5초, 손으로 고친 곳 없음). `python3.13 build_tidewell.py [out.blend]`.
- `render_tidewell.py`: 장 대표 프레임 렌더(.blend는 저장하지 않음). Growth는 앱이 박으로 모는 입력이라 키가 없으므로 렌더 때만 장별 대표값을 넣음(I 0.16 · II 0.68 · III 0.92 · IV 0.86) — **렌더 속 Growth는 앱 박이 아니라 이 표의 값**(실제 박 → Growth 흐름은 E3 고리 1로 따로 확인해야 함).
- `tidewell.blend`(160 KB, 위 글로 지은 것).

**장면 구조(실제 노드 — 사이드카 read로 확인)**
- `Crystal` · 수정자 `GeometryNodes` · 그룹 `TW_Crystal`(노드 211 · 연결 250 · Frame 8개: 1세대 핵 결정 / 2·3세대 가지 / 크기 = 성장 × (1 − 녹음) / 결정 기둥 / 침식). 노출 입력 `Growth`·`Branching`·`Dissolve`(0..1) · `Seed`(정수).
  원리: 1세대 72점(노드 `TW_PrimaryCount`)마다 방향(위 + 무작위, Branching이 벌림)·태어나는 때(tw_birth)·멱분포 크기(tw_sz)·녹는 정도(tw_k)를 점 속성으로 → Duplicate Elements로 2세대(어버이마다 3)·3세대(2) 가지가 어버이 기둥 위 어딘가에서 다른 각도로 돋음(Branching 확률·각도) → 크기 = sz × clamp((Growth − birth)/0.2)^0.7 × (1 − 0.88·clamp(Dissolve·k)) → 육각 기둥(6각 · 옆 3분할) + 피라미드 끝면 인스턴스 → Realize → 침식(Subdivide 1 · Blur Attribute로 가장자리 둥글게 · 노이즈 구멍을 법선 안쪽으로). 셰이더가 읽는 속성 tw_age(어린 결정의 약한 방출)·tw_melt(녹은 결정의 서리 거칠기).
- `Brine` · `TW_Brine`(190×165 격자 · 결정 둘레 동심원 잔물결 + 4D 노이즈 너울 · 장면 시간으로 움직임 · 입력 Ripple 키프레임) + Solidify 2.6 m(닫힌 부피 → 물속 흡수).
- `Cavern` · `TW_Cavern`(이코스피어 벽: 큰 굴곡 노이즈 + Voronoi 결정면 + Wave 퇴적 줄무늬 변위 · 안쪽을 보게 뒤집음 + 바닥까지 닿는 소금 둔덕 기둥).
- 재질 5: `TW_CrystalMat`(투과 1 · IOR 1.544(암염) · 분산 Abbe 18(실제 42 — 보이게 과장, ASSUMPTION 미학) · 내부 Volume Absorption + Scatter · 결정 나이 → 방출 색) · `TW_BrineMat`(투과 · IOR 1.38 · 잔 범프 · 청록 흡수 + 실트 산란) · `TW_CavernMat`/`TW_SaltCrustMat`(Wave 줄무늬 + 노이즈 → 색 띠 · Voronoi 칸 4.5%/10%만 거울 같은 코트 = 결정 반짝임 · 범프 · 약한 SSS) · `TW_MistMat`(Principled Volume 0.011 · 이방성 0.6).
- 빛: `CausticSpot`(수면 아래 → 위 · 빛 노드 4D Voronoi 가장자리 두 겹 = 커스틱 무늬, W 선형 키로 흐름) · `CausticDown`(수면 바로 아래 → 둔덕 기둥·바닥) · `PoolGlow`(물속 옆) · `RimLight`(차가운 림) · `CoreGlow`(결정 안 따뜻한 빛). 월드는 거의 검정. 굴절 커스틱을 진짜로 추적하지 않고 Brine 그림자를 끈 뒤 빛 노드 무늬로 대신함(ASSUMPTION — Cycles MNEE를 쓰지 않은 이유: 2코어 CPU 렌더 시간).
- 시간: 24 fps · 1마디 80프레임 · 1..5120. 장 경계 1/961/2561/3841과 끝 5120에 카메라(`Cam` 위치·렌즈, `CamAim` 위치 — Track To) · Dissolve(0 → 0 → 0.04 → 0.72(3040) → 0.30(3480) → 0.42 → 0.22) · 빛 5개 세기 · Ripple 키. 장 I은 960 직전까지 어둠을 붙잡는 키를 따로 둠.

**측정(사이드카 evaluate, Crystal만, 장 II 시작 프레임 961)** — 상태: **완료**(VM 진짜 Blender)
| 바꾼 것 | 면적 | 부피 | 꼭짓점 |
|---|---|---|---|
| Growth 0.1 | 0.36 | 0.0087 | 220 |
| Growth 0.5 | 19.06 | 0.835 | 7 920 |
| Growth 0.9 | **51.04**(0.1의 142배) | 2.099 | 26 070 |
| Growth 0.9 · Dissolve 0.4 | 14.97 | 0.321 | 25 850 |
| Growth 0.9 · Dissolve 0.8 | 2.81 | 0.031 | 22 990 |
| Branching 0 / 1 (Growth 0.9) | 40.54 / 60.28 | 1.866 / 2.278 | 7 370 / 47 740 |
- 월드 프레임만 옮겼을 때(Growth 0.6): 1 → 24.43 · 2561 → 21.96 · 3040 → **1.82**(녹음 꼭대기) · 3480 → 10.10(다시 맺힘) · 3841 → 6.59 · 4400·5120 → 13.05(굳음).
- 구조 편집: 노드 `TW_PrimaryCount`.Count 72 → 24로 면적·꼭짓점이 줄고 72로 되돌리면 같은 값(역명령) · Seed 7 → 11로 배치가 바뀜.
- 장면 전체 평가 247 392 삼각형(사이드카 상한 400 000 안) · 2.4 s(공유 2코어 VM, 다른 작업이 함께 돎). Crystal만: Growth 0.5 0.24 s · 0.9 0.56~0.82 s.
  → **성능 주의(부분)**: 72 BPM 한 박 = 0.83 s. Growth 0.9 이상에서 박마다 평가하면 박 간격에 겨우 맞음(이 VM 기준). 줄일 손잡이: `TW_ErodeDetail` Level 0 · `TW_PrimaryCount`. PC(설치본)에서 다시 재야 함 — **미검증**.
- 앱 잇기 범위: 기존 예제(beat-area-example)의 면적 범위 0.5..3.5는 이 장면에 맞지 않음 — Tidewell에서는 Growth 0.05..0.95 → 면적 약 0.3..55. Pd `[r cw_area]`·FM 지수 잇기를 만들 때 이 범위를 써야 함(Pd/앱 담당에게 넘김).

**시험** — `integrations/tests/test_artwork_tidewell_blend.py`(7개, 진짜 bpy): 빌드 글이 돎 · 입력 4개가 사이드카 read에 보임(범위·Seed 정수) · Growth가 면적·부피를 10배 넘게 키움 · Dissolve 0.8이 면적 < 60%·부피 < 50%로 줄이고 0으로 되돌리면 같음 · 노드 값 편집·역명령 · 월드 프레임 3040이 Dissolve 키로 면적을 줄임 + Dissolve는 `animated` · 장 경계 키(카메라·Dissolve·빛 5) · 재질이 기본값이 아님. 기존 사이드카 시험(sidecar·world_frame·state·struct_edit) 25개와 함께 통과.

**렌더(Cycles CPU · 30% = 576×324 · 28샘플 + OIDN)** — `integrations/artworks/tidewell/renders/` (결과는 아래 "렌더 평가"에)

**찾은 결함(Renat Table 쪽)**
- BLEND-KEYED-INPUT-01 — **고침(작은 근본 수정)**: 키프레임이 쥔 GN 수정자 입력(여기서는 Dissolve)을 사이드카 `set-interface`로 고치면 그 자리 평가에는 들어가지만, 다음 `frame`(월드 타임라인 이동) 때 아무 말 없이 키 값으로 덮였다. read도 그 입력이 키에 묶였다는 것을 알리지 않아 앱이 사람에게 말할 수 없었다.
  최소 재현: Dissolve에 키 두 개 → open → set-interface Dissolve 0 → evaluate(면적 큼) → frame 3041 → evaluate(면적 작음, 고친 값 사라짐). 원인: Renat Table(사이드카가 애니메이션 상태를 읽지 않음) — Blender의 정상 동작(F-curve가 프레임마다 값을 씀) 자체는 결함이 아님.
  수정: `blender_sidecar.py` read의 그룹 인터페이스 입력에 `animated: true`(Blender 5 `properties.inputs.Socket_N.value`·4.x `["Socket_N"]` 경로의 F-curve), set-interface 답 note에 "키프레임 있음 — 프레임이 바뀌면 키 값으로 돌아감". TS 계약 `GnGroupInterface.animated?`(더하기만). **남은 것(미구현)**: 앱 화면이 이 표시를 써서 "키를 고칠까 / 이번만 바꿀까"를 사람에게 보이는 것 — 새 UX라 FIX-OR-FEATURE-01에 따라 사용자 결정 대상으로 남김.
- 관찰(결함 아님, 기록): bpy 모듈의 EEVEE는 이 VM에서 소프트웨어 GL이라 기본 큐브 320×180 한 장에 64 s — 렌더 확인은 Cycles CPU로 함.
