# TASKS — 남은 일 (지금 기준)

문서 역할은 `README.md`. 끝난 것·구현 상태는 `STATUS_REGISTRY.md`(여기에 되풀이하지 않음). 2026-11-05까지의 옛 목록은 `history/TASKS_2026-10-31_to_2026-11-05.md`(그대로 옮김) — 거기서 아직 남은 것은 아래로 옮겼다.
끝나면 이 목록에서 지우고 `STATUS_REGISTRY.md`를 고친다(이야기는 `CURRENT_STATE.md`).

## 사용자가 할 것
- [ ] 실제 프로그램 확인(Windows · TD · Blender · Max) — `REAL_APP_CHECKLIST.md`. 특히 아직 한 번도 실제로 안 본 것: TD `send_from_td` Value Change 콜백(TD → 앱), 여러 신호·`/cw/sound`, Blender 화면·잇기, Max 양방향, COMBINE-01 결합, 장시간 사용(GPU·메모리)
- [ ] 직접 써 본 느낌 → 다음 우선순위 다시 정하기
- [ ] WIN-BUILD-Q 답(Windows 묶기·켜 보기 작업을 둘까, `DECISION_REQUESTS.md`)
- [ ] main 병합 결정(조건: 위 실제 확인 뒤) — PR #52(`loop-c`) · PR #43(`loop-b`)

## 실제 확인 뒤 Claude
- [ ] A6 MOCK 그림 제거 — Windows 실제 TD 확인 직후(화면이 비는 기간 금지, `VISUAL01_A_DESIGN.md` A6)
- [ ] 확인에서 안 된 칸 고치기

## Claude — 지금 (승인 범위)
- [ ] WIN-BUILD-Q 답이 오면: 손으로 시작하는 Windows 묶기·켜 보기 작업 만들기(`DEV_CHECKS.md` §8)
- [ ] 시험 빈 곳: Max(`max_receiver.js`) fake-sdk 시험 · TD "여기서부터 다시"(`copyOPs`) 시험 (`DEV_CHECKS.md` §5) · 기록이 결과의 빠르기(바람 따라 변함)를 담는지 확인하는 시험 — 일부러 넣은 결함 M2를 아무 시험도 못 잡음(`DEV_CHECKS.md` §10)

## Claude — 품질 감사(PR #50) 남은 것
- [ ] Q-08 매체 다리 계약 · Q-13 AI 전문 작업 전체 · Q-15 시간·지연(앱 중계를 빠른 길로) · Q-24 · Q-27 · Q-30
- [ ] 근본이 남은 것: Q-05 DB·자산 저장소 · Q-10 Closure 나머지(EXT-CLOSURE-01 뒤: 실제 상태 슬롯·effect 선언을 다리에서 받기, 채우는 것 사람이 바꾸기, 꽂기 기록에 Bindings, Capture/Trace/Evidence 참조, 앱 안 움직임 재료) · Q-12 원리 자체를 만드는 급진 탐색 · Q-18 외부 식 근본 격리 · Q-20 픽셀 → 원인

## 나중 (우선순위 미정 — 옛 목록에서 옮김)
- [ ] 디자인 E3 후속: 링 노브·고정폭 값 행·사건 타임라인 컴포넌트 · E5 Windows 실제 화면
- [ ] 미리보기를 내 결과 화면 위에서 보기 · 실제 음성 입력 · 기록 설정
- [ ] 외부 작품 구조 불러오기(Max 패치 텍스트, TD 내 스크립트 내보내기) — 구상(D2) 먼저
- [ ] T06 성능 목표 · T07 Curve/모듈레이션 · T08 양방향 관계 세부 · T12 전체 키보드 검증
- [ ] 임의 프로젝트 연동, AI 구조/코드 제안 확대 — 핵심 설계 미확정 항목은 제안과 승인을 분리
- [ ] Claude/Issue 파이프라인의 자격증명·egress 통합, GitHub 라벨 취소, 폴링/서비스 — 별도 결정·승인

## 지금 범위 밖 (승인 없이 하지 않음)
- 실시간 프로덕션 DSP/3D/GPU 엔진 · Laya/Jev/SAM/RAVE 실제 모델(Laya 채택은 **미승인**) · 전문 Max/TD/Blender 원본 프로젝트 완전 호환 · 거대한 자동 다중 AI 워크플로·예술성 평가기
