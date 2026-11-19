# SEQ-TYPES-20261119 — MIDI 클립 · CV 레인 · 시퀀서 출력 측정

- `measure.mjs`: 진짜 Blender 5.3.0(bpy 모듈, Linux)로 앱 예제 장면 `solarpunk-branches.blend` **사본**을 열고, MIDI 클립 네 음(세기 30·60·90·127)을
  시퀀서 출력(Velocity → Blender, 0..1) → 앱 안 Blender 잇기 map(Spread 0.05..0.95) → 실제 평가 면적으로. 원본 파일 지문 그대로.
- `measurements.json`(이번 실행): 면적 0.942 → 1.541 → 2.286 → 3.407(세기가 커질수록 커짐) · 같은 클립을 다시 돌리면 같은 면적 · 원본 바뀌지 않음.
- 범위 밖: Windows 배포본 · 사람 청취 · 실제 TouchDesigner·Max·Pd 프로그램 도착(TD·Max 실제 UDP 도착은 `desktop/connections-seq.test.cjs`가 진짜 소켓으로 · 앱 → 앱 프로그램은 PC 몫).
