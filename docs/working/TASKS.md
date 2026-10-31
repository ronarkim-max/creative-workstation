# TASKS — Claude Code가 작은 작업으로 진행

> 2026-10-31부터 세부 Task·완료 조건의 정본은 `ROADMAP_UI.md`. 이 파일은 요약 체크리스트.
> 현재: UI-001-T01·T02 DONE → T03 설계 완료(PROPOSED) → 다음 T03-1 (모델 재구성, 승인 항목 확인 후).

## 첫 UI Sprint
- [x] 개발 도구와 버전 확인. 실제 repo 상태·설치 명령·스크립트 기록. (UI-001-T01)
- [x] 기초 UI 앱 생성. 브라우저에서 실행, 테스트/빌드 통과. (UI-001-T01, `app/`)
- [x] 공통 ProjectState/Node/Edge/Selection 모델 구축, 예제 작품 seed. (UI-001-T02)
- [ ] Result View & Structure View 전환/분할, 노드 이동·연결.
- [ ] Inspector: 선택 값과 직접 조작, 모듈레이션/최종값(예시).
- [ ] 결과 요소 선택→관련 노드 구조 강조 / Follow·Pinned.
- [ ] AI 패널: Mock 작업 명령으로 같은 ProjectState 갱신.
- [ ] Undo/Redo 및 1차 실험 분기/원본 비교.
- [ ] 저장/복원(최소 JSON), 기본 접근성/키보드 조작 확인.
- [ ] Playwright 등으로 주요 기능 E2E, build/typecheck, 스크린샷, 사용자 리뷰.
- [ ] 사용자 실제 조작 피드백 수집 후 다음 우선순위 재정렬.

## 아직 하지 않기
- [ ] DSP/3D/GPU 실시간 프로덕션 엔진
- [ ] Laya/Jev/SAM/RAVE 실제 모델 실행/비싼 연동
- [ ] 전문 Max/TouchDesigner/Blender 원본 프로젝트 호환
- [ ] 거대한 자동 다중 AI 워크플로 및 예술성 평가기

매 작업 완료 시 `CURRENT_STATE.md`에 실제 동작 여부, 버그, 다음 작업, Git commit 기록.
