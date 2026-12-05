# GIZMO-COMMIT-01 — 3D G/R/S 확정은 마지막 이동 입력값으로(코드로 · 2026-11-26)

- 사용자 답(2026-11-26, 총괄 전달): **"코드로 (권장)"**. 출처: W1-flaky 1차 보고(제품 쪽 질문 거리 ①) · SURVEY_D_H H-D4.
- 문제: 처리기(`blend-viewport.tsx` move·key·down·gizmoMove/Up)가 **마지막으로 그려진 렌더의 `modal`**을 읽음 → 화면 줄이 바쁘면 '이동 → 바로 Enter'가 그리기 전 값(한 걸음 전·시작 자리)으로 확정. 이동이 한 번도 안 그려졌으면 확정 값 = 시작 = 아무것도 안 보냄.
- 고침: `app/src/app/latest-state.ts` `useLatest`(상태 + 넣은 즉시 바뀌는 ref). 처리기는 ref(`live.current`)를 읽고, 그리기는 state. 확정·축 바꾸기·G/R/S 바꾸기·손잡이 끌기 모두 같은 길. 판정·계산(`transformAbout`·`commitAbout`)·명령(`dispatchBlendEdits` 한 칸)·되돌리는 값은 그대로.
- 숫자 입력: 이 화면에는 G/R/S 중 숫자를 쳐서 값을 넣는 길이 **없다**(Blender에는 있음) — 넣으면 새 기능이라 만들지 않음. 시험의 '섞임'은 축 글쇠(X/Y/Z·같은 축 두 번 = 풂)와 G↔R↔S 바꾸기.
- 시험:
  - 단위 `src/app/blend-viewport-commit.test.tsx`(jsdom): 같은 입력을 하나씩(그릴 틈) 보낸 확정 = 한 act 안에서(그릴 틈 없음) 보낸 확정 — G Z · R Z · S · G·X→R·Y · S Z→Z(풂) 5가지 + 이동 없는 Enter·Esc. 고치기 전 5/6 실패(바쁜 쪽이 아무것도 안 보냄) → 고친 뒤 6/6. 되돌리는 값(inverse) = 확정 전 값, 보낸 값 = 확정 값.
  - e2e `e2e/blend-view3d.spec.ts` GIZMO-COMMIT-01(진짜 Chromium·WebGL · 가짜 사이드카): CPU 8배 느림에서 G Z 이동 → 바로 Enter = 천천히 한 값(±0.0015) · 사이드카에 그 값 · 실행 취소 한 칸 = 처음 메시·0 되돌림 · **한 일감 안 이동 6번 + Enter**(가장 바쁜 경우) — 고치기 전 실패(확정 안 보냄) → 고친 뒤 통과. 파일 전체 16/16(2번 되풀이).
- 남은 미검증: 진짜 Blender 사이드카·PC 화면에서 사람 손으로(바쁜 장면) — 요청표 없음(가짜 사이드카와 같은 명령 길).
