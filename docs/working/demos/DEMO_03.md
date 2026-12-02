# DEMO-03 AI와 사람이 같은 작품: AI 후보 → 사람이 고른 것만 채택 → 실행 취소 한 칸

장점: AI는 작품을 바로 바꾸지 않고 **항목별 후보**를 낸다. 사람이 쓸 것만 고르고(값도 고칠 수 있음) 채택하면, 그 채택은 실행 취소 **한 칸**이다. 누가 무엇을 했는지 활동 기록에 사람·AI가 함께 남는다.

작품: `integrations/artworks/demo-03/project/demo-03.cw.json`(짓기 글 `build_project.ts`) — 입자 무리(실제 시뮬레이션) → 그림 · 정렬도 → FM 소리.

## 1분 순서
| # | 열기 / 할 것 | 보이는 것 |
|---|---|---|
| 1 | `demo-03.cw.json` 열기 → 결과 | 흩어진 입자(정렬도 약 0.05)와 그 정렬도를 따르는 소리(`demo-03-1-open.png`) |
| 2 | 구조 → '입자 무리' 고르기 → Ctrl+I → "입자를 모아 줘, 덜 흩어지게" → 제안 받기 | 후보 2개: Coupling 0.1 → 0.9 · Noise 0.5 → 0.05(`demo-03-2-candidates.png`) |
| 3 | Noise 줄의 "쓸까"를 끔 → 고른 것 적용 | 기록 "적용 1/2개" · Coupling만 0.9(`demo-03-3-adopted.png`) · 결과에서 입자가 모임(정렬도 약 0.65~0.84) |
| 4 | 실행 취소 한 번 | Coupling 0.1 — AI 적용 통째로 되돌림(Noise는 처음부터 그대로) |

## 재현 시험
`app/e2e/demos-real.spec.ts` › DEMO-03(check:real 묶음). 진짜 Electron 앱 · 진짜 데스크톱 AI 다리(구독 CLI 길 · 검사) · 진짜 입자 계산. **모델 답만 가짜**: `app/e2e/assets/ai/fake-claude-collab.cjs`(앱이 준 대상 목록에서 Coupling·Noise만 제안). 숫자: `app/.check/demo-03.json`.
2026-12-02 VM: 통과 55초 · 정렬도 0.054 → 0.650(1회차 0.056 → 0.841) · 활동 기록 사람 1 · AI 2 · 화면 오류 0.

확인 못 함: 진짜 Claude가 같은 부탁에 무엇을 내는지(PC 몫 — 답은 매번 다를 수 있음).
