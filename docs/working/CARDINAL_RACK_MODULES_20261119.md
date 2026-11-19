# 우리 랙 모듈 → Rack 엔진 모듈 대응표 (CARDINAL-RACK-01, 2026-11-19)

## 사용자 원문
- 11-19 22:12: "좀 추가로 명령을 하자면은, 일단 우리가 만들어뒀던 모듈이 완전히 카디널 기반으로 만들어져야 돼. 뭔 말인지 알지?"
- 앞선 결정: 11-18 23:11 "카디날 소스가 오픈 소스니까 그걸 개조해가지고 우리만의 시퀀서 렉으로 만들자" · 23:12 "GPL 괜찮음 — 개조해서 합치기" · 23:15 wasi-sdk 승인.

## 무엇을 했나
- 우리 랙 모듈 **36종 전부**를 Rack 엔진 모듈로 다시 만들었다: `engine/cardinal-lite/cw_*.cpp`의 모듈마다 `rack::engine::Module`을 잇고(`CwModule`),
  값·단자를 `configParam`/`configInput`/`configOutput`으로 Rack 쪽에 등록한다(번호 = `music-rack-defs.ts` 정의 순서).
- 랙 호스트(`cw_host.cpp` — 케이블 합산·감쇠·오프셋·slew · 버스 · 보이스 · qmap · 되먹임 · 스코프)와 함께 **카디널 엔진과 같은 wasm**(`cardinal-lite.wasm`, 335KB → 571KB)에 들어간다.
- **모든 랙 트랙의 소리**가 이 wasm에서 난다: 실시간 처리기(`cw-music`)와 WAV(`music-render`)가 같은 커널(`worklets/cardinal-rack.ts`). 예전 JS 커널(`rack-dsp.ts`·`rack/*.ts`)은 지우지 않고 **비교 기준으로만** 남겼다(앱 길에서 빠짐).
- 랙 패치는 VCV Rack / Cardinal **patch.json 모양**으로 내보내고 읽는다(`model/music-rack-vcv.ts`, 랙 도구 막대 `patch.json ↓ / ↑`).

## 왜 Fundamental 원본으로 바꾸지 않았나 (모듈별)
Cardinal에 비슷한 모듈(Fundamental VCO·VCF·VCA·ADSR·LFO·Mixer)이 있지만 우리 모듈과 **식·값 범위·단자가 다르다** — 바꾸면 이미 만든 작품의 소리가 바뀌고 값 이름이 사라진다(직접 편집 자유·되돌리기를 깸).
그래서 36종 모두 **우리 DSP를 그대로 옮겨** Rack 모듈로 만들었다. Fundamental 6종은 카디널 엔진 트랙(CARDINAL-WASM-01)에서 원본 그대로 쓰인다.

| 우리 모듈 | 비슷한 Fundamental | 결정 | 이유 |
|---|---|---|---|
| ton(네 파형) | VCO | 우리 DSP 이식 | 4차 PolyBLEP·파형 4개+합·pw 값 — VCO와 식·출력 다름 |
| svf(필터) | VCF | 우리 DSP 이식 | VCF는 사다리(ladder) — 우리는 SVF(lp/bp/hp 세 출력) |
| adsr | ADSR | 우리 DSP 이식 | 곡선·시간 범위 다름 |
| vanne(여덟 밸브) | VCA | 우리 DSP 이식 | 모드 7가지(vca·atn·ofs·slw·rct·s+h) — VCA는 하나 |
| mixer | Mixer(VCMixer) | 우리 DSP 이식 | 단자·값 이름 다름 |
| qmod/qmodp | LFO | 우리 DSP 이식 | 모드 6·파형 7 — LFO와 다름 |
| keys·out·coupe·fracas·tresse·scie·frappe·nef·pli·presse·biais·foudre·ruban·volet·grille·sillage·atelier·gamme·quatre·envoi·corde·crible·essaim·trame·clavier·brin·sortie·qmap·liasse | 없음 | 우리 DSP 이식 | Fundamental에 대응 모듈 없음 |
| xarrange·bac | — | 안 함 | 정의만 있는 planned(예전 커널에도 구현 없음 — 둘 다 조용) |

## 같은 소리인가 (tools/cardinal-rack.test.ts, 1.2초 · 48kHz · 128 블록 · 모든 입력 꽂음 · 모든 출력 합침 + 출력 단자마다 스코프)
- **33종 비트까지 같음**(최대 오차 0).
- scie 최대 6.0e-8 · trame 4.8e-7 · essaim 6.3e-2(이 패치에서 필터가 발산해 진폭 9.3×10⁶ — 상대 6.7e-9). 원인: sin·exp·pow 같은 수학 함수의 마지막 자리(wasm libm ↔ V8).
- 같은 wasm을 블록 37·128·512·2000으로: 바이트까지 같음. 512보다 긴 구간은 512씩 나눔(ASSUMPTION CARDINAL-RACK-SPLIT — 실시간·WAV 기본 128이라 나뉘지 않음).
- 성능(36모듈·256케이블 한 랙, 클라우드 2코어): 60초 → wasm 38.0s(실시간 ×1.6) · 예전 JS 112.7s(×0.5). 보통 시험은 10초만(`CW_RACK_BENCH=1`이면 60초+JS).

## ASSUMPTION
- CARDINAL-RACK-SPLIT: 한 번에 최대 512 프레임(예전 JS는 2048) — 긴 구간은 나눠 돎. 블록 rate 모듈(qmap 등)은 나뉜 경계에서 다시 읽음.
- CARDINAL-RACK-WAV: WAV 길(renderMusic)은 wasm을 스스로 동기 컴파일(메인 스레드 8MB 한도 안). 처리기 길은 메시지가 올 때까지 조용(waiting-wasm) — 그동안 랙 트랙은 소리 없음.
- CARDINAL-RACK-VCV: patch.json의 plugin은 "CreativeWorkstation" — Cardinal 앱에서 열면 우리 플러그인이 없어 모듈 없음으로 뜸(대응 플러그인 빌드는 범위 밖). 남의 모듈이 든 파일은 그 모듈·케이블을 빼고 수를 알림.
- GPL-3.0-or-later 빌드 결과(wasm) — 요청표 65 라이선스 게이트 그대로(main 병합 전 확인).

## 남은 것
- Cardinal 앱에서 직접 여는 플러그인 빌드 · Fundamental 모듈을 우리 랙 종류로 꺼내 쓰기(새 종류 `fund-*` — 사용자 결정 거리) · simd128 · 실기기(Windows) 청취·처리기 놓침 실측.
