# DEMO-02 매체 연결(양방향): 앱 안 Pd 소리가 앱 안 Blender를 움직이고, 3D가 다시 소리에 닿는다

장점: 소리와 3D가 한 프로그램 안에서 **서로** 움직인다(소리 → 3D 뒤에 3D → 소리). 어느 매체가 먼저라는 순서가 없고, 둘을 잇는 법칙은 사람이 글로 고치는 식 노드다.

작품: `integrations/artworks/demo-02/` — `blender/demo-02.blend`(공 `Orb`, GN `D2_Orb` 입력 Swell) · `pd/demo-02.fudi`(앱 안 Pd 패치 — 사인 음 · 느린 크기 물결 · `[r cw_area]` → 음 높이 · `env~` → `[s cw_out_level]`) · `project/demo-02.cw.json`(짓기 글 `project/build_project.ts`).

고리:
- 소리 → 3D: Pd `[s cw_out_level]`(소리 크기 0..1) → 그물 받기 노드 → 식 노드 `x` → Orb **Swell**
- 3D → 소리: Orb의 **진짜 평가 면적**(내장 Blender) → 잇기 → Pd `[r cw_area]` → 음 높이(150 + 600·x Hz)

## 1분 순서
| # | 열기 / 할 것 | 보이는 것 |
|---|---|---|
| 1 | `demo-02.blend` 가져오기 → `demo-02.cw.json` 열기 → 타임라인 | 공 하나 · 90 BPM 8마디 되풀이(`demo-02-1-open.png`) |
| 2 | 타임라인 재생 | 소리가 커졌다 작아지는 대로 공이 부풀고, 공이 커질수록 음이 올라감 |
| 3 | 구조 → '작품 구성'에서 "Pd 소리 크기 → Orb Swell(그대로)" → 식 `x`를 `0`으로 → 식 적용 | 공이 작은 채로 멈춤(소리 → 3D 고리가 끊김) · 음도 낮게 고정 |
| 4 | 실행 취소 한 번 | 식 `x` — 다시 서로 움직임 |

## 재현 시험
`app/e2e/demos-real.spec.ts` › DEMO-02(check:real 묶음). 진짜 Electron + 진짜 bpy 사이드카 + 앱 안 Pd wasm. 숫자: `app/.check/demo-02.json`.
2026-12-02 VM: 통과 1.8분 · 재생 15초에 Pd 소리 크기 69값(0..1.0) · 진짜 면적 73값(1.99..40.4) · Pd `cw_area` 69값(면적 맵과 5자리 일치) · 놓침 0 ·
식 0 → 면적 1값(1.99) · 실행 취소 → 면적 44값 · 화면 오류 0.

확인 못 함: 소리를 귀로 듣기 · Windows 배포본. VM 그림에서는 3D 메시가 화면 사진에 안 찍힌다(기존 INTERPLAY 증거 그림도 같음 — VM 소프트웨어 GL 쪽으로 보임, PC에서 확인).
