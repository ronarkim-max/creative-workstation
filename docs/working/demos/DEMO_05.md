# DEMO-05 실시간 인터랙티브: 입력 하나에 소리와 그림이 함께 반응하고, 들은 그대로 남긴다

장점: 바깥 입력(OSC — 폰 컨트롤러·센서 앱·TouchDesigner 어느 것이든 같은 꼴) 하나가 **동시에** 앱 안 Pd 소리와 앱 안 Blender 그림을 움직인다. 재생 중 "● 녹음"은 그 실시간 소리를 **들은 그대로** WAV로 남긴다(다시 계산한 WAV가 아님 — 다시 계산하는 'WAV' 단추는 실시간 입력이 빠졌다고 알린다, FX-12).

작품: `integrations/artworks/demo-05/` — `pd/demo-05.fudi`(`[r cw_td_touch]` → 음 높이 200..1000 Hz·크기) · `blender/demo-05.blend`(공 `Orb`, GN `D5_Orb` Swell) · `project/demo-05.cw.json`(짓기 글 `build_project.ts`).
입력: OSC `/cw/td/touch` float 0..1 → 앱 `127.0.0.1:7414`(TD-BACK 받기 길).
- 소리: Pd `[r cw_td_touch]` → `line` → 음 높이·크기
- 그림: 받기 노드 'touch' → 식 `x`(사람이 고치는 법칙) → Orb **Swell**

## 1분 순서
| # | 열기 / 할 것 | 보이는 것 |
|---|---|---|
| 1 | `demo-05.blend` 가져오기 → `demo-05.cw.json` 열기 → 타임라인 재생 | 작은 공 · 조용함 |
| 2 | 컨트롤러(OSC 앱)의 손잡이를 올림(`/cw/td/touch` → 0.9) | 음이 높고 커지고 공이 부풂(`demo-05-1-touch-high.png`) · 내리면 둘 다 돌아옴 |
| 3 | 음악 → (더 보기) "● 녹음" → 손잡이를 움직임 → 녹음 단추를 다시 누름 | "녹음 WAV 내보냄(들은 그대로…)" — 손을 움직인 그대로의 소리가 파일에(`demo-05-2-recording.png`) |

## 재현 시험
`app/e2e/demos-real.spec.ts` › DEMO-05(check:real 묶음). 진짜 Electron 앱 · 진짜 UDP OSC(시험이 컨트롤러 대신 보냄) · 앱 안 Pd wasm · 진짜 bpy 사이드카. 숫자: `app/.check/demo-05.json`.
2026-12-02 VM: 통과 1.8분 · 입력 0 / 0.9 / 0 → 진짜 평가 면적 1.995 / 34.35 / 1.995 · 녹음 WAV 23.3초: 입력 0 구간 RMS 0.000015 · 입력 0.9 구간 RMS 0.152 · 놓침 0 · 화면 오류 0.

## 만들다 찾은 결함(총괄에게 보고 — FIX-TF-01, 이 데모는 우회)
**받기 노드(TD 되돌림 `/cw/td/<이름>` · 그물 받기) 값이 결과 화면의 식 그림·결과 바퀴 입력에 닿지 않는다(늘 0).**
- 재현: 받기 노드 `tdBackReadNode('touch')` → 식 그림 노드(`expr-picture`) x 입력 → 결과 그림. OSC `/cw/td/touch` 0.2·0.9를 7414로 보냄 → 같은 값이 Pd `[r cw_td_touch]`에는 들어가 소리가 나는데, 결과 캔버스 `data-picture`의 x는 계속 `0.000`(화면에 이유 표시 없음).
- 원인(코드 읽기): 결과 바퀴의 제어 그래프(`loop/control-graph.ts` controlAt)는 바깥 입력 노드 값을 `simLive.externalInput` → `loop/external-inputs.ts externalValueFor`에서만 얻는데, 그 장부는 Live·MIDI·마이크·시연 패드만 본다. TD 되돌림 값은 `app/td-back-run.ts`가 그물 중계기 쪽(`tdChannelValues`)과 Pd에만 넣는다. (그물 → 앱 안 Blender 길은 됨 — 이 데모가 그 길로 우회.)
- 우회: 그림 몫을 앱 안 Blender 장면(그물 → GN 입력)으로.
