# BLEND-EMBED-01(#112) Windows 실기기 실측 (2026-11-18) — 실측 기록 · 판정 대기

사용자 PC(Windows · GTX 1660 SUPER · 화면 30Hz)에서 실행본 `Renat-Table-BLEND-84ffde6-Windows`(브랜치 `claude/blend-embed` 커밋 84ffde6)로 잼. 독립 판정은 Codex 몫.

## 어떻게 묶었나
- 클라우드에서는 공식 Blender ZIP을 못 받음(그물 막힘) → 실행본 ZIP은 Blender 없이 묶어 PC로 옮기고, PC에서 `integrations/blender-embed/fetch.ps1`(공식 사이트 · 425,299,259바이트 · sha256 `3ac567a6…eabfa8` 확인) → `integrations/blender-embed/embed-local.ps1`(새로 씀 — `package-windows.sh --blender`와 같은 일)로 `resources\blender\`에 넣음: 파일 6,629개 · 992,917,982바이트 · 101초(`embed-run.txt`).
- **한 ZIP으로 묶인 배포본(`--blender`로 만든 ZIP)을 그대로 푼 것은 아님** — 내용은 같은 자리·같은 파일이지만 그 ZIP 자체는 아직 아무도 안 만듦.

## 어떻게 쟀나
- `app/tools/blend-win-run.mjs`: `e2e/blend-embed-real.spec.ts`와 같은 순서를 **배포 exe**에 대고 돎(playwright-core를 시험 폴더에 복사 — 설치·관리자 권한·레지스트리 없음 · 별도 프로필 `--user-data-dir` · 시험 라이브러리). 시험이 대신한 것은 운영체제 저장·열기 창의 답뿐.
- `app/tools/blend-win-slow.mjs`: 보충 — 재생 중 '최종 렌더' 8번 · 진짜 무거운 평가(Grid 24×24) 중 재생 15초.
- 사용자 원본 파일은 안 엶(시험 자산 `solar-a.blend`의 복사본만). 스크린샷·접근성 스냅샷은 저장소에 없음. 경로의 사용자 이름은 `<user>`로 가림.

## 결과 (`blend-win-result.json` — 확인 47 통과 · 1 실패)
| 수용 조건(#112) | 실측 |
|---|---|
| 묶인 Blender만 씀 · 창 없음 | 새로 뜬 `blender.exe` 1개 — 경로가 배포 폴더 `resources\blender\blender.exe`, 부모 = 앱, 창 핸들 0, 명령줄 `--background --factory-startup --disable-autoexec --python …\integrations\blender_sidecar.py -- --stdio`. 그때 PC에 따로 떠 있던 설치본 Blender 5.2(창 있음)는 그대로. 앱을 끄면 묶인 프로세스도 끝남. `%APPDATA%\Blender Foundation\Blender\5.3` 전후 모두 없음(사람 설정을 만들지도 읽지도 않음 — `BLENDER_USER_*` 환경 변수 값 자체는 직접 못 읽음) |
| 예제(가져오기 길) → 첫 메시 | 첫 실행 4.0초(Blender 첫 켜기 포함 · 1차 실행 기록 — 그 실행은 저장 뒤 단계에서 스크립트 결함으로 멈춰 결과 파일은 안 옮김) · 두 번째 실행 1.3초 · 평가 2.26ms · 화면에 Blender 5.3.0 · 원본 지문 같음 |
| 결과 화면 물체 클릭 → 실제 GN 그룹 내부 | Branches → `CW_Branches` 노드 12개 |
| 노드 값 변경 → 결과 변화 | Leaf Depth 2→5: 면적 1.621 → 3.058 · 메시 지문 바뀜 |
| 소켓 연결 변경 | `Lift·Vector → SetPosition·Offset` 끊기 → 메시 바뀜 · Undo로 다시 이어짐(키보드 '잇기' 줄로 새로 잇는 것은 이번에 안 누름) |
| Undo/Redo | Undo ×2 → 처음 메시(면적 같음) · Redo ×2 → 편집된 메시 |
| 시퀀서 박 → GN 입력 | Spread 0.16~0.76으로 움직임 |
| 3D 계산값 → 신스 | 4초 동안 FM 지수 34가지(실제 평가 면적 1.28~4.84 → 1..12) · 엔진 값 = 면적을 옮긴 값(전부) |
| 저장 → 앱 종료 → 재열기 | 저장 247ms · 다시 켜 열기 1.6초 뒤 같은 메시 · 편집 기록 1 · 잇기 2줄 · 원본 지문 같음 · 작품 파일에 이 컴퓨터 경로 없음 |
| 최종 렌더 | 960×540 PNG · Blender 3.16초(벽시계 3.35초) |
| 사람 .blend 가져오기 | 0.29초 · 원본 sha·수정 시각 그대로 · 파일 안 Python 안 돎(AUTOEXEC_RAN 없음) |
| #111 첨부 읽기 | solar-a 0.75초 · solar-b 0.70초 · 근거가 다름(원뿔 4×4 / 원기둥 6×6) · 편집 중 장면 그대로 |
| 오디오(보통) | 재생 10초: 음 65개 적용 · 놓침 0 · 늦음 0 · 넘침 0 · 3D 답 204번 · 왕복 21ms |
| **3D가 느릴 때 오디오** | (`blend-win-slow.json`) Grid 24×24 → 평가 약 100ms · 왕복 최대 596ms(보통의 약 28배): 재생 15초 동안 음 99개 적용 · **놓침 0 · 늦음 0 · 넘침 0** · 3D 답 40번 · 합쳐진 값 203 · 버려진 늦은 답 0 · 출처 번호 늘 증가. 그리고 600초 이어 재생(1차): 음 1,985개 · 놓침 0 · 늦음 1 · 넘침 0 |

## 실패 하나 — 재생(잇기) 중 '최종 렌더' (제품 한계 · 고치지 않음 · 요청표)
- 재생 중 8번 누름(`renderWhilePlaying`): 7번 "렌더 중…"으로 바뀜 · PNG 파일은 4번 써짐 · **화면에는 8번 모두 "렌더를 못 받았어요"**(그림이 안 바뀜). 1차 실행에서는 600초 동안 한 번도 안 됨. 멈춘 뒤 누르면 3.0초에 됨. 그동안 오디오는 놓침 0.
- 원인(코드 읽음): 렌더 요청도 평가와 같은 세대 번호(`gen.seq`)를 쓰는데 잇기가 박마다 번호를 올림 → 렌더 답이 "늦은 답"으로 버려짐(`blend-client.ts ask → isCurrent`) + 단추가 평가마다 잠깐 꺼짐(`busy`).
- 사용자 원문의 순서(편집 → 잇기 → Undo → 저장·재열기 → 최종 렌더)는 멈춘 상태의 렌더로 통과. 재생 중 렌더는 설계 선택이 필요해 FIX-OR-FEATURE-01로 올림.

## 못 잰 것
- **Blender가 한 번도 설치된 적 없는 Windows**: 이 PC에는 Blender 5.2가 설치돼 있음. 위 증명(프로세스 경로·PATH에 blender 없음·사람 설정 폴더 없음)은 "설치본을 안 쓴다"까지 — 설치본이 아예 없는 PC에서 빠지는 DLL 등이 없는지는 다른 PC에서 봐야 함.
- `--blender`로 만든 한 ZIP 그대로의 배포본(위).
- Linux e2e의 "평가마다 +1500ms"는 못 끼움 — 대신 진짜 무거운 평가(왕복 0.6초)로 잼. 1.5초급 지연은 Windows에서 안 잼.
- 렌더 화질·색을 눈으로 보는 것, 소리를 귀로 듣는 것.
