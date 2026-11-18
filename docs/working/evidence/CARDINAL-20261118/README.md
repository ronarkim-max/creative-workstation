# CARDINAL-20261118 — Cardinal/Rack 엔진 개조 1단계 실측

다시 하기: Cardinal 소스를 받고(`GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/DISTRHO/cardinal`, 서브모듈 `src/Rack`·`plugins/Fundamental`·`src/Rack/dep/simde`) `CARDINAL=<경로> engine/cardinal-lite/check.sh`.
- 확인하는 것: 블록 1·128·4096 WAV 바이트 같음 · 두 번 같음 · 음높이 V/oct ±3% · 게이트 끝 뒤 조용함.
- 결과: `measurements.json`. 패치: `patch-bass.txt`(우리 호스트의 한 줄 명령 글 — Rack patch.json 칸과 같은 뜻).
- 확인 안 한 것: wasm(빌드 도구 없음 — 설치 승인 대기), 청취, Windows, 앱 시퀀서 연결.
