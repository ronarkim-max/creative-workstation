# DEMO-05 실시간 인터랙티브: 입력 하나에 소리와 그림이 함께 반응하고, 들은 그대로 남긴다

장점: 바깥 입력(OSC — 폰 컨트롤러·센서 앱·TouchDesigner 어느 것이든 같은 꼴) 하나가 **동시에** 앱 안 Pd 소리와 앱 안 Blender 그림을 움직인다. 재생 중 "● 녹음"은 그 실시간 소리를 **들은 그대로** WAV로 남긴다(다시 계산한 WAV가 아님 — 다시 계산하는 'WAV' 단추는 실시간 입력이 빠졌다고 알린다, FX-12).

작품: `integrations/artworks/demo-05/` — `project/demo-05-picture.cw.json`(그림 몫이 식 그림인 둘째 판) · `pd/demo-05.fudi`(`[r cw_td_touch]` → 음 높이 200..1000 Hz·크기) · `blender/demo-05.blend`(공 `Orb`, GN `D5_Orb` Swell) · `project/demo-05.cw.json`(짓기 글 `build_project.ts`).
입력: OSC `/cw/td/touch` float 0..1 → 앱 `127.0.0.1:7414`(TD-BACK 받기 길).
- 소리: Pd `[r cw_td_touch]` → `line` → 음 높이·크기
- 그림: 받기 노드 'touch' → 식 `x`(사람이 고치는 법칙) → Orb **Swell**

## 1분 순서
| # | 열기 / 할 것 | 보이는 것 |
|---|---|---|
| 1 | `demo-05.blend` 가져오기 → `demo-05.cw.json` 열기 → 타임라인 재생 | 작은 공 · 조용함 |
| 2 | 컨트롤러(OSC 앱)의 손잡이를 올림(`/cw/td/touch` → 0.9) | 음이 높고 커지고 공이 부풂(`demo-05-1-touch-high.png`) · 내리면 둘 다 돌아옴 |
| 3 | 음악 → (더 보기) "● 녹음" → 손잡이를 움직임 → 녹음 단추를 다시 누름 | "녹음 WAV 내보냄(들은 그대로…)" — 손을 움직인 그대로의 소리가 파일에(`demo-05-2-recording.png`) |
| 4 | (그림을 픽셀 식으로) `demo-05-picture.cw.json` 열기 → 결과 · 손잡이를 움직임 | 같은 입력이 식 그림 x가 되어 무늬가 밝아지고 촘촘해짐(`demo-05-3-picture.png`) · 소리는 같은 Pd |
| 5 (12-04 · D4 사건) | `demo-05-taps.cw.json` 열기 → 재생 → 손잡이를 0.5 위로 세 번 올렸다 내림 | Pd가 올릴 때마다 bang 하나(`[> 0.5]→[change]→[sel 1]→[s cw_out_tap]`) → 받기 노드 사건 연산 `counter`가 **값이 아닌 사건**을 잃지 않고 셈 → 식 그림 x = 횟수/10 = 0.3(`demo-05-5-taps.png`) · 연산 글은 Inspector '사건 연산' 한 줄(`pulse 300`·`route …` 등으로 바꿔 보기) |

## 재현 시험
`app/e2e/demos-real.spec.ts` › DEMO-05(check:real 묶음). 진짜 Electron 앱 · 진짜 UDP OSC(시험이 컨트롤러 대신 보냄) · 앱 안 Pd wasm · 진짜 bpy 사이드카. 숫자: `app/.check/demo-05.json`.
2026-12-02 VM: 통과 1.8분 · 입력 0 / 0.9 / 0 → 진짜 평가 면적 1.995 / 34.35 / 1.995 · 녹음 WAV 23.3초: 입력 0 구간 RMS 0.000015 · 입력 0.9 구간 RMS 0.152 · 놓침 0 · 화면 오류 0.
12-04: 새 패치를 진짜 Pd wasm(앱 처리기 커널 `pdKernel`)에 직접 넣어 입력 0·0.2·0.9·0.9·0·0.9·0·0.6·0.4·0.9 → `cw_out_tap` bang 정확히 4개(올라갈 때만) 확인. 2026-12-04 VM 종단 통과: 올림 3번 → x 0.3(1.5초 뒤에도 0.3 — 두 번 세지 않음). 처음엔 counter를 둘째 작품의 같은 x에 더했다가 4단계 단언이 0.9 대신 1.0 — 결함 아님: 앱 안 Pd는 재생을 멈춰도 바깥 입력에 반응해 0.2 → 0.9 올림을 정확히 한 번 셈. 그래서 사건 몫을 셋째 작품 `demo-05-taps.cw.json`으로 떼어 4단계(손 → x)는 예전 그대로 둠.

## 만들다 찾은 결함 → 고침(FIX-TF-01, 총괄 지시 12-02 · 코드로)
**받기 노드(TD 되돌림 `/cw/td/<이름>` · 그물 TD 받기) 값이 결과 화면의 식 그림·결과 바퀴 입력에 닿지 않았다(늘 0).**
- 재현: 받기 노드 `touch` → 식 그림 x → 결과 그림 · OSC `/cw/td/touch` 0.2·0.9 → Pd `[r cw_td_touch]`에는 들어가 소리가 나는데 캔버스 `data-picture`의 x는 계속 `0.000`.
- 원인: 결과 바퀴의 제어 그래프(`loop/control-graph.ts` controlAt)는 바깥 입력 값을 `loop/external-inputs.ts externalValueFor` 장부에서만 얻는데, 그 장부가 Live·MIDI·마이크·시연 패드만 봤다. TD 받은 값은 그물 중계기 쪽 `tdChannelValues`와 Pd에만 들어갔다.
- 고침(가장 작게): `tdChannelValues` 정의를 `loop/td-back.ts`로 옮기고(`app/route-runner.ts`는 그대로 다시 내보냄 — 새 장부 없음), 장부 `externalValueFor`가 TD 받기 노드면 그 값을 그물과 같은 `normalizedRead`(이 값을 0으로·1로)로 돌려준다. 2.5초(`TD_BACK_FRESH_MS`)보다 오래된 값은 없음 = 0(지어내지 않음).
- 시험: 단위 `app/src/loop/external-inputs.test.ts`(2 — 고치기 전 1 실패) · 진짜 종단 DEMO-05 끝 단계 '같은 입력 → 받기 → 식 그림'(`demo-05-picture.cw.json` — 고치기 전 x 0 ≠ 0.2로 실패 · 고친 뒤 0.2·0.9를 따라가고 입력이 끊기면 0, `demo-05-3-picture.png`).
- 값이 없을 때 이유: **화면에 따로 보이지 않는다**(입력이 끊겨 0이 된 뒤에도 받기 노드 Inspector·카드에 '값 없음' 줄 없음 — `demo-05-4-no-value.png`). '외부 연결 → TD가 보내는 값' 판에는 받은 이름·값 목록이 있다. 이유 줄을 더할지는 총괄 판단(보고만).
- 범위 밖으로 남김: Pd `[s cw_out_…]` 받기 노드(program pd)도 같은 장부에 없어 결과 바퀴 입력에는 0 — 이번 지시(TD 받은 값)에 없어 고치지 않음.
