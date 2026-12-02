# D1 4차 독립 검토 — origin/claude/d1-d7 f54855c5 (worktree /home/claude/wt-d1d7)

- 검토자: Claude(독립 검토, 구현 안 함, 커밋 안 함) · 2026-12-02
- 읽은 원문(READ-STAGE-01): D1-D9_APPROVED의 D1 절, 3차 검토 문서(REVIEW_CLAUDE_D1D7_3), `git diff a0eff5d8 f54855c5`의 pd_engine.c·pd-kernel.ts 전문, pd-dynamic.ts·pd-guard.ts·pd-d1-hidden.test.ts·pd-d1-examples(.test).ts 전문, Pd 원본 m_glob.c(glob_compatibility·glob_perf)
- 판정: **REVISE** — 막는 결함 1건(P2, 작은 고침). 그 밖의 숨은 상태 길은 닫혔음.

## 돌린 것
| 무엇 | 결과 |
|---|---|
| tools/pd-d1-hidden·pd-d1-host·pd-d1-examples | 48 통과 · 1 건너뜀(옛 wasm 자기 점검) |
| 같은 examples를 `D1_BAD_WASM=/tmp/d1t/build-wasm/pd-lite.wasm`(쉼표 나누던 판 80c3d71c) | 11/11 통과 — 자기 점검이 실제로 잡음 |
| 1~3차 내 재현 15파일 22건(attack R1·R2·R2b·R3·R4는 `PD_SERVE=/tmp/d1n/native5/pd-serve` 진짜 Pd 대조, dup·r3·host·host2·host3·host4·demo02·fix·pair·save·save2·semi·v1open·d7-attack) | 22/22 통과. (save 1차 재현은 `rt: 2` 없이 판 2 글을 넣던 재현 꼴 문제 — 고쳐 넣으면 통과, 회귀 아님) |
| wasm 재현 빌드(/tmp 복사본, wasi-sdk 34, 1분 56초) | sha256 **3a69402777320416cf892b13d29d490997078821b84a4bd2e0b5f035ab91ecf4** — 커밋된 것과 바이트 같음 |
| 예제 고정 자료 출처 | 1차 wasm(d7077321…)으로 6트랙 전부 다시 만들면 fixture와 같음 — 자기 참조 아님. 피크 0.2 · 0.2647 · 0.2647 · 0.6047 · 0.375 · 0.6478(0.2~0.65 맞음) |
| 전체 vitest(내 재현 제외) | 3688 통과 · 1 실패(tools/notices.test.ts — worktree의 node_modules가 본 저장소로 심볼릭 링크라 생긴 환경 차이, 이 커밋은 패키지·고지 파일 안 건드림 → 무관) |
| e2e pd-d1-tree·pd-track·pd-integ·pd-visual·pd-chain·pd-out·seq-out-pd (CW_PW_CHROMIUM=/usr/bin/google-chrome) | 10/10 통과 |

## 새로 찾아본 숨은 상태 길 (재현: /tmp/d1d7-review/zz-d1-h4.test.ts · zz-d1-h4x.test.ts · zz-d1-h4n.test.ts, app/tools에 복사해 `npx vitest run tools/zz-d1-h4 --silent=false`)
| 길 | 결과 |
|---|---|
| **`; pd compatibility 0.47`(허락 목록)** | **안 닫힘(D1-4-1).** 다시 짓기(clear + 새 글) 뒤에도 남아 다음 패치의 [osc~ 1234.5] 출력이 바뀜: 새 엔진 241.5687 vs 그 뒤 다시 지은 엔진 241.6521(두 번 다시 지어도 같음). |
| `; pd dsp 0` | 그 트랙 엔진만 끔, 앱이 다시 지을 때 `__dsp 1`로 돌아옴 — 남는 상태 없음 |
| `; pd perf 1` · `key` · `ping` · `version` · `finderror` · `audiostatus` | perf는 GUI 닫기/끝내기 물음에만 쓰임(quit 막힘) · key는 그 엔진 안 [key]에만 — 앱 안전 해침 없음 |
| `[namecanvas pd-host / pd-host.pd / pd-canvas]` + `; 그이름 obj …` | 상자가 보이는 사용자 캔버스에만 생김, 다시 지으면 사라짐 · swept 0 |
| `[namecanvas pd]` | 거르개가 막음(cw-blocked: pd obj, blocked 1) |
| `[namecanvas #X]` + `; #X obj …` | 보이는 사용자 캔버스에 상자 생김(7개 표시), 다시 지은 뒤 판 2 하위 패치 3회 정상(IN: 7), 숨은 [r hz] 없음 |
| `[namecanvas #N]`·`#A` | 묶이지 않음("no such object"), 다시 짓기 정상 |
| `[file mkdir/which]`·`[text define]` read/write·`[savepanel]`·`[openpanel]`·`[pdcontrol]` | wasm에 파일 체계 없음 → write failed · 남는 상태 없음 |
| `[clone]` 정의 | 실행 글에서 막힘(`clone … P2`), 없는 이름은 Pd가 못 만듦 — 숨은 캔버스 없음 |
| `[pd~]` | 빌드에서 빈 setup(pd_tilde_stub.c) |
| `[s pd-…]`·`[; pd-_float_template …(` | H3·H10이 덮음, 다시 확인 통과 |
| `; pd-canvas menuclose/vis/menusave/rename/dirty/map/setbounds/editmode/find/donecanvasdialog`(자기 캔버스에) | 오류 글만, 그래프·소리 정상, 남는 상태 없음 |
| `; pd-canvas clear`(자기 캔버스를 안에서 지움) | wasm 트랩(null function) → guardPd가 그 트랙만 멈춤(NOTE_TRAP), 다음 편집에 새 엔진. **진짜 Pd도 죽음**(pd-serve 비정상 종료) → Pd에 충실, 갇혀 있음(D1-4-2 메모) |
| `; pd-canvas loadbang`(자기 되부름) | wasm은 JS 스택 넘침 → 트랙 멈춤 · 진짜 Pd는 "error: stack overflow" 찍고 계속 돎 → 다름(D1-4-3 메모) |
| 청소(sweep) 때 사용자 캔버스·배열·틀 | H11 + 내 namecanvas·rebuild 반복에서 swept 0, 배열·[table]·[array define] 다시 짓기 3회 정상 |
| cyclone·ELSE 외부 객체의 전역 상태 | 전수 조사 안 함(범위 밖 — 이름 공간은 객체 해제 때 풀림이 Pd 관례). 남은 위험으로 적음 |

## 결함 목록
| # | 심각도 | 내용 | 재현 | 고칠 방향(권장안) |
|---|---|---|---|---|
| D1-4-1 | **P2(막음)** | 'pd' 허락 목록의 `compatibility`가 프로세스 전역 `pd_compatibilitylevel`을 바꾸고 clear·sweep이 되돌리지 않음 → 작품 글이 만든, 사람이 볼 수 없고 지울 수 없는 엔진 상태가 다음 패치(같은 트랙 엔진)의 소리를 바꿈. 영향: osc~·cos~ 표(<0.55), d_math(<0.48), d_filter·x_time·g_canvas·GUI 객체 등 Pd 원본 15파일. 3차 N1′ 부류 그대로 | zz-d1-h4.test.ts C1 | pde_init에서 값을 저장하고 pde_clear·sweep 때 되돌림(창작 기법은 남김 — 그 패치 안에서는 계속 쓸 수 있음) + H12 시험(다시 지은 뒤 osc~ 지문이 새 엔진과 같음). `perf`도 같은 자리에서 되돌리면 안전 |
| D1-4-2 | P3(메모) | 자기 캔버스 `clear`는 트랩 → 그 트랙 멈춤. 진짜 Pd도 죽으니 충실, guardPd로 갇힘 | h4 "S clear" · h4n NAT clear | 그대로 둬도 됨. 원하면 실행 중 pde_user에 온 clear를 미루기 |
| D1-4-3 | P3(메모) | 자기 loadbang 되부름: 진짜 Pd는 오류 글 뒤 계속, 앱은 트랙 멈춤 | h4 "S loadbang" · h4n | 멈춤 이유 글에 "되부름/스택" 힌트 정도 |
| D1-4-4 | P3(메모) | 동적 상자 수 = 엔진 상자 − 글 상자(순수) — 만들고 지운 것이 서로 지워지고 음수는 0. 하위 패치 안 동적 상자는 맨 위 셈에 안 들어감 | pd-dynamic.ts | 표시 글에 "맨 위 기준 순 증가"라고 |

## 판정 근거
4차가 닫으려던 부류("사람이 볼 수 없고 지울 수 없는 엔진 상태가 작품 파일에서 생기는 길")에서 host 캔버스·#N/#X·'pd' 전역 명령·틀 캔버스·청소는 닫혔고 시험이 덮는다. 그러나 허락 목록 안의 `compatibility`가 같은 부류의 남은 길이다. 고침은 작고(값 저장·되돌림 + 시험 1건) 창작 기법을 줄이지 않는다.

Philosophy fit: 동적 패칭(Pd 창작 기법)을 막지 않고 보이게(pd-dynamic) 넓힘 · 원본 보호·되돌리기 강화. 줄인 것: 없음. D1-4-1 고침도 패치 안의 사용은 그대로 두는 방향.
