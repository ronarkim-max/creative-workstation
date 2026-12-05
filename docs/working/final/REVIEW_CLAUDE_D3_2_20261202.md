# D3 마이크 2차 독립 검토 — origin/claude/d3-mic 8548bd77 (worktree /home/claude/wt-d3mic)

- 검토자: Claude(독립 검토, 구현 안 함, 커밋 안 함) · 2026-12-02
- 읽은 원문(READ-STAGE-01): 명세 docs/working/spec/D1-D9_APPROVED_20261202.html D3 1~6절 전문 · DECISIONS_CURRENT D3-MONITOR(USER_DECIDED, Q1 답)·D3 고침 줄 · DECISION_REQUESTS 12-02 Q1 답 · 1차 검토(REVIEW_CLAUDE_D3_1) · `git diff 4a90e159 8548bd77`의 music-dsp·music-graph·mic-device·mic-held·mic-mode·mic-capture·music-sample-store·sample-store.cjs·d3-mic-leak·d3-mic-boundary·mic-badge-overlap 전문
- 판정: **PASS**. 1차 M1~M4·Q1·Q2는 모두 닫혔다. P3 메모가 4건이다. 병합 조건 1건: ui-r5와 합치면 arch 크기 시험이 실패한다(아래 "병합").

## 1차 결함이 닫혔나 (내 재현)
| ID | 재현 | 1차 | 2차 |
|---|---|---|---|
| M1 | /tmp/d3-leak.ts(진짜 music-dsp + Pd wasm, 마이크 0.5, 모니터링 꺼짐) | 재생 중 `@mic` 더하면 0 아닌 표본 3,085개 · 피크 0.381 | **0 표본 · 피크 0**(두 경우 모두) |
| M2 | /tmp/d3-mode.test.tsx | 모드 내림 뒤에도 live·routed 참 | 내 재현은 패널만 그려 여전히 참으로 나옴. 고침은 앱 맨 위 `useMicModeGuard` → `micDevice.followMode`(모드가 Live·Capture가 아니면 setLive(false)·모니터링 거둠, 녹음 중이면 남기기/버리기 물음)와 엔진 `micLiveMode`(그 모드가 아니면 `@mic` = −1, 같은 그래프 순간)에 있다. 코드와 구현자 시험으로 **닫힘**을 확인했다. 그 모드로 돌아와도 권한은 되살아나지 않는다 |
| M3 | sample-store drop · 브라우저 IndexedDB · 지운 표 | 지우는 길 없음 · 옛 판이 되살림 | **닫힘**(아래 M3 상세) |
| M4 | /tmp/zz-d3-overlap.spec.ts(엄격판: 배지가 맨 위인 점은 모두 셈) | 전체 매뉴얼 2/3 등 | 음악 편집에서 `Release 노브` 1/3 하나만. 그 점에서 배지를 숨기면 맨 위가 `span.mic-slot`(설명 줄 자리)이다. 노브는 아래 줄 밑으로 스크롤된 부분이라 배지 탓이 아니다 → **닫힘** |
| Q1 | 사용자 답 "녹음 재생은 허락 없이" | — | DECISIONS·DECISION_REQUESTS에 원문 기록, 코드가 따른다(`@mic-rec`만 쓰는 트랙은 micFed 아님) |
| Q2 | mic-capture-ask e2e + 코드 | 끄기 = 자동 남김 | 끄기·Live 닫힘·모드 내림 → holdCapture가 남기기/버리기를 묻는다. 버리면 메모리 0으로 덮고 저장 안 함 · 재생 정지로 끝난 녹음은 예전대로 남김 |

## 전환 공격(d3-mic-leak 10건)이 부류를 덮나
덮는다. 문(gate)은 `micGate = micFedTracks`(모니터링 꺼짐일 때)이고, 뮤트·솔로·audible과 상관없이 정해진다. 그래서 들림 상태가 바뀌는 전환(뮤트 풀기·솔로·솔로 풀기·보내기)은 구조상 모두 0이다. 판정도 "마스터 표본 정확히 0"이고, 허락하면 소리가 나는 대조가 있다. 빠진 전환은 내가 따로 봤다.
| 전환 | 결과 |
|---|---|
| 솔로 풀기 순간 | gate가 audible과 무관 → 0(구조) |
| 처리기 다시 짓기·P1.5 장치 다시 켜기(새 musicDsp) | 이전 트랙이 없으면 `gainCur: gate ? 0` → 0 |
| 버전 비교 듣기·분기 | 그래프는 모두 music-player의 `engineGraph(…, micOpt())` 한 길. 원음은 런타임 Live 길이 이어졌을 때만 처리기에 오고, 그 길은 **지금 작품**의 모드를 따른다 → 비교 판이 live여도 열리지 않음 |
| `@mic-rec` + `@mic` 한 트랙에 섞음 | micFed → 트랙 전체 0(보수적) |
| `@mic-rec`가 녹음 중인 원음을 읽나 | 아니다. 저장된 자산 id의 표본만 읽는다(music-pd-io getSample, keep 뒤에만 setSample) |
| 모니터링 거둠 + 보내기 | flushRet로 리턴 꼬리 비움(ASSUMPTION D3-GATE-FLUSH — 다른 트랙 꼬리도 끊김, 기록됨) |
| 다른 트랙 `follower`(source = 막힌 마이크 트랙) | 막힌 트랙의 블록 피크(peakPrev)로 다른 트랙을 변조한다 → 원음이 아니라 블록 속도 특징값(Feature와 같은 급). T04 위반 아님 · 메모 D3-2-3 |
| 장치 바뀜·블루투스 끊김 | `ended`·`devicechange` 처리가 없다. 스트림이 죽으면 조용해질 뿐 새는 길은 없다. 다만 배지는 "켜짐"으로 남는다(정직한 표시 · 메모 D3-2-4). 출력 장치가 스피커로 바뀌는 순간(모니터링 허락된 채)은 PC 실측 항목 |

## M3 지우기 상세
- 순서(sample-store.cjs drop): 지문 검사 → 관리 폴더 링크 검사(dirPlain) → **지운 표에 먼저**(되살림 막기) → 사본·.broken을 lstat로 보고 링크이거나 파일이 아니면 지우지 않고 error → unlink(링크를 따라가지 않음) → 고른 경로 기억(picked.json)만 지움. 사람 원본 파일은 안 건드린다(구현자 시험 + 코드).
- load: 지운 표에 있으면 사본이 다시 놓여도, 옛 판이 원래 경로를 적고 있어도 'dropped'. 브라우저: localStorage `cw.samples.dropped.v1` + IndexedDB delete + 세션 메모리 + 처리기 PCM(musicTransport.dropSample).
- 같은 소리를 사람이 다시 가져올 때만(keepSample — music-chain 가져오기·새 녹음) 표에서 빠진다. 자동으로 keep을 부르는 길은 없다(호출처 둘 확인).
- 작품: mic.rec 빼고, 다른 모듈이 안 쓰면 자산도 뺀다(실행 취소 한 칸 — 되돌려도 소리는 안 돌아오고 '지운 녹음').
- 내 공격:
  - **D3-2-1 P3** 경합: `loadOne`이 표를 await **전**에만 본다. 복원 중(작품 열기 직후)에 지우기를 누르면, 끝난 load가 `sessionSamples.set`으로 원음을 이 세션 메모리에 다시 넣고 다시 열 때까지 들린다. 디스크는 지워진 채다. 고침: await 뒤에 표를 다시 보고 버림.
  - **D3-2-2 P3** 지운 표가 깨지면 열린다: `dropped.json`이 깨지면 readDropped가 catch에서 `[]`를 돌려준다 → 사본이 다시 놓이면(백업 되돌림) 되살아나고(재현 `node --test /tmp/zz-d3-drop.test.cjs`: load ok), 다음 drop은 `[]`에서 다시 써 이전 표를 잃는다. 브라우저 표도 같다. 마이크 녹음은 지운 뒤 바이트가 없으니 파일이 다시 생겨야만 일어남 → P3. 고침: 깨진 표 = null(링크와 같이 멈춤), 쓰기 전 깨진 표는 보존.

## M4 판정 방법 바꿈이 약화인가
아니다. 새 셈은 "배지가 맨 위인데, 배지를 숨기면 그 요소가 맨 위"인 점만 덮음으로 센다. 빠지는 것은 배지가 없어도 이미 다른 것(스크롤 칸·설명 줄)에 가려진 점이고, 그 점은 배지를 치워도 누를 수 없다. 엄격판에서 유일하게 차이 난 점(Release 노브)도 그런 경우임을 확인했다. 끄기 단추가 맨 위인지도 따로 잰다.

## 경계 시험 19파일 허용 목록이 퍼짐을 다 덮나
PCM 퍼짐은 덮는다. 목록 밖에서 PCM을 받는 곳(`music-record`의 Recording → mic-device·mic-capture·music-export-row, music-sample-store → mic-capture·mic-mode, music-transport → audio-probe-run)도 내가 따라가 봤다. 모두 로컬이고 보내기가 없다. 다만 찾는 법이 식별자(sessionSamples·samplesFor·music-render import)와 loop/ 한 걸음뿐이라, app/ 파일을 거치는 두 번째 걸음은 따라가지 않는다(시험 약함 · 메모). music-shared를 가져오는 28파일 중 바깥으로 보내는 것은 pd-panel(blenderSet)·world-clock-run(sendOsc) 둘이다. 이들이 보내는 것은 Pd `[s cw_out_*]` 제어 숫자라 원음이 아니다(Feature와 같은 급).

## 돌린 것
- d3-mic-boundary·d3-mic-leak·d3-mic·mic*·music-sample·pd-msg-gc·pd-io-alloc·pd-io·responsibility·arch·p15 vitest: 14파일 85 통과
- desktop sample-store·cm-task-route: 34 통과
- e2e mic-badge-overlap·mic-capture-ask·mic-live·mic-permission·mic·music-record·p15-audio: 7/7 통과(CW_PW_CHROMIUM=/usr/bin/google-chrome)
- 재현: M1·M2·M4(엄격판 + 밑 요소 확인)·drop 깨진 표

## 병합 — ui-r5 284a645a(D1 병합)과 합침(/tmp/d3m2 임시 worktree, 시험 뒤 지움)
- 충돌 2: `pd-kernel.ts` P 타입(D3 `rec` + D1 `trap` — 둘 다 넣어 풂) · DECISIONS_CURRENT(양쪽 줄 다 둠). tsc 통과.
- vitest d3·mic·pd·model/pd·worklets·music·responsibility·arch: 32파일 296 통과 · **1 실패: tools/arch.test.ts 크기 상한**
  - `app/src/worklets/pd-kernel.ts` 40,020바이트 > 40,000 — **합칠 때만** 생긴다(D3 39,026 · ui-r5 39,846). 병합할 때 나누거나 arch-budget.json에 이유와 함께 넣어야 한다.
  - `desktop/cm-task-route.test.cjs` 40,876바이트 — **ui-r5 284a645a 혼자서도 넘는다**(D3 탓 아님, 예산 항목 없음). ui-r5 쪽 할 일.
- desktop node 전체: 596 통과 · 0 실패 · 13 건너뜀
- e2e mic-live·mic-capture-ask·mic-badge-overlap·mic-permission·pd-d1-tree·pd-visual·pd-track: 9/9 통과

## 결함·메모 목록
| # | 심각도 | 내용 | 재현 |
|---|---|---|---|
| D3-2-1 | P3 | 복원 중 지우기 경합 — 세션 메모리에 원음이 돌아옴(디스크는 지워짐) | 코드 loadOne(await 뒤 표 재검사 없음) |
| D3-2-2 | P3 | 지운 표가 깨지면 열림(fail-open) · 다음 drop이 표를 덮어씀 | `node --test /tmp/zz-d3-drop.test.cjs` |
| D3-2-3 | P3(메모) | follower가 막힌 마이크 트랙의 블록 피크를 읽음 — 특징값 급, 기록 권장 | music-dsp follower(peakPrev) |
| D3-2-4 | P3(메모) | 장치 끊김(ended)·바뀜(devicechange) 처리 없음 — 배지가 "켜짐"으로 남음 · 출력 장치 바뀜은 PC 실측 | mic-device.ts(이벤트 없음) |
| 병합 | 병합 조건 | 합치면 pd-kernel.ts 크기 상한 초과(arch 실패) · ui-r5 자체의 cm-task-route.test.cjs 초과 | 위 "병합" |

## 남은 미검증
[PC] 진짜 마이크·운영체제 권한 · 블루투스 끊김·출력 장치 바뀜 · 전체 지연(명세 3절).

Philosophy fit: 원음 Pd 창작(Live·Capture)을 그대로 두고 권한 문을 전환 순간까지 닫았다. 사람이 지운 원음을 되살리지 않게 했다(원본·되돌리기). 녹음 재생은 사용자 결정대로 허락 없이. 줄인 것: D3-GATE-FLUSH가 모니터링을 거둘 때 다른 트랙의 리턴 꼬리도 끊는다(ASSUMPTION으로 기록됨, 승인 대상은 아님 — 안전 쪽).
