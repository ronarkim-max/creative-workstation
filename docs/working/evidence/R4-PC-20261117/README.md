# R4 PC 실측 기록 (2026-11-17 측정 · 11-18 이어받아 정리)

사용자 Windows PC에서 `Renat-Table-PC-a9a4c07-Windows` 실행본으로 잰 기록. **실측 기록 · 판정 대기**(독립 판정은 Codex 몫).

- `out/` — win-kit · audio-kit 작업 폴더의 out 그대로. 단 `device-log-*.jsonl`은 `kind:"call"` 줄(IPC 호출 기록)을 빼고 옮김 — 판정 도구는 note만 읽어 판정이 같음(옮기기 전후 `--json` 출력 비교로 확인). 뺀 줄 수는 아래.
- `win-verdict-1.*` · `audio-verdict-1.*` — `node app/tools/win-verdict.ts out` / `audio-verdict.ts out` 출력(첫 판정, 고치기 전).
- 스크린샷·접근성 스냅샷·사용자 파일은 넣지 않음. 기록에 있는 것은 GPU 모델 이름·화면 크기·시험 포트 번호뿐(사람 이름·계정·장치 별명 없음).

뺀 call 줄 수(원본은 PC `r4-kit\win-20261117-091626\out`에 그대로):
- device-log-2026-11-17T00-18-44-098Z.jsonl calls=302 kept=20
- device-log-2026-11-17T00-28-38-080Z.jsonl calls=64 kept=5
- device-log-2026-11-17T00-28-50-102Z.jsonl calls=0 kept=1
- device-log-2026-11-17T00-30-35-560Z.jsonl calls=71 kept=5
- device-log-2026-11-17T00-30-47-594Z.jsonl calls=0 kept=1
- device-log-2026-11-17T00-32-49-556Z.jsonl calls=69 kept=4
- device-log-2026-11-17T00-34-58-163Z.jsonl calls=33 kept=4
- device-log-2026-11-17T00-36-00-402Z.jsonl calls=38065 kept=9

## 11-18 이어받은 뒤 더한 것
- `out-first/library-partial*.json` — 첫 partial 시험 기록(키트가 library.json을 BOM 붙여 써서 앱이 "읽을 수 없음"으로 봄 → CW-203 FAIL로 찍혔던 것). 키트 결함(앱 결함 아님)이라 고친 뒤 다시 잼.
- `out/library-partial*.json` · `out/device-log-2026-11-17T21-49-27-198Z.jsonl` — 고친 `library.ps1`로 다시 잰 partial: 목록 열림 · 빠진 것 1 · library.json 그대로(해시 같음). `win-verdict-2.*`가 그 뒤 판정.
- `device-run-20261116/` — 같은 PC에서 11-16에 **다른 실행본(CORE-e53163a)** 으로 남겨진 device-kit 기록을 읽기만 해 옮긴 것(이 실측이 잰 것이 아님 — 그 실행본·그 날의 기록). `cw:blender-to-td` 호출 줄(57,321)만 뺌 — 판정 출력 같음 확인. `device-verdict-1.*`가 판정.
- 못 잰 것: CW-207 가짜 연결(-Impostor) — 포트 7421을 11-16 실행본 창이 계속 쥐고 있고, 그 창을 닫는 일은 허락 범위 밖이라 하지 않음.
