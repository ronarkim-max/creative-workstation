# PK-12 요청 — AI 증거 묶음을 앱에 붙이는 자리 (App.tsx 총괄 · audio-select.tsx D)

## 왜
스펙 PK-12 "실제 PCM/video/state/time/selection evidence bundle" · §13.1(PCM·Video/3D·Time/State·Failure). 증거를 만드는 코드(`loop/evidence-observer.ts`)와 AI 패널이 읽는 자리(`app/ai-evidence.ts`)는 PK-12 브랜치에 있다. 그런데 **앱의 소리 엔진·사람이 고른 소리 구간·고른 그림을 그 자리에 알리는 줄**은 총괄(App.tsx)·D(audio-select.tsx) 파일에 있어야 한다.
바꾸지 않으면: 앱 안 AI 요청은 예전처럼 증거 없이 간다(막힘·회귀 없음 — `aiEvidence.has()`가 거짓이라 증거 미리 보기도 안 보임). 시험(jsdom·tools)은 그 알림을 시험이 직접 해서 통과한다.

## 무엇을 (정확한 변경)
### a. `app/src/app/App.tsx` (총괄)
```diff
+import { aiEvidence } from './ai-evidence.ts'
 ...
   const [voice] = useState(() => new FmVoice())
   useEffect(() => { tapStoreFor(voice) }, [voice])
+  // PK-12: AI 요청이 최근 실제 소리(탭 PCM)를 근거로 쓸 수 있게 — 사람이 증거 미리 보기에서 끌 수 있음
+  useEffect(() => { aiEvidence.setAudioHost(voice); return () => aiEvidence.setAudioHost(null) }, [voice])
 ...
   const onThrough = (t: ThroughFrame) => {
     setThrough(t)
     const r = replyForPick(snapshot.document, emptySelection(), t)
+    aiEvidence.setPick(r) // 오래된 장·빈 테두리 거절(unknown)도 그대로 — AI에게 전제 경고로
 ...
-      setTdPick(replyFromTdPick(r.query, res, { ... }))
+      const td = replyFromTdPick(r.query, res, { ... }); setTdPick(td); aiEvidence.setPick(td)
 ...
-    void ask(at.request).then((ans) => { if (seq === blenderSeq.current) setBlenderPick(blenderPickResult(at.query, ans, snapshot.document)) },
+    void ask(at.request).then((ans) => { if (seq === blenderSeq.current) { const b = blenderPickResult(at.query, ans, snapshot.document); setBlenderPick(b); aiEvidence.setPick(b.reply) } },
```
고르기를 지울 때(선택 비우기·다른 작품 열기): `aiEvidence.setPick(null)`.

### b. `app/src/app/audio-select.tsx` (D 소유 — PK-08)
```diff
+import { aiEvidence } from './ai-evidence.ts'
-  const run = (w: AudioWindow) => { setWin(w); setResult(selectAudio(store, w, (id) => voiceRule(project, id))) }
+  const run = (w: AudioWindow) => { setWin(w); const sel = selectAudio(store, w, (id) => voiceRule(project, id)); setResult(sel); aiEvidence.setAudioSelection(sel) }
-  const show = () => { const next = !open; setOpen(next); if (next) { take(); setResult(null); setWin(null) } }
+  const show = () => { const next = !open; setOpen(next); if (next) { take(); setResult(null); setWin(null); aiEvidence.setAudioSelection(null) } }
```
닫아도 고른 구간은 남긴다(사람이 닫고 AI 요청을 여는 흐름). 새로 열면 지운다.

## 지키는 것
- 작품·저장 형식 불변(작업공간 상태만). 새 엔진·새 저장소 없음 — 기존 `tdViewStore`·`structureStores`와 같은 구독 자리.
- 사람이 AI 패널의 "증거 같이 보내기"를 끌 수 있음(panels.tsx — PK-12 브랜치에 있음). 무음·오래된 장은 막지 않고 전제 경고로만.
- 쓰기 없음(읽기 증거만). 구독 CLI로 보낼 때 작품 그래프·잰 수치만 — 사용자 파일·원 PCM 샘플 배열은 안 보냄(측정값만, `EVIDENCE_MAX_CHARS` 상한).

## 시험(반영 뒤 총괄 또는 PK-12가 더함)
- jsdom: `app/src/app/ai-loop-panel.test.tsx`의 첫 시험이 `aiEvidence.setAudioHost`를 직접 부르는 줄을 지우고 `<App />`만으로 graph.evidence가 실리는지.
- e2e-fake(`app/e2e/ai-loop.spec.ts`에 추가): 소리 켜기 → 소리 고르기에서 구간 고름 → AI 요청 → `asks[0].graph.evidence.audio.source === 'selection'`, `peaksHz`가 있음 · 미리 보기에서 끄면 `evidence` 없음.
- TD 그림 고르기(가짜 TD 장): 오래된 장을 누른 뒤 AI 요청 → `graph.evidence.premises`에 오래된 장 경고.

## 반영 상태(총괄, 2026-11-09 18:3x)
a·b 반영(ef2b8c9). 지움: Esc·TD/Blender 고르기 닫기. "다른 작품 열기"에서 지우는 자리는 App에 따로 없어 그대로(고르기 패널도 같은 동작). jsdom 시험은 App이 스스로 알리는지 확인하게 고침. e2e 추가 항목(소리 구간 → 요청에 evidence)은 아직.
