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

### 6-S 소리 부분(Pure Data + Max + 앱 시퀀서) — 2026-11-22 · 브랜치 `claude/art-sound` · Claude(무인)
읽은 원문: 사용자 첨부 지시 전문(`d2277884-attachment.txt`) · 이 문서 1~5절 · `AGENTS.md` · `PROJECT_VISION.md` · 앱 Pd(`model/music-pd.ts`·`worklets/pd-kernel.ts`·`tools/pd-engine.test.ts`) · 월드 시계(`app/world-clock-run.ts`) · 재생기·WAV(`loop/music-player.ts`·`loop/music-render.ts`) · AI 편곡 말(`loop/ai-music-ops.ts`) · Max 다리(`ai-xbuild.ts` max 단계·`desktop/connections-osc.cjs`·`connections-seq.cjs` 포트 7405).

**만든 것** (`integrations/artworks/tidewell/`, 정본 = 짓기 글 — 결과 파일은 글에서 다시 지어짐을 시험이 확인)
| 파일 | 내용 |
|---|---|
| `pd/build_tidewell_pd.py` → `pd/tidewell.fudi`(앱 Pd 트랙 글) · `pd/tidewell.pd`(데스크톱 Pd) | 상자 755 · 선 1,222 · 58,867자(앱 한도 64,000). 바닐라 물체만. **모달 공명 뱅크** 2목소리 × 14모드 = `vcf~` 28개(비정수 배음비: 자유 막대 1·2.756·5.404·8.933·13.345 + 원판 1.594·2.136·3.501 …), 음표가 두 결정 목소리를 번갈아 침(앞 음의 울림이 남음). 기본 주파수 = 음표 × (1+3·면적)^-½, 성장값이 배음비를 늘임(R^(1+0.08g)), 감쇠 T60 = (1.6+5·면적) × 장 계수 × R^-기울기, 켜진 모드 수 = 장 I 2 · II 3+11·면적 · III 14 · IV 14→1(**아래부터** 빠져 마지막엔 가장 높은 반짝임만). **염수 그래뉼러** 6목소리(위로 미끄러지는 물방울 사인 + 대역 노이즈 지글거림, 장마다 밀도 0.9 s→26 ms 간격·음역·길이), 알갱이 일부가 공명 뱅크를 다시 울림. **동굴 저음 숨**(장 III). **8선 FDN 방**(하다마드 8×8 나비, 장마다 T60 3.4/3.8/5.8/7.5 s). 받는 것: `[r cw_pitch] [r cw_vel] [r cw_gate]`(트랙 음) · `[r cw_beat] [r cw_play]`(월드 시계) · `[r cw_area] [r cw_growth]`(0..1 — 받은 적 없으면 월드 시간에서 읽는 기본 곡선). 내보냄: `[s cw_out_resonance]`(공명 에너지 dB) · `[s cw_out_section]`(장). |
| `max/build_tidewell_maxpat.py` → `max/tidewell_fdn.maxpat` | Max 9 JSON, 상자 233 · 선 299. FM 금속 배음 4목소리(변조비 √2·e·π·φ, 지수 엔벨로프) + **8선 FDN(하우스홀더 H = I − ¼·11ᵀ)**. UDP 7405(앱이 Max로 보내는 기존 포트)에서 `/cw/world/beat`·`/cw/world/playing`·`/cw/seq/tw_drip`·`/cw/seq/tw_strike`(시퀀서 출력 note)·`/cw/sound`·`/cw/surface`를 받음 → 장마다 FM 지수(1.5/3.5/7/2 × (0.5+소리))·T60(3.4/3.8/5.8/7.5 × (0.6+0.8·표면))·섞기. 7405를 다른 패치가 쓰면 `[s tidewell_in]`으로 넘겨도 같은 길. |
| `project/build_music.ts` → `project/tidewell-music.json` | 앱 음악(72 BPM · 64마디 · 트랙 5: 물방울 틱(FM 퍼커션) · 결정 균열 · 염수 드론(osc+filter) · 심부 드론(FM) · Pd 결정 공명(위 패치)). 1단계 **app_music ops**(AI가 MCP로 보내는 말과 같은 함수 `applyMusicOps`): 템포·트랙·클립 15개(물방울: 장마다 1/16·1/32 스텝, **확률·미세 타이밍·세기**; Pd 트랙: 음표 150개 — 장 I 7 · II 52 · III 80 · IV 11). 2단계 사람 편집 함수(`setModuleParam`·`insertModule`·`updateTrack`·`setMaster`): 악기 값, 리턴 리버브(7.5 s), 믹서, 마스터 리미터 −1 dBTP, Pd 패치 달기, 시퀀서 출력 → Max(`tw_drip`·`tw_strike`). |
| `tools/pd_render.ts` · `tools/analyze.py` | 진짜 libpd(wasm) 오프라인 렌더(블록마다 월드 시계 — 재생기와 같은 이름·주기) · 측정(표본·트루 피크 4배 보간, BS.1770 LUFS, 장별 중심 주파수·봉우리, 스펙트로그램) |

**측정(실제로 돈 것 — VM, 오디오 장치 없음)**
| 무엇 | 숫자 | 상태 |
|---|---|---|
| Pd 단독 64마디(진짜 libpd, 패치만) WAV 217.3 s · sha256 `1b53a6f3c04452693f1d2ba392e1e32dad3bdeb849b576819ff5af45516b8308` | 트루 피크 **−4.02 dBTP** · 통합 −17.2 LUFS · 장별 중심 **185 / 516 / 1,445 / 567 Hz** · 장별 LUFS −26.9 / −24.2 / −13.6 / −25.3 | 완료 |
| 앱 엔진 전체 믹스(`renderMusic` = 실시간과 같은 재생기·엔진, 트랙 5 + 리턴 + 마스터) WAV 221.3 s(꼬리 8 s) · sha256 `6158321c5b5a3dc4daf255c877a8398a81582bfb9a85e61ba65a6109c5f31cc2` | 놓침 **0** · 적용 음 491 · 넘침 0 · 트루 피크 **−2.39 dBTP**(python) / −2.55(시험) · 통합 **−18.1 LUFS** · 장별 중심 **567 / 862 / 1,556 / 307 Hz** · 장별 LUFS −28.5 / −20.8 / −14.2 / −24.6 · 렌더 69 s(VM 2코어 공유) · 두 번 렌더해 같은 해시(결정적) | 완료 |
| 형태 → 소리: `cw_area` 0.1 / 0.4 / 0.8, 110 Hz 음 | 기본 모드 **96.7 / 75.4 / 59.3 Hz**(식 96.5 / 74.2 / 59.7) — 0.4에서는 2번 모드(118 Hz)가 0.9 dB 더 셈 | 완료 |
| Max·Pd FDN 수치 모의(numpy, 같은 길이·행렬·이득식·감쇠) | Max 하우스홀더 RT60 **2.92 / 3.24 / 4.97 / 6.40 s**(설계 3.4/3.8/5.8/7.5 — 감쇠 필터 때문에 약 14% 짧음) · Pd 하다마드 2.90 / 3.23 / 4.91 / 6.31 s | 완료(모의) |
| Max 패치 실제 소리 | Max가 VM에 없음 — JSON·물체·선·입출구 번호 구조 시험만 | **미검증(PC)** |
| 앱 안 실시간 재생(AudioWorklet)으로 들음 | 같은 재생기 코드(구조로 같음)지만 진짜 오디오 장치로는 안 들음 | 미검증(PC) |
| 고리 2(Blender 면적 → Pd) 실제 Blender 값으로 | VM WAV에는 Blender가 없어 패치의 시간 곡선(TA·TG)을 씀. `cw_area` 효과는 위 측정(직접 값) | 부분 |

반복 개선(스스로 평가 — 스펙트로그램·숫자): ① 첫 판: 중심 1.4 kHz 한 덩어리, 알갱이가 클릭(0.4 ms 어택), 4선 방이 금속성 → 8선·1.5 ms 어택. ② 한 목소리 뱅크는 새 음이 앞 울림을 다시 조율해 끊음 → 2목소리 번갈아. ③ 새 음마다 주파수가 15 ms 미끄러지는 동안 타격해 울림이 약 8 dB 약함 → 음표에서는 바로 옮김. ④ 재생 시작 직후 부드러운 이동(0→값 0.9~2.5 s)과 재생 문(1.5 s)으로 첫 음이 27 dB 작음 → 시작 30 ms는 점프. ⑤ 장 III가 저음 숨으로 −11.9 LUFS·중심 363 Hz(어두움) → 줄여 1,445 Hz. ⑥ 장 I·IV 중심이 같음(134/125 Hz) → IV는 모드가 아래부터 빠지고 굳은 결정의 가는 바스락거림 → 567 Hz. 품질 자기 평가: 사인 하나 수준은 아님(장 II 봉우리 8개 넘음, 비정수 모드 군·알갱이·잔향 층). 약점: 드론 트랙(삼각파+저역 필터)이 정적이고 '신스 패드'처럼 들릴 수 있음 · 장 I이 −28.5 LUFS로 매우 조용함(의도한 어둠이지만 재생 환경에 따라 안 들릴 수 있음) · 사람 귀로 들은 평가는 없음(VM).

**제작 중 찾은 결함·한계**(최소 재현 · 원인 · 처리)
1. **[앱 · 고침] WAV에 월드 시계가 Pd로 안 감.** 재현: `[r cw_beat]`로 주파수를 바꾸는 Pd 트랙을 `renderMusic` → 주파수 0(조용). 원인: 시계를 메인 스레드(`world-clock-run`, 약 20번/초)만 보냈고 WAV 길(같은 재생기)에는 없음 → 실시간과 WAV가 다른 소리, 화면이 멈추면 실시간 Pd 시계도 멈춤. 고침: 재생기(`loop/music-player.ts` `pdClock`)가 블록마다 소리 스레드에서 `cw_time·cw_beat·cw_bpm·cw_play`(정지 때 `cw_play 0`), 메인 스레드는 상태 줄만(늦은 값이 끼어 박이 뒤로 가지 않게). 회귀 시험: `tools/pd-engine.test.ts` "ART-TIDEWELL-01 결함 고침…"(고치기 전 코드로 돌리면 실패함을 확인).
2. **[앱 · 고침] AI 편곡 말(app_music)이 확률·미세 타이밍·세기·게이트를 못 냄**(사람 스텝 칸에는 있음). `steps` 객체에 `prob`·`offset`·`vel`·`gate`(스텝 번호 → 값) — 같은 검사·범위. 시험: `music-arrange2.test.ts` "ART-TIDEWELL-01: 스텝 말에…". MCP 도구 설명(`desktop/ai-mcp-app.cjs`)도. (판단: 기존 기능 안의 코드 고침 — FIX-OR-FEATURE-01의 '코드로'에 해당한다고 보고 진행. 사용자가 '기능'으로 보면 되돌릴 수 있음.)
3. **[앱 · 더함] WAV에 바깥 입력(Blender 면적 등 `[r 이름]` 값)을 넣는 길이 없음** → `renderMusic`의 `pdSends(tick)` 선택 칸(시험·스크립트용, 화면 없음). 실시간 pd-send와 같은 길(`dsp.rackMessage`).
4. **[한계 · 안 고침 — 새 기능 판단은 사용자]** app_music ops에 악기 값·기존 트랙에 Pd 패치 달기·믹서/리턴/마스터·시퀀서 출력 말이 없음(편곡 2단계를 사람 편집 함수로 한 이유 — `build_music.ts` `GAPS`). 월드 타임라인 값 레인은 그래프 노드만 겨눔 → Pd 트랙 `[r 이름]`을 레인으로 못 움직임(패치가 `cw_beat`로 스스로 곡선을 읽게 함).
5. **[위험 · 기록] 사용자 Pd 패치가 소리 스레드를 멈출 수 있음.** 재현: `[delay]`에 0 간격이 들어가는 되먹임 고리(이 작품 초판 — 첫 박 `cw_beat 0`에서 `[change]`가 첫 값을 안 내 간격이 0) → 같은 논리 시각에 끝없이 돎(4마디 렌더 > 120 s, 끝나지 않음). 이 패치는 고침(`[change -1]`, 간격 하한 8 ms). 앱 쪽 감시(처리기 시간 초과 시 Pd 트랙 끄기)는 없음 — 후속 후보.
6. [패치 한도] 첫 2목소리 설계가 76,502자 → 앱 한도 64,000자 넘음 → 목소리 공통 값을 한 번만 계산해 58,867자.

**시험**(이 브랜치에서 돈 것): `tools/artwork-tidewell.test.ts` 6개(통과 — 진짜 libpd·앱 엔진) · `tools/pd-engine.test.ts` 8개(통과) · `src/app/world-clock-run.test.ts`(통과, Pd 줄 시험 이름·뜻 바뀜) · `src/loop/music-arrange2.test.ts` 9개(통과) · `integrations/tests/test_tidewell_sound.py` 5개(통과) · `desktop` ai-mcp/app-work 시험(통과) · typecheck·lint 통과. **전체 `npm run check`(화면 시험 포함)는 이 무인 작업에서 안 돌림**(VM 2코어를 다른 작업과 나눔) — 병합 전 필요. `test-inventory.json`은 위 파일들의 실제 이름으로 맞춤(바뀐 이름 1 · 새 13).

**재현**: `python3 integrations/artworks/tidewell/pd/build_tidewell_pd.py` · `python3 …/max/build_tidewell_maxpat.py` · `node …/project/build_music.ts` → 결과 파일이 같음(시험). WAV: `cd app && CW_TIDEWELL_OUT=<폴더> npx vitest run tools/artwork-tidewell.test.ts -t "전체 렌더"`(앱 엔진 믹스) · `node integrations/artworks/tidewell/tools/pd_render.ts <설정.json> <wav>`(Pd 단독) · 측정 `python3 …/tools/analyze.py <wav> --sections 0,12,32,48,64 --png <그림>`. WAV(약 85 MB)는 저장소 밖 `/home/claude/art-out/`(이 VM)에만 — 해시로 확인.

**Philosophy fit**: 넓힌 것 — Pd 패치·Max 패치·편곡이 모두 짓기 글과 사람이 고칠 수 있는 구조(FUDI/maxpat/시퀀서 클립·스텝 칸)로 남음(직접 편집), 형태 → 소리 값이 실제 공명 주파수를 바꿈(측정), WAV = 실시간 구조 동일(시계를 소리 스레드로), AI 말로 확률·미세 타이밍까지. 줄인 것 없음. 정직한 추출: Max는 미검증(PC), Blender 값 대신 시간 곡선을 쓴 렌더임을 표시.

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

**렌더(Cycles CPU · 30% = 576×324 · 28샘플 + OIDN, 장 하나 5~9분 · 공유 2코어)** — `integrations/artworks/tidewell/renders/`(각 170~290 KB) · 상태: **부분**(저해상도 확인용 — 최종 해상도·애니메이션 렌더는 안 함)
| 파일 | 장 · 프레임 · Growth(렌더 때 지정) | 직접 보고 한 평가 |
|---|---|---|
| `tidewell_ch1_f0480.png` | I 핵 · 480 · 0.16 | 거의 어둠 속 씨앗 결정 몇 개가 차갑게 빛남(어린 결정 방출). 의도에 맞음. 둔덕은 CoreGlow 따뜻한 빛 때문에 갈색 바위처럼 읽힘 — 소금 껍질로는 약함. |
| `tidewell_ch2_f1760.png` | II 부착 · 1760 · 0.68 | 가지 친 육각 결정 다발 · 분산 무지개 · 흰 소금 껍질 둔덕 · 결정 사이 산란. 가장 완성도 높음. 28샘플이라 배경에 노이즈 제거 번짐. |
| `tidewell_ch3_f2760.png` | III 범람 · 2760 · 0.92(Dissolve 키 ≈ 0.3) | 수면 높이 낮은 카메라, 잔물결 · 녹아 거칠어진 결정 · 암염 벽 줄무늬. 좋음. 일부 3세대 결정이 어버이에서 떨어져 떠 보임(아래 남은 것). |
| `tidewell_ch5_f3200.png` | III 안 수면 아래 순간 · 3200 | 물속에서 둔덕 기둥 위 커스틱 무늬 · 수면 밑면 전반사 · 청록 흡수. 물속 느낌은 남, **결정은 안 보임**(Snell 창 밖) — 장 III의 '결정이 녹고 다시 맺힘'은 2760이 맡음. |
| `tidewell_ch4_f4600.png` | IV 침전 · 4600 · 0.86(Dissolve 0.22) | 빛이 줄며 굳은 결정 · 젖은 소금 껍질 둔덕 · 어두운 동굴 · 물속 청록 빛. (첫 판: PoolGlow 원판이 보임 — visible_camera만 꺼서는 그대로, **수면을 굴절해 지나는 눈길**에 비친 것이라 물속 빛의 visible_transmission을 끄고 다시 렌더 → 사라짐 확인) |
- 반복 기록(직접 본 뒤 고친 것): ① 장 I이 너무 밝음 — 빛 키가 장 II 값으로 보간되던 것 → 장 I 끝(880)에 붙잡는 키 · 벽 색 낮춤 · 어린 결정 방출 0.9 → 0.35. ② 물속 장면이 둔덕 그림자뿐 — 둔덕을 바닥까지 닿는 기둥으로 · 수면 아래 비스듬한 CausticDown 추가(처음엔 기둥 속에 있었고, 그다음엔 반대쪽을 봄 — 두 번 고침) · 염수 흡수 0.55 → 0.28. ③ 벽 줄무늬가 구름처럼 규칙적 — Wave 왜곡 14~16. ④ **둔덕 소금 껍질 재질이 아예 안 들어감**: 합친 뒤 벽 재질 노드가 전부 덮음(evaluate한 면 재질 수로 확인: 둔덕 0면) → 벽에만 걸게 고침 + 회귀 시험. ⑤ 장 IV에서 빛 원판이 비침 → 빛 visible_camera 끔 + 물속 빛 visible_transmission 끔. ch1·2·3·5는 ⑤ 전 빌드로 렌더(그 장면들엔 빛 판이 화면에 없음 — 다시 렌더하지 않음).
- Cycles 경고(관찰): 'Maximum number of closures exceeded: 76 > 64' — 동굴·둔덕 재질(코트·SSS·범프)과 결정 볼륨이 겹치는 경로에서 일부 BSDF 층이 빠질 수 있음. 화면에서 눈에 띄는 깨짐은 못 봄 — **미검증**(재질 층을 줄여 비교하지 않음).
- 남은 것(정직하게): 3세대 일부가 녹을 때 어버이에서 떨어져 떠 보임(Blur가 어버이를 제 중심 쪽으로 줄이는데 가지 뿌리는 따라가지 않음 — 다음 판: 가지 뿌리를 어버이 침식 뒤 위치에서 다시 계산하거나 침식을 결정별 축 방향으로) · 물속 프레임에서 결정이 안 보임 · 결정 IOR·분산은 과장값 · 진짜 굴절 커스틱이 아니라 빛 노드 무늬 · Growth는 렌더에서 손으로 넣은 값.

**찾은 결함(Renat Table 쪽)**
- BLEND-KEYED-INPUT-01 — **고침(작은 근본 수정)**: 키프레임이 쥔 GN 수정자 입력(여기서는 Dissolve)을 사이드카 `set-interface`로 고치면 그 자리 평가에는 들어가지만, 다음 `frame`(월드 타임라인 이동) 때 아무 말 없이 키 값으로 덮였다. read도 그 입력이 키에 묶였다는 것을 알리지 않아 앱이 사람에게 말할 수 없었다.
  최소 재현: Dissolve에 키 두 개 → open → set-interface Dissolve 0 → evaluate(면적 큼) → frame 3041 → evaluate(면적 작음, 고친 값 사라짐). 원인: Renat Table(사이드카가 애니메이션 상태를 읽지 않음) — Blender의 정상 동작(F-curve가 프레임마다 값을 씀) 자체는 결함이 아님.
  수정: `blender_sidecar.py` read의 그룹 인터페이스 입력에 `animated: true`(Blender 5 `properties.inputs.Socket_N.value`·4.x `["Socket_N"]` 경로의 F-curve), set-interface 답 note에 "키프레임 있음 — 프레임이 바뀌면 키 값으로 돌아감". TS 계약 `GnGroupInterface.animated?`(더하기만). **남은 것(미구현)**: 앱 화면이 이 표시를 써서 "키를 고칠까 / 이번만 바꿀까"를 사람에게 보이는 것 — 새 UX라 FIX-OR-FEATURE-01에 따라 사용자 결정 대상으로 남김.
- 관찰(결함 아님, 기록): bpy 모듈의 EEVEE는 이 VM에서 소프트웨어 GL이라 기본 큐브 320×180 한 장에 64 s — 렌더 확인은 Cycles CPU로 함.

### 2026-11-22 TD 부분 · 고리 4(TD → 앱 되돌림) — `claude/art-td`
| 항목 | 상태 | 근거 |
|---|---|---|
| TD 빌드 글 `integrations/artworks/tidewell/td/build_tidewell_td.py` | **부분 — TD 미검증(PC)** | 가짜 TD(fake_td.py) 위에서 바꾸지 않고 돌림: /tidewell 연결(picture_in ← /cw_probe/from_blender → GLSL ← trail_fb 피드백 → out → /cw_probe/out_picture, 바꾸기 전 입력 기록·`unwire` DAT), 셰이더 값이 월드 시계·앱 sound·대역·손잡이 식으로, /cw_probe 없음·이미 있음 처리(`integrations/tests/test_tidewell_td.py` 7). 진짜 TD의 GLSL TOP 컴파일·파라미터 이름·Audio Spectrum 모양은 **확인 안 됨**(파일 끝 ASSUMPTIONS). |
| GLSL 수면 커스틱 | **GLSL VM 검증** | 같은 본문(TIDEWELL_GLSL)을 WebGL2(GLSL ES 3.00, 헤드리스 Chromium·SwiftShader)로 컴파일하고 피드백 고리를 48장(2초) 실제로 돌려 장마다 PNG(`verify_glsl.cjs`). 입력 0은 **대역 그림**(틀이 그린 동굴·결정 쐐기 — 진짜 Blender 렌더 아님). 결과(640×360)는 저장소 밖 `/home/claude/wt/art-td-out/glsl/`, sha256은 report.json. |
| 직접 본 평가(Claude가 PNG를 봄) | — | 대역 그림 위: I(마디 7) 거의 어둠·희미한 청록 물결·물방울 파문 하나 — 의도대로 · II(22) 얼음빛 커스틱 그물 + 분산 무지개 가장자리(결정이 보임) · III(40) 가장 좋음 — 수영장 바닥 같은 날카로운 빛 그물·색 갈라짐·조밀함 · IV(56) 회보라로 가라앉고 어두워짐. 장마다 확실히 다름. 첫 판(분산·잔상 과다로 하얗게 날아감 · 큰 동심원 과녁)은 버리고 네 번 고침(빛을 표면 밝기에 곱함 · 잔상이 1을 넘게 곱해져 자라던 것 막음 · 공간 주파수 2배 · 반짝임 문턱 · 빛 모임 압축 c/(1+0.3c)). **Blender 작업 중 렌더(art-blend 작업자의 /tmp/tw/r4 III 장면 384×216 — 완성본 아님) 위에서도 렌더**(`verify_glsl.cjs <폴더> <그림>`): I·IV는 장면이 굴절되어 보이며 잘 붙음 · II·III은 빛 그물이 장면을 많이 덮음(III은 의도한 범람이나 II는 줄일 여지) · 가는 접힘에 계단(앨리어싱) 점무늬 — 슈퍼샘플링 필요 · 반짝임 2px 점이 거침. |
| 고리 3 소리 → 빛 (GLSL 수준) | **GLSL VM 검증** | 같은 장면(II)에서 소리만 0 → 1: 화소 평균 차 0.138(대역 그림) · 0.114(Blender 작업 중 렌더), 평균 밝기 0.196 → 0.233 · 부드러운 얼룩 → 날카로운 빛 줄기로 바뀜(그림으로 봄). 손잡이(uLook)만 바꿔도 0.053 차(직접 편집). **TD 안에서 앱 sound가 이 값에 닿는지는 PC.** |
| 고리 4 빛·형태 → 소리 — **찾은 구조적 한계** | **결함 확인 → 고침(코드)** | 전: TD → 앱 값 길은 ① 7411 `/cw/amount` 0..1 한 값(→ Mapper Amount) ② 그림 다리 watch(앱이 고른 CHOP 8개까지, **out_picture 위쪽 스냅숏 안의 것만**). 최종 그림에서 잰 밝기·움직임처럼 out_picture **아래쪽**에서 계산하는 값, 이름 붙은 여러 값은 앱으로 올 수 없었음. |
| TD-BACK-01 되돌림 길 | **완료(VM) · 진짜 TD 미검증** | TD frame DAT → OSC `/cw/td/<이름>` → 127.0.0.1:7414 → `desktop/td-back.cjs`(화면이 켤 때만 열림 · 이름 규칙 · 32개 · 30번/초 묶음) → 화면 `td-back-run.ts` → 기존 TD 받기 노드(MESH-01, external `{program:'td', path:'/cw/td', chan}`) → 법칙 → Max/Blender/Live 보내기 · 앱 안 Pd `[r cw_td_<이름>]`. 시험: 진짜 UDP(파이썬이 TD 글 그대로 보내고 데스크톱 받기 코드가 받음, desktop 4) · 단위 7(그물 계산: 밝기 0.25 → 법칙 → Max FDN 크기 0.6 · 저장·열기·실행 취소) · e2e 1(가짜 다리: 목록·받기 노드로·작품이 쓰면 받기 유지·실행 취소로 닫힘 · 화면 봄). |
| E3 고리 4 실제 흐름 | **미검증(PC)** | 진짜 TD에서 frame DAT가 매 프레임 돌고 Max 잔향 크기가 TD 밝기를 따라가는지 — USER_ACTION_QUEUE 80. |

### 2026-11-22 TD-PRO-01 TD 단계 프로 품질 · 월드 시간 따라 바뀌는 모습 — `claude/tide-td` (A3 · ART-TOOLS-01 · ART-TIME-01)
읽은 원문: AGENTS.md · CLAUDE.md(ART-TOOLS-01·ART-TIME-01 사용자 원문) · PROJECT_VISION.md · 이 문서 1~3절·TD 절 · `build_tidewell_td.py`·`verify_glsl.cjs`·`fake_td.py`·`test_tidewell_td.py` 전부 · CURRENT_STATE 맨 위(PC 실측 다섯째: TD 첫 실행 결함 셋 · TD-PROBE-UPGRADE-01 · TD-REAL-WIRE-01) · EMBED-TO-TD-01 · Derivative GLSL TOP·Constant CHOP 문서 · PoST(GRNCH) Derivative 페이지·GitHub README·화면 사진.

**TD 도구 목록(ART-TOOLS-01 · 사용자 PC `Documents\Derivative\Palette`)**
| 도구 | 씀? | 이유 |
|---|---|---|
| PoST/PoST.tox(+ LUTs 51개) | **씀** | grade 뒤 마무리: 레벨·LUT·컬러 밸런스·커브·BG·흑백·안티에일리어싱(페이지 LvL·Lut Controls·Curves·BG·Mono·AAI — 화면 사진). **조사 결과 PoST에는 블룸·글레어·색수차·렌즈 먼지·필름 입자·비네트가 없음**(README 기능 목록) → 그것들은 우리 GLSL 두 장(glare·grade)이 함. 장마다 LUT: I `Azrael 93` · II `ColdChrome` · III `Rec709_Kodak_2383_D65`(필름 인화 흉내) · IV·끝 `Korben 214`(VM에서 51개 중 후보 18개를 장 그림에 얹어 보고 고름 — `Faded 47`은 IV를 자주색으로 물들여 버림) |
| RayTK-0.46.tox | 안 씀(이번) | 결과가 Blender 렌더 위 2D 화면 합성이라 레이마칭 체적이 장면과 맞으려면 Blender 카메라·깊이가 TD로 와야 함(지금 길 없음). RayTK 망은 ROP 조각을 편집기로 잇는 구조라 TD 없이 글로 짓고 검증할 수 없음 → 체적 빛은 grade의 빛살(화면 공간 · 18점)로 대신. 다음 후보: 깊이 그림이 TD로 오면 RayTK 체적 빛 |
| MediaPipe/*.tox | 안 씀 | 카메라·몸 인식 — 이 작품의 입력(소리·월드 시간·Blender 그림)에 없음 |
| TDXMorph/*.tox | 안 씀 | 모양 바꾸기(morph) — 2D 빛 단계에 쓸 자리 없음. 결정 형태는 Blender GN이 쥠 |

**바뀐 것** (`integrations/artworks/tidewell/td/build_tidewell_td.py`)
| 무엇 | 전 | 지금 |
|---|---|---|
| 커스틱 | 물결 7개 높이를 9번 차분(화소당 63번) · 1/(|det|+0.06) · 화소당 1점 | 너울 6(중력파) + 잔물결 6(표면 장력 항 `sqrt(gk + s k³)`) **해석 미분**(높이·기울기·헤세 한 번에) · 물방울 파문은 둥근 함수의 1·2차 미분 · 세기 = 굴절 사상 야코비안의 넓이 비 `1/sqrt(det² + ε²)`(ε = 빛 근원 크기) · 파장별 굴절률(빨강 1.331·초록 1.336·파랑 1.343 × disperse)로 세 색 접힘 자리가 갈라짐 · 바닥 깊이(화면 아래 얕음) · Beer-Lambert 흡수(빨강부터) · 물속 산란·안개 · **화소당 4점**(계단 줄임) · 선형 빛(입력 sRGB → 선형)으로 계산해 HDR(16비트 실수)로 |
| 마무리 | 커스틱 셰이더 끝에서 톤 사상·비네트·약한 입자 | `glare`(320×180 · 밉맵으로 읽음 · 두 반지름 번짐 + 가로 빛줄기) → `grade`(블룸 · 빛살 · 렌즈 먼지(빛 번짐에 곱해 보임) · 색수차 · 노출·화이트 밸런스 · **ACES(Hill RRT+ODT 근사)** · 들어올림/이득·채도·대비 · 광학 비네트 · 필름 입자(중간 밝기에서 셈 · 매 장 바뀜)) → **PoST** → out |
| 장별 모습 | 셰이더 안 고정 숫자(장 넷) | **장별 모습 표 `chapter_looks`(TD 안 Table DAT — TD-LOOK-01)**: 한 줄 = 시작 마디·섞는 마디·물(amp flow drop focus)·광학(disperse depth absorb fog)·빛 색·세기·잔상(trail refract swirl zoom)·보정(exposure temp sat contrast lift gain)·렌즈(bloom streak shafts dirt aberration grain vignette)·PoST(lut lut_mix). 매 프레임 월드 박(/cw_probe/world_beat)으로 줄을 차례로 smoothstep 섞어 `look_now`에 → 셰이더 값이 거기서 읽음. **사람이 칸을 고치면 다음 프레임부터 그대로 · 줄을 더하면 장이 늘어남**(작품 문서 2절은 장 넷 + 끝(58→64마디 빛이 꺼짐) 한 줄). 손잡이 `look_*`는 그 위에 곱함 |
| 멈춘 장면 | 물결 시간 = 월드 초 → 월드가 멈추면 물도 멈춤 | `water_clock`: 재생 중엔 실제 시간대로, 멈추면 `look_idle`(0.35) 빠르기로 흐름 · 박 물방울은 재생 중에만 |
| GLSL TOP 값 칸 | `uniname<i>`·`value<i>x`(옛 이름 — 문서에 없음) | Derivative 문서의 **Vectors 순서열** `seq.vec.numBlocks` + `vec<i>name`·`vec<i>valuex..w`(커스틱 8칸 · grade 7칸). 그 이름이 없는 TD면 옛 이름으로(어느 쪽인지 skipped에 남음) |
| PoST | — | `COMP.loadTox(<팔레트>/PoST/PoST.tox)` → `/tidewell/post`(grade → post → out, 같은 망). 찾는 차례: `TIDEWELL_POST_TOX` → `app.userPaletteFolder` → `~/Documents/Derivative/Palette` → `%USERPROFILE%/OneDrive/Documents/…`. 없거나 못 불러오면 grade → out · Textport에 한 줄(멈추지 않음). **파라미터 이름을 짐작하지 않음**: 불러온 뒤 TD가 주는 `customPars`를 `post_pars` 표에 그대로 적고, 이름에 lut이 든 페이지의 메뉴/파일 칸을 LUT 칸으로 씀(못 찾으면 적고 건너뜀). `TIDEWELL_POST = False`면 안 씀 |

**ASSUMPTION(TD-PRO-01)**: 빌드 글 `ASSUMPTIONS`(6~8번이 새것) — PoST가 In/Out TOP 하나씩인 필터 COMP · LUT 메뉴가 LUTs 폴더 파일 이름 목록 · 물결 시계는 되감기 때 같은 자리로 돌아가지 않음(장 모습은 박을 따름).

**검증**
| 항목 | 등급 | 근거 |
|---|---|---|
| 세 GLSL 컴파일·렌더 | **GLSL VM 검증** | `verify_glsl.cjs`: 커스틱↔피드백(48장 = 2초) → 글레어(1/4 · 밉맵) → grade → (LUT 흉내)를 WebGL2(SwiftShader)로. 장별 값은 빌드 글의 `LOOK_CODE`를 파이썬으로 그대로 실행해 마디마다 계산. 입력은 Blender **작업 중** 장 렌더(`/tmp/tw/r3` 384×216 — 완성본 아님, A2가 다시 짓는 중) · LUT는 PoST GitHub의 같은 .cube를 lut_mix만큼(PoST 자체의 레벨·커브·AA는 흉내 안 함). 결과·sha256: 저장소 밖 `/home/claude/wt/tide-td-out/final/report.json` |
| 직접 본 그림(Claude) | — | I(7마디) 짙은 청색 어둠에 희미한 물빛 무늬가 결정 위로 · I→II 경계(11.6→12마디, 장마다 값이 실제로 바뀌며 섞임) · II(22) 얼음빛 수영장 바닥 같은 빛 그물이 결정 다발을 덮음 · III(40) 가장 좋음 — 어두운 물속에 날카로운 청록 빛 그물·결정에 호박·초록 분산·떠 있는 반짝임 · IV(54) 회청 어둠 속 결정만 분산으로 빛남 · 끝(62.5) 거의 꺼짐. 장 사이 차(화소 평균): I↔II 0.27 · II↔III 0.30 · III↔IV 0.08. 약점: II가 밝은 편(평균 0.33 — 입력 그림 자체가 밝음) · 빛 그물이 화면 전체에 고르게 깔려 장면의 수면 위치와 맞지 않음(깊이·수면 마스크가 TD로 오지 않음 — 다음 판단거리) · 입력 그림이 384×216이라 흐림 |
| 고리 3 소리 → 빛 | **GLSL VM 검증** | II에서 소리만 0 → 1: 화소 평균 차 0.144 · 평균 밝기 0.243 → 0.318. 손잡이만 바꿔도 0.114(직접 편집) |
| 네트워크·PoST 끼우기·표 섞기·물결 시계 | **fake-sdk** | `test_tidewell_td.py` 15(새 8): PoST가 grade 뒤 · 같은 망 · post_pars · 장마다 LUT(III → Kodak 2383 · II → ColdChrome · 표에 없는 LUT는 적고 그대로) · 팔레트 없음/못 불러옴/LUT 칸 없음/끔 · 홈 경로에서 찾음 · 표 섞기(경계에서 반씩 · 끝에서 빛 꺼짐 · 장마다 다름) · **사람이 칸을 고치면 다음 프레임 값** · 줄을 더하면 장이 늘어남 · 멈춤에도 물결 시계 흐름. 가짜 TD에 GLSL TOP 문서 이름·순서열 블록·loadTox·사용자 파라미터를 더함(진짜 TD 규칙 — 출력 쪽 잇기 = 입력 0 바꿈, 여러 입력 GLSL — 그대로). 파이썬 전체 284 통과 |
| 진짜 TD | **미검증(PC)** | 세 GLSL의 TD 컴파일 · 값 칸 이름 · PoST 실제 파라미터·LUT 칸 · 1280×720에서 초당 장 수(커스틱 4점 × 12물결 + 글레어 48점 + grade) |

**PC에서(사용자 또는 PC 세션)**: TD Textport에 한 줄(설치본 경로 — 다른 곳에 깔았으면 그 경로로):
```
TIDEWELL_REPLACE = True; exec(open(r'C:\Users\User\AppData\Local\Programs\Renat Table\integrations\artworks\tidewell\td\build_tidewell_td.py', encoding='utf-8').read())
```
확인할 것: ① Textport의 `skipped`·`built without`·PoST 줄 ② `/tidewell/post_pars` 표(PoST 실제 이름 — 다음 판에 이름을 고정할 근거) · `op('/tidewell').fetch('lut_applied')` ③ 앱 결과 화면의 TD 그림이 장마다 바뀌는지(타임라인 재생 · 12·32·48마디 앞뒤) ④ 초당 장 수(낮으면 커스틱 4점 → 1점, `glare` 크기) ⑤ PoST LUT 메뉴가 비었으면 README대로 `PoST/LUTs` 폴더를 프로젝트(.toe) 폴더 옆에 두어야 할 수 있음(사용자 파일 복사 — 우리가 하지 않음).

### 6-I 통합 — 작품 파일 · 진짜 종단 · 측정 (2026-11-22 · 브랜치 `claude/art-int` · Claude(무인 — 사용자 사전 구두 승인 11-22 00:55))
읽은 원문: 사용자 첨부 지시 전문(`d2277884-attachment.txt` 2·3·4절) · 이 문서 1~6절 전체(6-S 소리 · Blender · TD) · `AGENTS.md`(FIX-OR-FEATURE-01 · PHILOSOPHY-OPS-01) · `integrations/artworks/tidewell/` 전부(blender·pd·max·td·project·tools) · `app/e2e/blend-embed-real.spec.ts` · `blend-mat-real.spec.ts` · `loop/beat-area-example.ts` · `loop/blend-link.ts` · `app/world-clock-run.ts`·`world-timeline.tsx`·`world-lane-row.tsx` · `model/world-lanes.ts` · `model/blend.ts` · `app/blend-client.ts`·`blend-link-run.ts` · `loop/music-player.ts`·`music-render.ts` · `loop/td-back.ts`·`td-back.test.ts` · `app/pd-panel.tsx`.

**작품 파일(Renat Table 프로젝트 원본)** — `integrations/artworks/tidewell/project/`
| 파일 | 내용 |
|---|---|
| `build_project.ts` | 정본. **앱 명령(store.dispatch Op — 사람·AI와 같은 것)만** 5번(9 Op): ① node.add 내장 Blender 장면 노드(앱 가져오기와 같은 `blendSceneNode`, 사본 이름 = sha256.blend) ② music.set(소리 담당 64마디 편곡) ③ blend.links ④ timeline.set(72 BPM + Pd 성장 레인) ⑤ node.add×3 + edge.connect×2(TD 밝기 → 법칙 → Max). 작품 검사(validateProject) 통과해야 씀. |
| `tidewell-scene-read.json` | 진짜 사이드카 `read`가 tidewell.blend에서 읽은 물체·수정자·그룹 인터페이스(지문 b558b811…). `--read`로 다시 읽음. |
| `tidewell.cw.json` | 결과 작품 파일(151,933 B · sha256 `0c077e9d751301d362e54445f20e46a458b844ae9eddd1c2437c0694eef9d00d`). 앱 '열기'로 엶. |
| `../tools/area_track.ts` | 작품의 고리 1을 64마디 내내 따라가며(월드 프레임 + 박 봉우리 → Growth) 진짜 Blender 평가 면적을 잼 → WAV의 Pd `[r cw_area]`. |

**연결 구조(작품 파일 안 — 실제로 들어간 것)**
| 고리 | 보내는 쪽 | 길(작품 안 이름) | 받는 쪽 | 범위 |
|---|---|---|---|---|
| 1 소리 → 형태 | 시퀀서 '물방울 틱' 박 봉우리(감쇠 2박) | blend.links `tw-drip-growth` | GN `TW_Crystal` · `Growth` | 0..1 → 0.05..0.95 |
| 2 형태 → 소리 | Crystal 평가 면적(사이드카 evaluate) | `tw-area-pd` | Pd 트랙 '결정 공명' `[r cw_area]` | 0.3..55 → 0..1(곡선 0.5) |
| 2 형태 → 소리 | 〃 | `tw-area-fm` | '심부 드론' FM 변조 지수 | 0.3..55 → 0.8..4.2(곡선 0.5) |
| 4 빛 → 소리 | TD `/cw/td/brightness`(TD-BACK-01 받기 노드 `node-tw-td-bright`, 0..0.5) | 식 `0.3 + 0.6·x` | Max 보내기 `/max/tw_fdn_size` | 0.3..0.9 |
| 5 시간 → 형태·빛 | 월드 타임라인 자리 | 사이드카 frame(1 + 초×24) | Blender 키: Dissolve · 빛 5 · 카메라 · Ripple | (Blender 쪽 키) |
| 5 시간 → 소리 | 월드 타임라인 값 레인 `wl-tw-pd-growth`(점 7) | **이 작업에서 고친 길**(Pd 레인) | Pd `[r cw_growth]` | 0.04 → 0.16 → 0.68 → 0.92 → 0.40 → 0.78 → 0.86 |
| 5 시간 → 소리 | 월드 박 | 소리 엔진이 블록마다 | Pd `[r cw_beat]`(장 I–IV) · Max `/cw/world/beat` | — |
| 시퀀서 → Max | 물방울 · Pd 트랙 음 | music.outs(소리 담당) | Max `/cw/seq/tw_drip`·`tw_strike` | — |

**빈칸(앱 기능이 모자라 작품 파일에 못 넣음 — 지어내지 않음, `build_project.ts` BLANKS)**
1. 앱 소리 신호(sound) → TD 보내기는 앱 세션 상태(loop/stream.ts — 작품에 저장 안 됨) → 열 때마다 사람이 켬(고리 3).
2. 작품 파일에 .blend가 안 들어감(사본 이름만) — 다른 컴퓨터에서는 먼저 같은 tidewell.blend를 가져와야 함(시험도 그렇게 함). → **OPEN-BLEND-NEAR-01(11-22)**: 작품 파일과 같은 폴더(또는 한 단계 아래)에 같은 지문의 .blend가 있으면 열 때 저절로 가져옴(지문이 다르면 안 가져오고 이유 알림 · 형제 폴더는 안 봄 — CURRENT_STATE).
3. 월드 레인이 **내장 Blender 노출 입력**(Growth·Dissolve)을 겨누면 결과 계산 사본에만 들어가고 사이드카로 안 감(blend-stage가 레인 전 작품으로 맞춤) → 이 작품은 Dissolve·빛·카메라를 Blender 키에 맡김(월드 프레임이 따라감). **미수정**(고치려면 레인 → 사이드카 값 길이 필요 — 아래 결함 4).
4. TD 밝기 → Max 보내기는 Max 다리가 구조에서 찾는 숫자 상자 경로를 씀 — tidewell_fdn.maxpat는 OSC `/cw/surface`로 받으므로 PC에서 숫자 상자 `tw_fdn_size`를 더해야 닿음(미검증).
5. Pd `[s cw_out_resonance]`·`[s cw_out_section]`(Pd → 앱)을 받는 길 없음.

**찾은 결함과 처리**(최소 재현 → 원인 → 처리 · 고침을 빼면 시험이 실패하는지)
1. **[구조적 한계 → 고침(코드로) · WORLD-LANE-PD-01]** 월드 레인이 그래프 노드 값만 겨눠 Pd `[r 이름]`을 시간에 따라 못 움직임(소리 담당 보고). 최소 재현: `[r cw_level] → sig~ → dac~` 패치 + 레인 → WAV 조용(받는 값 없음). 원인(Renat Table): 레인 모델의 겨누는 곳이 `composition.nodes`뿐, 재생기(소리 스레드)는 레인을 모름. 고침: 같은 레인 모델 안에서 겨누는 곳 하나 — `node: 'pd:<트랙 id>'` · `param: 받는 이름`(시계 이름 cw_time·beat·bpm·play는 검사로 막음). 재생용 음악(`loop/play-music.ts` — 예전 app 두 곳의 같은 식을 하나로)에 `pdLanes`를 싣고 재생기 `pdClock`이 **블록마다** 그 박의 값을 보냄 → 실시간 = WAV(같은 재생기). 화면: 기존 '레인 더하기' 고르기에 Pd 트랙의 `[r 이름]`이 같이 뜸(점 없이 더함 — 앱이 Pd의 지금 값을 모르므로) · 레인 이름 표시. 새 엔진·패널·저장 형식 없음(레인 형식 그대로). 시험: `tools/pd-engine.test.ts` "고리 5 결함 고침"(재생기에서 레인 부분을 끄면 **실패 확인**) · `world-lanes.test.ts` 1 · `artwork-tidewell-project.test.ts (c)`(진짜 Tidewell 패치: 레인 켬/쉼 → 소리 차이) · 진짜 종단(재생기에 레인 1개 실림 `pdLanes 1`). FIX-OR-FEATURE-01 근거: 사용자 11-22 00:55 사전 구두 승인 + 지시 3절 "근본적인 수정" + 호출자 지시("기존 레인 모델 안에서 … 코드로").
2. **[성능 병목 — 미수정 · 원인 확정]** 재생 중 잇기 한 바퀴 왕복(RTT) **3.0~8.7초**(이 VM), 화면 스레드가 **최대 7.6초** 멈춤(재생 중 화면 한 장 찍기 34.6초). 오디오는 놓침 0(소리 스레드는 안 기다림 — 설계대로). 최소 재현: 사이드카에 tidewell.blend 열고 `read` = 390 KB · 장면 전체 `evaluate` = **9.9 MB JSON**(메시 4개 · 247k 삼각형 · Blender 평가 0.81 s) vs Crystal만 0.8 MB · 0.065 s. 원인(Renat Table): `blend-client.ts` NodeSync.round가 잇기 값 한 번마다(그리고 월드 프레임이 바뀔 때마다) **read + 전체 장면 메시 evaluate**를 하고 화면이 10 MB JSON을 풀어 다시 그림. 고칠 길(제안 · 다음 작업): 구조 편집이 없으면 read 건너뛰기 · 바뀌지 않은 물체 메시는 다시 보내지 않기(사이드카 계약에 '안 바뀜' 표시) — 사이드카 계약·뷰포트를 같이 바꾸는 일이라 이번 통합에서 하지 않음(되돌리기 비싼 변경 — 사용자/다음 R4 작업 판단).
   - **PERF-LINK-01 고침(11-22 · `claude/perf-link` · 코드로 — 사전 구두 승인)**: 사이드카 `evaluate known`/`read known`(지문 — 같은 물체는 `same`만, 재기는 진짜 평가값) · 잇기가 모는 동안 읽기 미룸 · 바뀐 물체만 형식 배열로 · 뷰포트 GPU 버퍼 재사용·바뀔 때만 그림·**그리기 일꾼 스레드** · 재생 중 월드 프레임은 바퀴 첫머리에 2.5 s마다. 같은 진짜 종단 재생 창 25초: 바퀴 4·3 → **29** · 한 바퀴 10.4~11.0 MB → **2.1 MB** · 읽기 4 → 0 · 왕복 가운데 7.2~14.0 s → **0.70 s** · 화면 긴 일 최대 4.4~8.2 s → **1.09 s** · 월드 프레임 0~2 → 9 · 오디오 놓침 0. 남음: 키프레임 수면(Brine) 프레임마다 5 MB · GPU 없는 VM의 메시 올리기 느림(일꾼 쪽 최대 4.6 s — 화면은 안 멈춤) · PC 미측정. 숫자·시험: CURRENT_STATE 'PERF-LINK-01'.
3. **[UX · 고침]** 멈춘 채 타임라인 자리를 옮기면(키보드로 박 220) 화면이 1~13마디에 머물러 재생 막대·점이 안 보였음 → 자리가 바뀌면 멈춰 있어도 따라감(`world-timeline.tsx` — 자리가 바뀔 때만 돌므로 손 스크롤은 덮지 않음).
4. **[합침 회귀 · 고침(시험)]** `e2e/world-timeline-4.spec.ts` ⑦이 Pd 줄 상태 글 '보냄'을 기다림 — 소리 담당 커밋 7f24571이 글을 '블록마다 보내요'로 바꾼 뒤 이 가지에서 실패 → 기대 글을 지금 뜻으로.
5. **[관찰 — 미수정]** 결과 보기에서는 저장 단추가 안 보임(부모 `display:none`) · 저장 글쇠(Ctrl+S) 없음 — 결과 화면에서 작품을 저장하려면 구조로 가야 함.
6. **[관찰 — 미수정]** 58,867자 Pd 패치 글 칸을 통째로 다시 채우면(Playwright fill) 30초를 넘김 — 끝에 한 줄 치는 것은 0.9초. 큰 패치의 글 칸 편집이 느림(원인 미확정: textarea 배치 또는 화면 스레드 부하 — 결함 2와 겹침).
7. **[관찰 — 미수정 · 판단 필요]** 잇기 박 봉우리(`stepEnvelope`)는 스텝 확률·미세 타이밍을 무시(악보의 스텝 기준) → 확률로 **안 들린** 물방울에도 결정이 맺힘. 들린 박만 따르게 하려면 재생기와 같은 씨앗 판정(cellGate)을 써야 함 — "소리 → 형태"의 뜻을 바꾸는 일이라 사용자 판단(FIX-OR-FEATURE-01).
8. **[관찰]** 음악 편곡 보기에서 지금 자리(19마디)를 지나는 긴 클립이 보이지 않는 장면이 한 번 찍힘(그림 `tidewell-e5-pd-panel.png`) — 재현·원인 미확인.

**측정(실제로 돈 것 · VM 2코어 · 진짜 Electron + 진짜 bpy 5.3 + 진짜 엔진/libpd · 오디오 장치는 가짜 출력)** — 숫자 원본 `app/.check/artwork-tidewell.json`(복사본 `/home/claude/art-out/integration/`)
| 무엇 | 숫자 | 상태 |
|---|---|---|
| 가져오기 → 작품 파일 열기 → 장면 ready | 가져오기 3.3 s · 열기 → ready 11.8 s · GN 그룹 노드 203개 화면에 · 잇기 3줄 · 원본 지문 같음 | 완료 |
| 고리 5(멈춤, 같은 Growth 0.6): 장 I 박 24 → III 박 152 | 프레임 481 → 3041 · Crystal 면적 **24.43 → 1.82**(Dissolve 꼭대기) · 메시 해시 다름 · Pd 성장 레인 0.16 → 0.40 · 장 II 박 72: 1441 · 24.36 · 0.60 · 장 IV 박 220: 4401 · 13.05 · 0.86 | 완료 |
| 고리 1·2(재생, 장 II 박 71→103, 25초) | Growth 실시간 값 4가지(0.39..0.70) · 진짜 평가 면적 5가지(11.5..32.3) · Pd `[r cw_area]` 값 = 면적 맵(6자리 일치) · FM 지수(엔진이 쓰는 값) 5가지 2.34..3.40 · 보낸 7 · 답 6 · 합친 박 413 · 늦은 답 버림 0 · 오류 0 · RTT 마지막 8.7 s | 완료(값 흐름) · **부분**(갱신 간격 수 초 — 결함 2) |
| 오디오 | 놓침 0 · 늦음 0 · 넘침 0(25초 재생 · 다시 켠 앱 10초 재생 55음) | 완료(VM) |
| 메모리(25초 재생 앞뒤) | 화면 JS 힙 73 → 200 MB · 앱 프로세스 합 1.05 → 1.51 GB · 사이드카 RSS 1.72 → 1.44 GB | **미검증**(25초뿐 — 10분 누수 시험 안 함) |
| E5 고치기 5가지 | ① GN `TW_PrimaryCount` Count 72 → 24: 메시 c86cbc08 → 637d370d ② 재질 `TW_CrystalMat` · Crystal BSDF IOR 1.544 → 1.33: 재질 지문 바뀜 ③ 물방울 II 클립 한 마디 뒤로(184320 → 199680틱) ④ Pd 패치 글 끝에 한 줄(상자 755 → 756) ⑤ 레인 점 박 88: 0.68 → 0.88 · 저장 sha 바뀜 | 완료 |
| E5 실행 취소 8칸 | 메시·재질 지문 처음 · **저장한 작품 = 처음 작품 파일과 바이트까지 같음**(0c077e9d…) | 완료 |
| E7 저장 → 앱 종료 → 다시 켜 열기 | 메시 637d370d = 637d370d · 다시 저장 sha 같음(f82f833a… — 편곡·잇기·레인·편집 기록 모두) · 다시 열기 → ready 26.0 s · 레인 점 0.88 그대로 · 잇기 3줄 | 완료 |
| 화면 오류 | 0(pageerror) | 완료 |
| 앱 엔진 WAV(작품 그대로 + Pd `[r cw_area]` = 진짜 Blender 평가 면적 128점, 2박마다) | 221.3 s · sha256 `bcd0f165784da995ac27c56872b7b37abffecaf8b2dc16840502e93a7fc52237` · 놓침 0 · 음 491 · 트루 피크 **−2.56 dBTP** · 통합 **−18.15 LUFS** · 장별 LUFS −26.95 / −20.56 / −14.22 / −25.67 · 중심 **407 / 811 / 1,569 / 277 Hz**(소리 담당의 시간 곡선판 567/862/1,556/307 — 장 I·IV가 실제 면적·레인으로 달라짐) · 렌더 26 s | **부분** — 면적은 진짜 평가값이지만 2박 표본(실시간은 평가가 끝날 때마다) · 면적 → FM 지수 잇기는 WAV에 안 들어감(연주 값 — renderMusic에 길 없음) |
| 고리 1 면적 64마디(area_track) | 128점 · 32 s · 평가 평균 239 ms · 장별 면적 I 2.4..18.3 · II 13.6..28.1 · III 2.4..30.3 · IV 0.09..11.7 | 완료 |

**직접 본 화면**(`/home/claude/art-out/integration/shots/` — 결과 화면 · 장면 카메라 'Cam' 시점 · 이 VM은 GPU가 없어 실시간 메시 보기(회색 Solid) — Cycles 그림 아님): 장 I(박 24) 카메라가 결정 다발 바로 앞, 굵은 육각 기둥이 화면을 채움 · 장 II(박 72) 위로 가지 친 결정 다발과 둔덕 · 장 III(박 152) 결정이 거의 녹아 사라지고 수면·벽만(면적 1.82와 맞음) · 장 IV(박 220) 카메라가 물러나 남은 결정이 둔덕 위에 굳음. 장마다 확실히 다름. 약점: 회색 메시 보기라 재질·빛·커스틱은 이 화면으로 판단 못 함(그건 art-blend Cycles 렌더) · 'TD 보내기' 판이 왼쪽 위를 늘 덮음 · '결과 계산이 느려요' 알림이 장면 위에 뜸(결함 2와 같은 원인).

**E1~E8 상태(이 통합 시점)**
| # | 상태 | 근거 |
|---|---|---|
| E1 형태 | **부분** | 진짜 Blender 구조·키·4장 카메라가 작품 파일로 열려 장마다 다른 화면(직접 봄) · 최종 해상도·애니메이션 렌더 없음(art-blend 저해상도 4장) |
| E2 소리 | **완료(VM 측정)** · 귀로 안 들음 | 작품 파일 그대로 앱 엔진 WAV: 트루 피크 −2.56 dBTP · 장별 스펙트럼 다름 · 모달·그래뉼러·FDN·FM 층 · Max 패치 소리는 미검증(PC) |
| E3 양방향 | 고리 1·2·5 **완료(VM)** · 3·4 **미검증(PC)** | 1·2: 재생 중 박 → Growth → 진짜 면적 → Pd 값·FM 지수(측정) · 5: 장 I→III 프레임·면적·메시·레인 값 · 3: sound → TD는 작품에 저장 못 함(빈칸 1) · 4: TD-BACK-01 그물 계산까지(단위) — 진짜 TD·Max 없음 |
| E4 시간 전개 | **부분** | 같은 월드 시계로 Blender 프레임·Pd 박·레인이 바뀜(측정) · TD·Max는 PC |
| E5 직접 편집 | **완료(VM)** · Max·TD 편집은 PC | GN 노드 값 · 재질 노드 · 시퀀서 클립 · Pd 패치 · 레인 점 → 결과 바뀜 → 실행 취소 8칸 → 처음(저장 바이트 같음) |
| E6 AI 조작 | **미검증(PC)** | 진짜 Claude에게 이 작품 일부를 시키는 것은 PC 설치본 |
| E7 성능·안정 | **부분** | 저장 → 종료 → 다시 열기 같음 · 오디오 놓침 0 · 화면 오류 0 · **화면 멈춤 최대 7.6 s(결함 2)** · 10분 메모리 시험 안 함 |
| E8 재현 | **완료(VM)** — 아래 | 깨끗한 폴더에서 빌드 글만으로 다시 짓기 · 해시 비교 |

**실전 검증 10문항(지시 2절) — VM에서 답할 수 있는 것**
1 AI 조작 정확도: 미검증(PC — 이번 작품 파일은 앱 명령 함수로 지었고, AI 길(app_music ops)이 모자란 4가지는 6-S `GAPS`). 2 복잡한 지시 → 결과: 미검증(PC). 3 데이터 전달·동기·실시간: Blender ↔ 앱은 값이 정확히 흐름(맵 6자리 일치 · 늦은 답 0 · 순서 뒤집힘 0)이나 **갱신이 3~9초로 느림**(결함 2) · 오디오 안정. TD·Max는 PC. 4 복잡한 구조 편집: GN 203노드 그룹·재질 13노드·755상자 Pd·5트랙 편곡·레인에서 편집이 됨. 5 외부 결과를 앱에서 수정: 됨(Blender GN·재질 · Pd 글) — Max·TD는 PC. 6 부분 변경 검토: 실행 취소 칸마다 되돌아옴 · AI 결과 부분 채택은 PC(E6). 7 지연·CPU·메모리·글리치: 오디오 글리치 0 · 화면 멈춤 7.6 s · 메모리 25초 증가(누수 판정 안 함). 8 저장·종료·재실행: 같음(바이트). 9 연결 누락: 빈칸 1~5. 10 이점: 같은 시계·같은 Undo로 Blender 면적이 Pd 공명·FM을 바꾸고, 시간 한 줄이 Blender 키와 Pd를 함께 움직이며, 다섯 매체의 편집을 한 실행 취소 줄로 되돌림 — 각 도구를 따로 쓰면 OSC 배선·저장·되돌리기를 사람이 맞춰야 함. 단, 3D 갱신 속도는 따로 쓰는 Blender보다 느림(결함 2).

**재현(E8)** — 깨끗한 폴더(`git clone` → 새 폴더, node_modules만 잇기)에서 차례로:
```
python3.13 integrations/artworks/tidewell/blender/build_tidewell.py <폴더>/tidewell.blend   # Blender 장면(진짜 bpy)
python3 integrations/artworks/tidewell/pd/build_tidewell_pd.py                                # Pd 패치
python3 integrations/artworks/tidewell/max/build_tidewell_maxpat.py                           # Max 패치
node integrations/artworks/tidewell/project/build_music.ts                                    # 64마디 편곡
CW_BLENDER_SIDECAR=python3.13 node integrations/artworks/tidewell/project/build_project.ts --read   # 장면 읽기 → 작품 파일
```
**재현 결과(실제로 함 · 커밋 c8820c2를 새 폴더에 clone)**: Pd `tidewell.fudi`·`tidewell.pd` · Max `tidewell_fdn.maxpat` · `tidewell-music.json` **바이트 같음**. `tidewell.blend`는 바이트가 다름(b558b811… → 4a4fe50c… — Blender 파일 그릇의 저장 시각·포인터) 그러나 사이드카 `state` 해시(편집 가능한 장면 상태 전체) **같음** `58f409f1…` · 박 72 프레임의 장면 전체 평가(면적·꼭짓점 8값) 같음(Crystal 24.364 · 11,220). 그 결과 장면 읽기·작품 파일은 **지문(sha256)과 사본 이름 두 곳만 다르고 나머지 같음**(지문을 바꿔 diff — 같음). 판정: **완료**(장면 내용 재현) — 작품 파일이 같은 사본 이름을 가리키려면 저장소의 tidewell.blend를 그대로 써야 함(새로 지은 .blend는 새 지문 → 새 작품 파일).
진짜 종단: `cd app && CW_BLENDER_SIDECAR=<bpy python> CW_ELECTRON_LINUX_DIR=<electron> xvfb-run -a npx playwright test -c playwright.blend-real.config.ts artwork-tidewell-real` · WAV: `CW_BLENDER_SIDECAR=… node integrations/artworks/tidewell/tools/area_track.ts integrations/artworks/tidewell/project/tidewell.cw.json integrations/artworks/tidewell/blender/tidewell.blend <out>/area-track.json` → `cd app && CW_TIDEWELL_OUT=<out> CW_TIDEWELL_AREA=<out>/area-track.json npx vitest run tools/artwork-tidewell-project.test.ts -t "전체 WAV"` → `python3 integrations/artworks/tidewell/tools/analyze.py <out>/tidewell-project-mix.wav --sections 0,12,32,48,64`.

**검사(이 가지 · VM 부하 5~6 — 다른 작업자와 함께)**: typecheck·lint 통과 · `npm run arch` 층 위반 0 · 값 순환 0 · 단위 **2538/2538** · 데스크톱 node + python **245 OK** · 화면 e2e **343 통과 · 3 건너뜀 · 실패 2**(js-box-dispose는 단독 다시 돌려 통과 · trajectory-mount는 단독에서도 시간 초과 — **바탕 커밋 4f3f580에서도 같은 시험이 시간 초과로 실패**, 이 변경과 무관) · 진짜 종단 전체(`playwright.blend-real.config.ts` 6개): ART-TIDEWELL-01 · BLEND-ALL-01 · #112 · CHAIN-01 통과 · MAT-NODES-01은 묶음 실행에서 실패 → 단독 통과 · TRACE-01 실패(아래 줄) · python(tidewell 4묶음 + world_frame) 통과 · `test-inventory.json` 실제 이름으로 갱신(새 9 · 없어진 0).
- TRACE-01: 이 가지에서 두 번 실패(같은 자리 — 장면 가져오기 단추를 찾으려 `구조 고르기` 첫 단추를 누르다 30초 초과) · **바탕 커밋 4f3f580에서도 같은 자리에서 실패**(이 변경과 무관 — 합친 가지들 사이 회귀, 원인 미조사 · 다음 작업)

**Philosophy fit**: 넓힌 것 — 월드 타임라인이 그래프 노드뿐 아니라 Pd 패치 안의 받는 이름까지 같은 레인으로 움직임(시간 → 소리 길을 엶 · 실시간 = WAV) · 작품 전체가 앱 명령으로만 지어져 결과에서 GN·재질·Pd·클립·레인까지 사람이 직접 고치고 한 줄 실행 취소로 되돌림(바이트로 확인) · 진짜 평가값과 시간 곡선을 구분해 적음(정직한 추출). 줄인 것 없음. 남긴 판단: 결함 2(성능 구조) · 결함 7(들린 박만 따를지) · 빈칸 1·3.

### 2026-11-22 TIDE-RENDER-01 앱 '최종 렌더' 검정 — 고침(`claude/tide-render`)
- 사용자 PC P32: 결과 화면 '최종 렌더'가 거의 검정(EEVEE 미리보기는 회색 덩어리). 원인: 자유 시점 처음 자리 = 전체 맞춤 → 닫힌 동굴 바깥(벽 뒷면만). 고침: 맞춤 시점이 안쪽을 보는 껍데기 바깥이면 장면 카메라 자리에서 시작(`blend-orbit.ts startView`). 진짜 bpy 휘도 0.0205 → 0.078~0.084(장 I 프레임 1 · render_tidewell 장 I 0.097). 시험 `tools/artwork-tidewell-render.test.ts`. 자세히: CURRENT_STATE 맨 위. 상태: **VM 완료 · PC(EEVEE·최종 해상도 시간) 미검증**.

### 2026-11-22 TIDE-REAL-01 실사 품질 — Blender 장면 다시 짓기(`claude/tide-real` · Claude 무인 · 팀 A/A2)
사용자 원문(11-22): "진짜 현실처럼 나오고 질감도 더 텍스처도 디테일하게 … 진짜 그 프로 퀄리티가 나오길 바랬는데 … 잘 해봐 한번. 될 거야." · 규칙 ART-TOOLS-01·ART-TIME-01(CLAUDE.md).
읽은 원문: `AGENTS.md` · `CLAUDE.md`(ART-TOOLS-01·ART-TIME-01) · `PROJECT_VISION.md` · 이 문서 전체 · `build_tidewell.py`·`render_tidewell.py` 전문 · `renders/*.png` 5장(직접 봄) · 의존 시험(`test_artwork_tidewell_blend.py`·`test_tidewell_project.py`) · 사이드카 read 머리(물체·숨김 표시).

**콘셉트·장·시간 구조는 그대로**(1·2절) — 물체 이름(Crystal·Brine·Cavern·Mist·Cam·CamAim·빛 5)·GN 그룹 이름·노출 입력 4개(Growth·Branching·Dissolve·Seed)·노드 `TW_PrimaryCount`·재질 이름·`Crystal BSDF` IOR(종단 시험이 고침)·키 프레임(1/961/2561/3841/5120) 모두 유지. 앱이 쓰는 Growth → 면적 범위도 유지(장 II Growth 0.05 → 0.13 · 0.95 → 51.6, 잇기 0.3..55 안).

**바꾼 것(정본 = `blender/build_tidewell.py` — 모두 GN·셰이더 노드라 앱에서 노드 값으로 고칠 수 있음)**
| 부분 | 전 | 후 |
|---|---|---|
| 결정 모양 | 6각 기둥 + 6각 피라미드(모서리 날카로운 점토 같은 판) | 12각을 **깎인 육각**으로 옮김(값 노드 `TW_Chamfer` δ = 0.16 rad — 모서리마다 빛 받는 가는 면) · 피라미드 12면 · **깨진 조각** Voronoi 칸 24%가 표면을 오목하게(`TW_ChipAmount`) · 뿌리를 둔덕 속에 묻음(뜬 결정 줄임) |
| 결정 속 | 고른 볼륨만 | **속 금**: 결정 단위 공간의 고르지 않은 원판 3장(`TW_FractureDisc1..3`, 65% 결정 · `TW_FractureAmount`) → `TW_FractureMat`(Thin Wall 투과 + **얇은 막 간섭 420 nm** = 무지개빛 금) · **바늘 포유물** 30% 결정에 5개씩(`TW_NeedleCount`·`TW_InclusionMat` 금빛 어두운 금속성 — 미학 ASSUMPTION) · 볼륨은 흡수 색 + 엷은 산란(고른) |
| 결정 재질 | 굴절·분산·서리 노이즈 | + **성장 줄**(결정 축 높이 `tw_local` → SAW Wave → 거칠기·범프, 결정마다 자기 축) · **뿌리 흐림**(아래 32% 거칠기 +0.22) · 녹은 면 hillock 범프 · EEVEE 광선 추적 굴절 켬 |
| 동굴 벽 | 노이즈 + Voronoi + Wave 변위 | + **능선**(ridged noise — 깨진 판의 날) · **층 턱**(퇴적층 선반, 벽만) · 잔 요철 + 재질 **실제 변위**(Displacement · BOTH) |
| 벽 재질 | 줄무늬 색 · 반짝임 · 범프 1층 | **여러 층**: 줄무늬 × 결정 알갱이(Voronoi 칸 밝기 0.72..1.18) × 때 × 철분 띠 → **젖음**(수면 0 m 가까이 + 세로 흘러내린 줄: 어두워짐 ×0.42 · 거칠기 0.12 · 물막 코트) · 범프 3층(큰 결정면·중간·잔 알갱이) · 광맥 빛(`veins=True` · 값 `Vein Glow` 키)은 **만들었다가 뺌** — Voronoi 경계 판·줄무늬 띠 판 두 번 모두 장 III 렌더에서 번개·벌레 같은 선으로 보여 실사를 깸(짓기 글에 남겨 켤 수 있음) |
| 소금 맺힘 | 없음 | 수면 띠(욕조 테처럼 물가에 맺힘) + 둔덕 윗면에 **작은 정육면체 암염 결정** 흩뿌림(`TW_HaliteScatter` · 밀도 `TW_HaliteDensity` 260/m² · 얼룩 노이즈) → `TW_HaliteMat`(반투명 · 표면 아래 산란) |
| 둔덕 껍질 | 벽과 같은 짜임(흰 색) | 마른 흰 껍질(젖음 선 0.12 m) · 줄무늬 약하게(둥근 윗면에서 나이테처럼 보였음) · 층 턱 거의 없음 |
| 염수 | 잔 노이즈 범프 1층 | **4D 바람 잔결 + 모세 물결**(값 `Brine Flow` 선형 키로 흐름) · **소금 뗏목·거품**(둔덕 둘레 0.5..1.7 m, Voronoi 판 + 노이즈, 윗면만 — 실제 염호에서 뜨는 halite raft) · 흡수 청록 · EEVEE 굴절 |
| 안개 | 고른 0.011 · 물속까지 덮는 상자(우윳빛) | **수면 위에만**(상자 z 0..3.4) · 높이로 옅어지는 낮은 층 × 노이즈 뭉침 · 값 `Mist Density` 장마다 키(I 0.004 → III 꼭대기 0.014 → 끝 0.0035) · 걸음 비율 3 |
| 빛 | 5개 · 키 | 그대로 + `PoolGlow` 장 IV를 더 빨리 끔(물속이 청록 덩어리로 보였음) · `CoreGlow` 굴절 눈길에 안 보이게(결정 사이 흰 점) |
| 렌더 | Cycles 96 · OIDN · AgX | 적응 표본(문턱 0.02 · 최소 16 · 최대 256) · OIDN(알베도+법선) · 빛 나무 · 간접 상한 6 · 투과 16 · **움직임 흐림**(셔터 0.5) · AgX Medium High Contrast · 카메라 DOF f/2.8(전과 같음) · **EEVEE**: 광선 추적(화면 공간)·그림자 광선 2·체적 그림자·체적 96표본·TAA 128·빠른 GI |
| 시간(ART-TIME-01) | Dissolve·빛 5·카메라·Ripple·커스틱 W 키 | 그대로 + 안개 짙기(장 III 범람이 꼭대기)·염수 잔결 흐름 키 · 염수 동심원 잔물결 위상을 노이즈로 흐트러뜨림(고른 과녁처럼 보였음) |
| `render_tidewell.py` | --percent · --samples | + `--size WxH` · `--threshold` · `--mblur` · `--frame` · `--tag` |

**재어 본 것**(VM 2코어 · 다른 작업과 공유 · 부하 2~6)
- 처음엔 속 금을 **볼륨**(Voronoi 경계 판 · 바늘을 어두운 볼륨 점)으로 만들었음 → 240×135 8표본 **346 s**(볼륨 끔 125 s · 안개도 끔 47 s) → 금·바늘을 실제 면으로 바꾸고 안개를 수면 위로 줄여 **93 s**. (같은 부하가 아니라 대략 — 부하 변동 큼)
- 사이드카 Crystal 평가(장 II 프레임 1201 · Growth 0.9): 전 150 ms · 꼭짓점 26,070 · 답 2.0 MB → 첫 판 400~530 ms · 61,344 · 4.7 MB(침식 나누기가 늘 켜짐) → **녹지 않을 때(Dissolve ≤ 0.01) 나누기 끔**(`TW_ErodeLevel`) → **120~140 ms · 24,135 · 1.7 MB**(전보다 가벼움). 녹는 장(III·IV)은 나누기 1(전과 같은 방식). 장면 전체 평가 0.88 → 0.91~1.6 s(동굴에 암염 결정 · 벽 능선).
- `tidewell.blend` 160 KB → **215 KB**(git-lfs 없음 · 짓기 글이 정본). 장면 sha256 **`bccae43f6227fb358f2dd4a9400374026d669324cdcd5e9a033464d6188807d7`** → `tidewell-scene-read.json`·`tidewell.cw.json`(sha `5df61092…`, 노드 `node-blend-bccae43f-tidewell`) 다시 지음(`build_project.ts --read`).

**렌더(Cycles CPU · 640×360 · 24표본 적응 문턱 0.03 + OIDN · 움직임 흐림 끔(한 장 확인) · 장 하나 약 13~17분)** — `renders/`(같은 이름으로 바꿈 · 전 판은 git `31e710c3`의 같은 경로)
| 파일 | 장 · 프레임 · Growth · 렌더 시간 | 전(31e710c3) → 후, 직접 보고 한 평가 |
|---|---|---|
| `tidewell_ch1_f0480.png` | I 핵 · 480 · 0.16 · 258 s | 전: 매끈한 갈색 덩어리 위 점토 같은 기둥. 후: 둔덕·벽에 알갱이·능선·젖은 반짝임이 보이고 씨앗 결정의 깎인 모서리가 빛을 받음. 남음: 둔덕이 CoreGlow 때문에 여전히 갈색 바위로 읽힘. |
| `tidewell_ch2_f1760.png` | II 부착 · 1760 · 0.68 · 631 s | 전: 노이즈 제거로 뭉개진 유리 막대. 후: 깎인 면 띠·분산 무지개·결정 속 금(얇은 막 빛)·벽의 층 턱과 깨진 판이 실제 그림자를 만듦 · 결정 사이 흰 빛 점 사라짐. 남음: 둔덕 둘레 물 위 동심 무늬(잔물결 반사)가 아직 조금 규칙적. |
| `tidewell_ch3_f2760.png` | III 범람 · 2760 · 0.92 · 583 s | 가장 좋아짐 — 왼쪽 암벽의 층 턱·능선·젖은 아랫단, 수면에 비친 둔덕의 흐트러진 반사, 녹아 서리 낀 결정. 광맥 빛 판(같은 프레임, 두 판)은 번개 같은 선이라 뺌. |
| `tidewell_ch4_f4600.png` | IV 침전 · 4600 · 0.86 · 549 s | 어둠 속 굳은 결정 · 젖은 둔덕 짜임. 남음: 오른쪽 아래 청록 덩어리(물속 바닥이 PoolGlow로 밝게 비친 것 — 줄였지만 남음). |
| `tidewell_ch5_f3200.png` | III 안 수면 아래 · 3200 · 0.92 · 493 s | 물속: 둔덕 기둥의 결정면 요철 위 커스틱 무늬 · 수면 밑면 전반사에 비친 기둥 · 바닥 짜임 · 청록 흡수. 실사에 가장 가까운 장. |
- 반복(직접 본 뒤 고친 것): ① 속 금을 볼륨으로 → 너무 느림(위 숫자) → 실제 면 ② 광맥 Voronoi 경계 → 벌레 같은 선 → 줄무늬 띠로 → 여전히 번개 같음 → 뺌 ③ 둔덕 윗면 나이테 같은 동심원 → 층 턱·줄무늬 줄임 ④ 결정 사이 흰 점(CoreGlow가 굴절로 보임) → visible_transmission 끔 ⑤ 물 위 과녁 같은 잔물결 → 위상 노이즈 ⑥ 장 IV 물속 청록 덩어리 → PoolGlow를 더 일찍 줄임(남음).
- 판정(스스로): 전 판의 '점토·로우폴리' 느낌(매끈한 덩어리·날카로운 6각·뭉갠 벽)은 벗어났고 장 III·물속 장은 실사에 가까움. 그러나 **640×360·24표본 VM 렌더라 '프로 수준 실사'라고 단정하지 않음** — PC GPU 1080p 이상 렌더로 사용자가 판정해야 함(미검증).

**PC에 설치된 도구(ART-TOOLS-01) — 이번에 쓴 것 / 못 쓴 것 / 더 올릴 수 있는 것**
| 도구 | 이번 | 이유 · 더 쓰는 길 |
|---|---|---|
| Blender MCP 애드온 | 못 씀 | VM 셸은 PC 안 Linux VM이라 PC의 Blender에 닿지 않음. PC 세션에서 MCP로 같은 `build_tidewell.py`를 PC Blender 5.2에 돌리고 **GPU(OptiX/CUDA) Cycles로 1920×1080·256표본·움직임 흐림 애니메이션**을 렌더하면 VM(장 하나 15분 · 640×360)보다 수십 배 빠름 → 최종 품질 판정은 PC 렌더로 해야 함. |
| cell_fracture | 안 씀(VM bpy에 없음) | 장 III '결정이 깨지고 녹음'에 진짜 조각 분할을 쓸 수 있음 — 다만 그 결과는 정적 메시(파괴된 조각 물체 여러 개)라 Growth·Dissolve로 모는 GN 구조(직접 편집·앱 잇기)와 겹침 → 쓰려면 '장 III 조각 판'을 따로 짓고 Dissolve 키로 바꿔 끼우는 설계가 필요(사용자 판단). 이번에는 같은 원리(Voronoi 칸)를 GN 안에서: 깨진 조각·속 금. |
| bool_tool | 안 씀 | 결정 끝면을 실제 평면으로 잘라 비대칭 끝면(자연 수정의 r·z 면)을 만들 때 — GN의 Mesh Boolean으로도 가능하나 박마다 평가가 무거워짐. |
| extra_mesh_objects | 안 씀 | 기본 다면체(사방정계 등) 원형 — 지금은 GN 기둥으로 충분. |
| looptools | 안 씀 | 손으로 다듬는 모델링 도구 — 절차 장면에는 해당 없음. |
| mio3_uv | 안 씀 | UV가 필요한 **사진 텍스처**(스캔 암석 PBR 맵)를 쓸 때. 지금은 절차 텍스처만(라이선스·재현성 E8 때문에) — 사진 스캔 텍스처를 넣으면 벽의 사실감이 가장 크게 오를 곳(라이선스 확인한 CC0 스캔 필요 · 사용자 결정). |
| node_arrange | 안 씀(VM에 없음) | GN·재질 노드 그래프 자동 정렬 → 사람이 구조를 직접 고치기 쉬워짐(직접 편집). PC에서 한 번 돌려 .blend에만 반영하면 짓기 글과 노드 위치가 달라짐 → 짓기 글 쪽 배치 도우미(`Builder`)를 고치는 편이 재현성에 맞음. |
| TD(PoST·RayTK·MediaPipe·TDXMorph) | A3 담당 | 합성 쪽(PoST LUT·블룸·필름 그레인 등)은 A3 `tide-td`. |

**남은 것·한계(정직하게)**
- VM 렌더는 640×360 · 32표본이라 잔 짜임(성장 줄·광맥·암염 결정)이 노이즈 제거로 일부 뭉개짐 — **"진짜 실사"인지의 최종 판정은 PC GPU 1080p 이상 렌더로**(미검증). 애니메이션(움직임 흐림 포함) 렌더도 안 함(장 하나 한 장씩만).
- 커스틱은 여전히 빛 노드 무늬(Brine 그림자 끔 — 앞 판의 ASSUMPTION 그대로). 진짜 굴절 커스틱(MNEE·많은 표본)은 PC GPU에서 시험할 일.
- 분산 Abbe 18(실제 42) · 바늘 포유물은 미학 선택(ASSUMPTION). 사용자/호출자가 말한 '빛나는 광맥'은 두 판 모두 실사를 깨서 꺼 둠 — 다시 하려면 사진 스캔 텍스처 또는 PC GPU 고해상도에서 판정.
- EEVEE 설정은 넣었지만 VM에서 EEVEE로 보지 않음(소프트웨어 GL — 앞 판 관찰) → 앱 미리보기 모습은 PC 확인 필요.
- 시험: `test_artwork_tidewell_blend.py` 7(재질 시험에 금·암염 면·변위·렌더 설정 확인 더함 — 이름 같음) · `test_tidewell_project.py` 2 · 앱 `artwork-tidewell*.test.ts` 3파일 11 + `blend-near.test.ts` 통과(`CW_BLENDER_SIDECAR=python3.13`). 진짜 종단 e2e(`artwork-tidewell-real.spec.ts`)·전체 `npm run check`는 안 돌림(앱 코드 안 바꿈 · VM 공유).

**Philosophy fit**: 넓힌 것 — 새 디테일이 모두 이름 붙은 GN·셰이더 노드 값(`TW_Chamfer`·`TW_ChipAmount`·`TW_FractureAmount`·`TW_NeedleCount`·`TW_HaliteDensity`·`Mist Density`·`Brine Flow` 등)이라 결과에서 노드까지 직접 고칠 수 있음(블랙박스 메시·사진 없음) · 시간에 따라 변하는 값이 둘 늘어남(ART-TIME-01) · 앱 잇기 면적 범위·박마다 평가 비용은 지킴(오히려 가벼움). 줄인 것 없음. 정직한 추출: 미학 과장(분산·광맥·바늘)은 ASSUMPTION으로 표시, VM 저해상도 렌더임을 표시.

### 2026-11-23 TIDE-SKILLS-01 스킬·부가기능으로 품질 올리기(`claude/tide-skills` · Claude 무인 · SKILLS-ADDONS-01)
사용자 원문: 11-22 19:46 "진짜 사진처럼 프로 수준" · 11-23 08:18 "에드온 등등의 부가기능들 적극적으로 쓰고. 스킬도 사용해". 장면 sha `bccae43f…` → **`94699a1b…`**(`tidewell-scene-read.json`·`tidewell.cw.json` 다시 지음 · 노드 `node-blend-94699a1b-tidewell`). 원본 PC 사본(옛 sha 이름)은 그대로.

**쓴 스킬(읽고 적용한 곳)**: find-skills(고르기) · renat-tools(확장 확인 코드 → `addon_tools()`) · blender-core(dir()로 연산자 확인·temp_override·데이터 API 먼저) · blender-geometry-nodes(Split to Instances·Pick Instance·Geometry to Instance) · blender-pbr-materials(거칠기가 사실감 · 소금 가루 알베도 0.84 범위) · blender-texturing 원칙(곡률 가리개로 닳음·때 — tw_convex) · blender-lighting-lookdev(반사 물체는 띠 빛으로 반사를 빚음 → RimLight 0.3×2.6 m) · blender-rendering(실내 확산 되비침 ≥ 4) · blender-asset-qa(삼각형·물체·재질 수를 숫자로) · td-glsl·td-python(GLSL·Execute DAT 점검 — 고칠 곳 없음: 전역 `out vec4 fragColor`·`TDOutputSwizzle`·`sTD2DInputs` 선언 안 함·고정 루프·모듈 뿌리에서 OP 안 만짐).

**부가기능**: VM bpy 5.3에는 확장이 **하나도 없음**(addon_utils 13개 내장뿐 · `hasattr(bpy.ops…)`은 없는 연산자에도 참이라 dir()로 확인) → 짓기 글이 있으면 그 세션에서만 켜서 씀(환경설정 안 남김):
| 확장 | 이번 | 길 |
|---|---|---|
| cell_fracture | **씀(있으면)** | 떨어진 결정 파편: 육각 기둥을 씨앗 14개로 깸 → 없으면 같은 보로노이 칸 자르기를 bmesh(`bisect_plane` + `holes_fill`)로(VM은 이 길 · 14조각) — 어느 길인지 장면 `tw_tools`에 · PC 확장 길은 **미검증** |
| extra_mesh_objects | 안 씀 | Round Cube와 같은 둥근 상자 식을 GN으로(`TW_HaliteRound`) — 값으로 고칠 수 있게 |
| node_arrange | 안 씀 | 노드 편집기 화면 맥락이 필요 + 짓기 글 배치와 달라져 재현이 깨짐(`tw_tools`에 이유) |
| looptools·bool_tool·mio3_uv | 안 씀 | 손 모델링·UV 도구 — 절차 장면에 자리 없음 |
| TD RayTK | **길 넣음** | 팔레트 폴더에서 `RayTK*.tox` 찾기 → `loadTox` → `findChildren(name=boxFrameSdf·raymarchRender3D)` → `COMP.copy` 시험 망 + `raytk_pars` · 합성은 `TIDEWELL_RAYTK_MIX > 0`일 때만(카메라·깊이가 TD로 오지 않아 기본 0) · 진짜 TD **미검증** |

**바뀐 것(모두 이름 붙은 GN·셰이더 노드 값 — 앱에서 고칠 수 있음)**
| 부분 | 무엇 |
|---|---|
| 결정 끝면 모서리 띠 | 콘 가운데 고리를 반지름 1 − b · 지붕선 위로(`TW_TipBevel` 0.12) — 기둥 면 ↔ 끝면 사이 갈린 띠가 빛을 받음 · 기둥 세로 마디 3 → 2(삼각형 아낌) |
| 이웃 면(vicinal) | 낮은 주파수 잡음으로 면을 결정 굵기의 몇 %만 휨(`TW_Vicinal` 0.15) — 반사 띠가 끊김 |
| 속 금이 시간에 따라 | `TW_FractureAmount` 키 0.4(I) → 0.85(범람 3040) → 0.9(끝) — 범람 동안 금이 늘고 줄지 않음 |
| 떨어진 결정 파편 | Cavern 물체 메시 = 파편 묶음 → GN Split to Instances → 둔덕 윗면 뿌리 둘레(`TW_ShardDensity` 20/m²)에 결정 재질로 |
| 소금꽃·틈 때 | GN 점 속성 `tw_convex`(흐린 자리 차 · 벽은 안에서 보므로 부호 뒤집음) → 능선에 마른 소금 가루(알베도 0.84 · 거칠기 0.78) · 틈은 어둡게 · 젖은 곳엔 없음 |
| 시간(ART-TIME-01) | Cavern 물체 속성 키: `tw_salt_bloom` 0.3 → 범람 0.05 → IV 0.95~1(물이 빠지며 피어남) · `tw_wet_line_wall` 0.75 → 1.7(범람에 젖은 선이 벽을 타고 오름) → 0.75 · 둔덕 `tw_wet_line_crust` 0.12 → 0.4 → 0.12. 재질 값 노드에 키를 두던 첫 판은 사이드카 `tracks`를 0.4 → 12.5 s로 만들어 물체 속성(Attribute OBJECT)으로 옮김 |
| 둥근 모서리 암염 | 크기 > `TW_HaliteRoundMin` 0.03 m만 둥근 상자(작은 것은 화면에서 한 점) |
| 빛 | RimLight 1.2 m 정사각 → 0.3 × 2.6 m 띠(같은 W) · Cycles 확산 되비침 3 → 4 |

**숫자(VM · bpy 5.3 · 부하 2~5)**: 장면 삼각형 최대 35.3만 → **37.4만**(Growth 0.95 · 사이드카 MAX_TRIS 40만 안 — 첫 판 44.4만은 답이 잘려 실시간 그림에서 둔덕이 사라졌음, 그래서 줄임) · Crystal GN 평가 1760: 10~20 → 12~24 ms · 4600: 29~85 → 38~71 ms(금이 늘어 꼭짓점 41.6k → 43.1k) · 사이드카 evaluate 186~221 → 195~225 ms · tracks 64프레임 398 → 625 ms(부하) · 답 11.9 → 16.8 MB(Cavern 커짐) · .blend 214 → 239 KB. Cycles 경고 "closures 88 > 64"는 **전부터 있던 것**(옛 장면도 같음 — 어느 재질인지 다음에).

**Cycles ↔ 실시간 대조**(`tools/rt-compare.ts` 320×180 · 24표본 · '높음' · 그림은 저장소 밖 `/home/claude/rt-compare/tide-skills/{before,final,sh4}` · '전' Cycles는 저장소 640×360 렌더를 줄인 것이라 잡음이 적음 · 결정 가리개는 셰이더 전 판 그림으로 고정해 같은 화소에서 잼):
| 장 | 전체 휘도 비 전 → 장면 → +셰이더 | SSIM | 결정 안 실시간 평균/퍼짐/밝은 몫(> 0.6) 전 → 셰이더 뒤 · Cycles |
|---|---|---|---|
| I 480 | 0.90 → 0.94 → 1.11 | 0.680 → 0.633 → 0.614 | 0.153/0.195/**0.046 → 0.200/0.253/0.101** · Cycles 0.177/0.223/0.129 |
| II 1760 | 0.73 → 0.79 → 0.83 | 0.320 → 0.337 → 0.333 | 0.303/0.162/**0.023 → 0.338/0.190/0.096** · Cycles 0.394/0.149/0.132 |
| III 2760 | 0.45 → 0.49 → 0.50 | 0.265 → 0.292 → 0.294 | 0.111/0.089/0.000 → 0.114/0.090/0.000 · Cycles 0.260/0.180/0.089(늙은 결정 — 빛 몫, 그대로 남은 틈) |
| IV 4600 | 0.74 → 0.79 → 0.83 | 0.506 → 0.487 → 0.489 | 0.091/0.090/0.000 → 0.128/0.140/0.011 · Cycles 0.127/0.099/0.000 |
- 장면 바꿈이 실시간에 들어가는가: 결정 모양(끝면 띠·휨·파편·금)은 메시라 그대로 들어감(앞뒤 그림 차 결정 안 0.016~0.034) · 빛 띠는 빛 칸으로 · **소금꽃·젖은 선 시간 변화는 실시간이 안 따름**(근사 재질에 없음 — Cycles만).
- 직접 본 그림: Cycles — 장 I·II 결정 끝에 갈린 띠가 빛을 받고, 벽 능선이 하얗게 마른 소금 바위로 읽힘 · 둔덕에 파편이 유리 조각처럼 반짝임(첫 판 34/m²는 구슬처럼 많아 20으로). 실시간(셰이더 뒤) — PC P39 '반투명 하늘색 판'과 같은 장 I에서 면마다 흰 전반사 면·어두운 빠짐 면이 갈려 결정다운 면 구분이 생김 · 남음: 면 안 얼룩 띠(뒷면 깊이 정밀도) · 장 III 늙은 결정은 여전히 어두움.
- SSIM이 장 I에서 조금 내려감(0.68 → 0.61): 결정이 Cycles보다 조금 밝고(1.13배) 얼룩 띠 — 다음 조정 후보.

**시험**: python 33(조수정 blend 7 · rt_q2 · photo(기대 노드 이름 바꿈: 바탕색 = 'Salt Bloom Mix', 사진 색은 틈 때 층 아래로) · project · TD 19 — RayTK 새 4) · 단위 vitest 조수정·blend-near·blend-rt·blend-gl·rt-metrics 통과 · e2e `rt-q4-crystal`(cv 0.045 → 0.84 · 밝은/어두운 10 % 1.17 → 33)·`blend-rt`·`blend-rt-time` 8 통과 · tsc 0 · oxlint 0. 사이드카 재질 답 저장(`material_cached`) 시험 1. **진짜 종단 `artwork-tidewell-real`(Electron + bpy)은 '잇기 왕복 가운데 < 4 s' 단언에서 실패 — 이 갈래 전 HEAD(옛 장면·옛 코드)도 같은 단언에서 실패(5.2 s · 5.95 MB/바퀴 · 같은 VM 같은 때)라 이 작업의 회귀가 아님**. 이 갈래: 6.2 s · 6.44 MB/바퀴(+8 % — Cavern이 커짐) · 바퀴 20(전 26) · 자리 옮김 → 평가 3.5~5.1 s(첫 판은 재질 키 때문에 35~65 s → 물체 속성 키로 고침).

### 2026-11-23 TIDE-SKILLS2-01 P40 남은 차이(`claude/tide-skills2` · Claude 무인 · SKILLS-ADDONS-01)
사용자 원문: 11-22 19:46 "진짜 사진처럼 프로 수준" · 22:54 "결과물도 좋으면서 … 실시간으로 편집 가능하게". 장면 sha `94699a1b…` → **`9b21694e…`**(`tidewell-scene-read.json`·`tidewell.cw.json` 다시 지음).
**쓴 스킬**: find-skills · blender-lighting-lookdev(빛은 물리 값 · 그림은 노출 · 안개 속 좁은 빛) · blender-pbr-materials(거칠기 ±0.1 흔들기 · 흡수 색) · blender-animation(물체 속성 키) · blender-texturing(원칙). **부가기능**: 새로 쓴 것 없음(VM bpy 확장 0).
| 부분 | 무엇(모두 이름 붙은 노드 값 — 앱에서 고칠 수 있음) |
|---|---|
| 결정 얼룩·지문 | 'Smudges' Noise(물체 좌표 4.5) → 'Smudge Roughness' 0.5~0.72 → 거칠기 + 0~0.12 |
| 결정 깊은 색 | 'Inner Absorption' 색 (0.8, 0.92, 0.97)·1.1 → (0.54, 0.86, 0.92)·1.8(σ = 0.83, 0.25, 0.14/m) · 'Inner Scatter' 0.2 → 0.55 |
| 빛 | 'ShaftLight' 스폿 24°(천장 틈 (0.4, 0.5, 4.3) → 둔덕 뒤 벽) · 키 260(I) → 900(III 시작) → 1300(범람 3040) → 800(IV) → 200 · 노출 0.2 → 0.45 · 세계 그대로 |
| 실시간 잇기 | 이름 붙임: 'Wet Darkness'·'Drip Mask'·'Wet Coat'(사이드카 surfaceLayers가 읽음) |
Cycles ↔ 실시간(320×180 · 가리개 고정): 휘도 비 I 1.11 → 1.14 · II 0.83 → 0.73 · IV 0.83 → 0.83 · SSIM I 0.614 → 0.627 · II 0.333 → 0.329 · IV 0.489 → 0.482 · Cycles 평균 I 0.056 → 0.065 · II 0.327 → 0.355 · IV 0.069 → 0.080. 직접 본 그림: Cycles 장 II 결정 몸통이 청록으로 깊어지고 뒤 벽이 조금 살아남 · 실시간은 결정 띠·얼룩마다 광택이 갈리고 흰 날림이 줄었으나 장 II 결정·아래 벽은 Cycles보다 어두움(근사 표). 자세히: CURRENT_STATE TIDE-SKILLS2-01 · RT_VIEW_CONTRACT TIDE-SKILLS2-01.

### 2026-11-23 TIDE-SALT-01 소금꽃 피복·둔덕 세로 결(`claude/tide-salt` · Claude 무인 · SKILLS-ADDONS-01 · PC P42 뒤)
사용자 원문: "진짜 사진처럼 프로 수준". PC P42(장 IV 프레임 4241 · 장면 카메라): 벽 소금꽃이 흰 구름 덩어리처럼 크고 대비가 셈 · 둔덕 아래쪽 약한 세로 결. 장면 sha `9b21694e…` → **`0c9de520…`**(`tidewell-scene-read.json`·`tidewell.cw.json` 다시 지음 · 옛 판은 git 기록 · PC 사본은 그대로).
**쓴 스킬**: find-skills · blender-texturing(층은 원인이 있는 가리개 × 잡음 — "순수 곡률은 절차적으로 고르게 보임, 늘 잡음을 곱함") · blender-pbr-materials(알베도 범위 · 거칠기 흔들기) · blender-lighting-lookdev(같은 빛에서 재질 판단 — 3배 망원 Cycles 가까이 그림으로 확인) / 확장: 새로 쓴 것 없음(VM bpy 확장 0).
| 부분 | 무엇(모두 이름 붙은 노드 — 앱·Blender에서 고칠 수 있음) |
|---|---|
| 피는 자리 | 'Ridge Mask'(능선) ∨ 'Crevice Rim Up/Down' × 'Rim Weight' 0.6(틈 가장자리 — 볼록 −0.5 → −0.22 → 0) × 'Salt Bloom'(물체 속성 시간 키) × 마름 → 'Bloom Cover' |
| 결정 덩이 | 'Bloom Crust' Noise(물체 좌표 · 배율 18 ≈ 바탕 덩이 ~3 cm · Detail 6 ≈ 0.5 mm까지 · 거칠기 0.62) + 덮임 × 'Bloom Spread' 0.42 → 'Bloom Crust Mask' 0.75~0.77(smoothstep — 결정 가장자리) × 'Bloom Opacity' 0.78(반투명) + 'Bloom Film' 덮임 × 0.15(엷은 막) → 'Bloom Amount' |
| 색 | 'Salt Bloom Colour' 회백 선형 0.58(sRGB ≈ 0.79 · 예전 0.84 ≈ 눈처럼 흰 0.93) × 'Damp Salt'(젖음 0 → 1에 1 → 0.5 — 젖은 쪽 어둡게) |
| 흘러내린 줄 | 'Drip Slope': Geometry 법선 |z| 0.3 → 0.6에서 1 → 0 × 'Drip Mask' → 'Drip On Slope'(물은 선 벽을 타고 흘러내림 — 누운 둔덕 윗면·천장에는 줄 없음) |
- 덮임과 결정 덩이 몫(Blender Noise 퍼짐은 Cycles로 재어 봄: Detail 0/2/7 → std 0.125/0.078/0.064): 덮임 1 → ~95 % · 0.5 → ~26 % · 0.25 → ~1 % — 능선 꼭대기만 이어지고 바깥은 잔 덩이. 진짜 장면 능선(볼록 > 0.41) 몫 ~10 %.
- 직접 본 그림(저장소 밖 `/home/claude/rt-compare/tide-salt/cyc/close_ab2_zoom.png` — 같은 카메라 3배 망원 · 프레임 4400): 예전 = 능선마다 흰 모자 · 새 판 = 회백 잔 결정 반점이 능선·틈 가장자리에(밑 암염 색이 비침). 장면 전체 그림 `cyc/ab.png`.
