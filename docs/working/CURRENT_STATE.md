> **2026-11-11 GitHub 백업 체크포인트(최신 상태):** SIMREACH·STATE-REDO는 좁은 계약 범위 PASS. OPS-COST는 독립 검토 PASS(고침2/3,17개 시험); 아래 과거 검토 대기 문구는 이 기록으로 대체. STATE-FEEDBACK은3/3 소진·UNVERIFIED로 제품 변경을 WIP 보존. EXTERNAL-PATH는 Blender 실기기 관찰 확보·원문 게이트 미완. PICK-TRACE는 구현 미완·고침0/3, 실제 Claude 세션 한도에 걸린 이력. 전체 R0 완료 아님. 현재 상태·재개 지점·검증 한계: [인계 체크포인트](orca-handoff-20261111/README.md). 사용자 GitHub 업로드 승인; main 병합 승인 아님.
# CURRENT STATE — 무엇을 했나(최근 것만)

문서 역할은 `README.md`(문서 지도). 항목별 상태는 `STATUS_REGISTRY.md`, 남은 일은 `TASKS.md`, 검사는 `DEV_CHECKS.md`. 2026-11-04 이전 이야기는 `history/CURRENT_STATE_2026-10-31_to_2026-11-04.md`(그대로 옮김).

- **2026-11-11 OPS-COST-01(Codex 검토 대기, PASS 아님):** `tools/orca-pipeline/` 실행 파이프라인 + 루트 `runtime/ACTIVE.json` 활성화. R0-STATE-FEEDBACK-01은 고침 3/3 소진 — 대기열에 exhausted로 남음(제품 diff 보존). 자세히 `pk-reports/OPS-COST-01.md`.
## 지금 (2026-11-12 11:xx, R2 시작 — 브랜치 `claude/r2-loop`(기준 `claude/r1-loop` 597b258) · 병합 안 함)
- 사용자 11-12 11:03 "R2 가자". 읽은 원문: `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 3절 R2 줄("R1에서 가장 약한 기능과 기능 사이 경계를 우선 넓힘 … 다른 작품·다른 매체·다른 입력에서 같은 원리를 변형 적용 … 각 기능군이 단일 예제에만 고정되지 않고 새 작업에서도 작동; 실패와 미지원 사유가 명확") · 4절 5번(외부 파일 → 원리 → Skill).
- R2에서 볼 순서(R1 마무리 절의 "R2로 넘어갈 준비"와 같음): ① TD 쪽(UA-20261112-001 대기) ② 사용자 자신의 프로젝트 파일(UA-004 대기) ③ **원리·도구가 다른 작품·다른 매체에서도 도는가** ④ 요소별 뜯기(설계 필요) ⑤ 공개 프로젝트 소싱(권리·안전 설계 먼저 — 임의로 내려받지 않음).
- **R2 반복 6 — 요소별 뜯기 2안 첫 조각 "움직임 따로"(TEAR-SEPARATE-01 · 사용자 11-12 13:29 "2안으로 하자"):** 읽은 원문: `DECISIONS_CURRENT.md` 83줄(사용자 말 그대로) · `DECISION_REQUESTS.md` R2-Q1.
  - 다리(`blender_bridge.py`): 키프레임이 있는 물체마다 그 옆에 **움직임 단계**(`<물체>/cw_motion` · family `ANIM` · 읽기만)를 따로 내보냄 — 채널(최대 12개)마다 평가된 곡선의 표본 24개 `[프레임, 값]` + fps. 물체의 값 칸은 그대로, 물체가 그 단계를 읽는다고 표시(refs). 쓰기 요청은 거절.
  - 데스크톱: 구조 검사에 `ANIM` 종류와 `keys` 칸을 **엄격히** 더함(ANIM에만 · 2~32쌍 · 유한한 수 · 프레임 오름차순 — 그 밖은 거절, 다른 검사는 그대로).
  - 앱: 구조 화면에 움직임 단계가 따로 보이고, "이 파일의 원리" 목록에 **움직임만** 후보(종류 keyframes · "근사로 옮김": 표본 사이는 직선, 길이만큼 되풀이, "물체는 함께 오지 않음")로 뜸 → "작품에 넣기" = 상태 없는 식 노드 → 그 뒤는 기존 길(도구로 저장 → 다른 작품 → 소리에 잇기, R2-PRINCIPLE-REUSE가 확인한 길). 식 크기 상한을 넘으면 표본을 줄이고 그렇다고 말함.
  - 시험: 다리(python) +1(144) · 데스크톱 +1 · unit +3(1326) · 화면 +1(172). 전체 검사: 타입 ✓ · 린트 오류 0 · unit 1326 · 스크립트 144 · 데스크톱 176/176(일반 사용자) · 화면 172/172 · 목록 갱신. (첫 화면 실행에서 `shadow-apply`가 한 번 흔들림 — 마디 경계 경쟁, 구조 브랜치에서 이미 고친 판을 `scene`과 함께 가져옴 → 화면 전체를 다시 돌려 172/172.)
  - **아직 아닌 것(정직하게):** 실제 Blender에서 한 번도 안 돌림(가짜 Blender 시험까지 — 새 다리·새 데스크톱이 든 묶음을 PC로 옮겨야 함) · 움직임을 **다른 Blender 물체에 다시 꽂기**(지금은 작품의 식 노드로만) · **빛 따로**(빛 물체의 세기·색을 내보내지 않음) · 베지어 모양 그대로(표본 사이 직선) · 드라이버 움직임은 기존 "드라이버" 후보 그대로.
- **R2 반복 5 — 공개 프로젝트 첫 한 건(11-12 13:3x, 사용자 13:26 "니가 알아서 해"):** MIT 라이선스가 명시된 GitHub 공개 Max 패치 `nanonum/midilearn.maxpat`을 격리 폴더에 받아(실행 안 함) 앱의 `.maxpat` 읽기에 그대로 넣음 → 읽힘 · 딸린 파일은 같이 주면 함께 읽고 없는 것은 "안을 모름" · 스크립트는 글만 보관. 배운 것 둘(모르는 UI 상자 `textbutton` · 제어 고리 경고가 `set` 경로에 과할 수 있음)은 `OPEN_CORPUS_LOG.md`에 다음 일감으로. 제품 변경 없음.
- **R2 반복 4 — 원리 → 소리 정량 대조 + 결정 요청 둘(11-12 13:2x, 화면 조작 없음):**
  - R2-PRINCIPLE-REUSE 시험을 정량으로 강화: 원리 식 `sin(2t + 1/12)`의 주기 π초가 **실제 소리 변조 지수**에 나타나는지 앱 시간과 함께 재서 확인(평균을 위로 지나는 간격, π±15%). 3번 연속 통과 · 대조 실험(원리를 안 이으면) = 주기 1.11초로 **실패** → 시험이 그 인과를 실제로 가름. 제품 변경 없음, 시험 이름 그대로(목록 1,812 그대로) — 이 변경 뒤 전체 검사는 다시 안 돌림(그 파일만).
  - `DECISION_REQUESTS.md` R2-Q1(요소별 뜯기 첫 범위 — 권장 1안: 앱 쪽에서 움직임·빛을 나눠 뜯기, 다리는 그대로) · R2-Q2(공개 프로젝트 소싱 규칙 — 라이선스 명시된 것만 · 한 건씩 · 격리 · 출처 기록). 둘 다 **승인 전 — 구현·내려받기 안 함**.
- **R2 반복 3 — 실제 TouchDesigner: 원리 읽기 · 값 쓰기 · 꽂기(11-12 12:5x, 실행본 `R1-final-b89d25d` · 새로 띄운 시험용 TD 세션 — 사용자 TD는 그대로):**
  - 원리 읽기: 빈 `/project1`에서는 "옮길 수 있는 원리를 찾지 못했어요"(정직) → Textport로 시험 네트워크(noise → feedback 고리 0.92 · Filter CHOP)를 그 세션의 `/project1`에 만들고 다시 읽음 → "fb1의 되먹임 … 원본 구조에서 확인 · **정확히 옮김** `clamp((x + (prev * 0.92)), 0, 1)`"(주의: 8비트 잘림 · 화소 관계를 한 값의 시간 관계로 · "out1도 이 고리의 결과를 받아 바꿈 — 원인이라 하지 않음") + "filter1(Filter CHOP 'gauss') … **근사로 옮김**"(시간 상수 0.125초) · "사본 확인: 앱이 만든 사본이 아니에요 · 원본 지문 없음(붙이지 않음)" → fb1 "작품에 넣기" → 작품에 "TD 원리: fb1의 되먹임 …" 노드.
  - 값 쓰기·실행 취소: TD 구조에서 `/cw_probe/look` 고름 → Monochrome 켜기 → 단계 그림이 흑백 → Ctrl+Z → 색으로 돌아옴.
  - 꽂기: 라이브러리의 TD 조각 "turn (transformTOP)" 꽂기 → 식 확인 창("turn.rotate = op('spin')[0] * 36", Q-18) → 확인 → 단계 띠에 turn이 둘 → Ctrl+Z → 하나로.
  - 함께 본 것: PLUG-HONEST가 실행본에서 보임(Cube (MESH) 줄 "물체만 · 꽂을 모디파이어 없음") · EXT-GRAPH-ROOM이 듣는 것(원리 칸은 제 안에서 스크롤, 그래프 보임).
  - 여기서 찾아 고친 것: **PRINCIPLE-NOTE-TOP** — EXT-GRAPH-ROOM 뒤로 "작품에 넣었어요" 글이 원리 칸의 스크롤 아래에 숨음 → 단추 바로 아래로 · **작품에 넣기 단추 이름** — 후보마다 같은 이름이라 보조 기술이 구별 못 함(agent-desktop이 "같은 것이 둘"이라 거절) → 후보 이름을 붙임. 고친 판은 Windows에서 다시 안 봄.
  - 전체 `npm run check` 초록(이 고침 커밋): unit 1323 · 스크립트 143 · 화면 171/171(14.7분) · 데스크톱 175/175(root 건너뜀 1 → 일반 사용자로 다시) · 목록 1,812.
  - 못 본 것: 원리 식 값과 실제 TD 출력의 정량 대조(Filter 오차 숫자가 이번 화면에는 없었음) · 사용자의 실제 TD 작품. 끝난 뒤 실행본·시험용 TD 닫음(저장 안 함).
- **R2 반복 2 — 실제 TouchDesigner 한 바퀴(11-12 11:5x, 사용자 11:50 "1번은 허용할게" · 실행본 `R1-final-b89d25d` 사본 · 사용자 PC):** 새 TD 세션을 따로 띄워(사용자가 열어 둔 TD는 그대로) Textport에서 `touchdesigner_refresh_bridge.py` 실행 → "bridge code refreshed (51773 chars) and pick code (40767 chars)" → 앱 머리 표시 "TouchDesigner 실제 화면 · 초당 21장", 결과에 TD 그림(noise + Blender 그림이 합쳐진 것)과 단계 그림 띠(combine · from_blender · look · turn · out_picture).
  - 고르기: 그림의 한 점을 누름 → "고른 것 · TouchDesigner 그림의 한 점 · 읽기만 · 답이 61ms" · 누가 만들었나(noiseTOP `/cw_probe/look` 몫 82% · Blender 그림 18% · compositeTOP `combine` — "식이 관찰 값과 맞음 → 입력 몫 재구성", 하나로 못 정함이라고 말함) · "그 점까지의 TD 단계" 5줄.
  - 뜯기(TD 단계, 네이티브 처음): `/cw_probe/turn` 줄 "라이브러리로 뜯기" → "뜯었어요 · turn (transformTOP) · 단계 1개 · 바깥 연결 2곳".
  - 구조에서 보기(**R0-PICK-TRACE-02 네이티브 ✓**): 같은 줄 → 구조 화면이 "TouchDesigner 실제 구조" 탭으로 가고 `/cw_probe/turn`이 골라져 값(Rotate · 식 `op('spin')[0]*36`)이 열림, 그래프에 단계 그림.
  - 여기서 찾아 고친 것 — **TD-TORN-VISIBLE:** 뜯은 결과 글이 긴 단계 목록 아래(화면 밖)에 있어 눌러도 아무 일 없어 보였음(접근성 트리로는 있었음) → 단계 목록 위로 옮김(unit에 순서 확인 추가). 고친 판을 Windows에서 다시 보지는 않음.
  - 안 한 것: TD 값 쓰기·실행 취소 · TD 조각 꽂기 · TD에서 원리 읽기 · 사용자의 평소 TD 세션(시작 파일의 옛 다리는 그대로 — 새로 켤 때마다 같은 한 줄이 필요, 시작 파일 자체를 바꾸는 것은 `touchdesigner_autostart.py` 재실행이며 하지 않음). 끝난 뒤 실행본·띄운 TD 닫음. UA-20261112-001 해결.
  - 전체 `npm run check` 초록(TD-TORN-VISIBLE 커밋): unit 1323 · 스크립트 143 · 화면 171/171(15.0분) · 데스크톱 175/175(root 건너뜀 1 → 일반 사용자로 다시) · 목록 1,812 그대로.
- **사용자 자신의 프로젝트 파일(사용자 11:50 "알아서 … 니가 찾아서 하던가"):** 바탕화면의 `max for live` 폴더를 이 세션에 잇는 요청을 안전 장치가 막음(폴더 접근 — 우회 안 함). 이 세션이 닿는 곳은 `orca\workspaces`뿐 → 파일 하나를 `cw-verify-r0`에 넣어 주거나 데스크톱 앱에서 그 폴더를 더해 주면 이어서 함(UA-004 그대로).
- **공개 프로젝트 소싱:** 사용자 11:50 "3번은 승인해줄게"를 이 항목(내가 든 세 가지 중 세 번째)의 승인으로 읽음 — 다르면 고칠 것. 아직 아무것도 내려받지 않음: 먼저 출처·라이선스·사본 격리 규칙을 정하고(계획 EPL-OPEN-CORPUS-01) 한 건씩.
- **R2 반복 1 — R2-PRINCIPLE-REUSE(③의 첫 걸음, 기능 사이 경계 F→E→B):** 외부 파일에서 읽은 원리가 넣은 작품에 갇히지 않는지를 한 줄로 이어 확인하는 화면 시험을 새로 씀 — Blender 드라이버 원리 읽기 → 작품에 넣기 → 도구로 저장 → 등록 → **다른 작품(입자 → 소리 예제)**으로 바꿔 미리 보기·쓰기 → 같은 "Blender 원리" 식 노드가 생김 → 그 출력을 **소리의 FM 변조 입력**에 잇기(기존 연결 교체, 실제 edge.connect) → 연결 목록에 "Blender 원리 … → Audio FM" · 실제 소리의 변조 지수가 계속 변함 → 실행 취소 두 번이면 원래대로. **고칠 것 없이 통과**(제품 변경 없음 — 이 길이 실제로 이어진다는 증거를 처음 고정). 등급 e2e-fake(Blender 답은 진짜 다리 코드가 낸 기록 파일 · 소리는 실제 Web Audio). 실제 Windows·실제 Blender에서 이 전체 길은 아직(R1에서는 도구 저장까지만).
  - 전체 `npm run check` 초록(이 커밋): unit 1323 · 스크립트 143 · 화면 **171**/171(14.3분) · 데스크톱 175/175(root 건너뜀 1 → 일반 사용자로 다시) · 시험 목록 1,812(새 시험 1개 더함, 지운 것 없음).
  - 한계(정직하게): "변조 지수가 변한다"는 그 원리가 값을 정한다는 정량 대조는 아님(연결 목록으로 출처만 확인). 원리 식의 값과 소리 지수를 나란히 재는 것은 다음 후보.

## 지금 (2026-11-12 10:xx, R1 마무리 — 브랜치 `claude/r1-loop` · Draft PR #94 · 병합 안 함)
- 사용자 11-12 09:43: R2 전에 핵심 흐름(결과 고르기 → 원인 → 분해 → 수정 → 다른 작품 이식 · 원리 분석·도구화·재사용 · 소리·3D · 저장·복구)이 실제 앱에서 자연스럽게 이어지는지 보고 오류·사용성 문제를 고치기. 크게 더하지 않음. TD는 가능하면, 안 되면 미검증으로 명확히.
- 본 방법: 묶인 실제 앱(같은 `resources/app`)에서 한 바퀴를 돌리며 걸음마다 찍은 화면을 사람 눈으로 검토(1440×900) + 실제 Windows에서 앞머리(작품 1 → 결과의 실제 3D 표면 고르기 → 원인 패널)를 손으로 확인.
- **고친 사용성 문제(모두 CSS · 동작·글 그대로):**
  - PICK-TEAR-REACH: 고른 것 패널이 길어 다음 걸음 "뜯기"가 화면 아래로 밀려 있던 것 → 단추 줄을 패널 바닥에 붙여 늘 보임.
  - BENCH-ROOM: 조각 작업대(고치기·이식)가 320px 서랍·60vh 안에서 길게 스크롤되고 항목 하나뿐인 목록이 빈 자리를 차지하던 것 → 작업대가 열리면 서랍 460px · 목록은 내용만큼 · 작업대가 남은 높이 전부(이식 미리 보기 곡선이 스크롤 없이 보임).
  - BENCH-MAP-ROW: 범위 바꾸기 숫자 칸의 이름과 칸이 줄 끝에서 갈라지던 것 → 이름+칸 한 덩어리.
  - F-7 나머지: 도구 줄의 "이 작품은 지금 판 …" 글이 오른쪽에서 잘리던 것 → 제 줄로.
  - EXT-GRAPH-ROOM(실제 Windows에서 봄): 외부 구조 탭에서 원리를 읽은 뒤 "이 파일의 원리" 칸이 길어져 구조 그래프가 눌리던 것 → 원리 칸은 제 안에서 스크롤, 그래프 줄 최소 높이. **이것만은 고친 뒤 화면으로 다시 못 봄**(Blender 구조가 있어야 보임 — 시험 통과만).
- 시험 쪽: `state-switch` 시험의 "고정 네모에 입자가 없을 때" 흔들림(이번 전체 검사에서 한 번, 따로 4번 중 2번 실패) → 구조 개선 브랜치에서 이미 고친 판(캔버스 전체 끌기)을 가져옴, 6번 연속 통과.
- **TouchDesigner — 이번에도 미검증(명확히):** 새 TD 세션을 따로 하나 띄워 보니(사용자가 열어 둔 TD는 그대로) 시작 파일에 이미 `/cw_probe`가 있어 설치 스크립트는 "Existing /cw_probe protected"로 거절(정상), 그런데 앱은 계속 "TouchDesigner 화면 기다리는 중" — 그 `/cw_probe`의 다리가 옛 판이라 그림을 안 보내는 것으로 보임(확인은 못 함). 다리만 새 판으로 바꾸는 `touchdesigner_refresh_bridge.py` 실행은 이 세션의 안전 장치가 막음(외부 프로그램 상태 바꾸기) → 우회하지 않고 대기열에 올림(UA-20261112-001). 띄운 TD 세션은 저장 없이 닫음.
- **검사(R1 마무리 끝):** 전체 `npm run check` 처음부터 끝까지 초록 — 타입 ✓ · 린트 경고 36 · unit 1323 · 스크립트 143 · 화면 170/170(13.8분) · 데스크톱 175/175(root에서 1개 건너뜀 → 일반 사용자로 다시) · 시험 목록 1,811 그대로. 묶인 앱 시험(최종 묶음 b89d25d): 56 중 55 통과 + 1 실패(그래프가 그려지기 전에 선 개수를 세던 시험 경쟁 — 같은 종류 세 번째, 기다린 뒤 세게 고치고 그 파일만 묶인 앱 3번·브라우저 1번 다시 통과). 그 한 줄 고침 뒤 전체 검사는 다시 돌리지 않음.
- **최종 R1 실행본:** 클라우드 전체 묶음 `/home/claude/winpkg/out4/Creative-Workstation-R1-b89d25d-Windows.zip`(SHA-256 f1308933…7f83883). PC에는 UI만 바꾼 사본 `cw-verify-r0\Creative-Workstation-R1-final-b89d25d-Windows\Creative Workstation.exe` — 켜져서 시작 카드가 뜨는 것까지 확인(이번 CSS 고침들을 Windows 화면에서 눈으로 보지는 않음).
- **R2로 넘어갈 준비:** 가장 약한 곳 순서 = ① TouchDesigner 쪽 전부(UA-20261112-001 한 줄이면 풀림) ② 사용자 자신의 실제 프로젝트 파일로 원리 읽기(UA-004) ③ 작품 간 이식·원리 도구 재사용을 Windows에서 손으로 한 번에 ④ 요소별 뜯기(TEAR-SEPARATE-01 — 설계 필요) ⑤ 공개 창작자 프로젝트 소싱(계획 R2 줄 — 권리·안전 설계 먼저). 도구: `npm run check:packaged`로 묶음마다 56개 흐름을 13분에 다시 확인할 수 있음.
- 그대로 남긴 것(작게 고칠 수 없거나 결정이 필요한 것): 머리 상태 글이 좁은 자리에서 말줄임 · 도구 역할 이름이 `$1 mapper`처럼 보임 · 알림이 서랍 아래쪽을 잠깐 가림 · 작품 간 이식과 원리 도구 재사용을 Windows에서 손으로 끝까지 하는 것(묶인 앱 자동 시험으로만).

## 지금 (2026-11-12 08:1x, R1 시작 — 브랜치 `claude/r1-loop`(기준 `claude/r0-loop` deb48bb · R0는 Draft PR #93) · 병합 안 함)
- 사용자 11-12 08:03 "R1 가자 그리고 깃허브에 저장해놔". 읽은 원문: `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 3절 R1 줄 · 5절 DEMO 패킷 · 6절 평가(전문), `R0_DEMO00_INVENTORY_20261111.md` 3절(가장 낮은 곳 = F 실제 파일 · A 지금 판의 실제 AI).
- **R1 반복 1 — 가장 낮던 두 기능군을 실제 Windows에서(실행본: a7cd4a8 묶음 + UI deb48bb 사본 `cw-verify-r0\Creative-Workstation-R1-deb48bb-Windows\`, 전체 묶음 ZIP은 클라우드 `/home/claude/winpkg/out3/` SHA-256 6ff2db20…35aa):**
  - **F 외부 원본 → 원리 → 작품 → 도구(DEMO-03, real-app 처음):** 시험용 원본 `cw-verify-r0\r1-source.blend`(이 세션이 Blender로 만든 파일 — 기본 Cube에 드라이버 `sin(frame/10)` + Subdivision. 사용자 작품 아님) → 앱 "원본 고르기 → 옆에 분석 사본 만들기"(Windows 열기 창) → `r1-source.cw-analysis-20261112-080949.blend`, "원본은 그대로 · 원본 지문 b6c451b8b5ca… = 사본 지문" → 그 사본을 새 Blender에서 엶 → "Blender 장면에서 원리 읽기" → "사본 확인: 분석 사본이 맞아요 · 원본 지문 붙임 · 열린 파일 지문 = 사본 지문 = 원본 지문" · 후보 "Cube의 location[2]를 정하는 드라이버 · 원본 구조에서 확인 · 근사로 옮김 `sin(((1 + t * 24) / 10))`" → "작품에 넣기" → 작품에 "Blender 원리: …" 노드, "실행 취소 한 번이면 빠짐" → "도구로 저장" → "도구로 저장했어요 · 원리 들여오기 … 기록한 작품에서 시험 통과(명령 1개)".
  - **A 지금 판에서 실제 AI:** AI 요청 "Mapper의 Amount를 0.8로 바꿔 줘" → Claude(구독 · Claude Code CLI) 답 → "바로 적용했어요 — 값만 1개 … Mapper / Amount: 0.6 → 0.8"(약 40초 안).
  - 안 한 것: 저장한 도구를 **다른 작품**에 쓰기(네이티브 — 화면 시험에는 있음) · 사용자 자신의 실제 프로젝트 파일(UA-004 그대로) · `.toe`/`.maxpat` · AI에게 빈 작품을 통째로 짓게 하기.
  - 끝난 뒤: 실행본·내가 띄운 Blender 닫음(사용자 Blender 그대로). PC에 남은 것: 위 실행본 사본 폴더 · `r1-source.blend` · 분석 사본 1개 · 사용자 도구 목록에 "원리 들여오기" 도구 1개.
- R1 기능군 지금(네이티브 Windows에서 이 세션이 본 것만): A ✓(값 제안 1건) · B ✓(소리 고르기·뜯기) · C ✓(Blender 그림·구조 — TD ✗) · D ✓(Blender 고르기·원인) · E 부분(외부 조각 꽂기·실행 취소 — 작품 간 이식·A/B 분기는 화면 시험만) · F ✓(위) · G ✗(식 기반 새 규칙 — 화면 시험만) · H 부분(실행본 켜기·실행 취소 — 저장/열기 왕복 안 봄).
- **R1 반복 2 — 묶인 실제 앱에서 도는 화면 시험(PACKAGED-E2E):** `CW_PACKAGED_APP=<묶음>/resources/app CW_ELECTRON_LINUX_DIR=<공식 Electron 45.2.1 linux-x64> xvfb-run -a -s "-screen 0 1920x1200x24" npm run check:packaged` — 기존 화면 시험을 브라우저 모형이 아니라 **Windows 묶음과 같은 `resources/app`**(Electron 껍데기 · preload 다리 · file:// · 배포본 CSP · 파일 라이브러리 저장소)에서 돌림. 시험마다 새 앱·새 HOME. 다리는 정확한 index.html 주소만 믿으므로(약하게 안 함) `?start=` 대신 시작 카드를 사람처럼 누름. R1 묶음(deb48bb)에서 **56개 통과**: R0 한 바퀴(고르기 → 원인 → 뜯기 → 고치기 → 다른 작품 이식 → 소리 → 도구 → 세 번째 작품 → 실행 취소 → 다시 켜도 남음) · 작품 1의 실제 3D(WebGL2)·입자·소리(PD-01·03·04·05·08·09) · **AI가 쓴 새 소리 법칙이 실제 소리 스레드에서(PD-07)** · 식 노드 더하기·틀린 식 거절·적용·실행 취소(CW-703) · A에서 뜯은 3D 표면을 다른 작품 B에 이식(port) · 부분 채택(adopt) · 법칙이 다른 후보 · 도구 저장·등록·다른 작품에 쓰기(skill-reuse) · 소리 고르기 · 장면 넘기기 · 끌기 조작기 등. 뺀 것 19개는 이유와 함께 설정 파일에(가짜 다리·가짜 AI 답·운영체제 저장/열기 창·주소 질의에 기대는 것·브라우저 저장소를 직접 읽는 것) — 제품 결함으로 확인된 것은 없음. 함께 고친 시험 경쟁 2건(그래프가 그려지기 전에 개수를 세던 것 — 느린 소프트웨어 GL에서 드러남, 기다린 뒤 세게).
  - 한계: Linux Electron(같은 45.2.1 · 같은 앱 파일)이지 Windows가 아님 · GPU는 소프트웨어 · 외부 프로그램(Blender·TD·Max·Live) 없음 · 실제 AI 답 없음.
- **R1 반복 3 — H 저장·복구(실제 Windows):** 실행본을 다시 켜니 "지난번에 저장하지 않은 작업이 남아 있어요 · 오전 8:11:36 · 노드 6개" → 이어서 하기 → 앞 세션의 작품(원리 노드 포함)이 그대로 → "저장" → Windows 저장 창 → `cw-verify-r0\r1-saved-work.json`(8,433바이트, 노드 6개 · "Blender 원리: …" 포함 확인). 그 파일을 묶인 앱(Linux Electron)에서 "열기"로 여니 노드 6개·원리 노드 1개·오류 없음. Windows의 열기 창 자체는 누르지 않음.
- 전체 `npm run check`(R1 브랜치 끝, 실제 Electron 런타임 포함): 타입 ✓ · 린트 경고 36 · unit 1323 · 스크립트 143 · 화면 170(14.7분) · 데스크톱 175(root에서 1개 건너뜀 → 일반 사용자로 다시 175/175) · 시험 목록 1,811 그대로. 앱 소스는 deb48bb 이후 바뀐 것이 없음(시험·설정·문서만) — R1 묶음이 그대로 최신.
- **R1 판정(11-12 09:xx): 1차 통합 시연 기준을 채움 — 범위와 한계를 붙여서.** 계획 R1 줄 "A~H 각각 최소 하나의 사용 가능한 경로 · 가짜 엔진 없음"에 대해:

  | 기능군 | 실제 Windows 실행본에서 본 것 | 묶인 앱 자동 시험(Linux Electron) | 못 본 것 |
  |---|---|---|---|
  | A AI·직접 생성 | 랜덤 구조 생성 · 실제 Claude 값 제안 적용 | 직접 편집·모의 제안 검토 | AI가 빈 작품을 통째로 짓기(11-08 기록만) |
  | B 소리·시간 | 소리 켜기 · 구간 고르기 · 원인 · 뜯기 | 실제 AudioWorklet 식 소리 · 소리 고르기 | 사람 귀 청취 · Live/Max · MIDI 장치 |
  | C 3D·외부 엔진 | Blender 실제 그림·구조·값 쓰기·실행 취소 | 앱 안 실제 3D(WebGL2)·입자 | **TouchDesigner** · MCP 짓기 |
  | D 포착·인과 | Blender 그림 고르기 → 원인 줄 → 구조에서 보기 | 3D 표면·입자 고르기 → 원인 | TD 그림에서 고르기(이번 판) |
  | E 뜯기·이식·분기 | 외부 조각 뜯기 · 다른 물체에 꽂기 · 실행 취소 | 작품 간 이식 · 부분 채택 · 버전 | 작품 간 이식을 Windows에서 손으로 |
  | F 외부 분석·Skill | 실제 .blend → 분석 사본(지문) → 원리 → 작품 → 도구 저장 | 도구를 다른 작품에 쓰기 | 사용자 자신의 프로젝트 파일 · .toe/.maxpat |
  | G 새 계산법 | (원리 식이 작품 노드로 들어옴) | 식 노드 · AI가 쓴 소리 법칙이 실제 소리로 | 식 규칙을 Windows에서 손으로 · 임의 코드(ADR-02 GATED) |
  | H UI·보존 | 실행본 켜기 · 복구 · 저장 · 실행 취소 | 보기 전환·도구 표시·열기 | Windows 열기 창 · 코드 서명 · 긴 세션 |

  원본·권리 표시: 분석 사본 화면에 "원본은 그대로 · 원본 지문 = 사본 지문", 원리 후보에 "원본 구조에서 확인 · 근사로 옮김", 뜯기·꽂기에 "읽기만"/"원래 물체는 그대로"가 실제로 보임. **R2로 넘기는 것:** TouchDesigner 쪽 전부(전용 TD 프로젝트 필요 — UA-20261111-001 남은 몫) · 사용자 자신의 실제 프로젝트 파일(UA-004) · Codex 독립 검토(이번 R1 변경은 시험 도구뿐이라 별도 검토를 띄우지 않음) · 사용자 피드백(시연본은 준비됨 — 아직 받지 않음) · 한 번에 이어서 한 Windows 연속 시연(이번에는 세션 여러 번으로 나눠 봄). main 병합 안 함.

## 지금 (2026-11-11 23:xx, R0 이어 하기 — 브랜치 `claude/r0-loop`(기준 `claude/r0-pick-trace` a1707d1) · 병합 안 함 · 반복 기록)
- 반복 1 — **R0-PICK-TRACE-02**(인벤토리 5절 후보 3): 결과에서 고른 TouchDesigner 점의 "그 점까지의 TD 단계" 줄마다 "구조에서 보기" → 구조 화면이 그 단계를 고름(Blender 고르기와 같은 `structureTabRequest` 길, 받은 구조에 있는 단계에만 단추). 시험: unit 2개 새로 + 기존 Blender 추적·App 시험 17 통과 · 타입 ✓ · 린트 경고 36 그대로. **실제 TouchDesigner에서는 UNVERIFIED.** 함께 넣은 것: 알림 회귀 고침 NOTICE-ONE-STATUS(R0 브랜치 끝에서 `UX-MULTISELECT` 화면 시험이 3/3 실패하던 것 — 구조 개선 브랜치에서 가져온 커밋 하나, 구조 개선 자체는 가져오지 않음).
- 반복 2 — **R0-PICK-TEAR-01**(인벤토리 "가장 큰 창작 병목" D↔E의 앱 쪽 한 걸음): 결과에서 고른 Blender 물체·TD 단계 줄에 "라이브러리로 뜯기" — 결과 화면을 떠나지 않고 그 구조 단계 하나를 지금 값 그대로 외부 조각으로(구조 화면 뜯기와 같은 `tearExternal`, 읽기만 · 다리 쓰기 0 · 받은 구조에 있는 단계에만). 시험: unit 7개 새로(`pick-tear.test.ts` 4 · Blender 추적 2 · TD 패널 1) + 관련 24 통과 · 화면 시험 `r0-one-lap`·`pick-structure-trace` 3 통과 · 타입 ✓ · 린트 36 그대로. **실제 Blender·TD에서는 UNVERIFIED.**
  - 하지 않은 것(정직하게): TEAR-SEPARATE-01의 본뜻 "움직임 따로 · 물체 따로 · 빛 따로"는 아직 아님 — 지금 뜯기는 **구조 단계(물체·연산자) 단위**다. Blender 다리가 주는 구조에서 키프레임·드라이버·모디파이어가 물체 단계의 값으로 들어와 있어, 요소별로 나누려면 다리가 그것들을 따로 내보내야 한다(실제 Blender에서 확인이 필요한 설계 — 다음 후보로 남김).
- 반복 3 — **F-7**(인벤토리 3절): 도구의 기록된 값 줄이 내부 이름(`node-form3d-99688686.tension`) 대신 노드·값 이름(`3D 형태 · 표면 당김`)으로 보임 — 이 작품에서 고른 노드 → 도구가 만드는 노드(기록된 node.add·이름 바꾸기) 순으로 찾고, 못 찾으면 기록된 글 그대로. 정확한 내부 이름은 풀이(title)에 남김 · 찾기용 aria-label은 그대로. 시험: unit 5개 새로 · 화면 `node-tools`·`skill-reuse` 9 통과 · 타입 ✓ · 린트 36. (같은 줄의 "한 줄에 다 넣어 잘림"은 배치 문제 — F-6과 함께 사용자 결정 대상이라 안 건드림.)
- Windows 실행본 묶음(사용자 지시 11-12 06:40 · 06:42 "빌드만 알아서"): `Creative-Workstation-R0-loop-a7cd4a8-Windows.zip`(162,371,848바이트 · SHA-256 e889dcd27a30f1ce137fba646a21534c484432ed689c52b31d896fa949024fe6). 만든 법: 공식 Electron 45.2.1 win32-x64 ZIP(지문 7C342AEE…B727 = `windows.yml`의 고정값과 같음)을 풀고 `electron.exe` → `Creative Workstation.exe`로 이름만 바꾼 것을 기준으로, 기존 `tools/package-windows.sh`가 앱 부분·integrations·안내문을 넣고 런타임 파일이 그대로임을 확인(퓨즈 = 시험용). **Linux(클라우드)에서 묶음 — Windows에서 켜 보지 않음(UNVERIFIED) · 사용자 PC로 옮기지 않음**(클라우드 세션 안에만 있음, 세션이 끝나면 사라짐 — 같은 명령으로 다시 만들 수 있음).
- **반복 4 — Windows 실행본을 실제 Windows에서 켬(11-12 06:5x, 사용자 PC · agent-desktop):** 위 ZIP을 `C:\Users\User\orca\workspaces\cw-verify-r0\`(새 폴더 — 기존 작업 폴더 안 건드림)에 풀어 `Creative Workstation.exe`를 켬 → 창 "Creative Workstation prototype"이 뜨고 시작 카드(랜덤 · 추천 · 예제 · 입자→소리 · 작품 1 · 네 프로그램 그물 · 세계수 · AI에게 만들게 하기)가 보임 → "작품 1"을 누르니 구조 화면에 실제 그래프(Sensor/Noise · Mapper · Particles · Audio FM · 결합 발진기 · 3D 형태 · Result)와 "앱 안 실제 3D·입자 계산 그림 · 로컬 AI·외부 연결 사용 가능", AI 요청 칸에 "Claude (구독 · Claude Code CLI)"가 보임(= preload 다리가 화면에 붙음). 정상 종료 확인. 등급: **native-windows(켜짐·시작·다리 있음까지)**. 화면 사진은 저장소에 넣지 않음.
  - 실행본에서 본 문제 둘(안 고침): ① 맨 위 빨간 띠 "지난 실행에서 정리되지 않은 외부 쓰기 2개: Blender …"(이 컴퓨터의 옛 작업 기록 — 이 실행본 탓 아님)가 오른쪽의 "TouchDesigner 화면 기다리는 중(127.0.0.1:7421) · 지금 보이는 건 임시 MOCK" 글과 **겹쳐 보임**(시작 화면) ② 그 띠가 두 줄로 길어 닫기 전까지 화면 위쪽을 차지.
  - 아직 안 한 것: 실제 TouchDesigner·Blender·Max·Live와 이어진 한 바퀴(고르기 → 구조에서 보기 → 뜯기 → 다시 잇기) — TD·Live는 켜져 있었으나 앱 쪽 연결 설치(integrations) 상태를 확인하지 않음. `r0-loop`의 새 기능(R0-PICK-TRACE-02 · R0-PICK-TEAR-01 · F-7)은 실제 프로그램에서 UNVERIFIED 그대로.
- **반복 5 — 실제 Windows · 실제 Blender에서 한 바퀴(11-12 07:1x~07:2x, 실행본 a7cd4a8 · 사용자 PC · agent-desktop + 화면 조작):** 새 공장 장면 Blender 5.2를 따로 하나 띄움(`blender-launcher.exe --factory-startup --python <실행본>\integrations\blender_bridge.py` — 저장소 `blender-start.ps1`과 같은 방식 · 사용자가 열어 둔 Blender·TD·Live·Max 창은 안 건드림). 실행본에서 본 것, 순서대로:
  1. 관찰 — 머리 표시 "Blender 실제 화면", 결과 화면에 Blender 3D 뷰(Cube · CW_Probe · 카메라 · 빛), 구조에 "Blender 실제 구조"(물체·모디파이어 5개).
  2. 고르기 — 결과 그림의 Cube를 누름 → "고른 것 · Blender Cube · 맞은 물체 Cube · 면 4 · 읽기만".
  3. 구조에서 보기(R0-PICK-TRACE-01 **PT05 네이티브 ✓**) — 구조 화면이 Blender 실제 구조 탭으로 가고 `/Cube`가 골라져 값 칸(Location X…)이 열림.
  4. 뜯기(R0-PICK-TEAR-01 네이티브 ✓) — "뜯었어요 · Cube (MESH) · 단계 1개 · 바깥 연결 0곳" → 라이브러리 외부 조각에 보임.
  5. 변형 — 앱에서 Location X 0 → 1.5 → 결과 그림에서 Cube가 옮겨짐 → Ctrl+Z → 제자리(기록 3개).
  6. 다시 잇기 — Blender에서 Cube에 Subdivision을 얹은 뒤(시험 장면 준비, Ctrl+2) 다시 고르니 원인 줄 "모디파이어 1/1 Subdivision(SUBSURF) — 이 면의 모양을 바꿈" → 그 줄 "라이브러리로 뜯기" → 라이브러리 "꽂기" → 꽂을 물체를 **CW_Probe**(다른 물체)로 → "Subdivision (SUBSURF)을(를) CW_Probe의 모양에 새 물체로 꽂았어요 … Blender가 적용했다고 답했어요", Blender 아웃라이너에 `CW_Plugged` 컬렉션 → Ctrl+Z → "실행 취소: … 꽂기 · Blender가 적용했다고 답했어요", 꽂은 물체 사라짐.
  - 끝난 뒤: 실행본 닫음 · 내가 띄운 Blender는 저장 안 하고 닫음 · 사용자가 열어 둔 Blender(다른 창)는 그대로. **사용자 라이브러리(`문서\Creative-Workstation\Library`)에 외부 조각 2개가 새로 생김**(Cube (MESH) · Subdivision (SUBSURF)) — 지우지 않고 둠. 화면 사진은 저장소에 넣지 않음(PC `cw-verify-r0\lap*.png`).
  - 이 바퀴가 **아닌** 것(정직하게): TouchDesigner 쪽(사용자 프로젝트 `NewProject.1.toe`가 열려 있어 `/cw_probe` 설치를 하지 않음) · 소리(PCM) · Max/Live · 꽂은 새 물체가 그림에서 눈에 띄는지(작은 CW_Probe 안에 겹쳐 그림으로는 구별 못 함 — 아웃라이너·앱 알림으로만 확인) · 독립 검토(Codex) 없음. 실행본은 a7cd4a8이라 그 뒤 커밋(아래 반복 5·6의 고침)은 실행본에서 안 봄.
- 반복 5의 고침(실행본에서 본 것 — 코드로): **EXT-ERR-TEXT** 외부 연결 실패 글에서 Electron 개발용 머리말("Error invoking remote method 'cw:blender': Error: …")을 떼고 대답 없는 경우 할 일을 말함(원문은 괄호로 남김, unit 3) · **BANNER-OPAQUE** 결과 화면 위에 겹쳐 뜨는 오류 띠가 비쳐 뒤의 화면 상태 글과 섞이던 것(반복 4의 문제 ①) — 불투명하게(화면 시험 1, 고치기 전 빨강 확인).
- 반복 6 — **PLUG-HONEST**(위 바퀴에서 걸린 곳): 물체만 뜯은 Blender 조각(모디파이어 없음)에도 "꽂기" 단추가 나와 꽂을 물체까지 고른 뒤에야 거절 알림이 잠깐 떴다 사라졌음 → 그런 조각은 단추 대신 "물체만 · 꽂을 모디파이어 없음"(풀이에 어떻게 하면 꽂을 수 있는지) · 메뉴 항목도 같은 이유로 꺼짐. 꽂기의 뜻(조각의 모디파이어 줄을 다른 물체 모양에 얹기)은 그대로 — 물체 자체를 다른 장면·매체에 다시 놓는 것은 새 기능(TEAR-SEPARATE-01 쪽, 임의로 안 만듦). 시험: 기존 `A4 Blender 꽂기` 화면 시험에 물체만 조각을 더해 확인 · 타입 ✓ · 린트 36 그대로.
- **반복 7 — 소리(PCM) 쪽 한 바퀴 + 배포본 결함 WORKLET-FILE-BASE(11-12 07:2x~07:4x):** 실행본 a7cd4a8에서 소리 켜기 → 소리 고르기 = "아직 기록된 소리가 없어요"(2C절 **S-a가 고친 뒤에도 그대로 실패** — 소리는 나고 있었음). 원인을 같은 묶음의 `resources/app`을 공식 Electron 45.2.1 linux-x64로 켜서 재현: 기본 빌드의 `BASE_URL`이 `/`라 처리기 주소가 `file:///assets/cw-*-worklet.js`(드라이브 뿌리)가 되어 탭·식 소리 처리기 둘 다 안 올라감("Failed to load worklet module script … Network error"). 묶음 스크립트는 index.html·CSS의 `/assets/`만 상대 경로로 바꾸고 JS 안 주소는 못 바꿈 → 지금까지의 모든 배포본에서 소리 고르기·식 소리가 꺼져 있었음. 고침: `/`면 문서 기준 상대 경로(`worklets/url.ts`, unit 2) + **TAP-HONEST** 탭이 못 켜졌으면 소리 고르기 창이 "소리 노드가 이어져 있나요?" 대신 그 이유를 말함(unit 1).
  - 고친 뒤 확인: ① Linux Electron에서 같은 순서 — 고치기 전 묶음 = 실패 재현, 고친 묶음 = "잡아 둔 3.0초 · 들린 소리 · 장치 running" · 식 소리 엔진 ready ② **실제 Windows**(UI 세 파일만 b644026으로 바꾼 사본 `cw-verify-r0\Creative-Workstation-R0-loop-b644026-Windows\` — 나머지는 a7cd4a8 묶음 그대로, BUILD-INFO에 적음): 소리 켜기 → 소리 고르기에 파형·스펙트로그램(48000Hz, 기록 0–145408) → 끌어서 구간 고르기 "샘플 38856–104950 · 53–2166Hz" → 원인 "Audio FM (Mock) 100% [관찰] · Carrier 220Hz · 변조 지수 1.07–1.50" → 뜯기 "뜯었어요 · 불규칙한 흐름 · 1초 · 소리 Audio FM (Mock) 구간" (사용자 라이브러리에 1개 더 생김). 사람 귀로 듣기(S-b의 청취)는 안 함.
  - 새 Windows 묶음(전체): 클라우드 `/home/claude/winpkg/out2/Creative-Workstation-R0-loop-b644026-b644026-Windows.zip`(162,376,189바이트 · SHA-256 a39ab1e5a9d62af4d4a1429223467fdaeba355688f29c72367a903fa627df3e9) — PC에는 통째로 옮기지 않고 위 사본만 만듦.
  - 덤: 공식 Electron 런타임 둘(win32 exe · linux-x64)이 이 클라우드에 있어 `CW_ELECTRON_WIN_EXE` · `CW_ELECTRON_LINUX_DIR`를 주면 그동안 건너뛰던 데스크톱 시험이 실제로 돈다(`release-behavior` 6/6 통과 확인).
- **반복 8 — 독립 검토 + 전체 검사(11-12 07:4x~08:1x, 커밋 e3cc6a5 기준):**
  - 독립 검토(이 세션이 띄운 별도 Claude — 구현자와 다른 문맥, **Codex 아님**): `a1707d1..HEAD`의 제품·시험 변경 9건 = **PASS WITH NOTES**(막는 것 없음). 고친 것: OSC "send … timed out"을 "대답 없음"으로 잘못 말하던 것(보내지 못함으로) · Error가 아닌 실패에 `[object Object]`가 보일 수 있던 것 · 다른 것을 고른 뒤에도 앞 고르기의 "뜯었어요" 줄이 남던 것(TORN-NOTE-STALE, unit 추가). 남긴 메모: 도구 값 줄의 보이는 이름을 화면에서 확인하는 시험 없음(F-7 — unit만) · file://로 여는 자동 시험 없음(WORKLET-FILE-BASE는 Linux Electron 손 재현 + 실제 Windows 확인에 기댐) · "물체만" 글이 OBJ가 아닌 한 단계 조각에도 나옴.
  - 전체 `npm run check` 처음부터 끝까지: 타입 ✓ · 린트 경고 36(그대로) · unit **1323/1323** · TD/Blender 스크립트 143 ✓ · 화면 **170/170**(13.3분, 다시 시도 없이) · 데스크톱 175 중 174 ✓ + 1 건너뜀(root라 "쓸 수 없는 폴더" 시험이 성립 안 함) → 같은 커밋에서 데스크톱만 일반 사용자로 다시: **175/175, 건너뜀 0**(공식 Electron 45.2.1 win32 exe · linux-x64 런타임을 주어 그동안 건너뛰던 실제 Electron 시험 포함). 그 결과로 `test-inventory.json`을 맞춤(1,811개 — F-10 "543개가 목록에 없음" 해소, 지운 시험 없음) → 목록 검사 0으로 끝남. 이 브랜치에서 전체 검사가 끝까지 초록인 것은 처음.
  - 생성 쪽 네이티브 한 번(08:02, 사본 b644026): 시작 화면 "구조부터 랜덤 생성" → "이걸로 시작" → 나란히 보기에 새로 지어진 구조(Sensor/Noise → Mapper · Delay 1 · Delay 2 → Audio FM · Particle Motion → Result, "실행 가능한 구조")와 결과 그림. AI에게 짓게 하기(실제 Claude 호출)는 이번에 안 함(11-08 실기기 기록 그대로).
- **R0 판정(11-12 08:0x): 완료로 적는다 — 범위와 한계를 붙여서.** 근거: ① 앱 안 한 바퀴(생성 → 관찰 → 고르기 → 뜯기 → 고치기 → 다른 작품 이식 — `r0-one-lap` 포함 화면 시험 170 통과) ② 실제 Windows 실행본에서 생성(랜덤 구조) · 실제 Blender 그림 관찰 → 고르기 → 구조에서 보기 → 뜯기 → 값 바꾸기·실행 취소 → 모디파이어 조각을 다른 물체에 꽂기·실행 취소(반복 5) ③ 실제 Windows에서 소리(PCM) 고르기 → 원인 → 뜯기(반복 7) ④ 전체 검사 초록 + 독립 검토 PASS WITH NOTES(반복 8). **R0에 들지 않고 R1 첫 일로 넘기는 것(완료라고 쓰지 않음):** 실제 TouchDesigner 쪽 한 바퀴(전용 TD 프로젝트 필요 — 대기열 UA-20261111-001 남은 몫) · 2C절 나머지 재확인(B2 MCP 짓기 · PK18-T4·T5 · Live/Max H1~H6 · 사람 귀 청취) · 권리 있는 실제 프로젝트 파일(UA-004) · Codex 독립 검토 · TEAR-SEPARATE-01 요소별 뜯기 · 마지막 커밋 묶음을 통째로 Windows에서 다시 켜 보기(Windows에서 본 것은 a7cd4a8 전체 + b644026 UI 사본). main 병합 안 함.
- 다음: F-7 나머지("이 작품은 지금 판 …" 글 잘림 — CSS에는 줄바꿈 규칙이 이미 있어 화면에서 다시 재 봐야 함) · TEAR-SEPARATE-01 요소별 뜯기(다리가 움직임·빛을 따로 내보내는지 실제 Blender 확인 필요) · F-6 배치 안 비교(사용자 결정용).

## 지금 (2026-11-11 13:xx KST, 클라우드 세션 — 브랜치 `claude/r0-pick-trace`(기준 `ronarkim-max/r0-first-fable52` 3ffd90b), Draft PR · 병합 안 함 · **R0 전체 완료 아님**)
- **R0-PICK-TRACE-01(코드 쪽 제출 · PT05 네이티브 UNVERIFIED — 완료 아님):** 결과에서 고른 Blender 물체의 "구조에서 보기"가 탭만 열고 그 물체를 고르지 않던 것(App이 경로 인자를 버림)을 이음 — 요청에 경로를 실어 그 출처 구조 화면이 그 단계를 한 번 골라 줌. 구조에 없는 경로는 다른 것을 대신 고르지 않고 없다고 말함, 사람이 손으로 고르거나 탭을 바꾸면 그 요청은 끝. 화면 선택만(다리·작품·실행 취소 안 건드림). 시험: 고치기 전 7 빨강 → unit 30 통과(진짜 App 경계) · 브라우저 화면 시험 1(가짜 데스크톱 — 보조, 계약 소유 밖 새 파일). **진짜 Windows·Blender 확인은 이 세션이 PC에 닿지 않아 못 함** → `USER_ACTION_QUEUE.md` UA-20261111-001. Codex 독립 검토 대기. `pk-reports/R0-PICK-TRACE-01.md` 아래 절.
- **R0 인벤토리(DEMO-00):** A~H 지도 · 끊긴 연결 목록 · R0 진입 기준 판정 = `R0_DEMO00_INVENTORY_20261111.md`. 한 세션에서 이어서 하는 한 바퀴 시험 `e2e/r0-one-lap.spec.ts` 추가(앱 안 계산만). **R0-BENCH-CLIP** 고침(라이브러리 서랍 안 조각 작업대가 오른쪽으로 잘려 이식 단계 글·닫기 단추가 안 보이던 것 — `design.css`). `STATUS_REGISTRY.md`에 빠져 있던 PK 12줄 + R0 작업 표.
- **전체 검사:** 이 브랜치에서 `npm run check`를 처음부터 끝까지 한 번 돌림 — 결과는 인벤토리 문서 1절(숫자 그대로). 인계 README의 "full npm run check·full e2e NOT passed"는 그 실행으로 갱신.
- **R0-NOTICE-SWALLOW-01(13:4x):** FEEDBACK의 "실패 알림이 가끔 안 보임" 원인을 재현 — 앞 알림이 닫힌 뒤 0~240ms 안에 온 새 알림이 같은 알림 칸에 합쳐져 같이 사라짐(FEEDBACK 코드가 아니라 앱 전체 알림 칸 결함). 알림마다 제 칸 + 닫힘 시계는 제 알림만 닫게 고침. 고치기 전 빨강 → 초록, focused 통과. **고친 뒤 전체 검사는 안 돌림 · FEEDBACK 판정은 그대로 UNVERIFIED.** `pk-reports/R0-NOTICE-SWALLOW-01.md`
- **사용자 대기열 2건**(PC 연결 · 실제 프로젝트 파일 — 둘 다 사용자가 집에서 PC로 하기로 함). 원리 기록 자리(UA-003)는 이미 11-09에 정해져 구현된 일이라 취소. 독립 검토(Codex) 없음 — 이 절의 판정은 모두 구현자 자체 확인.

## 지금 (2026-11-11 11:4x, R0-EXTERNAL-PATH-01 — 진단만, 제품 소스 안 바꿈 · Codex 검토 대기)
- 실행 중 CW(7801266-dirty) + 새 공장 Blender 5.2(다리 작업용 사본)로 네이티브 확인: 실제 Blender 화면 초당 9~10장 · 실제 구조(물체 5개) · 결과에서 Cube 면 4 선택·좌표 대응 = 됨. **끊김:** 고른 패널 "구조에서 보기"가 Cube를 선택하지 않음(App.tsx:826이 경로 인자를 버림, 소스 확인). TD 경로는 이번에 안 켬. 다음 제안 R0-PICK-TRACE-01. `pk-reports/R0-EXTERNAL-PATH-01.md`

## 지금 (2026-11-11 10:2x, R0-STATE-FEEDBACK-01 — worktree `r0-first-fable52`, 독립 검토 1 = FAIL → **고침 1/3 제출, Codex 독립 검토 대기 · PASS 아님**, 커밋 전 · push·병합 안 함 · 제품 소스 안 바꿈, 입자 수 브라우저 시험 둘 추가 · 자세히 `pk-reports/R0-STATE-FEEDBACK-01.md` 맨 아래 절)
- **무엇:** 조각을 붙이면 알림이 "담은 상태는 결과에 이으면 그 상태에서 시작"이라고 미리 말했는데, 붙인 노드를 고쳐 담은 상태와 안 맞게 된 뒤 이으면 엔진이 (옳게) 거절하고 처음부터 시작해도 아무 말이 없었다. 이제 ① 붙이기·붙이고 잇기·도구 쓰기 알림은 조건부("돌기 시작할 때 넣어 봐요(안 맞으면 처음부터 시작 — 그때 알려요)") ② 실제로 넣어 보다 못 넣으면 **기존 알림 칸**에 한 번 "담은 상태를 넣지 못했어요 · <노드> — 처음부터 시작했어요". 이유는 지어내지 않고, 성공은 따로 말하지 않는다(일부만 되살린 경우가 있어서). 엔진·맞는지 판단·상태 고르기·기록·실행 취소는 그대로, 새 패널·확인 창 없음.
- **고친 파일:** `app/src/app/fragment-state-feedback.ts`(새) · `fragment-state-feedback.test.ts`(새, 9개) · `App.tsx`(달기·알림 글) · `skill-tools.tsx`(알림 글) · `e2e/fragment-state-feedback.spec.ts`(새, 2개) · `e2e/skill-reuse.spec.ts`(낡은 기대 둘만 바꿈).
- **Claude가 돌린 것(Codex 판정 아님):** 고치기 전 브라우저 빨강(로그 01~04, exit=1) → 고친 뒤 typecheck·lint·build exit=0 · unit 7파일 114개 통과 · 설치된 Chrome 13개 통과(새 2 + STATE-REDO 2 + port·trajectory·sim + skill-reuse) · 화면 두 크기 사진 직접 봄 · 도우미를 일부러 망가뜨린 두 경우에 unit이 빨강(로그 10). 증거 `outputs/r0-state-feedback/`.
- **안 한 것·한계:** 전체 `npm run check`·전체 e2e·Electron·스피커·사람 확인 안 함 · 붙이고 잇기·도구 쓰기 길의 실패 알림은 브라우저에서 따로 조작하지 않음(같은 대기열이라는 소스 근거 + unit) · 계약이 든 원문 일부를 이번 작업에서 읽지 못함(보고서에 목록) · 새 시험 시험 목록 미등록 · 알림 칸이 하나라 바로 뒤 알림이 덮을 수 있음. 자세히 `pk-reports/R0-STATE-FEEDBACK-01.md`.

## 지금 (2026-11-11 09:3x, R0-STATE-REDO-01 — worktree `r0-first-fable52`, **첫 제출 FAIL(SR03) → 고침 1 → Codex 독립 판정 2 = PASS(고정된 SR01~SR06 이 좁은 계약만)**, 로컬 커밋 하나 · push·병합 전)
- **Codex 독립 판정 2(2026-11-11T00:24Z, `R0-STATE-REDO-01-REVIEW-2.md`) = PASS — 이 계약만.** 계약은 그대로(수용 기준을 더하거나 낮추거나 다시 열지 않음), 고쳐 다시 낸 횟수 1/3 유지. Codex는 제품·시험 파일을 고치지 않았다. **Codex가 따로 돌려 확인한 것:** ① 첫 제출이 틀렸던 순서를 진짜 `DocumentStore`·`SimLive`·도우미로 다시 — A·B(같은 노드 ID, 둘 다 남겨 둠), A의 첫 적용 전에 B로 바꿈: B에서 기다리는 것 0 · B에 적용된 것 없음 → A로 돌아옴: A에 한 번 적용, 담은 x 값 그대로(exit 0. 첫 제출은 B에 들어가 exit 1이었음) ② 관련 unit 6개 파일 105개 통과 ③ `npm run typecheck` 통과 ④ 계약 글자 그대로의 브라우저 명령(설치된 Chrome) 10개 통과 — 실제 붙이기·실행 취소·다시 실행(화면 두 크기)과 기존 port·trajectory·SIMREACH 흐름 ⑤ 브라우저 값: 처음 .479 · 다시 실행 .479 · 두 번째 다시 실행 .478, 그 뒤 흐름, "처음부터" .013 · 다시 실행 .013 ⑥ 화면 두 크기 사진 확인 · 소스·diff·도우미 전체 검토 · `git diff --check`. **등급을 올려 읽으면 안 되는 것(판정문의 한계 그대로):** 배열이 같다는 것은 unit 증거이고 브라우저는 출력값 비교 · 소리는 설치된 Chrome의 Web Audio 값이지 스피커 확인이 아님 · **갈래 바꾸기·파일 바꾸기·도구 쓰기의 다시 실행은 unit + 소스 증거 — App 화면에서 조작하지 않음** · 사진·시험이 Electron·접근성 전체·사람 확인을 보증하지 않음 · 범위를 좁힌 검사이지 전체 CI 통과가 아님(전체 `npm run check`·전체 e2e 안 돌림, lint 경고·빌드 조각 크기 경고 그대로) · `e2e/skill-reuse.spec.ts` 75행의 낡은 기대는 **소스 근거뿐**(기준 커밋의 브라우저 재현은 하지 않음) · `tools/notices.test.ts`의 `npm.cmd` 환경 실패 그대로 · 새 시험 26개 시험 목록 미등록 · 화면 밖 기록의 다시 넣기와 새로 가른 갈래의 대기 상태 물려받기는 따로 다룰 질문(이번 수용 기준 아님) · 묶음은 메모리에만 있음. **R0 전체·PK·PD·CW 완료가 아니다.**
- **고침 1(Codex 판정 1 — SR03 FAIL) — 아래는 제출 때 적은 구현자 자체 확인:** 첫 제출은 A에 붙인 상태가 **아직 안 들어간 채** 화면이 같은 노드 ID의 다른 작품 B(둘 다 남겨 둠)로 바뀌면 그 상태가 B에 들어갔다(대기열은 하나인데 화면이 바뀔 때 아무도 거두지 않음 — 내 시험은 들어간 뒤에 바꿔서 못 잡음). 고침: `fragment-state-history.ts`만 — 대기열에는 화면에 있는 작품의 것만 둔다(떠나는 작품의 아직 안 들어간 것은 그 작품 몫으로 맡아 두었다가 돌아오면 돌려놓음 · 이미 들어간 것은 손대지 않음 = STATE-SWITCH-01 그대로 · 기록 상한에서 밀려난 대기 상태도 들어갈 때까지 주인을 기억). `App.tsx`·`skill-tools.tsx`·`sim-live.ts`·상태 선반은 이번에 안 건드림. **구현자 자체 확인만:** 새 unit 8개가 첫 제출 도우미에서 빨강(6 실패) → 고친 뒤 unit 24 통과(원래 16 그대로) · 관련 16 파일 203 통과 · 계약의 브라우저 명령 10 통과 · typecheck · lint · build. **달라진 동작:** A에 붙이고(아직 안 이음) 갈래 B에서 이으면 B에서는 처음부터(A의 것은 A에 남음) — 갈래가 물려받게 할지는 새 결정으로 미룸. **확인 못 한 것:** 갈래 바꾸기를 App 화면에서 직접 조작한 브라우저 시험은 없음(unit + 소스). 고쳐 다시 낸 횟수 1/3. 아래 줄은 첫 제출 때 적은 것(시험 수는 그때 것).
- **R0-STATE-REDO-01(있던 붙이기의 약속 하나 고침):** 조각을 "뜯은 순간 상태에서" 붙인 뒤 그 붙이기를 실행 취소했다가 다시 실행하면, 노드는 돌아오는데 상태는 말없이 처음부터였다(고른 상태를 대기열에 한 번만 넣고 끝이었음). 이제 고른 상태를 그 붙이기의 실행 취소 기록 한 칸에 묶어 둔다(`app/fragment-state-history.ts` — 새 실행 취소 엔진·상태 보관소 아님, 기록은 `DocumentStore`, 넣기는 전과 같은 `SimLive.pendingState`): 다시 실행하면 **처음 고른 그 상태**를 한 번 다시 넣고, 다른 변경의 실행 취소·다시 실행은 돌던 노드를 되감지 않고, 기록에서 사라지면(새 변경 · 상한) 버린다. "처음부터"를 고른 붙이기는 그대로 처음부터. 붙이기·다시 잇기·도구 쓰기 세 길이 같은 등록을 탄다. `model/history.ts`·`sim-live.ts`·상태 선반(STATE-SWITCH-01)·화면·저장 형식은 안 바꿈. **구현자 자체 확인만:** 고치기 전 빨강(제품 함수 진단 · 손대지 않은 제품의 브라우저) → 새 unit 16 + 관련 기존 포함 16 파일 195 통과 · 계약의 브라우저 명령 10 통과(설치된 Chrome headless, 화면 두 크기) · typecheck · lint · build. 계약의 브라우저 명령은 그 전에 두 번 실패했다(둘 다 새 시험 자체의 약점 — 한 번 읽은 값 비교 · 시계 멈춤 여유. 로그 남김, 제품 기준은 안 낮춤). **달라진 동작 하나:** 버린 작품(다른 파일을 엶)의 아직 안 들어간 상태를 거둔다(전에는 다음 작품의 같은 ID 노드에 들어갈 수 있었음). **남은 것:** 화면에 없는 작품의 기록이 움직인 드문 경우는 고른 상태로 안 돌아옴 · 갈래 바꾸기·파일 열기·도구 쓰기의 다시 실행은 브라우저 조작 증거 없음(unit) · 기존 `e2e/skill-reuse.spec.ts` 75행 실패(전부터 낡은 기대로 판단 — 기준 커밋에서 재현은 안 함, 범위 밖) · 전체 unit의 `tools/notices.test.ts` 실패(전부터) · 새 시험 18개 시험 목록 미등록 · 저장·재시작 뒤에는 묶음이 없음(약속 안 함) · 전체 검사·전체 e2e·Electron·실제 스피커·사람 확인 안 함. 보고서 `pk-reports/R0-STATE-REDO-01.md`.

## 지금 (2026-11-11 08:0x, R0-SIMREACH-01 — worktree `r0-first-fable52`, **Codex 독립 판정 PASS(이 좁은 고침만)**, 로컬 커밋 하나 · push·병합 전)
- **R0-SIMREACH-01(있던 거짓 표시 하나 고침):** 입자 예제에서 그림 연결만 끊고 "정렬도 → 소리"는 남기면 입자는 계속 도는데, 구조 화면이 Sensor/Noise·Mapper에 "결과에 아직 반영 안 됨"을 붙이고 입자를 실제 입자 계산으로 안 보였다. `plan`이 `SimLive.sync`와 같은 판정(`liveSimIds`)을 쓰게 함 — 그림에 안 이은 입자는 "계산함(그림에는 안 그림)"이라고 말함. 실행·저장·화면 부품은 안 바꿈. 시험: unit 6 + 브라우저 1(설치된 Chrome headless — 계약 명령은 첫 빌드가 느려 한 번 서버 시간 초과, 마지막에 같은 명령으로 6개 통과). 옛 동작을 기대하던 기존 시험 `ucr-slice.test.ts` 한 개는 총괄이 그 본문만 소유를 넓혀 줘서 고침(제목 그대로: 그림만 끊으면 sim 남음 → 소리까지 끊으면 사라짐). **Codex가 따로 확인:** unit 7개 파일 62/62 · typecheck · lint · 계약 그대로의 브라우저 명령 6/6 · 화면 두 크기 · 고치기 전후 덤프 비교. **R0 전체·PK 완료·전체 CI 통과가 아니다.** **남은 것:** 전체 unit에서 `tools/notices.test.ts` 하나 실패(이 PC에 `npm.cmd` 없음 — Codex도 재현, 전부터 있던 문제, 범위 밖이라 안 고침) · 새 시험 7개 시험 목록 파일에 미등록 · 전체 검사·전체 e2e·Electron·실제 스피커·사람 확인 안 함. 보고서 `pk-reports/R0-SIMREACH-01.md`.

## 지금 (2026-11-09 09:1x, BUILD_SPEC PK-01·PK-02 — 작업 브랜치 `claude/pk-00-20-build`)
- **PK-01:** Windows CI의 exe 멈춤 원인(정황 확정 — 고친 뒤 통과, 고치기 전 판 부팅 기록은 없음) = `desktop-package.ps1`이 `mcp-hub.cjs`를 안 넣음(밤에 `tools/package-windows.sh`만 고쳤던 같은 결함). 고친 뒤 러너에서 exe 직접 부팅 OK. 다음 결함 = CSS `url(/assets/…)`·data: 글꼴(CSP) → 두 포장 스크립트 같은 규칙 + 글꼴 인라인 안 함. `check` 실패 = 시험 목록 낡음 → 갱신. 3연속 통과는 확인 중. `pk-reports/PK-01.md`.
- **PK-02:** 00:4x 실제 PC에서 본 "짓기 뒤 Blender 화면 안 돌아옴"의 코드 원인 = 그리기 경로가 예외 한 번에 영영 꺼지고 연결·MCP까지 끊음. 쉬었다 다시 + 장 번호 확인 + reset/status 이유로 고침(fake-sdk·loopback). 실제 Blender 확인은 새 다리 설치 승인 대기 — `REAL_APP_CHECKLIST.md` 2B, `pk-reports/PK-02.md`.

## 지금 (2026-11-09 08:3x, BUILD_SPEC PK-00 — 작업 브랜치 `claude/pk-00-20-build`, 코드 브랜치 `claude/pd-00-02-first-artwork` 위, main 아님)
- 사용자 지시: `CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md`(계획 브랜치)의 PK-00→PK-20을 순서대로 구현·검증. **PK-00 = `app/tools/source-gate.ts`** 구현(IMPLEMENTED·unit 23). 스펙·코드 사이 불일치 10건과 기준 SHA 표류(+2·+2)를 실제로 찾아 `source-gate/packets.json`에 기록. 보고서 `pk-reports/PK-00.md`. 독립 검토 UNVERIFIED(Codex 없음), 원문 20개 UNREAD가 게이트에 그대로 보임.
- 상태·등급은 `STATUS_REGISTRY.md` 마지막 절. 다음 PK-01.

## 지금 (2026-11-09 00:0x, 밤샘 — PD-11 마무리 → PD-12로)
- 승인(결정 NIGHT-EXT/INSTALL/SENSOR/DEPLOY/FILES-01): 외부 앱 조작·TD 동의 창 Claude가 누름 · 무료만 설치 · 마이크·카메라 안 씀 · 제자리 업데이트 + 새 ZIP · 파일 관리자·터미널. PC 폴더 연결: 실행본 폴더 · `문서\Creative-Workstation` · `다운로드`.
- **PD-11 D-03·D-04(Claude 범위 끝):** 버전 나란히 재기 미니 그래프 = 줄의 매체 색(GAP-042), 떠 있는 판 머리줄 통일, 합치기 고르기 줄 정렬, 버전 나무 지금 줄. 실제 PC(agent-desktop)에서 작품 1 → 후보 → 결과 → 나무 → 나란히 재기 실행 확인. 시험: artwork·loop e2e 81 통과. **남은 것 = 사용자 D-05**(써 보고 피드백 · 노브 A/B 고르기, 권장 B) · 라이트 테마는 범위 밖.
- **PD-12:** 조각 2 MIDI 우클릭 배우기(GAP-025, `PD12_RECORDED_INPUT.md`) · 조각 3 기록 노드 기본 보간(GAP-030 사용자 결정에 맞춤). 장면(GAP-023)은 결정 요청 **SCENE-Q**(DECISION_REQUESTS) — 버전 재사용 권장.
- **PD-13:** EXT-ROLE-01 조사 `PD13_EXT_ROLE_01_RESEARCH.md`(Houdini A/B 유력·Unreal·Resolume 보류). 무료판 설치는 SideFX·Epic **계정 로그인이 필요**해 못 함 → 아침 결정.
- **PD-14 배포:** `tools/package-windows.sh`가 `mcp-hub.cjs`를 빠뜨리던 버그(그 ZIP은 안 켜졌을 것)·CSS 글꼴 절대 경로 고침 → 새 ZIP `다운로드\Creative-Workstation-PD11-Night-f2d563e-Windows.zip`(SHA256 b84b8279…) — **실제 Windows에서 풀어 켜고 작품 1이 도는 것 확인**(`다운로드\CW-PD11-Night-test`). 쓰시던 실행본도 UI + 데스크톱 코드 제자리 갱신(백업 `resources\app\bak-night-152657`), 켜짐 확인.
- 시험: vitest 841 · check:outside 62 · desktop shell 4 · e2e 135/136(실패 PD-06은 다른 검사와 겹친 부하 중 — 따로 2번 통과). 위험: 무거운 e2e가 부하에 민감.
- **PD-13 실제 PC(00:4x, NIGHT-EXT-01):** Blender 5.2·TD 2025.33230을 Claude가 켬 → 앱 결과에 Blender 실제 화면이 들어옴 → 외부 연결 패널의 "뒤에서 짓기(MCP)" 단추 3개가 보임(새 데스크톱 코드에서 mcp-hub 정상) → **세계수(시험) Blender 장면 = "지었어요"(약 20초)**. **관찰(미해결):** 짓기 뒤 앱으로 오던 Blender 실제 화면이 30초 넘게 안 돌아옴(배지가 MOCK으로), Blender는 살아 있음 — 원인 미확인(짓기 동안 다리 끊김? 이번 권한 변경과의 관계 확인 필요). Blender를 앞으로 꺼내도(가려짐 때문이면 돌아와야 함) 안 돌아옴 → 다음: Blender 콘솔의 "CW bridge:" 줄 확인, 짓기가 장면·3D 보기를 바꿨는지, 짓기 전 커밋(fcd5926 데스크톱)에서도 같은지 비교. TD·Max 짓기는 아직 안 함. Blender 창은 GPU라 화면 캡처에 내용이 안 잡힘 → 앱 결과 화면으로 확인해야 함.
- agent-desktop 주의: `aria-pressed`(switch로 보임)·`aria-expanded` 단추는 `click`(기본 동작)으로 안 눌림 → `toggle`/`expand`를 씀(앱 문제 아님 — 사람 마우스·키보드는 됨).

## 앞 (2026-11-08 23:3x, PD-11 합치기 + 다듬기 2 — 작업 브랜치 `claude/pd-00-02-first-artwork`)
- 두 세션의 파일럿을 비교해 합침(사용자 22:35 "더 좋은 쪽으로 선택하고 결합"): **원래 세션 `claude/pd-11-pilot`(A)를 바탕**(툴팁·차용 기록·시험 맞춤·문서까지 더 완성), 이 세션 `claude/pd-11-pilot-b`(B)에서 **진짜 라이선스 원문(react-remove-scroll-bar)·화면 촬영 도구 `app/tools/pd11-shots.ts`**만 가져옴. 제3자 고지는 원문 우선, 원문이 없는 `client-only` 하나만 "만든 글"이라고 밝힌 표준 MIT 글.
- **다듬기 2 = CRISP-01**(사용자 23:02~23:04 "딱딱하면서도 예쁘게 · 더 작게 · 각지게 · AI 티"): `app/src/app/theme-crisp.css` — 모서리 0, 조작기 24px, 흐린 유리·알약·✦ 걷어냄, 노드 위 매체 색 2px 띠·행 격자·고정폭 이름표. 정본 `DESIGN_SYSTEM_V2_PD11.md` §8, 결정 `DECISIONS_CURRENT.md` CRISP-01. 좁은 칸 패널 머리줄(제목 먼저) 고침.
- 검사(클라우드, 브라우저 화면): typecheck · lint(경고만) · vitest 835 · check:outside 62 · e2e 132 중 131 + 실패 1(PD-09 버전 나란히 재기, 옆에서 빌드·촬영을 같이 돌린 부하 중 시간 초과 — 따로 4번 다 통과). 전후 그림: `evidence/PD-11/cmp-structure.png`·`cmp-inspector.png`, 크기별 `evidence/PD-11/crisp/`.
- **실제 PC 반영(23:3x):** 실행본 `Downloads\Creative-Workstation-Loop-C-3d1ccd8-Windows (1)\…\resources\app\ui`만 교체(백업 `ui.bak-fcd5926`·`ui.old-pd11b`, 데스크톱 코드는 fcd5926 이후 바뀐 것 없음), `BUILD-INFO.txt` = df38f04. agent-desktop으로 켜서 확인: 글꼴(Pretendard) 불러옴(UI는 `--base ./`로 빌드해야 글꼴 경로가 맞음) · 접근성 이름 그대로. 확인 중 고친 것: CSS로 붙인 "AI" 표가 버튼 이름에 섞임 → `content: "AI" / ""`, 비활성 기본 단추 글 안 보임.
- 남은 것: 노브 기본 A/B 고르기(사용자 — Claude 권장 B 막대: 각진 화면에 맞음) · 범위 밖 화면(Capture·버전 나무·AI 검토) 같은 언어로.

## 앞 (2026-11-08 22:xx, PD-11 화면 교체 파일럿 D-02 — 갈래 `claude/pd-11-pilot`, main 아님)
- 사용자 "디자인이랑 UIX 외관 전체를 교체 … 오픈소스 UI … 애플처럼"(UI-OSS-01·APPLE-UX-01) → `DESIGN_SYSTEM_V2_PD11.md` §6의 1~7을 실제 앱에. **배치·작동·접근성 이름은 그대로**(시험이 같은 이름으로 누름).
- 한 것: 토큰 v2(따뜻한 검정·머리카락 선·파랑은 조작/초점만·색은 매체만) + 글꼴을 앱에 넣음(Pretendard Variable·JetBrains Mono) · 위쪽 줄 한 줄(이름 | 결과/구조/나란히 분절 버튼 | 되돌리기·다시·저장·열기·검색), 긴 안내 문장은 툴팁으로 · 패널 머리줄 얇게(번호 + 이름, 아이콘은 올렸을 때만 진하게) · 노드 카드 8px·종류 점·단자 고리(이으면 채움, 끄는 중 맞는 단자만 밝게) · Inspector 끌어서 바꾸는 숫자 칸 + 노브 A(링)/B(막대, 명령 검색 "설정"에서 바꿈, 기본 A) · 명령 검색(Ctrl/⌘+K·F3, cmdk) · 알림(sonner) · 우클릭 메뉴 재질.
- 전후 화면: `docs/working/evidence/PD-11/`(before-*/after-*). 차용 기록: `BORROWING_LEDGER.md` 1절·4c절.
- 안 한 것: Capture·Library·실험·버전 나무·AI 검토 화면 전체 재디자인(범위 밖), 라이트 테마. 사용자 확인 전 — 실제 PC(Windows·Electron) 화면 확인 안 함.

## 앞 (2026-11-08 22:10 — 앞 세션 인계)
- **진행 중: PD-11 전면 시각 교체 파일럿(D-02)** — 서브 에이전트가 `DESIGN_SYSTEM_V2_PD11.md` 범위 1~7을 구현 중 — 커밋마다 원격 **`claude/pd-11-pilot`** 브랜치에 push(합치지 않음). 다음 세션: `git fetch origin claude/pd-11-pilot` 후 그 브랜치에서 `docs/working/evidence/PD-11/` 전후 화면을 직접 보고 검토 → 합치기 → 실제 PC 반영(`deploy2.sh` 새 tgz 이름) → 사용자에게 전후 화면.
- 오늘 한 것(모두 작업 브랜치에 push): Blender·TD·Max **MCP 뒤에서 짓기**(실제 PC 20.4·7.4·8.1초) · MCP-UNDO-01/COPY-01 · NO-PAID-API-01 · MAP-02 기본 범위 · DEDUP · SHADOW-LATE-01 · KEEP-STARRED-01 · VIEW-POS-01 · **결과 창 타임라인**(RESULT-TIMELINE-01, 실제 TD에서 나타나고 시간이 흐름 확인 — 멈춤·옮기기는 사용자 눈 확인 "오케이") · **GitHub 전수 검증** `GITHUB_FULL_AUDIT_20261108.md`(남은 일 목록의 출처).
- 실제 PC 주의: 앱 창이 뒤에 있으면 Electron이 타이머를 늦춰 CDP로 본 값이 멈춘 것처럼 보임 · device_commit_files로 같은 이름 덮어쓰기는 옛 내용이 갈 수 있음 → tgz 이름을 매번 새로 · TD는 앱을 다시 켤 때마다 TDMCP 동의(사람이 누름) · Blender 다리(range)는 Blender 재시작 전 옛 판.
- 남은 큰 일: 결과에서 고르고 뜯기(외부 작품, TEAR-SEPARATE-01) · Blender 미리 그리기 + 이름표 그림 · 프레임 드랍 · 그물 멈출 때 값 복구 · PD-10 Skill Studio · 감사 A~E 나머지.

## 앞 (2026-11-08 20:25, BACKGROUND-BUILD-01 — 사용자 "컴퓨터 유즈가 아니라 이 프로그램을 사용하고 MCP 사용해서 뒤에서 만든 다음 내 화면에는 결과물만")
- **앱이 MCP로 뒤에서 짓는다(화면을 누르지 않음).** 데스크톱 본체가 `integrations/mcp_hub.py`를 한 번 띄우고, 렌더러는 앱에 든 짓기 이름만 고른다(코드를 보내지 못함 · `desktop/mcp-hub.cjs` BUILDS).
  - Blender: 다리가 Blender Lab MCP 서버를 켬 → `execute_blender_code`로 `tree/tree_blender.py` = **실제 PC 20.4초, 곡선 2117개**.
  - TD: 다리가 `/TDMCP` Active를 켬(Yolomode 늘 끔, 앱이 켠 것만 끊길 때 끔) → 허브가 TDMCP에 OAuth로 붙음 → `execute_code`로 `tree/tree_td.py` = **실제 PC 7.4초, 연산자 30개, out_picture ← tree_final**. 앱을 켤 때마다 한 번 TD 안 "Allow full control"을 **사람이** 누름(토큰 메모리만).
  - 이미 /cw_probe가 있는 TD는 `touchdesigner_refresh_bridge.py`로 다리 코드만 새 판으로(Textport 한 줄, 설치 때만). 시작 파일 CW_Start_*.toe는 아직 옛 다리.
- Max: 사용자 PC 오디오 출력을 SMSL ASIO로 바꿔 소리 남(사용자 "들려"). **Max도 MCP로 뒤에서 지음(실제 PC 8.1초, 190단계 = 물체 87·선 101):** 기본 패치 `live-max/creative_workstation_max_mcp.maxpat`(앱 다리 + MCP 에이전트, 앱이 켤 때만) 안에 `tree/tree_max_build.json`(make_tree_maxpat.py가 같은 소리로 씀) 순서대로. Max MCP는 코드 실행 도구가 없어 구조 도구만(허브가 허용 목록으로 막음). 중간에 실패하면 이번에 더한 물체만 되돌림 · 같은 이름 물체가 이미 있으면 짓지 않음(사람이 고친 것을 덮지 않음). 에이전트 Node 쪽은 우리 판(127.0.0.1만·브라우저 Origin 거절 — 원본은 모든 곳·모든 출처 허용). PC 설치는 `live-max/setup_max_mcp.cmd`.
  - 짓다가 드러난 옛 버그: 세계수 패치의 `hip~`는 Pd 물체라 Max에 없음(옛 패치에서 잎 바스락 소리가 안 났을 것) → `svf~ 3800 0.5` 높은 통과로 고침. 신호 안전 검사: 메아리 되먹임 고리 2개 경고(이득 0.45라 의도한 것).
- 결과 창: TD·Blender·겹치기 나누기 없앰 → 완성 결과 하나 · TD 그림 품질 기본 high.
- 남은 것: 결과 창 타임라인(서브 에이전트 작업 중) · Blender 미리 그리기(뒤 프로세스) + TD 실시간 효과 · 프레임 드랍(TD 프레임마다 JPEG) · 시작 파일 다리 갱신 · 앱 버튼으로 세 짓기를 사람이 눌러 보기 · 전체 검사 다시.
- Verified with: 실제 PC CDP로 `mcpBuild('tree-test')`·`mcpBuild('tree-test-td')` 결과 확인, TD Textport 기록(`[MCP] Web server started/stopped`, `OAuth authorization granted`). 앱 화면에 버튼(McpBuildRow)은 있으나 사람이 눌러 본 확인은 아직.
- Philosophy fit: 화면 클릭 대신 프로그램의 실제 구조(코드·노드)로 짓고 그 구조가 그대로 남아 뜯기·고치기 가능 — 넓힘. TD 동의를 사람이 누르는 단계는 안전을 위해 남김(줄인 것 없음).

## 지금 (2026-11-08 18:45, TREE-01 세계수 — 사용자 "블렌더로 씨앗에서 … 나무가 되는 과정을 3D로 · 터치 디자이너로 모션 · 이펙트 · 맥스로 사운드" · "진짜 웅장한 세계수처럼")
- **세 프로그램이 각자 만들고 앱은 잇기만(그림·소리 안 만듦).** 실행 파일은 `integrations/tree/`:
  - Blender `tree_blender.py`(Blender Python 콘솔에서 실행 · 새 장면 CW_Tree만, 저장 안 함): 뿌리 11갈래·줄기·가지 4단·잔가지 = 뼈대 곡선 2117개(점마다 birth·rbase·depth) + Geometry Nodes `CW_Tree_Grow`(growth보다 늦게 생기는 점 지움 · 굵기 = 나이 · 곡선 → 껍질 몸통 · 잎 다발·새싹·빛 열매) · 껍질 재질(물결·갈라짐·이끼·빛나는 결 glow) · 하늘·먼 산·씨앗·카메라 받침대(growth만큼 멀어짐, orbit만큼 돎). 움직임은 CW_Tree 값 growth·sway·flutter·orbit·glow만 따름.
  - TD `tree_td.py`(Textport에서 · /cw_probe 안 tree_*만, `tree_td_off.py`로 되돌림): 움직임 tree_ctrl(주기 80초·바람 세기·boost) → tree_base → tree_motion/tree_out(growth·sway·flutter·orbit·glow·wind) · 이펙트: Blender 그림 → 잔상(feedback) → 빛 번짐 → 색 → 꽃가루(glow 때만) → 안개 → out_picture(1280×720).
  - Max `creative_workstation_tree.maxpat`(`make_tree_maxpat.py`가 지음 · 다리 포함): 뿌리 울림(C1→C2·필터) · 합창(glow) · 바람(sway·wind) · 잎(flutter) · 가지 종소리(growth × 48 한 칸마다 5음 음계, 시들 땐 거꾸로) + 메아리 · level_out.
  - 앱 `loop/tree-work.ts` + 시작 카드 "세계수 · Blender·TD·Max": TD 움직임 → Blender 값 5 · Max 상자 5 · Max 소리 크기 → 법칙 min(1, 4x) → TD boost(빛) = 고리 TD → Max → TD.
- **실제 PC:** 잇기 11개가 모두 "보냄"(예: growth 0.989 → Blender·Max · Max level 0.083 → boost 0.333). 앱 결과 화면에 씨앗 → 새싹 → 세계수가 TD 이펙트와 함께 자람.
- 실제 PC에서 고친 것: TD 다리는 기본값(0)인 값을 구조에 안 실음 → boost 자리를 이름으로 찾음 · 여러 입력 Composite가 256×256 → 결과 1280×720 고정 · growth를 30번/초로 바꾸면 Blender가 버벅임 → 0.0015 넘게 바뀔 때만 · 흔들림은 부모 빈 물체로(Geometry Nodes 재계산 피함) · 씨앗 때 카메라가 둔덕 속 → 받침대 높이 0.9 · 꽃가루 과다 → glow 때만.
- **품질 2차(같은 날 18:50~19:20, 사용자 "진행해"):** 잎 다발 16장 성기게·짙은 초록 4색 · 줄기·뿌리 표면 굴곡(Geometry Nodes 잡음 × 굵기) · 굵은 버팀뿌리 · 먼 산 두 겹 · 씨앗 작게 · TD 120초 주기(새싹 단계 길게: 부드러운 곡선의 1.6제곱) · 빛줄기(위쪽 한 점에서 4번 키워 겹침) · 반딧불(다 자랄 무렵만) · 색 이동 없앰 · 결과 1280×720. 실제 PC 10초 간격 저장으로 씨앗 → 새싹 → 어린 나무 → 세계수 순서 확인.
  - 실제에서 찾은 것: Blender 받은 값 걸음 제한(한 번에 0.01)이 Blender가 느릴 때 TD보다 20~40초 늦게 만듦 → 없앰 · TD 잡음 값은 0..1을 넘어(진폭 1 + 0.5) 문턱 0.99대는 화면이 점투성이 → 1.3(지금은 반딧불이 거의 안 보임 — 다음에 맞출 것).
- 남은 것: 세 스크립트 실행이 사람 손(콘솔·Textport) — MCP로 실행하게(Blender Lab MCP·TDMCP) · 품질(잎 모양·Eevee 그림자·TD 빛줄기) · Blender가 최소화되면 그림이 멈춤(가려진 것은 됨) · Max 패치 소리는 아직 귀로 확인 안 함(level만 읽음).

## 이전 (2026-11-08 17:00, MESH-01 네 프로그램 그물 — 사용자 "앱 입자라는 걸 없애고 모든 거를 맥스, TD, 블렌더, 에이블톤으로 … 서로서로 상호작용")
- **앱은 그림·소리를 만들지 않음.** 작품 = 네 프로그램 사이 잇기 그물(`loop/mesh.ts`): 받기 노드(그 프로그램이 실제로 가진/계산한 값) → 법칙 노드(우리 식, 고칠 수 있음) → 보내기 노드(다른 프로그램 값 하나). 고리는 프로그램을 지나 닫힘(앱 그래프엔 고리 없음). 중계기 `app/mesh-runner.ts` 10번/초, 받지 못한 값은 지어내지 않음.
- 첫 그물(받은 실제 구조로): Live 노브 → TD motion(돌기 빠르기) · TD spin(TD가 쌓은 값) → Max rule_in · Max freq(Max가 scale→mtof로 계산) → Blender 돌기 · Blender 실제 돌기 → Live 노브 · Blender → TD(갈래). 판에 잇기마다 흐르는 값과 고리.
- **실제 PC:** Blender → TD → Max → Blender 고리가 돌며 값이 계속 바뀜(예: 돌기 1.860 → TD 빠르기 0.733 · TD spin 3596.7 → rule_in 0.683 · freq 471.6Hz → 돌기 2.338, 몇 초 뒤 1.159/0.532/3630.5/0.452/313.4/1.253). 결과 그림 = TD + Blender(앱 그림 없음, from_app은 검게). 실제 TD 2025의 Constant CHOP 값 이름은 const0value(고침).
- **Live는 지금 받기만(LIVE-HANG):** 앱이 Live 노브로 값을 거듭 보내면 Live가 응답 없음 — 실제 PC에서 세 번(10번/초, 4번/초·1% 넘는 바뀜만, 2번/초 모두). 원인 확정 못 함(짐작: cw_live.js 값 바꾸기 + 지켜보기가 같이 돎). 그래서 `LIVE_WRITE_SAFE = false` — Blender → Live 잇기를 만들지 않고 Live → TD만(Live 노브를 사람이 돌리면 그물이 움직임). 판에 그 이유를 보임. Live 다리에 TCP keepalive(저장소 cw_max_net.js — amxd 안에는 아직 안 넣음).
- **실제 PC(마지막 빌드, Live 받기만):** 잇기 4개 Live → TD · Blender → TD · TD → Max · Max → Blender, 고리 Blender → TD → Max → Blender. 예: Live Reverb Predelay 0.259 + Blender 돌기 0.567 → TD 빠르기 1.495 · TD spin 6594.6 → rule_in 0.647 · Max freq 350.6Hz → Blender 돌기 1.508. 화면 위에 다른 판(TD로 보내기 · 저장 안 한 작업 알림)이 겹침 — 고칠 것.
- 검사: 단위 826 · 화면 130 · 바깥 통과 · 목록 1071.

## 이전 (2026-11-08 16:30, FOUR-01 네 프로그램 한 작품 — 사용자 "블렌더·TD·맥스·에이블턴 다 활용해서 하나의 작품 … 선택·분리·결합 … 오늘 안에")
- **시작 카드 "네 프로그램으로 한 작품"**(`loop/four-program.ts`): 지금 이어진 프로그램의 **실제 구조**로 한 거래(실행 취소 한 번)에 짓는다 — Live 값(장치 노브, 다리·버튼 제외) → 앱 입자 무리 → 앱 3D 표면 → 결과 그림 / 입자 정렬 → **Max 패치에서 옮긴 계산**(scale → mtof) → 식 소리 / 입자 정렬 → TD swarm 채널 → 잇기 → Blender 물체 값. 없는 프로그램은 쓰지 않고 이유를 말함. 결과 판(`four-panel.tsx`)에 프로그램별 무엇을 썼나·구조 열기·다시 짓기.
- **하나의 그림:** 앱 결과 그림(실제 3D+입자)을 TD의 새 `from_app` 단계로 보냄(CWA1, `app-to-td.ts`·`desktop appToTd`) → TD `combine`이 TD 그림 + Blender 그림(from_blender) + 앱 그림을 합친 것이 결과 화면에 뜸. **Max도 실제로 돎:** 앱이 입자 정렬을 Max 규칙 자리 `rule_in`에 5번/초 넣고 Max가 scale → mtof → freq로 직접 계산(실제 0.137 → 173.93Hz = 옮긴 식과 같은 값).
- **고르기·분리·결합(실제 PC):** 합친 TD 화면 위에서 3D 표면을 누르면 앱 부분이 골라짐(TD는 입력을 화면 전체로 채움 — `combine.prefit=fill` 실제 TD에서 확인) → 고른 것 판에 원인(Live 값·입자·3D)·같이 받는 것(Max 계산) → 뜯기: 라이브러리 조각에 Live 입력 노드(Ableton 경로)·입자·3D 구조 + 10초 움직임 → 결합: "만드는 규칙 붙이기"로 작품에 새 노드 3개.
- 실제 PC에서 고친 것: Max 자동 다시 열기는 loadbang이 안 돌아 다리가 멈춤(패치를 닫고 다시 열어 해결 — 기록) · 남은 옛 Node for Max가 2초마다 붙어 살아 있는 다리를 밀어냄 → Max·Live 다리는 지금 연결이 2.5초 안에 보냈으면 새 조용한 연결을 받지 않음 · TD 화면 앞에서 고르기가 꺼져 있던 것 · Blender 시작 스크립트가 옛것(연결 비밀 값 없음) → Blender 콘솔에서 설치 스크립트로 새로.
- 검사: 단위 821 · 화면 130(local) · 바깥(노드 63·파이썬 62) · 목록 1071.
- 남은 것: 고른 것 판의 "같이 받는 것"(Max) 체크가 판을 다시 열면 풀림 · TD 시작 파일(CW_Start)은 아직 옛 /cw_probe(시험 프로젝트에서만 새로 만듦) · 앱 그림→TD 켜기는 작품 파일에 저장 안 됨(ASSUMPTION) · 사용자 TD 시험 프로젝트(mcp-test)의 옛 /cw_probe는 비밀 값 없어 거절됨(정상).

## 이전 (2026-11-08 15:15, 오늘 프로토타입 — 사용자 "실질적으로 결과물을 낼 수 있는 구조부터 … 오늘 안에")
- **AI에게 새 작품 만들게 하기:** 시작 카드에 글 칸 + "만들게 하기". 빈 작품(Result 노드만)에서 Claude가 노드 목록(3D 형태 노드 새로 넣음)에서 골라 짓고, 늘 쓰던 구조 제안 경로(검사·돌려 봄·변경 검토·실행 취소)로 들어옴.
- **실제 PC 앱 확인:** "바람에 흩날리는 입자들이 모일수록 3D 표면이 떨리고 소리가 낮아지는 작품" → Claude가 노드 4개·연결 7개·식 2개 제안 → 적용 → 결과 화면에 실제 3D 표면+입자, 실제 식 소리(샘플마다 계산) 남 → 3D 물체를 고르면 원인(AI가 만든 노드들)이 보이고 → 뜯기로 라이브러리에 들어감.
- 검사: 단위 816 · 화면 129(local 설정) · 바깥 통과 · 목록 1066. 실행본 PC에 넣음.
- 다음: Laya 라우팅 · MAP-Elites · DDSP 투입(기본 기능), 추가 재료 모델(ACE-Step 등). 결정 기록 `DECISIONS_CURRENT.md` 2026-11-08 절.

## 이전 (2026-11-08 14:40, M1·M2 해결 — 사용자 "M1 문제 해결하고 M2 재확인")
- **M1 통과:** 실제 Max 9.0은 [js]·[v8] 어느 쪽도 상자 글을 알려 주지 않음(실험 패치로 확인) → 브리지가 저장된 .maxpat에서 상자 글을 읽고, 확실하지 않으면 표시 → 앱은 표시된 상자를 옮기지 않음. 실제로 `* 0.5 → mtof`가 `x * 0.5`로 옮겨짐.
- **M2 통과:** Max 9.0의 [js] new Patcher는 창을 못 띄움 → 앱이 새 .maxpat 파일을 `max-rules`에 쓰고 운영체제로 엶. 실제 Max에 창이 뜨고 입력 60 → 46.2493(우리 식과 같음).
- 검사: 단위 814 · 화면 129 · 바깥 61 통과. 실행본 PC에 다시 넣음(앱 + Max [js]). 시험용 창(probe·probe2·새 규칙 패치 2개)은 Max에 열려 있음 — 원래 브리지 패치는 그대로 다시 열어 둠.
- 남은 것(TASKS): MAX-RECONNECT-STORM · LIVE-INPUT-RATE · Live 값 자릿수 · L3 귀로 듣기 · A1.

## 이전 (2026-11-08 14:05, PD-08A 실제 앱 확인 — 사용자 "PD 11번 들어가기 전에 멈춰")
- 실제 Live·Max에서 점검표 3A: L1·L2·L4·L5 통과, L3 파일·클립 통과(듣기 미룸), L6 기록 됨(받는 빈도 낮음), **M1 실패(MAX-FLOAT-TEXT: 0.5가 0으로)**, M2 창 안 뜸 → 고침(미확인), A1 안 함. 자세히 `REAL_APP_CHECKLIST.md` 3A 결과.
- 고친 것(전체 검사 통과: 단위 812 · 화면 129 · 바깥 60): [js] 명령 고르기를 자기 키만(옛 SpiderMonkey `Object.prototype.watch` — 오디오·Arrangement 명령이 watch로 갔음, 시험이 재현) · Max 새 패치 붙잡기+보일 때만 성공 · 상자 글 `boxtext` 우선+한 번 진단 출력 · WAV 렌더 볼륨 0.2(화면과 같게) · 두 번 잇기 "이미 이어져 있어요" · 클립 이름 겹침.
- PC 배포: Live·Max [js]는 PC에 넣음(cw_live.js는 장치 다시 넣어 적용 확인). 앱 화면 쪽(렌더 볼륨·잇기 글)은 실행본에 아직 안 넣음.

## 이전 (2026-11-08 09:25, 사용자 한 번에 승인 → MCP·vork 시험)
- 사용자 답: Tripo **계속 막음** · 앱 안 AI는 **제안만** · Blender Lab MCP·Ableton 후보 2개·Max·TD MCP **설치 허락** · vork **설치 허락**(마스터 플랜 브랜치 개편안 §9.6).
- 실제 시험 결과는 개편안 §9.7(시험 폴더 `Documents/Creative-Workstation/mcp-trial`, 원본 안 건드림): Blender Lab MCP 읽기·고치기·복사 저장 **됨**(분리한 Blender 사용자 폴더) · Max MCP 읽기·추가·잇기·지우기 **됨** · TDMCP 서버 켬(인증 켠 채) — 동의 창은 사용자 승인 대기 · Ableton 두 후보는 파일만 배치(Live 안 설정·시험 세트 대기) · vork는 설치·도움말만, **GPU(GTX 1660 SUPER) 미지원으로 렌더 불가**.
- **09:30~10:05 이어서:** TDMCP(인증 켠 채 OAuth 동의) 만들기·읽기·TD Ctrl+Z **됨** · windmonarch(도구 72, 만들기·undo) **됨** · Producer Pal(REST 도구 22, 노트 되읽기·Live Undo) **됨**. 밤새 멈춘 Live는 사용자 답대로 세트 버리고 다시 켬(그 사이 12.4.7 업데이트 설치). 자세히 §9.8.
- 운영: TD는 접근성 트리가 없어 그 단계만 화면 클릭 · 명령은 `mcp-trial/bg.vbs <단계>`로 창 포커스 없이 실행.

## 이전 (2026-11-07 새벽, Claude가 사용자 컴퓨터를 직접 조작하며 확인 — 사용자 전체 승인 "내 모든 권한을 승인해 줄게")
- 브랜치 `claude/loop-d`(push됨, main 병합 안 함). 사용자 PC의 실행본(`Downloads\Creative-Workstation-Loop-C-3d1ccd8-Windows (1)\…`)은 **제자리 갱신**: `resources/app`·`integrations`만 이 브랜치 것으로 바꿈(옛 것은 `resources/app.bak-3d1ccd8`, `BUILD-INFO.3d1ccd8.txt`에 백업). 런타임(exe·dll)은 그대로. 지금 들어간 커밋은 BUILD-INFO.txt에 적힘.
- **손 안 대고 연결(ZERO-TOUCH-CONNECT):** Blender — 사용자 startup 폴더 자동 시작(설치됨) + 나중에 켠 Blender가 연결을 넘겨받음. TD — 환경설정 시작 파일을 `Documents\Creative-Workstation\CW_Start_20261107_030347*.toe`(/cw_probe·멈춤 펌프 포함, 03:03 다시 설치)로(설치됨). real-app: 앱·TD·Blender를 껐다 켜도 손 안 대고 다시 붙음.
- 이 밤에 real-app으로 확인한 것: 2.2(위아래·초당 10장·960폭), 2.3(BLENDER-UNDO 고침), 2.5(ROUTE-SEEN 고침), 2.7·2.8(Blender → TD 합성, 위아래·색), RESUME-FLUSH, NODE-DRAG-015, AUTO-RECONNECT, 선 끊기. 못 한 것: 소리를 켜야 하는 1.10·1.11(밤이라 스피커 소리를 내지 않음), 1.12, 2.10(작업 관리자가 관리자 권한이라 조작 불가), 3.3(파일 대화상자).
- **02:20까지 더 한 것(real-app 확인 포함):** TIMELINE-UP 확대·옮기기, UX-MULTISELECT(작품 목록·TD 구조 OP·라이브러리), TIMELINE-DRIVEN(식이 움직이는 값만 바뀐 TD 스냅숏은 새 순간 아님 — 전에는 1초에 1개씩 쌓여 5분이면 300개가 참), TD-PAUSED-SYNC(TD 타임라인을 멈춰도 값·구조·그림 오감, `run(delayRef=op.TDResources)` 펌프 — 시작 파일도 새 글로 다시 저장), RELOAD-REPLAY(창 다시 읽기 뒤에도 Blender 구조 탭), EDGE-VCV 선 색·단자 강조(+Ctrl 끌기 복제는 e2e만), TD-PLUG-OVERLAP, 점검표 1.13·3.2 통과. TD 시작 파일 다시 설치 때 덮어쓰기 묻는 창 없앰(fake-sdk만).
- **04:20~05:20 더 한 것(모두 real-app 확인):** BLENDER-F32-NOISE(Blender 값 7.358891487 → 7.3588915), PANE-REFIT(구조 ↔ 나란히로 칸이 바뀌면 구조 그림이 잘림 — 크게 바뀔 때만 다시 맞춤, 직접 확대·이동·누르는 중엔 그대로), HINT-ON-PICTURE(밝은 그림 위 안내 글), LIBRARY-ESC(Esc로 라이브러리 닫기). 검사: 단위 542 · 화면 99 통과.
- **02:20~04:20 더 한 것(모두 real-app 확인, 별도 표시 없으면):** TOAST-STUCK(알림이 TD 그림 때문에 안 닫힘), COPY-DELETE 알림, SPLIT-CROWD("나란히" 겹침), EDGE-HALO(굵은 회색 띠), AI-ERR-TEXT(Ollama 꺼짐 오류가 가려짐·개발용 글), FPS-QUANT(TD 그림 15 → 약 27장/초), TIMELINE-HAND(TD에서 직접 바뀐 순간 표시), TD-REFIT, TIMELINE-DRIVEN 잇기 확장, NODE-ADD-OVERLAP·NODE-REVEAL, 점검표 3.3 통과, `tools/soak.mjs`(화면 메모리 400초 안 늘어남), TD 시작 파일 다시 설치(CW_Start_20261107_031327…). 새 질문 ROUTE-UNDO-VALUE-Q. Issue #7에 인계 댓글.
- 운영 주의: 컴퓨터 조작의 "앱 열기"는 Blender·TD를 **새로 하나 더 켠다** — 작업 표시줄 미리보기로 고를 것.

## 최근 기록
- **2026-11-08 01:30 PD-12 조각(Claude):** Live 값을 받은 그대로 기록 → "최근 10초 기록 잡기" → 결정적 기록 노드(보간·끊김 등급). `PD12_RECORDED_INPUT.md`. PD-10 도구 찾기.
- **2026-11-08 00:40 PD-10 첫 판(Claude):** 역할 여러 개 도구를 다른 작품 노드에 모양으로 재바인딩 · 값 고치기 = 새 판(다시 등록) · 휴지통 · 손으로 고친 파일은 등록 풀림. `PD10_PERSONAL_TOOLS.md`. PD-09 소리 A/B 추가.
- **2026-11-07 23:50 PD-09 첫 판(Claude):** 세 가지 다른 생성법(소리·3D·관계) 후보 · 버전 나란히 재기(같은 시계, 점수 없음) · 고른 것만 원래로 · 막힌 구조도 이유와 남김. `PD09_BRANCH_COMPARE.md`. PD-08A A2 오디오 WAV 클립·Arrangement 클립도(가짜 Live까지).
- **2026-11-07 22:50 PD-08A A3 Live 값 → 작품 입력(Claude):** Live 노브·볼륨·팬·템포를 작품 입력 노드로, 10번/초 실제 값으로 결과 계산. unit+loopback+e2e-fake, real-app 대기. MCP·Tripo·vork 개편안 검토를 PR #61 브랜치에 §9로 올림(실제 상태 바로잡기·비용/권한/설치 게이트).
- **2026-11-07 22:30 PD-08A S1 첫 조각(Claude):** Live MIDI 클립 → "Live 리듬" 노드(원본 노트 그대로·타격/밀림·당김/멈춤) → 잇기 → 같은 리듬으로 새 Live 클립. 등급 unit+loopback+e2e-fake, **real-app 미확인** — 사용자 PC에 알 수 없는 앞 창(Live 장치 화면 클릭 뒤)이 떠 화면 조작이 막힘, 사용자 허락이 필요해 넘김. 상세 `PD08A_LIVE_MAX_BUILD.md`.
- **2026-11-07 AI 이름:** Claude·GPT를 고르면 버튼·알림·실행 취소 이름이 그 이름으로(PC 배포함).
- **2026-11-07 AI를 구독 CLI로(사용자 선택 "구독 CLI로 연결"):** AI 패널 모델 고르기에 `Claude (구독 · Claude Code CLI)`·`GPT (구독 · Codex CLI)` — 이 컴퓨터 PATH에 있으면 보임. 프롬프트는 표준 입력만, 명령줄 인자 고정(Claude `-p --permission-mode plan`, Codex `exec --sandbox read-only`), 빈 임시 폴더에서 실행 후 지움, 답에서 JSON 한 덩어리만 꺼내 기존 검사(validate) 그대로. 종량제 API·키 복사 없음. 등급: fake-sdk(가짜 CLI 시험 `desktop/local-models.test.cjs`) + real-app 일부(사용자 PC 목록에 **Claude만 보임 — Codex는 PATH에서 못 찾음**). **real-app 확인(21:25):** 사용자 PC에서 Claude CLI로 "혼돈스럽게 떨리다가 가끔 멈추는 소리를 식으로 만들어서 결과에 이어줘" → 약 100초 만에 답, 검사 통과: 새 식 소리 노드 "혼돈 떨림+멈춤" 1개·연결 2개, 앱이 실제로 돌려 본 파형(세기 0.184, 되풀이 291→333Hz, 반복성 0.61~0.89) — 구조 제안이라 검토 대기로 둠(적용 안 함). Codex는 사용자 사용량 소진으로 나중에. 버튼 이름은 아직 "로컬 AI에게…"(후속 정리).

- **2026-11-07 저녁, PD-08A 첫 판 (사용자 긴급 지시 — Ableton·Max, 같은 브랜치):** TD·Blender와 같은 연결 모양으로 Ableton(Max for Live 장치 `CW Bridge.amxd`, 7423)·Max 9(패치, 7424) — 실제 구조 탭·값 바꾸기(범위·그동안 바뀜 지킴)·실행 취소·실시간 값 · 작품 4마디 → Live 빈 칸 새 MIDI 클립 · 노트 하나. 가짜 LiveAPI·max-api 시험 통과, **진짜 Live·Max 확인 전(NOT COMPLETE)**. 정본 `PD08A_LIVE_MAX_BUILD.md`.
- **2026-11-07 밤, PD-08 첫 조각 (같은 브랜치):** 단자 종류 `state`(상태 관계, 점선) · 입자 실제 이웃 그래프 → 발진기 결합 구조(네트워크 Kuramoto) · 발진기 위상 → 입자 방향 끌림(한 바퀴 늦음) — 값 복사·평균장과 다른 동기화를 시험으로 보임. 옛 작품은 이을 때만 단자 추가. W4 = W3 + 관계 고리. 정본 `PD08_RELATION_LINK.md`.
- **2026-11-07 밤, PD-07 첫 조각 (같은 브랜치):** 식 언어에 이름 붙인 상태(`이름 = 식;`, gen~ History 차용)·`dt` · **식 소리** 노드(소리 스레드 AudioWorklet에서 식을 샘플마다 계산, eval 없음) · AI 관찰에 실제 파형(세기·반복 주기·반복성). Claude가 같은 계약으로 "주기 배가 혼돈 소리"를 쓰고 관찰로 고침 → W3. 앱에서 식 숫자 하나 고치면 실제 나가는 소리 높이가 바뀜(e2e). 임의 코드(JS·GLSL)는 CODE-NODE-Q 대기. 정본 `PD07_SOUND_LAW.md`.
- **2026-11-07 저녁, PD-06 첫 판 (같은 브랜치):** 한 작품 한 바퀴를 브라우저 화면 시험 하나로 이음 — AI가 만든 W2 열기 → 원본 보호 실험 B → 결과에서 3D 표면 고르기 → 법칙만 뜯고 상태 담기 → 고치기 → 표면 Energy를 AI 법칙 입력에 다시 이어 소리를 움직임 → A 그대로·B 소리 원인 확인 → 저장·다시 열기. PC 실기·로컬 AI 작품으로는 아직. 정본 `PD06_ONE_LOOP.md`.
- **2026-11-07 18시, PD-05 첫 조각 + 로컬 AI 실제 호출 (같은 브랜치):** 작업대 "어디에 다시 이을까"(잘린 입력 ← 지금 작품 출력, 조각 출력 → 지금 작품 입력) · 전체 작품에서 미리 돌려 보기 · 붙이고 잇기(실행 취소 한 번). 시연: 3D 표면 법칙을 뜯어 소리 변조에 이음 → 실제 Web Audio가 따름. 거짓 0 고침(상태 노드는 결과에 닿으면 그림에 안 이어도 돈다). 사용자 PC 로컬 AI(qwen3:4b) 실제 4판 기록 → `PD02_REAL_AI_MAKING.md`. 정본 `PD05_REASSEMBLE.md`.
- **2026-11-07 17시 반, PD-04 (같은 브랜치, 사용자 외출 중):** 뜯을 때 **어디서 자를지**(규칙 노드마다 조각 안/바깥 입력, 기본 안 자름) · **그 순간 상태 담기**(입자·3D 표면·발진기) · 라이브러리 "조각 펼쳐서 고치기" 작업대(조각만 돌려 값·식·잘린 입력·상태를 바꾸고 원래와 실제 출력 나란히) · "고친 대로 작품에 붙이기"(담은 상태에서 시작). 경계 궤적(잘린 입력을 원래 기록으로)은 아직. 정본 `PD04_TEAR_DEPENDENCY_CUT.md`.
- **2026-11-07 17시, PD-03 + 사용자 PC 첫 실행 (같은 브랜치):** 결과에서 3D 표면·껍질 위 입자를 **그리기와 같은 투영**으로 고르기(작품 1에서 입자가 엉뚱하게 잡히던 결함 고침) · 고른 형태의 원인(입력마다 이어진 노드·지금 값) · 지금 한 번만(밀기·누르기·끌어 돌리기 = 상태) vs 앞으로의 규칙(구조). **사용자 PC(Windows)에 새 판 제자리 갱신**: 작품 1 실제 GPU·실제 소리·표면 고르기 확인, 로컬 AI는 Ollama 미설치로 아직. 정본 `PD03_RESULT_PICK.md`.
- **2026-11-07 15시 반, PD-02 (같은 브랜치):** AI가 **노드 목록 밖 새 계산 법칙**을 식으로 쓰고(`code` 단계·이름), 앱이 제안을 **실제로 돌려 본 관찰**(결과에 닿나·숫자 깨짐·출력 범위)로 고치게 함 — 앱 안 AI 버튼·CLI `describe`/`propose` 공통. **실제 모델 실행**: Claude Opus 5.5가 CLI로 "이완 발화 법칙"을 발명 → 관찰을 읽고 한 번 고침 → 작품 W2(`W2-ai-fire-law.v3.json`), 앱에서 실제 3D·Web Audio로 확인. 앱 안 로컬 Ollama 경로는 이 환경에서 0회. 검사: 단위 730 · 화면 113 · 목록 954. 정본 `PD02_REAL_AI_MAKING.md`, 기록 `evidence/PD-02/`.
- **2026-11-07 15시, 마스터 플랜(PR #61) PD-00·PD-01 (Claude, 브랜치 `claude/pd-00-02-first-artwork`, PR #63 위):** **작품 1**(바람 → 입자 무리 → **실제 3D 표면** → 발진기 → 소리가 한 그래프·한 결과 바퀴) fixture + 시작 카드 "작품 1"·`?start=work1`. 새 노드 **3D 형태(실제 표면 계산)**: 꼭짓점마다 변위·속도 상태, 그래프의 바람·박동·입자 자리가 표면을 움직이고 출렁임이 발진기의 원인 — WebGL2로 그림(없으면 Canvas 2D). 결함 고침: 원인 찾기가 발진기 위쪽을 못 봄. 검사: 단위 720 · 화면 112(Chromium 1243) · 시험 목록 943. 바람은 아직 MOCK 신호, 3D 직접 만지기는 PD-03, 실제 AI는 PD-02. 정본 `PD00_PD01_FIRST_ARTWORK.md`.

- **2026-11-07 오전, "남은 모든 작업" (Claude, `cw/p3-p7`, PR #63):** WIN-BUILD(GitHub Windows가 묶고 exe를 켜서 시험 — Windows 전용 결함 4개 고침) · LIB-STORE-Q · PORT-TOKEN-Q · AI 적용 규칙(인터뷰 7라운드)·AI 구조 제안 화면 · 역발명 후보 화면 · 도구(스킬) 화면 · P8(상태 식·입자 관계 규칙·법칙 후보·결합 발진기 이식·끌기 조작기). 전체 검사: 단위 705 · 화면 109 · 데스크톱 51 · Python 60, 시험 목록 925. 정본 `P8_OPEN_RULES_CW800.md`. 남은 것은 사람·장치·승인이 필요한 것.

- **2026-11-07 오후, P6·P7 (Claude, `cw/p3-p7`):** P6 — 병합에 상태 경계 알림, 실제 입자에서 "이것만 가져오기", 다른 작품 이을 곳 후보, 매크로 vs 재사용 도구 스킬(초안→격리 시험→사람만 등록, 판 고정). P7 — 능력 목록 한 출처(TD/Blender/Max는 CLI에서 "모름"), AI 파티클 묶음이 실제 입자를 못 잡던 결함 고침, AI 구조 제안 계약(지어낸 ID 거절)·고치기 반복(가짜 답만 — 실제 모델 호출 없음), **식 노드**(자바스크립트 아닌 자체 식 언어, Inspector에서 고침, 실제 소리 조절이 바뀜). 임의 코드 노드는 CODE-NODE-Q 대기. 전체 검사: 단위 682 · 화면 104 · 데스크톱 42 · Python 60, 시험 목록 888. 정본 `P6_BRANCH_SKILL_CW600.md`·`P7_AI_MAKING_CW700.md`.

- **2026-11-07 낮, P5 (Claude, `cw/p3-p7`):** 결과의 실제 입자 고르기 → 만든 노드 · "지금 한 번만"(상태, 작품 그대로) vs "앞으로의 규칙"(구조) 분리 · 상태 경로 원인 다시 돌려 비교(근사) · 뜯은 조각의 Closure 계산·저장 · 상태 있는 작품 포착은 "근사"로 · 역발명 후보(실제로 돌림, 구별 불가 표시). 고친 결함: 입자 예제에서 바람의 원인 칸이 안 나옴, 상태 있는 작품을 "결정적 재생"이라 할 수 있었음. 전체 검사: 단위 663 · 화면 103 · 데스크톱 42 · Python 60, 시험 목록 868. 정본 `P5_CAPTURE_CLOSURE_CW500.md`.

- **2026-11-07 낮, 마스터 플랜 P3·P4 (Claude, 브랜치 `cw/p3-p7`, PR #62 위, push함):** 실제 입자 시뮬레이션 노드 + 예제 `?start=sim`(바람 → 입자 force → **입자 정렬도 → FM 변조**, 진짜 Web Audio 화면 시험) · 타입/상태/effect 계약 · 거짓 표시 2개(MOCK 아닌데 MOCK, 상태 거친 소리에 "그대로") 고침. P4: 시계 이름·짝 관측 바꾸기, Fast Path 폭주 시험·AI 없음 정적 검사, Shadow 준비→arm→commit(충돌·늦음 규칙, 모델만), 바깥 입력 원본 기록·재생, 입자 2000개 7.7→1.2ms(비트 동일). 실제 장치 수치 없음. 전체 검사: 단위 648 · 화면 102(Chromium 1243) · 데스크톱 42 · Python 60 통과, 시험 목록 852. 정본 `P3_UCR_SLICE_CW300.md`·`P4_TIME_LATENCY_CW400.md`.

- **2026-11-07 아침, 마스터 플랜 P0~P2 (Claude 다른 세션, 로컬 브랜치 `cw/p0-p2-from-loopd-9ed4b23`, loop-d 9ed4b230 위, push 안 함 — 패치로 사용자에게):** 기준 작품 2개(CW-007), 문서 진실성(CW-008), 증거 패킷 검사(CW-009), 결함 고침 — 명령이 저장 못 하는 작품을 만들던 것·한글 작품이 저장 뒤 안 열리던 것(CW-200), v2 겹침 이유(CW-202), 가져오기 같은 ID 다른 내용(CW-205), 답 없는 외부 실행 취소가 갇히던 것(CW-206), Mapper가 실제 소리를 조절하는데 "Mock"으로 보이던 것(CW-208). 설계만: 라이브러리 저장소(CW-204), 포트 신뢰(CW-207). 전체 검사: 단위 596 · 화면 100(Chromium 1243) · 데스크톱 42 · Python 60 통과, 시험 목록 798. 자세히는 `STATUS_REGISTRY.md` 맨 끝.

- **2026-11-07 새벽 밤샘(사용자 자는 동안, 전체 승인):** 찾아 고친 real-app 결함 — 구조 굶음(그림이 소켓을 늘 차지해 Blender 구조·값이 앱에 안 감 → 실행 취소가 안 되는 것처럼 보임), 옛 Blender가 포트를 쥐어 새 Blender가 안 붙음(넘겨받기), 타이머 그리기가 offscreen을 망가뜨려 그림이 까맘(따로 쓰기·까만 장 안 보냄), 픽셀 변환이 느려 초당 3장(numpy), TD 상수 채널 잇기가 영영 "보내는 중"(1초마다 따로 다시 보냄), 이어서 하기 뒤 시작 카드가 남음, 되돌린 뒤 안내 문구, Blender 5 register() 경고. 새로: TD 자동 연결(시작 파일), 꽂힌 것 없이도 TD로 보내기 칸, 제목 줄이 TD 안 Blender 합성을 말함, 잇기 받는 값이 없어지면 그렇다고 말함, Blender 그림 960폭. 시험: 다리 54개(+9), e2e +5(각각 옛 코드에서 실패 확인), 전체 `npm run check` 통과(중간 1회). 자세히는 `BUGFIX_PLAN_20261106.md` 6절.

- **real-app 3.1~3.2 발견(2026-11-06 저녁):** ① "이어서 하기"가 웬만하면 안 뜸 — 짐작 원인: 자동 저장(localStorage)을 Chromium이 디스크에 최대 약 5초 늦게 쓰는데 강제 종료가 그 사이에 오면 기록이 사라짐. **고침(미확인)**: `desktop/main.cjs`가 2초마다 `flushStorageData()` 호출 + 종료 직전 한 번. 새 실행본을 묶어 Windows에서 확인해야 함(지금 실행본엔 없음; 우회: 값을 바꾼 뒤 10초 기다렸다 닫기). ② 구조 화면에서 노드를 끌면 React Flow 경고 "not initialized"가 빨간 띠로 뜸(노드는 움직임, 반복) — 내 환경(Chromium)에서는 CPU를 12배 느리게 해도 재현 안 됨. **시도한 고침(미확인)**: `structure.tsx`가 라이브러리가 잰 노드 크기를 `onNodesChange`로 받아 다음 노드 목록에 되돌려 줌(경고 문구가 말하는 표준 방식). 구조 시험 17개 통과·타입/린트 깨끗. 새 실행본으로 Windows에서 확인 필요 — 안 나아지면 원인이 다른 것.

- **real-app 1.1·1.2에서 실제 TD가 잡아 준 결함 3개(브랜치 `claude/loop-d`):** ① 설치 스크립트가 TD에 없는 `chopexecDAT`를 썼음(→ `chopexecuteDAT`, CHOP 지정은 `chops`) — 가짜 TD가 같은 틀린 이름을 가져 못 잡음. ② Windows에서 접속 실패는 select의 "쓸 수 있음"이 아니라 예외 목록으로 와서, 앱보다 TD를 먼저 켜면 송신이 영영 멈춤(TD·Blender 둘 다 고침, 3초 뒤 버리고 재시도). ③ `saveByteArray(".jpg", 0.75)`는 실제 TD에서 0바이트 — `quality=` 이름을 붙여야 함 → 앱이 빈 그림을 "잘못된 데이터"로 끊어 MOCK에서 안 바뀜. 가짜 TD를 진짜와 같게 고쳐 loopback이 이제 이 결함을 잡음(구 코드 실패 확인). ②는 Linux 시험으로 재현 불가(Windows 전용) — real-app 확인만 가능.

- **Q-14·Q-27 5항 동등성 시험(브랜치 `claude/loop-d`, loop-c 3d1ccd8 위):** `app/tools/equivalence.test.ts` — 같은 작품·같은 명령을 문서 저장소(사람 조작 길)·CLI·AI 제안 세 길로 넣어 12명령 모두 결과 문서가 글자까지 같고, 저장소·AI 길은 되돌리면 처음으로 돌아오며(AI는 origin 'ai' 한 항목), 틀린 명령 5가지는 세 길 모두 같은 오류 코드로 거절·무변경임을 확인. 발견: CLI에는 되돌리기 명령이 없다 — 원래 파일을 덮지 않는 것이 그 역할(기록). 등급: unit/CLI, 실제 앱 아님. 이 환경엔 Playwright 브라우저가 없어 e2e와 `test-inventory --update`는 못 돌림(unit 520 통과, typecheck 통과) — 사용자 PC 또는 브라우저 있는 환경에서 전체 `npm run check` 필요.

## 2026-11-06: Q-16 진짜 Web Audio로 소리 공식 확인 (Claude, `claude/loop-c`, AUDIO-REAL-01)
- 읽은 원문(READ-STAGE-01): 감사 Q-16 전문 · REAL-AUDIO-01·AUDIO-MIX-Q 결정 원문 · `audio-engine.ts`·`fm.ts`·기존 시험 전문.
- 전에는 가짜 Web Audio로 "설정한 값"만 봤음. 이제 Chromium의 진짜 Web Audio(OfflineAudioContext)로 우리 엔진 코드가 만든 소리를 그려 파형을 잼: FM 옆띠가 Chowning 공식(Bessel J_k)대로 나오는지(2% 안), 클리핑·NaN·끄기·섞기. 설치 없음(화면 시험의 Chromium). 일부러 망가뜨린 2가지(변조 깊이 30% 틀림·잠깐 끄기 무시) 잡음.

## 2026-11-06: Q-18 외부 식 안전 목록 (Claude, `claude/loop-c`, EXPR-SAFE-01)
- 읽은 원문(READ-STAGE-01): 감사 Q-18 전문 · DECISIONS_CURRENT TD-WRITE(식 기본 잠금) · `touchdesigner_setup.py` 꽂기·여기서부터 다시·답 · `connections.cjs` tdPlug·tdBranch · `blender_bridge.py` 드라이버(앱에서 다시 만들지 않음 확인).
- 찾은 구멍: 여기서부터 다시는 앱 기록의 식을 검사 없이 TD 복사본에 넣었음(꽂기만 거부 목록 검사). 사용자 결정 TD-EXPR-Q "값으로 넣고 알리기". TD 안 ast 안전 목록으로 꽂기·다시 둘 다, 목록 밖은 그때 값 + 이름 알림. 검사 중 작은 식이 TD를 멈추게 하는 모양(`9**9**9` 등)도 찾아 막음. 일부러 망가뜨린 2가지 잡음.

## 2026-11-06: Q-20 하나씩 꺼 보기 (Claude, `claude/loop-c`, CAUSE-PROBE-01)
- 읽은 원문(READ-STAGE-01): 감사 Q-20 전문 · `VISUAL01_A_DESIGN.md` 전문 · `UX_V0_SPEC.md` 전문 · 인터뷰 3라운드 · CURRENT_STATE 패킷 19(Q-20 Inspector).
- 설계 비교: TD 픽셀 → 원인 OP 짐작(돌리기 같은 단계가 위치를 바꿔 약한 추정, VISUAL-01 A도 하지 않기로 함) vs 우리 소리 엔진에서 실제로 꺼 보기(계산이라 진짜 원인) → 후자. Inspector: 빼면 소리 조절이 몇 % 달라지는지(계산) + "잠깐 꺼 보기"(작품은 그대로, 결과 화면에 숨기지 않음). 감사의 시험 기준대로 원인을 알고 만든 구조에서 정확히 가리키는지 단위 시험(세기 0인 줄은 0%, 세기를 올리면 실제 기여 비율). 화면 확인(꺼 보면 실제 변조 지수 0.00).

## 2026-11-06: Q-12 랜덤이 안 도는 고리 후보도 남김 (Claude, `claude/loop-c`, RANDOM-BROKEN-01)
- 사용자 결정 RANDOM-BROKEN-Q "가끔 남기기". 자라난 그물에 가끔 진짜 0-지연 고리 하나(맨 마지막 난수 — 같은 seed의 나머지는 전과 같음). 처음 만든 것은 10개 중 8개가 고리가 아니었음(되돌아가는 곳이 위쪽이 아님) → 시험이 잡음, Delay 없이 닿는 Mapper로만 고르게 고침. 고리가 지나는 연결은 모두 막힘(판정 규칙) — 그 때문에 계산되지 않는 노드는 "장식"이 아니라 "막힘"으로 시험이 구분. 시작 설명·이름에 밝힘, 화면 확인. `?seed=N`으로 같은 랜덤 다시 보기.

## 2026-11-06: Q-12 Delay 없는 고리를 정직하게 (Claude, `claude/loop-c`, LOOP-FIX-01)
- 읽은 원문(READ-STAGE-01): 감사 Q-12 전문 · Issue #40 1절·LOOP-01·CUT-02 · DECISION_REQUESTS MODEL-20261031 승인 (2) · `loop/start.ts` · `loop/control-graph.ts`.
- 찾은 결함: 구조 판정은 0-지연 고리를 "막힘"이라 하는데 실제 소리는 같은 순간을 64단계 몰래 펼쳐 값을 지어냈고, 더하기 입력 고리·갈라졌다 만나는 그물이면 계산이 지수로 커져 멈출 수 있었음(시험에서 60초 넘게 멈춤 확인). 고침: 막힌 연결은 소리도 안 읽음 + 같은 (노드, 시각) 한 번만 계산. 구조 화면: 연결 ID 대신 노드 이름 + 사람 말 이유 + "Delay 넣어 풀기"(한 거래, 실행 취소 한 번). 자동으로 고치지 않음. 화면 확인(새 Delay가 겹치지 않게 배치).
- 시험 고침: 처음 쓴 사다리 시험이 없는 연결 이름을 끊어 사다리가 계산되지 않았음 → 이어짐을 확인하고 값까지 맞춤. 일부러 망가뜨린 2가지(막힌 연결 읽기·메모 끄기) 모두 잡음.

## 2026-11-06: Q-15 잇기 지연 첫 조각 (Claude, `claude/loop-c`, LAT-STAGE-01)
- 읽은 원문(READ-STAGE-01): 감사 Q-15 · archive 결정 로그 RT-01/DL-068 · TIME-01/DL-069 · LAT-01/DL-070 · PERF-01/DL-071 · archive 18·20 전문 · Issue #40 LOOP-01.
- TD 값 → Blender 잇기의 구간별 지연 예산을 `LIMITS.md`에(근거 등급을 칸마다). Blender 다리가 값이 흐르는 동안 10ms마다 확인(전 50ms) — loopback에서 p50 25~28ms → 6~7ms로 측정. 처음 잰 방법은 "보인 값만" 재서 기다림이 숨었음(50ms가 더 빨라 보임) → 보낸 값마다 "그 값이나 더 새 값이 들어간 때"로 고쳐 잼. 다시 그리기 요청은 50ms 그대로(그리기 늘지 않음). 진짜 Blender CPU는 확인 목록 2.10.

## 2026-11-06: Q-08 매체 다리 계약 (Claude, `claude/loop-c`, MEDIA-CONTRACT-01)
- 이미 도는 Blender → TD 그림 길의 규약을 `LIMITS.md` "매체 다리 계약"에 한곳으로(새 엔진 없음). 끝에서 끝까지 loopback 시험 새로: 줄 순서가 TD from_blender까지 그대로, Blender 화면 크기를 바꾸면 TD도 새 크기, 끄기/켜기, 데스크톱을 껐다 켜면 다시 붙음. TD 쪽 fake-sdk 3개: 진짜 numpy로 Script TOP 콜백 실행(모양·줄 순서·FLIP_ROWS 스위치), 틀린 그림은 버리고 마지막 좋은 그림 유지, 밀린 그림 중 가장 새 것만. 일부러 망가뜨린 3가지(끄기 무시·FLIP 기본값 뒤집기·밀린 그림 모두 쿡)를 모두 잡음. 진짜 방향·색은 확인 목록 2.8·2.9.

## 2026-11-06 아침: Q-12 자라난 그물 (Claude, `claude/loop-c`, GROWN-01)
- "구조부터 랜덤"이 정해 둔 네 모양 밖으로: 노드 수·종류·연결이 매번 다른 조절 그물(사용자 16라운드 "노드와 연결 자체가 매번 다름"). 지금 계산되는 노드만 써서 만든 것은 전부 실제 소리에 닿음 — 시험이 "되먹임 고리만 돌고 소리에 안 닿는 섬"을 실제로 잡아 고침. 화면 확인(겹침 없게 배치).

## 2026-11-06 아침: 시험 빈 곳 셋 채움 (Claude, `claude/loop-c`)
- M2(기록이 결과 빠르기를 담는지) e2e 확인 추가 · Max 수신 스크립트 시험(fake-sdk + 진짜 데스크톱 UDP) · TD "여기서부터 다시"(copyOPs) 시험. 셋 다 일부러 넣은 결함을 잡는 것 확인. 상세 `DEV_CHECKS.md` §5·§10.

## 2026-11-06 아침: BIND-EDIT-01 채우기 고르기 (Claude, `claude/loop-c`)
- 라이브러리 TD 조각의 바깥 입력을 무엇으로 채울지 사람이 고름(BIND-01 "자동 설정 → 펼쳐 수정") → TD 꽂기에 그대로, 되돌리기·다시 실행도 같은 채우기. TD 스크립트·데스크톱이 우리 출력 줄(그림이 자기를 읽는 고리)은 거절. Python 시험은 이제 SyntaxWarning도 실패로(스크립트 안 이스케이프 실수를 실제로 잡음).

## 2026-11-06 아침: Q-10 외부 조각을 Closure로 보기 (Claude, `claude/loop-c`, EXT-CLOSURE-01)
- 시작 때 철학·결정 전문 다시 읽음(PHILOSOPHY-OPS-01 보강), PR #49·#51 main 병합(사용자 승인).
- 라이브러리 외부 조각에 CUT-01 정밀화의 Interface·Bindings·Lineage와 편집/실행/재현 3단계를 보여 줌(새 저장소·엔진 없이 같은 조각을 읽는 방법). 뜯을 때 계보(원래 경로·내용 지문)를 저장 — 옛 조각도 그대로 열림. 재현은 측정 전엔 "확인 안 됨"으로만.
- 남은 것은 등록부 Q-10 줄. 검사 중 찾은 것: 제어 시계에서 느림 알림이 거짓으로 뜸 → 현실 시간 시험 8개는 시계를 깔지 않게(`DEV_CHECKS.md` §10).

## 2026-11-05 밤: 개발·검증 속도 3차 (Claude, `claude/loop-c`) — 상세·측정 `DEV_CHECKS.md` §10~14
- VCLOCK-01 화면 시험 제어 시계: 화면 시험 252 → 215초, 전체 check 297 → 237–247초. 일부러 넣은 결함 4가지에서 현실 시간과 같거나 더 잡음. 소리·빈도·fps·성능·외부 연결은 현실 시간 그대로.
- QUICK-TIER-01 빠른 단계: 고치는 중 약 4분 30초 → 40–66초(화면 핵심 @core 13개). 체크포인트·PR 전체는 그대로.
- 단위 보강(숨기기 규칙 4개), 화면 시험 구조 분석(페이지 나눠 쓰기는 격리를 잃어 안 함), CHECK-ONCE-01·AI-CONTEXT-01(같은 내용 다시 검사 안 함, since.ts).
- 찾은 빈 곳: 기록이 결과 빠르기를 담는지 확인하는 시험 없음(M2) → TASKS.

## 2026-11-05 밤: 검사·문서 체계 최적화 2차 (Claude, `claude/loop-c`) — 상세·측정 `DEV_CHECKS.md` §5~8
- ① TEST-GRADES-01: TD·Blender 스크립트 시험을 저장소·CI에(fake-sdk 21 · loopback 2), 등급 구분. 찾은 결함: 거절된 TD 꽂기가 빈 `/cw_plugged`를 남김 → 고침.
- ② DOC-MAP-01: 문서 지도(`README.md`) — 정보 종류별 정본·문서 역할·충돌 순서. 이 파일·TASKS의 옛 부분은 `history/`로 그대로.
- ③ WAIT-COND-01: 화면 시험 고정 기다림 56곳 → 앱 시간·조건 기다림(51곳), 이유 있는 5곳은 남김. 3번 모두 76/76, 시간은 거의 같음.
- ④ E2E-SELECT-REVIEW: 바뀐 곳만 화면 시험은 재 보니 골라도 82%·파일 단위는 안전하지 않음 → 쓰지 않음, 측정 도구만 남김.
- ⑤ WIN-BUILD-REVIEW: 권장 = 손으로 시작하는 Windows 묶기·켜 보기 작업 — 사용자 승인 대기(WIN-BUILD-Q).
- 전체 `npm run check` 297초, 시험 610개(단위 479 · 화면 76 · 데스크톱·loopback 34 · 스크립트 21) 모두 통과.

## 최신 — 2026-11-05 밤: 검사·기록 체계 최적화 (Claude, `claude/loop-c`) — 상세·측정 `DEV_CHECKS.md`
- 검증 범위 그대로(단위 478·화면 76, `test-inventory.json` 554개가 지킴 — 빠지면 검사 실패). 전체 `npm run check` 약 383초 → **288초**. 단위 44–50초 → 32–33초(로직은 Node 환경), 화면 326초 → 247–250초(실제 빌드에서, 3번 모두 통과).
- 화면 시험 병렬은 **안 씀**(2코어에서 약 10%, 3번 중 1번 시간에 민감한 시험 실패).
- 고치는 중 보조 `npm run check:changed`(시험 하나 3초), push 전 전체·PR CI 전체는 필수 그대로. CI 브라우저 캐시.
- 문서: 커밋 번호 손 기록·"docs: 커밋 번호" 추가 커밋 없앰(`node app/tools/where.ts <ID>`).

## 최신 — 2026-11-05: UCR-FORMAT-Q(승인: 진행) — 저장 형식 v3, 외부 잇기가 작품 구조의 노드·연결 (Claude, `claude/loop-c`)
- TD → Blender 잇기 하나 = **TD 채널 노드 → 잇기 노드(앱 중계) → Blender 값 노드**가 작품 구조 안에. 소리·그림 노드와 같은 그래프 → 실행 취소·버전·합치기·잡기·CLI·plan이 잇기를 같은 대상으로 다룸(감사 Q-07 근본). 구조 화면에서 바로 보임. 상세 `UCR_DESIGN_01.md` 7절.
- 옛 v2 파일은 열 때 옮김(원래 파일 그대로, 저장하면 v3). AI 잇기 제안의 허용 범위는 같은 명령을 미리 해 본 쓰기 목록으로(그래프 노드까지).
- ASSUMPTION: Blender 화면 → TD 켜기/끄기·겹쳐 보기는 그래프 밖 `pictures` 칸. 장면 붙이기는 잇기 노드를 붙이지 않음.
- 고침: 다른 작품을 열면 구조 화면이 새 구조에 맞춰 다시 맞춤.
- 첫 자동 CI(PR #52) 통과.

## 최신 — 2026-11-05: EXT-ADOPT-Q(승인: 값만) — TD·Blender 복사본 값을 원래로 + Draft PR #52 (Claude, `claude/loop-c`)
- 버전 나무의 TD·Blender 복사본마다 **"원래로 가져오기…"**: 복사본을 만든 순간의 값과 지금 원래 값이 다른 **고정 값**(숫자·켜기/끄기)만 목록(식·글·한쪽에만 있는 단계는 빼고), 고른 것만 원래 OP·물체로. 값 바꾸기(A3)와 같은 길 — 바꾸기 전 값 = expect(그사이 바뀌었으면 거절), 적용 확인을 받아야 기록, 앱 실행 취소로 값마다 되돌림. 단계·물체 더하기·빼기는 하지 않음.
- ASSUMPTION: 복사본 쪽 값은 "만든 순간 기록"을 씀(그 뒤 TD에서 복사본을 손으로 고쳤다면 앱은 모름 — 화면 문구에 "복사본을 만든 순간의 값"이라고 표시).
- Draft PR #52(`claude/loop-c` → main, **병합 금지**) 열어 CI 자동 검사가 돌게 함.
- 검증: 단위(adoptableChanges) · e2e(순간 3·지금 10 → Rotate만 골라 원래로 = {value:3, expect:10, confirm} → 실행 취소 = {value:10, expect:3}).

## 최신 — 2026-11-05 16:3x: 사용자 승인 3건 + CI 자동 실행 (Claude, `claude/loop-c`)
- 승인(이 세션 선택 응답): **CI-AUTO-Q = PR·main만 자동** · **UCR-FORMAT-Q = 진행**(저장 형식 v3) · **EXT-ADOPT-Q = 값만 허락**. 기록: `DECISIONS_CURRENT.md`·`DECISION_REQUESTS.md`·`STATUS_REGISTRY.md`.
- `.github/workflows/check.yml`: pull_request + main push에 자동(같은 브랜치의 앞 실행은 취소해 사용 시간 절약), 손으로도 가능. 이 브랜치는 PR이 열려 있지 않아 아직 자동으로 돈 적 없음.

## 최신 — 2026-11-05: 코드 품질 — React 경고 2개 고침 (Claude, `claude/loop-c`)
- 렌더 중에 ref를 쓰던 곳(App: 늦게 끝난 파일 열기 비교값) → 레이아웃 효과로. Inspector 값 칸이 효과 안에서 상태를 다시 맞추던 것 → 렌더 중에 맞춤(한 번 더 그리기 없음, 잠깐 옛 값이 보이는 일 없음). oxlint 경고 11 → 9(남은 것: 빠른 새로고침 경고 5, 의존성 3, 요청 처리 효과 1 — 동작 위험 낮음).

## 최신 — 2026-11-05: 품질 감사 패킷 25 — Q-16 실제 소리 엔진 튼튼하게 + 첫 시험 (Claude, `claude/loop-c`)
- Web Audio는 NaN·무한 값을 받으면 예외를 던져 **결과 화면 계산 전체(소리·TD 신호)가 멈출 수 있었음** → 엔진 입구에서 막음(그 목소리만 조용히, 다른 목소리는 계속). 지금 계산 경로는 이미 값을 자르지만 엔진이 입력을 믿지 않게.
- 결과 화면 한 바퀴에서 예외가 나면 rAF 고리가 말없이 끊겨 그림·소리 조절·TD 신호가 모두 멈췄음 → 그 바퀴만 건너뛰고 계속 돌며 **"결과 계산 중 오류가 나서 이 바퀴는 건너뛰었어요: …"**를 보임(같은 오류는 한 번만, 없어지면 사라짐). e2e: 보내는 쪽이 예외를 던져도 바람이 계속 바뀜.
- 소리 엔진의 첫 시험(가짜 Web Audio, NaN이면 진짜처럼 예외): 목소리 n개 = 각 1/√n 세기 · 이것만 듣기·끄기 · 사라진 목소리 닫힘 · NaN·무한에도 안 멈춤 · 음량 상한. 실제 스피커·스펙트럼·xrun 측정은 실제 장치에서(남음).

## 최신 — 2026-11-05: 품질 감사 패킷 24 — Q-09 실제 프로그램 확인 목록 (Claude, `claude/loop-c`)
- `docs/working/REAL_APP_CHECKLIST.md`: Windows에서 TD·Blender·앱만으로 지나갈 24칸(설치 → 화면 → 값 바꾸기·실행 취소 → 그사이 바뀐 값 거절 → 결과 불명 → 꽂기·복사본 → 실제 소리 신호 → 잇기·재연결 → 복구·버전·라이브러리). 칸마다 된다/안 된다/못 해 봄만 적어 Issue #7에 붙이면 시험 등급을 real-app으로 올리고 안 된 칸을 고침. 메시지 글은 스크립트·앱의 실제 글과 맞춰 둠.

## 최신 — 2026-11-05: 품질 감사 패킷 23 — Q-05/Q-29 라이브러리 파일로 내보내기·가져오기 (Claude, `claude/loop-c`)
- 라이브러리(잡은 것·외부 조각)는 이 컴퓨터 저장소에만 있어 백업·다른 컴퓨터로 옮기기가 불가능했음 → 라이브러리 판에 **파일로 내보내기 / 파일에서 가져오기**. 가져오기는 지금 것을 덮지 않고 더하기만, 같은 ID는 건너뜀, 읽을 때와 같은 엄격한 검사로 깨진 항목은 빼고 개수 알림, 상한(200개)을 넘는 것은 넣지 않고 알림, 종류 표시가 없는 파일은 거절, 16MB 상한. 가져온 뒤 "되돌리기"로 이전 라이브러리로.
- 검증: 단위(library.test.ts) · e2e(잡기 → 내보내기 → 지우기 → 가져오기로 되살림 → 다시 가져오면 건너뜀).
- 남은 것(Q-05 근본): 데이터베이스·자산 저장소·버전 이전(마이그레이션).

## 최신 — 2026-11-05: 품질 감사 패킷 22 — Q-03 확장: 버전(실험 갈래)도 잃지 않기 (Claude, `claude/loop-c`)
- 전에는 앱을 다시 켜거나 갑자기 꺼지면 **버전 나무(실험 갈래)가 모두 사라졌음**(작품 파일에도 안 들어감). 이제 버전마다 갈라질 때 작품 + 지금 작품을 이 컴퓨터에 자동 저장(`cw.autosave.versions.v1`, 최근 32개, 넘으면 알림), 다시 켜서 "이어서 하기"하면 버전도 되살아남(원래 작품을 보는 채로, B 실험·나무에서 고름).
- 안전: 복구 질문에 답하기 전에는 남은 버전 기록을 덮지 않음 · 작품 id가 같을 때만 붙음(다른 작품에 잘못 붙지 않게) · 다른 작품으로 바꾸기 전에는 깨끗한 작품이어도 버전을 "직전 작업" 쪽으로 옮김 · 깨진 버전은 빼고 개수를 알림.
- ASSUMPTION: 버전 안의 실행 취소 기록은 저장하지 않음(되살린 버전은 그 버전의 지금 상태에서 시작). 버전은 여전히 작품 파일에 들어가지 않음.
- 검증: 단위(recovery.test.ts 같은 작품만·깨진 것·상한·직전) · e2e(실험 만들기 → 값 바꿈 → 다시 켬 → 이어서 하기 → 원래 0.15 / 버전 0.9).

## 최신 — 2026-11-05: 품질 감사 패킷 21 — Q-13·Q-14 할 수 있는 것 알려 주기 (Claude, `claude/loop-c`)
- `model/commands.ts` `OP_HELP`: 모든 명령의 인자·하는 일(Record라 새 명령에 설명이 빠지면 빌드 실패). CLI `node tools/cw.ts capabilities [--json]`: 명령·실행자·상한·안전 범위 — AI가 먼저 읽고 `apply`로 같은 명령을 씀.
- `EXT-ADOPT-Q` 기록(TD·Blender 복사본 값 → 원래 OP, 지금은 안전장치상 하지 않음).

## 최신 — 2026-11-05: 품질 감사 패킷 20 — Q-11 합치기에서 말없이 빠지던 것 (Claude, `claude/loop-c`)
- 버전 → 원래 작품 합치기(pull 병합)가 노드·값·연결만 보고 **노드 이름, TD → Blender 잇기(더함·바꿈·뺌), 화면 합성 방식, Blender 화면 → TD 켜기/끄기**는 말없이 두고 왔음. 이제 같은 3-way 규칙으로 목록에 보임(버전에서만 바뀜 = 골라짐, 둘 다 바뀜 = 충돌·기본 원래 유지, 같은 ID 새로 생김 = 가져오지 않음). 잇기 바꿈은 버전에서 바뀐 칸만 가져옴. 실행 취소 1번 그대로.
- 검증: 단위(merge.test.ts 잇기·이름·합성·Blender→TD·충돌) · e2e pull 병합(이름도 합쳐짐).
- 남은 것(Q-11 근본): TD·Blender 복사본에서 원래 프로그램으로 부분 채택 — 원래 OP를 바꾸는 일이라 TD-WRITE 안전장치(원래는 안 건드림)와 부딪힘 → 사용자 결정 없이는 하지 않음.

## 최신 — 2026-11-05: 품질 감사 패킷 19 — Q-20 Inspector에 "읽는 곳 · 결과까지" (Claude, `claude/loop-c`)
- 구조에서 노드를 고르면 Inspector에 **읽는 곳**(실제 소리·MOCK 그림·TD·Blender, 이유)과 **결과까지** 가장 짧은 연결 길(예: Mapper → Audio FM (Mock) → Result). 연결을 끊으면 바로 바뀜. 계산은 `plan`(구조 표시·CLI와 같은 답).
- 고침: Inspector가 모든 노드를 "· Mock"으로만 보여 실제 소리를 내는 노드도 MOCK처럼 보였음 → "Mock 노드"(노드 표시)와 실제로 읽는 곳을 따로.
- 남은 것(Q-20 근본): TD·Blender 화면의 픽셀을 눌러 원인 OP를 찾는 것은 아직 없음 — 외부 구조 보기·단계 그림으로만.

## 최신 — 2026-11-05: 품질 감사 패킷 18 — Q-25 같은 책임 정리 + 개념 지도 (Claude, `claude/loop-c`)
- `docs/working/CONCEPT_MAP.md`: 핵심 개념마다 정본 한 곳, 두 곳에 있던 책임(정리함/남음), 새 기능 점검 질문 5개.
- 정리: Mapper 세기 식을 MOCK 그림과 실제 소리가 같은 `mapperGain` 하나로 · 고정 이름 옛 소리 함수(`fmSettings`·`fmReachesResult`·`resultProducer`, 시험만 쓰던 것) 지움. 동작 변화 없음(시험 그대로 통과).

## 최신 — 2026-11-05: 품질 감사 패킷 17 — Q-23 성능을 재고 문제일 때 보이기 (Claude, `claude/loop-c`)
- TD·Blender 화면: 앞 장을 아직 풀고 있어 **버린 장(초당)**·깨진 장·**앱 안 지연**(받은 뒤 그릴 때까지, 최근 120장 p95)을 잼. 상태 줄에 버림이 있을 때·지연이 50ms 넘을 때만 표시(전에는 버린 장을 말없이 셌음 — 세지도 않았음). 프로그램 → 앱 전송 지연은 보낸 시각이 없어 알 수 없음(정직하게 "앱 안"만).
- 결과 화면 한 바퀴 시간(최근 300바퀴 p50/p95, 50ms 넘는 바퀴): 느리면 **"결과 계산이 느려요 … 소리 조절·TD로 보내는 값도 그만큼 늦게 바뀌어요"**. 평소엔 숨김.
- Q-21 접근성: 소리 표시(매 프레임 바뀜)·TD/Blender 상태 줄·TD로 보내기 상태(초당 4번)는 화면 읽기 프로그램이 계속 읽던 상태 → 숫자는 읽지 않고(aria-live off) 상태가 바뀔 때만 따로 알림, 느림 알림은 한 번만(숫자는 title).
- 검증: 단위(버린 장·지연·바퀴 시간) · e2e(바퀴마다 70ms 막으면 표시). 장시간(1/8/24시간)·GPU·메모리 측정은 실제 Windows에서(남음).

## 최신 — 2026-11-05: 품질 감사 패킷 16 — Q-12 구조 모양이 다른 랜덤 (Claude, `claude/loop-c`)
- "구조부터 랜덤 생성"이 이제 값·단계 수뿐 아니라 **인과 모양**도 고름(취향으로 거르지 않음): 이어진 줄(전과 같음) · **갈라진 조절**(소리만 자기 Mapper) · **두 바람 더하기**(두 번째 센서를 소리 조절에 control-sum으로) · **되먹임**(Mapper 출력이 Delay를 지나 자기 입력으로). 실제 소리가 모두 연결대로 계산(패킷 14) — 장식 구조를 만들지 않으려고 소리가 없는 작품에는 새 모양을 만들지 않음(시험이 잡아냄). 시작 카드에 모양 이름 표시.
- 같은 seed의 기존 값은 그대로(모양은 따로 된 난수열). 300개 seed 모두 구조 검사·실행 판정·파일 왕복 통과.
- 남은 것(Q-12 근본): 서로 다른 알고리즘·원리 자체를 만드는 급진 탐색, 의도 중심 발전과 정책 분리 — AI 전문 제작(Q-13)과 함께.

## 최신 — 2026-11-05: 품질 감사 패킷 15 — Q-26 차용·라이선스 기록 (Claude, `claude/loop-c`)
- `docs/working/BORROWING_LEDGER.md`: 앱에 묶이는 라이브러리 19개(MIT·ISC·BSD-3) · 생각만 빌린 것(Chowning FM, Web Audio, mulberry32, diff3, OSC) · 외부 프로그램 스크립트의 위험.
- **발견**: Blender 공식 안내상 bpy를 쓰는 스크립트(`blender_bridge.py`)는 공개할 때 GPL 호환 라이선스여야 함 → **LICENSE-BLENDER-Q**(배포 전 결정) 요청. 저장소에 LICENSE 파일 없음.
- `app/tools/notices.ts`: 제3자 고지 글 만들기(출력만, 파일 안 씀), 시험으로 직접 의존 전부·라이선스 글 있음 확인. 패키지에 넣는 것은 배포 전 할 일.

## 최신 — 2026-11-05: 품질 감사 패킷 14 — Q-06 실제 소리의 조절을 연결대로 계산 (Claude, `claude/loop-c`)
- 전에는 실제 소리가 mod 입력에 **바로** 이어진 Mapper 하나와 고정 이름 센서만 읽어서, 사이에 끼운 Mapper·Delay(랜덤 시작이 만드는 것 포함)나 새로 붙인 센서는 구조에만 있고 소리에는 반영되지 않았음.
- 이제 `app/src/loop/control-graph.ts`가 mod 입력에서 위쪽으로 연결을 따라 계산: 센서(그 노드의 Seed·Rate 바람) → Mapper(곱하기) → Delay(그만큼 전 시각) …, control-sum 포트는 더함, 되먹임은 64단계까지. 계산 못 하는 종류는 0 + 이유(구조 화면 "결과에 아직 반영 안 됨"에 그 이유). **예제 작품의 소리는 전과 똑같음**(시험으로 확인).
- ASSUMPTION(노드 뜻, v0 MOCK 노드 의미를 그대로 옮김): Mapper = 입력 × clamp(Amount+Offset,0,1) × (1−0.5×Smoothing), Delay 1틱 = 1/30초.
- plan(구조 표시·CLI)도 같은 규칙 → 끼운 단계·센서가 "실제 소리"로 보임. MOCK 그림은 여전히 고정 이름(A6에서 제거).
- 검증: 단위(control-graph.test.ts: 예제 같은 값·끼운 Mapper·Delay·새 센서·모르는 종류·되먹임) · 기존 fm/plan/coverage 시험 갱신.

## 최신 — 2026-11-05: 품질 감사 패킷 13 — Q-10 외부 조각에 담긴 것·안 담긴 것 (Claude, `claude/loop-c`)
- 라이브러리의 외부 조각마다 **"담긴 것 · 안 담긴 것"**(평소 접힘): 담긴 것(단계·바꾼 값·식·안쪽 연결), 안 담긴 것(TD: 실행 중 상태·기본값과 같은 값·DAT 안 글 / Blender: 메시 모양·재질·키, 값 80개·식 512자 상한, 작은 그림 없음), 밖에 기대는 곳(밖에서 들어오던 입력 — 꽂으면 원래 자리 단계를 그대로 읽음, 식이 가리키던 밖의 단계). 조각은 공개 API로 읽은 구조 스냅숏이지 완전한 원본(Closure)이 아님을 숨기지 않음(포착의 Q-04와 같은 생각). 실제 Closure(상태·효과·계보)는 CAPTURE-CLOSURE-01로 남음.
- 검증: 단위(external-fragment.test.ts) · e2e A2 뜯기(접힘 → 열면 내용) · 화면 확인.

## 최신 — 2026-11-05: 품질 감사 패킷 12 — UCR-SLICE-01 두 실제 출력이 같은 구조를 따름 (Claude, `claude/loop-c`)
- TD로 보낼 신호에 **"실제 소리 변조 지수"**(`/cw/sound`, 0~20) 추가: 앱의 실제 소리(Web Audio)가 지금 쓰는 값 그대로 — 결과에 이어진 첫 FM 소리(plan/fmVoices 같은 규칙), Mapper·바람·꽂기 반영. 결과에 이어진 FM 소리가 없으면 보내지 않음(지어내지 않음). 데스크톱·TD 설치 스크립트(Constant CHOP `sound`)·앱 세 곳 같은 범위.
- "소리 FM 세기"(`/cw/fm`)도 고정 노드 이름이 아니라 결과에 이어진 첫 FM 소리에서.
- **고침(Q-06)**: 구조 화면을 보는 동안 결과 계산이 멈춰 있었음 → 구조를 고쳐도 듣는 소리·TD 값이 결과 화면으로 돌아올 때까지 안 바뀌었음. 이제 실제 출력이 이어지는 결과 화면은 보이지 않을 때도 계산을 계속(그림만 안 그림).
- **CLI `apply`**(Q-14): `node tools/cw.ts apply <작품.json> <바꿀것.json> [--out 새.json]` — 앱의 실행 취소 1번 단위(Transaction)를 앱과 같은 `executeTransaction`으로. `--out` 없으면 미리 해 보기만, 있으면 새 파일로(원래 파일·이미 있는 파일에는 안 씀). 하나라도 틀리면 아무것도 안 바뀜(오류 코드 앱과 같음).
- 검증: e2e(구조에서 Mapper Amount 0 → TD 값 0 · 소리 → 결과 연결 끊기 → TD로 소리 채널 안 보냄 + 소리 조용) · 데스크톱 32(20 넘으면 거절) · 가짜 TD에서 진짜 수신 콜백(7.5 받음, 20.5 무시)·설치 스크립트 엄격 실행. 실제 TD는 아직.

## 최신 — 2026-11-05: 품질 감사 패킷 11 — UCR-DESIGN-01 1단계(읽기 통합) · CLI · 상한 알림 (Claude, `claude/loop-c`)
- **`plan(작품)`** (`app/src/loop/plan.ts`): 노드 그래프 + 외부 잇기(TD 채널 → Blender 값, Blender 화면 → TD)를 하나의 인과 그래프로 펼치고, 노드마다 **실제로 읽는 실행자**(실제 소리 web-audio · MOCK 그림 · TD · Blender · 결과)와 이유를 붙임. 구조 화면의 "결과에 아직 반영 안 됨"이 이 함수에서 나옴(손 목록 제거). 목소리 상한 8개를 넘는 소리 노드는 이제 "반영 안 됨 + 이유". 저장 형식은 그대로.
- **CLI** `app/tools/cw.ts check|plan <작품.json> [--json]`(읽기 전용, 앱과 같은 함수, 끝 코드 0/1/2). Node 22 그대로 실행(설치 없음).
- 설계 제안 `UCR_DESIGN_01.md`: 2단계(저장 형식 v3에서 외부 잇기를 그래프 노드로)는 **UCR-FORMAT-Q 사용자 승인 대기**. MOCK 그림은 연결대로 고치지 않고 A6에서 지움.
- Q-29: 태그를 상한 때문에 줄이면 알림, 이름·폴더 칸은 상한 길이에서 막힘.
- 상태 색인 `STATUS_REGISTRY.md`(Q-28/Q-19), 상한 목록 `LIMITS.md`(Q-29).

## 최신 — 2026-11-05: 품질 감사 패킷 9·10 — Q-01 전제 조건(expect) · Q-05 깨진 라이브러리 보관 (Claude, `claude/loop-c`)
- **Q-01 전제 조건**: 앱이 TD·Blender 값을 바꿀 때 "앱이 본 값"(`expect`)을 함께 보냄. 프로그램 쪽 값이 그사이 사람이 바꿔 달라졌으면 **덮지 않고 거절**("changed in TouchDesigner/Blender since the app saw it (now …)"). 앞으로 바꾸기는 바꾸기 전 값, 되돌리기는 바꾼 뒤 값이 전제. TD 설치 스크립트·Blender 다리·데스크톱·앱 모두. 거절되면 기존 EXT-UNDO-01대로 기록이 움직이지 않고 이유가 보임.
- **Q-05**: 이 컴퓨터의 라이브러리 기록을 읽지 못하거나 일부 항목을 버려야 하면 ① 원래 기록을 `cw.library.v1.unreadable`에 따로 보관(이미 보관본이 있으면 덮지 않음) ② 라이브러리에 경고 표시. 전에는 다음 잡기 때 말없이 빈 기록으로 덮어 원래 기록이 사라졌음.
- 검증: 데스크톱 32 · 가짜 TD에서 진짜 설치 스크립트, 가짜 Blender에서 진짜 다리를 실제 TCP로 → 오래된 expect 거절·맞는 expect 적용 확인 · e2e(되돌리기가 `expect:0.25` 포함해 보냄, 깨진 라이브러리 → 경고 → 잡은 뒤에도 보관본 그대로) · 단위(`library.test.ts`). 진짜 TD·Blender에서는 아직 확인 안 함.

## 최신 — 2026-11-05: 품질 감사 패킷 7·8 — Q-22 잇기 상태·재연결 · Q-18 외부 식 신뢰 경계 (Claude, `claude/loop-c`)
- **Q-22**: 잇기(TD → Blender 흐르는 값) 상태를 "보내는 중(적용 확인 전)"과 **"Blender 구조에 보임"**(마지막으로 보낸 값이 Blender가 보낸 실제 구조에 나타남, 구조는 1초에 한 번이라 3초 안)으로 나눔. Blender 연결 상태 신호를 앱에 열고(`onBlenderPictureState`, 데스크톱은 이미 보내고 있었음), **다시 이어지면 같은 값도 다시 보냄**(마지막 값 건너뛰기 때문에 새 Blender가 값을 놓치던 문제). TD 재연결 때 지켜보기 다시 요청은 기존 그대로.
- **Q-18**: TD 조각을 꽂으면 그 안의 식이 TD에서 Python으로 실행됨 → ① 앱: 식이 든 조각은 꽂기 전에 **실행될 식 목록을 보여 주고 확인**("확인했어요 · 꽂기 / 꽂지 않기", 확인 전엔 보내지 않음) ② 데스크톱 `tdPlug`: 실행·파일·프로세스·모듈에 닿는 모양(`__`, import, exec/eval/open/compile, globals/getattr, os./sys./subprocess/socket, `.run(`, `mod(`, `ui.`/`project.`, shutil/pathlib)은 보내기 전에 거절 ③ TD 설치 스크립트 `_apply_plug`도 같은 모양 거절(한 겹 더). 완전한 막기가 아님(ASSUMPTION: 거부 목록 방식) — 진짜 격리는 감사 근본 해결로 남음. 복사본(여기서부터 다시)은 사용자 자신의 TD에 이미 있는 OP를 복사하는 것이라 대상 아님.
- 검증: e2e 67(잇기 시험에 "적용 확인 전 → 다른 값이면 아님 → 같은 값이면 보임 → Blender 재연결 뒤 같은 값 다시 보냄", 꽂기 시험에 식 확인 → 안 꽂기면 안 보냄 → 확인 → 보냄 추가) · 데스크톱 32(위험한 식 7가지 거절) · 가짜 TD에서 진짜 설치 스크립트로 보통 꽂기 그대로 적용 확인.

## 최신 — 2026-11-05: 품질 감사 패킷 5·6 — CI-QUALITY-01(Q-17) · Q-06 최소 수정 (Claude, `claude/loop-c`)
- **CI-QUALITY-01**: `.github/workflows/check.yml` — 앱 전체 검사(`npm run check`: 타입·린트·단위·빌드·화면 시험)와 데스크톱 시험을 GitHub에서 같은 명령으로. 비공개 저장소의 Actions 사용 시간(비용) 때문에 **손으로 시작할 때만**(workflow_dispatch) — 자동 실행은 **CI-AUTO-Q** 승인 대기. 손으로 시작하는 단추는 이 파일이 기본 브랜치(main)에 있어야 GitHub 화면에 보임. 이 검사는 실제 TD·Blender·Max·Windows 검증이 아님(파일에 명시). main 보호 설정은 권한 밖이라 안 바꿈.
- **Q-06 최소 수정**(근본 해결 = 공통 실행 계획은 UCR 패킷): 결과가 실제로 읽는 노드를 계산(`resultCoverage`): MOCK이 고정 이름으로 읽는 것(Sensor/Noise·Mapper·Particle Motion), 연결대로 읽는 것(결과, 결과 소리 입력에 이어진 FM과 그 조절 Mapper, 3D 물체, 반영되는 노드에 꽂은 움직임). 나머지 노드는 구조 화면에 점선 테두리 + **"결과에 아직 반영 안 됨"**(설명: 구조에는 남아 편집·저장 가능). 결과에 이어진 소리 노드는 "실제 소리(Web Audio)", 나머지는 "Mock" 그대로.
- 검증: 단위 450(+1 반영 노드 계산) · e2e 67(규칙 붙이기 시험에 붙인 노드 3개 표시·실제 소리 표시 확인 추가) · 화면 확인.

## 최신 — 2026-11-05: 품질 감사 패킷 4 — Q-04 포착 정확도 표시 (P0, SEMANTIC) (Claude, `claude/loop-c`)
- 기준선: 잡은 기록에는 끝 순간의 작품 판 하나만 있어 잡는 동안 구조가 바뀌었는지 알 수 없었고, "여기서부터 다시"가 그 순간을 그대로 재현하는 것처럼 보였음.
- 기록: 잡기 시작한 순간의 판(`CaptureRecord.firstRevision`, 선택 칸 — 예전 항목은 없음)을 함께 남김(물체 뜯기·시간 잡기·소리에서 뜯기).
- 판정(`loop/fidelity.ts`, 기록에서만): 관찰값(장 수·초·빈틈·잘림) / 구조(잡는 동안 그대로 · 바뀜(판 a → b, 끝 구조만) · 기록 없음) / 다시 돌리기(구조 그대로·빈틈 없음 = **결정적 재생(MOCK)**, 아니면 **근사 재생**; 잘림은 표시만) / 늘 "복원하지 않는 것: 실제 소리 엔진·외부 프로그램의 실행 상태".
- 화면: 라이브러리 항목 위에 올리면 네 줄, "여기서부터 다시" 알림에 등급과 복원 안 되는 것, 버전 나무 가지에 등급(근사는 다른 색, 마우스를 올리면 전체). TD·Blender 복사본 알림에 "그 순간의 값만 옮겼어요(피드백·입력·실행 상태는 복원하지 않음)".
- 남은 위험(감사 근본 해결): 판별 구조 스냅샷·입력 기록·상태 체크포인트·Exact/Equivalent/Diverged 측정은 아직 — 지금은 "아는 만큼만 말하기"까지.
- 검증: 단위 449(+2: 결정적/근사 판정·이유·잘림은 표시만) · e2e 67(여기서부터 다시 시험에 정확도 네 줄·알림 등급 확인 추가).

## 최신 — 2026-11-05: 품질 감사 패킷 3 — PROJECT-RECOVERY-01 (Q-03, P0) (Claude, `claude/loop-c`)
- 기준선: 저장 = JSON 내려받기뿐, 열기·새로 시작·다시 굴리기가 지금 작업을 묻지 않고 바꿈, 자동 저장·복구 없음(감사 그대로 확인).
- 저장 안 된 변경 추적: 원래 작품이 파일 저장/열기/새로 시작 때의 판과 다르면 "저장 •"(버튼에 표시).
- 자동 저장: 바뀐 뒤 0.8초에 이 컴퓨터(localStorage `cw.autosave.v1`)에 작품 전체. 실패(용량·차단)는 숨기지 않고 알림.
- 바꾸기 전 확인: 저장 안 된 변경이 있을 때 파일 열기·예제/랜덤/추천으로 새로 시작·다시 굴리기 → "파일로 저장하고 계속 / 저장하지 않고 계속 / 취소". 계속하면 지금 작업을 **"직전 작업"**(`cw.autosave.previous.v1`)으로 따로 남기고, 위쪽 "직전 작업" 단추로 되찾음(그때도 같은 확인).
- 다시 켰을 때 복구: 저장 안 된 작업이 남아 있으면 "이어서 하기 / 지금은 안 함(직전 작업으로 남김)". 복구한 작업은 아직 파일이 아니라 "저장 •". 깨진 기록은 이유를 보이고 지우지 않음. 복구를 정하기 전에 다른 것을 시작해도 그 기록을 덮지 않음(바뀐 것이 생기면 먼저 직전 작업으로 옮김).
- 브라우저: 저장 안 된 변경이 있으면 닫기 전 브라우저 확인. **데스크톱(Electron)은 이 확인이 창 닫기를 말없이 막아서 쓰지 않고** 자동 저장·복구에 맡김(ASSUMPTION).
- 실험(B) 쪽 열기는 원래 작품을 바꾸지 않아 확인하지 않음. 버전(이번 실행의 갈래)은 자동 저장에 들어가지 않음(기존 그대로).
- ASSUMPTION: 브라우저 내려받기는 디스크에 실제로 썼는지 알려 주지 않음 → 내려받기를 시작하면 "저장함". 데스크톱용 원자적 파일 쓰기·작업 기록(저널)·마이그레이션은 감사 근본 해결로 남음.
- 검증: 단위 447(+3: 쓰고 읽기·깨진 기록 3종 이유+보존·용량 초과 알림·직전 작업 따로) · e2e 67(+1: 고친 뒤 다시 켜기 → 이어서 하기 → 값 그대로·저장 •, 열기 전 확인 → 취소 → 그대로, 저장하지 않고 계속 → 연 파일, 직전 작업 → 되찾음, 파일 저장 → 깨끗·다시 켜도 안 물음; 기존 2개는 확인 대화에 답하도록 갱신) · 화면 확인.

## 최신 — 2026-11-05: 품질 감사(PR #50) 패킷 1·2 — EXT-ACK-01 · EXT-UNDO-01 (Claude, `claude/loop-c`)
- 근거: `COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md`(PR #50) Q-01·Q-02(P0). 착수 전 기준선 확인: 두 결함 모두 현재 코드에 그대로 있었음(보낼 수 있으면 성공으로 기록, 외부 실행 취소는 결과 전에 기록 이동).
- **EXT-ACK-01(Q-01)**: 한 번 하는 외부 명령(값 바꾸기 confirm·꽂기·빼기·복사본·지우기)에 번호(ack)를 붙여 보내고, TD 설치 스크립트·Blender 브리지가 **실제로 해 본 뒤** `CWK1` 답(applied/rejected+이유)을 보냄. 값 바꾸기는 바꾼 뒤 **다시 읽어** 정말 그 값인지 확인(TD가 범위를 잘라 다른 값을 가지면 거절로 답). 데스크톱은 3초 안에 답이 없거나 연결이 끊기면 unknown(성공으로 치지 않음). 잘못된 모양의 답은 연결을 끊음. **잇기의 흐르는 값(60/s)은 빠른 길 그대로**(답 없이 보냄, 기록 안 함).
- 앱: 적용됨 → 기록(실행 취소 가능) · 거절/연결 안 됨 → 기록 안 함 + 이유 · 결과 불명 → "확인 안 됨"으로 기록(실행 취소 설명에 표시), 다음에 받는 실제 구조에서 그 값이 바꾼 값이면 확인됨, 바꾸기 전 값이면 지움. 예전 데스크톱이 'sent'만 주면 결과 불명으로.
- **EXT-UNDO-01(Q-02)**: 외부 되돌리기/다시 하기는 그 프로그램이 적용했다고 답한 **뒤에만** 기록을 옮김. 답을 기다리는 동안 실행 취소·다시 실행 잠금("확인 중…"). 거절 → 기록 그대로 + 알림. 결과 불명 → 옮기되 "확인 안 됨".
- 검증 등급(구분): 단위 444 · e2e 66(+1: 거절 → 기록 없음·이유, 결과 불명 → 확인 안 됨 → 새 구조로 확인, 되돌리기 거절 → 기록 그대로, 되돌리기 적용 → 다시 실행 가능; 기존 외부 시험 7개를 "적용됨" 답으로 갱신) · 데스크톱 32(+1: applied/rejected/답 없음 3초 → unknown/연결 끊김 → unknown/잘못된 답 → 연결 끊기/흐르는 값은 안 기다림; 기존 4개를 답 기반으로) · **진짜 TD 설치 스크립트(가짜 TD 위) ↔ 데스크톱 실제 TCP**: 값 바꾸기 적용·모르는 값/스냅샷 밖/식 거절, 꽂기/다시 꽂기 거절/빼기/다시 빼기 거절, 복사본/같은 번호 거절/지우기/다시 지우기 거절 · **진짜 Blender 브리지(가짜 bpy 위) ↔ 데스크톱 실제 TCP**: 값 적용·범위 밖·드라이버 거절, 꽂기·복사본 같은 결과. **실제 TD·Blender 앱에서는 미확인.**
- 남은 위험: 세션·revision 확인(옛 구조 기준 명령)과 재연결 뒤 자동 재송신은 아직(감사 Q-01 근본 해결의 일부). 확인 안 됨인 꽂기·복사본은 구조만으로 자동 정리하지 않음.

## 최신 — 2026-11-05 새벽: 소리에서 움직임 뜯기 (매체 동등성) (Claude, `claude/loop-c`)
- 소리가 켜지면 "지금 나는 소리" 목록이 소리 하나여도 보이고, 소리마다 **뜯기**: 그 소리 노드가 방금 10초 동안 밝아지고 어두워진 움직임(실시간 변조 지수)을 움직임 재료로, **만드는 규칙**(그 소리 노드를 거슬러 찾은 실제 구조)과 함께 라이브러리에 넣음(태그 "소리"). 바람은 같은 시각 기록에서 가져옴.
- 그래서 그림 → 소리뿐 아니라 **소리 → 그림**도: 소리에서 뜯은 움직임을 3D 물체·입자에 꽂으면 그 소리가 밝아지고 어두워진 대로 움직임. "만드는 규칙 붙이기"·"여기서부터 다시"도 같은 길.
- 기록은 소리 엔진이 결과가 도는 동안 목소리마다 최근 12초를 쌓음(소리를 꺼도 쌓임, 뜯기 단추는 켰을 때 보임).
- 검증: e2e 65(+1: 소리 켜기 → 뜯기 → 라이브러리 "소리 Audio FM (Mock)" → 규칙 붙이기 메뉴 있음 → 3D 물체에 꽂기 → 속도 배율이 여러 값으로 변함).

## 최신 — 2026-11-05 새벽: 고른 소리만 듣기 (Claude, `claude/loop-c`)
- 소리가 켜져 있고 둘 이상 나면 결과 아래에 "지금 나는 소리" 목록: 노드 이름마다 **이것만**(solo, 다시 누르면 모두)·**끄기**(mute). DAW의 solo/mute 방식을 빌림. 섞는 몫(1/√n)은 들리는 것 수로 다시 계산.
- ASSUMPTION: 듣기 설정은 작품에 기록하지 않음(실행 취소 대상 아님, 다시 켜면 초기화). 결과 위 소리 값은 들리는 첫 소리를 보여 줌.
- 검증: e2e 64(+1: 두 소리 → 붙인 것만 듣기 → 다시 모두 → 원래 것 끄기 → 작품 기록은 그대로).

## 최신 — 2026-11-05 새벽: 소리 섞기(AUDIO-MIX-Q 승인) (Claude, `claude/loop-c`)
- 사용자 승인 2건(선택 응답): REAL-AUDIO-01 유지, AUDIO-MIX-Q 여러 개 섞기.
- 작품 모델: 결합 정책 `audio-sum` 추가(audio 도메인 전용, 각 목소리 1/√n 같은 세기 합). 파일 읽기 검사·실행 판정(정책-도메인 짝)에 반영. 새 작품(예제·시작 화면)의 결과(Result) 소리 입력 = 여러 개 받기 + audio-sum. **옛 작품 파일의 결과는 그대로 하나만**(자동으로 바꾸지 않음 — 구조 화면에서 보이는 그대로).
- 구조 화면: 여러 연결을 받는 입력 포트에 결합 방식을 보임(audio · 섞기, control · 더하기, event · 합치기; 마우스를 올리면 설명).
- 소리: 결과에 이어진 FM 노드가 모두 함께 소리(최대 8). 붙인 장면의 소리를 더 이으면 원래 소리와 섞임.
- 검증: 단위 444(+2: audio-sum 짝 맞음/안 맞음; seed 계약 시험을 승인 내용으로 갱신) · e2e 63(재조합 시험을 섞기로: 목소리 2·"외 1개"·세기 > 0·구조에 "audio · 섞기"·실행 취소 → 1) · 화면 확인(`app/test-results/sound-mix-structure.png`).
