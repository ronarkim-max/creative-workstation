# CARDINAL-WASM-01 실측 (11-18 밤)

- 빌드: `engine/cardinal-lite/build-wasm.sh`(wasi-sdk 34, 작업 폴더에만) → `app/src/worklets/cardinal/cardinal-lite.wasm`(335,517바이트). 네이티브와 같은 `lite_engine.hpp`.
- 네이티브 ↔ wasm: 같은 패치 4초에서 최대 차 0.000131 · SNR 83.2dB(바이트 같지 않음 — libm 차이). wasm끼리는 블록 1·128·4096 바이트 같음.
- 앱 길: 카디널 트랙 → WAV(renderMusic, 처리기와 같은 MusicPlayer·커널)가 블록 64·128·256·512에서 바이트 같음 · 놓침 0 · 적용 = 목표.
- 성능: 카디널 트랙 하나 60초를 3.44초(실시간의 17.4배, 스칼라 wasm). 같은 곡 FM 체인은 1.42초.
- e2e `app/e2e/cardinal-track.spec.ts` 통과(진짜 Chromium·Web Audio·가짜 장치).
- 찾은 것: WebAssembly.Module을 처리기 포트로 보내면 처리기에서 풀리지 않아 버려짐(messageerror) → 바이트를 보내 처리기에서 컴파일.
- 확인 못 함: Windows 배포본·청취·실시간 출력과 WAV의 표본 단위 대조(처리기 출력 탭 없음).
- 수치: `measurements.json`.
