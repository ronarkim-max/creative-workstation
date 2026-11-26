# Pd 재빌드 끊김 — 재현·원인·제약 메모(대기, 2026-11-26)

상태: **대기** — 사용자 19:18 "Pd는 일단 기다려 다른 방법 구상중이야"(DECISION_REQUESTS 같은 날 줄). 이 기능의 코드는 만들지 않았다(두 인스턴스·바꿔 끼우기·SharedArrayBuffer 모두 손대지 않음). 지금 코드는 시간을 재서 Pd 구조 칸 상태 줄에 보일 뿐이다.

## 재현
1. 앱 안 Pd 트랙(처리기 = AudioWorklet, 128프레임 호출 = 48 kHz에서 2.667 ms)에 신호 상자 수백 개 패치를 넣고 재생 중에 다른 패치로 바꾼다.
2. 커널(`app/src/worklets/pd-kernel.ts` step)은 소리를 줄이고(128프레임) DSP를 끈 채 블록마다 지우기(잰 시간으로 1..32상자)·짓기(16문장)를 나눠 한 뒤, 마지막 블록에서 `__dsp 1;`을 **한 번에** 부른다.
3. 측정(Node, 같은 wasm, `performance.now()`, 2 vCPU Xeon 2.1 GHz VM, 부하 평균 9~15 — 다른 에이전트와 공유): `__dsp 1` 한 번 — 기본 패치(91상자) 약 0.1 ms · 신호 상자 400개 0.7~2.7 ms · 800개 2.8~6.9 ms · 1600개 25~36 ms. → 800개 넘으면 그 한 처리기 호출이 예산을 넘어 끊길 수 있음(실 PC 미측정).

## 원인
- Pd `canvas_start_dsp`(→ `ugen_done_graph`)가 DSP 사슬 전체를 한 번에 정렬·할당한다. 중간에 멈췄다 이어 가는 길이 Pd에 없다.
- 지금 Pd 하나 = wasm 인스턴스 하나(트랙 하나), 오디오 스레드에서만 돈다(처리기 범위에는 Worker·Atomics 대기 불가).

## 제약(다음 설계가 지켜야 할 것 — 사용자 기준)
- 끊김 0 **그리고 추가 지연 0**(사용자 19:14: 하나로 합치면 지연이 줄어야 함). 앞서 돌려 링 버퍼로 넘기는 방식은 지연을 늘리므로 제외(사용자 원문).
- 검토했던 후보(만들지 않음): 같은 wasm 안 Pd 인스턴스 둘(PDINSTANCE) + wasm threads·SharedArrayBuffer로 배경 스레드에서 새 그래프 짓기·DSP 정렬 → 블록 경계에서 바꿔 끼우고 짧게 크로스페이드. 확인할 것: Electron·브라우저의 cross-origin isolation(COOP/COEP — SharedArrayBuffer 조건), Pd 전역 상태의 인스턴스별 분리(`PDINSTANCE`·`PDTHREADS` 빌드, `pd_this`), cyclone·ELSE 외부 물체의 전역 변수, wasi-sdk threads 대상(wasm32-wasip1-threads), AudioWorklet에서 공유 메모리 wasm 인스턴스 받기.
- 시험 기준(정해 둔 것): 800+ 상자 재빌드 동안 오디오 블록 underrun 0·블록별 소요 예산 안 · 바꾸는 순간 샘플 불연속 상한 · 음 켬·끔·gate 상태가 이어짐 · 바꾸기 전후 입력→출력 지연 샘플 수 같음.
