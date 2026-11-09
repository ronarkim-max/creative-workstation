# PK-08-mount — "소리 고르기"를 결과 화면에 붙이기 (총괄 소유 `app/src/app/App.tsx`)

작성: 작업자 D(PK-08) · 2026-11-09 · 브랜치 `claude/pk-08-audio-select`

## 왜
스펙 §20 PK-08 종료 조건 "사용자 '이 소리의 이 순간'을 선택해 원인 후보/파형·소리 규칙을 열고, 해당 법칙을 fragment로 뜯어 다른 소리에 연결" ·
DEF-05 · 마스터 플랜 인수 시험 B. 고르기·답·뜯기는 `app/src/app/audio-select.tsx`(PK-08 소유)에 다 있고, 결과 화면에 붙이는 자리만 총괄 소유.
`result-stage.tsx`는 **바꿀 것 없음**(엔진 `voice.update(voices, clock, exprs)`가 이미 결과 시계를 넘김 — 탭 저장이 그 짝을 잰다).

## 정확한 변경 (App.tsx 두 군데 + import 두 줄)
```diff
@@ import 줄 근처
+import { AudioSelect } from './audio-select.tsx'
+import { tapStoreFor } from '../loop/audio-selection.ts'
@@ line ~143
   const [voice] = useState(() => new FmVoice())
+  // PK-08: 앱이 켜질 때부터 목소리별 탭을 기록(소급 고르기 — CAP-01 "잡은 것 안에서 좁히기"). 탭은 소리를 바꾸지 않음
+  useEffect(() => { tapStoreFor(voice) }, [voice])
@@ line ~732 stage-actions 안, <SoundToggle …/> 바로 뒤
-<SoundToggle voice={voice} project={snapshot.document} onTear={tearSound} />
+<SoundToggle voice={voice} project={snapshot.document} onTear={tearSound} />
+{!sideBySide && <AudioSelect voice={voice} project={snapshot.document} revision={snapshot.committedRevision}
+  onShowNode={id => { workspace.setSelection([id]); setView('split') }}
+  onTorn={(item) => { const error = library.add(item); notify(error ?? `소리 구간에서 뜯었어요 · ${item.name}`) }} />}
```
- `onShowNode`는 ObjectPanel의 `onShowNode`와 같은 동작(구조 화면에서 그 노드 고르기 + 나란히 보기).
- `onTorn`은 기존 `tear`/`tearSound`와 같은 `library.add` — 새 저장 체계 없음. 뜯은 항목은 라이브러리에서 기존 **꽂기**(다른 소리 노드 = FM 변조 배율)나
  **조각 작업대 잇기**(PD-05 `buildAssembly` — 규칙의 조절 출력을 다른 소리의 입력에)로 다른 소리에 이어진다(이 둘은 unit 시험으로 확인함: `audio-selection.test.ts` "다른 작품 B의 소리에 잇기 ①②").
- A/B 나란히 보기(sideBySide)에서는 ResultStage에 voice를 넘기지 않으므로 같은 조건으로 숨김.
- 패널은 `document.body`로 portal(position: fixed) — `.stage-actions`의 흐림(opacity .35)을 물려받지 않게.

## 붙인 뒤 시험(총괄)
- 화면 e2e(새로 붙인 뒤 가능): 작품 시작 → 소리 켜기 → 3초 기다림 → "소리 고르기" → 파형 끌기 → `audio-select-candidate`에 `node-audio-fm` · "규칙 열기" → 구조 화면에서 그 노드 선택 · "뜯기" → 라이브러리 항목 1개(이름에 "소리 … 구간").
  실제 소리 출력이 필요한 시험이라 `@realtime` 태그(fixtures의 가짜 시계 없이). Playwright Chromium은 자동 재생 정책상 사람 조작(클릭) 뒤 소리 켜기 — 기존 audio 시험과 같음.
- 기존 시험 영향: `App.test.tsx`(jsdom)에는 AudioContext가 없어 FmVoice.state = 'unavailable' → `AudioSelect`는 아무것도 안 그림(null). 영향 없음 예상.

## 바꾸지 않으면
고르기·뜯기 로직과 화면 조각은 독립 시험(unit·jsdom·e2e-browser)으로 돌지만, 사용자가 결과 화면에서 단추를 볼 수 없다(인수 시험 B의 "Result에서 소리 구간 선택" 미충족).

승인 — 총괄이 그대로 반영(통합 브랜치). PK-08-library-audio(ObjectPart audio?)는 PK-09와 함께 정함(보류).
