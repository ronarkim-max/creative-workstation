# AIX-2 — Max→Pd 의미 이전(SEMPORT-01·02)의 **실 Max 9 대조**(PC 11-25 21:3x~21:5x)
claude/ai-ext가 VM에서 Max 규칙 신탁·원리 식으로만 확인한 것을 PC 실 Max 9로 대조(PC 갈래 서브에이전트가 녹음·콘솔 기록까지 하고 세션 재시작으로 끊김 → 총괄이 판정 결과를 정리). 원자료: [evidence/AIX2-20261125/](evidence/AIX2-20261125/) (판정기 aix2-judge.mjs · 결과 json · Max Console 글). wav 원본은 VM /home/claude/aix2(저장소에 안 넣음 — 크기).

| 과제(fixtures/) | 실 Max 결과 | 기대(신탁·Pd) | 판정 |
|---|---|---|---|
| event-order.maxpat — `; go 1` | Console `B C A` | `B C A` | **같음** |
| `; go2 1` | `LOW HIGH` | `LOW HIGH` | **같음** |
| `; go3 1/2/3` | `SUM: 2 / 4 / 6` | `2 / 4 / 6` | **같음** |
| envelope.maxpat(1초 녹음) | 모양 오차 0.0022(허용 0.0114) · 꼭짓점 88표본(기대 88.2) · glide 오차 3e-5 · Pd와 최대 차 0.0022 | | 모양·꼭짓점·glide·Pd 대조 **통과** · **0 닿는 시점 FAIL**: 17947표본(기대 17948.7, 허용 ±1 — 1.7표본 빠름) |
| feedback-delay.maxpat | 간격 1398·1398·1398·1398(기대 1397.97 · Pd 1398) · 크기 1·0.5·0.25·0.125·0.0625 · 펄스 길이 Max 64 = Pd 64 | | **같음** |
증거 등급: **실 Max 9(PC) 녹음·콘솔** ↔ VM 진짜 Pd 0.56.5 · 표본 1회.
해석(ASSUMPTION — 판정 기준은 그대로): envelope 0 시점 차는 Max `line~`과 Pd `vline~`의 구간 끝 표본 처리(블록 안 보간) 차로 보임. 의미 계약 분류는 envelope = **조건부 동등**(모양·시간 ±2표본) 후보 — 바꾸려면 claude/ai-ext의 port_rules 기록·시험에서 근거와 함께(기준을 낮춰 통과로 만들지 않음). 다음: 같은 녹음을 2회 더 해 재현되는지 · `line~` 대신 `vline~` 원본 Max 패치와도 대조.
