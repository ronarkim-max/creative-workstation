# PK-19 요청: 총괄 소유 파일의 작은 변경 승인
PARALLEL_PLAN 4절상 `app/src/app/App.tsx`·`result-stage.tsx`는 총괄 소유. 원래 지시("변경은 작게")에 따라 이 브랜치에 아래만 넣었다 — 승인 또는 되돌림 결정 부탁.
- App.tsx: TabArrival 붙이기(Tab으로 들어온 보기 영역에서는 Tab이 안쪽으로) · 보기 단축키 뒤 refocusShownView · 진실 표시 글을 span으로 감싸 …+title · 구조 보기 영역 aria-description.
- result-stage.tsx: 결과 영역 aria-description(VIEW_CANVAS_KEYS) 한 속성.
시험: e2e pk19-access(키보드 2개), vitest view-preferences.
새 시험 이름(test-inventory): e2e/pk19-access.spec.ts 7개, view-preferences.test.ts "PK-19 TabArrival…"·"PK-19 refocusShownView…".
