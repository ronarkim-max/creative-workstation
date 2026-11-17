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
