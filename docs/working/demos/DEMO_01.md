# DEMO-01 결과 → 구조: 고른 그림을 만든 실제 노드에서 직접 고친다

장점: 결과(그림)를 누르면 그것을 만든 **실제 생성 구조**(진짜 Blender의 Geometry Nodes 노드)로 바로 내려가고, 거기서 값을 고치면 진짜 Blender가 다시 계산한다. 결과만 흉내 낸 그림이 아니다.

작품: `integrations/artworks/demo-01/` — `blender/demo-01.blend`(원기둥 `Tower`, GN `D1_Tower` 노드 4개 + 12-04 GN 없는 받침 `Plinth` — `integrations/artworks/demo_blend.py demo-01`로 지음) · `project/demo-01.cw.json`(짓기 글 `project/build_project.ts` — 앱 명령만).

## 1분 순서
| # | 열기 / 할 것 | 보이는 것 |
|---|---|---|
| 1 | 구조 → 외부 연결 → "Blender 장면 가져오기(.blend)"에서 `demo-01.blend` → 위 "열기"에서 `demo-01.cw.json` → 결과 | 앱 안 Blender가 그린 원기둥(`demo-01-1-open.png`) |
| 2 | 결과 화면에서 원기둥을 한 번 누름 | "고른 물체: Tower"(`demo-01-2-picked.png`) |
| 3 | "세부 수정" | 그 물체를 만든 진짜 GN 그룹 `D1_Tower` — Group Input · Cylinder · Set Material · Group Output |
| 4 | Cylinder 노드의 Radius 0.8 → 1.6 | 진짜 Blender가 다시 계산 — 원기둥이 굵어지고 '3D에서 실제로 계산한 값'의 면적 12.9 → 32.5(`demo-01-3-edited.png`) |
| 5 | 실행 취소 한 번 | Radius 0.8 · 처음 메시(같은 지문) |
| 6 (12-04 · D8) | 결과에서 받침 `Plinth`를 눌러 고름 → 뷰포트에서 Tab → 3(면) → A → I → '면마다 따로' → 확정 | GN이 아니라 **바탕 메시 자체**를 앱 안에서 고침 — 진짜 Blender bmesh가 면마다 안쪽 면을 넣어 점 8 → 32 · 면 6 → 30(`demo-01-4-plinth-inset.png`) · 미리 보기는 버릴 사본 |
| 7 | 실행 취소 한 번 → Tab | 그 메시만의 체크포인트로 8점 받침 · 메시 지문 처음과 같음 |

## 재현 시험
`app/e2e/demos-real.spec.ts` › DEMO-01 (check:real 묶음 `playwright.blend-real.config.ts`). 진짜 Electron + 진짜 bpy 사이드카. 숫자: `app/.check/demo-01.json`.
2026-12-02 VM: 통과 1.5분 · 면적 12.926 → 32.502 · 실행 취소 뒤 12.926 · 메시 지문 처음과 같음 · 화면 오류 0.
12-04: 6·7단계를 같은 시험에 더함(진짜 사이드카 길 — 편집 모드 칸·연산 표 `integrations/blender_mesh_ops.json`). 2026-12-04 VM 종단 통과(5/5 묶음 6.2분): Plinth 8·12·6 → 32·60·30 → 실행 취소 8·12·6 · 메시 지문 f70c652d → 91af20cd → f70c652d · 화면 오류 0. 진짜 bpy(5.3)로도 같은 사이드카 함수(`blender_mesh_edit.read/apply`)를 새 `demo-01.blend`에 직접: Plinth 8·12·6 → inset(면마다) 32·60·30 → mesh-restore 8·12·6 확인.

고친 것(FIX-TF-01, 12-02): 노출 입력 슬라이더가 6을 6.045·2를 2.005로 잡던 것(눈금 = 범위/200이라 값이 눈금에 안 맞음 — 접근성 값 ≠ 표시) → 눈금을 범위/200 근처의 10의 거듭제곱(0.1·0.01…)으로(`app/src/app/blend-gn-editor.tsx` sliderStep). 시험: DEMO-01이 슬라이더 값 6·2를 확인.

확인 못 함: Windows 배포본·진짜 GPU 그림(PC 몫).
