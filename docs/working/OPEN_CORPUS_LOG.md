# 공개 프로젝트 소싱 기록 (EPL-OPEN-CORPUS-01 · 규칙은 DECISION_REQUESTS R2-Q2 — 사용자 2026-11-12 13:26 "니가 알아서 해")

원본 파일은 저장소에 넣지 않는다(격리 폴더에만). 여기에는 출처·라이선스·지문·읽은 결과만 적는다.

| # | 받은 날 | 출처 | 라이선스 · 저작자 | 받은 것(커밋) | 지문(SHA-256 앞 12자) | 격리 위치 | 읽은 결과(앱의 `.maxpat` 읽기 — 실행 안 함) |
|---|---|---|---|---|---|---|---|
| 1 | 2026-11-12 | https://github.com/nanonum/midilearn.maxpat | MIT · © 2014 nanonum(LICENSE 파일 확인) | ee37443 · `midilearn.maxpat`(34,020바이트) · `midilearn_poly.maxpat` · `midilearn.js` | 29e3dfe018a3 · 0c633c47af0f | 클라우드 `/home/claude/nanonum/midilearn.maxpat/`(사용자 PC에는 안 옮김) | 읽힘(Max 6.1.9 형식): 상자 20·연결 24 + 하위 패치 2개(delete 12/11 · learn 17/21) · poly 목소리 파일은 같이 주면 함께 읽음 · `midilearn.js`는 글만 보관(실행·해석 안 함) · `cmdclick.maxpat`은 저장소에 없어 "안을 모름"이라고 말함 · 상태 3곳(RECONSTRUCTED) · 제어 고리 1개 |

## 이 한 건에서 배운 것(다음 일감 — 아직 안 고침)
- **모르는 UI 상자 `textbutton` 5개:** Max 기본 UI 상자인데 우리 목록에 없어 "해석하지 않고 그대로 담음"으로 떨어짐(정직하지만 흔한 상자). 목록에 더할 후보.
- **제어 고리 경고가 과할 수 있음:** "지연 없는 제어 고리 — 끝없이 돌 수 있음"이 `prepend set`(값만 넣고 내보내지 않는 메시지)을 지나는 고리에도 붙음. 실제 Max에서는 `set`이 고리를 끊는다 → 고리 판정이 `set` 경로를 구별해야 하는지 실제 Max에서 확인 필요(지금은 RECONSTRUCTED 등급으로만 말함).
- 이 패치는 MIDI 배우기 도구라 "옮길 수 있는 원리(식)" 후보는 없음 — 다음 대상은 소리·그림을 만드는 패치로.
