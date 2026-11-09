# PK-06 요청 — Blender 그림 위 클릭을 다리에 묻는 길(총괄 파일)

작업자 B2, 브랜치 `claude/pk-06-blender-pick`. 다리·앱 해석·패널은 이 브랜치에 구현됨(`integrations/blender_bridge.py` PK-06 블록 · `app/src/loop/blender-pick.ts` · `object-ui.tsx` `BlenderPickPanel` · `external-picture.tsx`). 아래 다섯 곳(모두 총괄 소유)이 이어지면 결과 화면에서 Blender 그림을 눌러 실제 물체·원인 후보를 볼 수 있다.

## 왜(원문)
BUILD_SPEC PK-06 "actual camera ray→world ray→per-object local ray, evaluated depsgraph/instance hit, original object map … object read-only 상태 표시" · §11 Blender 전략 · DEF-04 "Result의 외부 객체/영상 합성 요소 직접 pick 불가". 지금 앱은 Blender 화면 위에서 "그림 위를 눌러 고를 수 없어요(어느 물체인지 정확히 알 수 없어서)"라고 말한다(App.tsx pick-hint) — 이 요청이 그 문장을 실제 고르기로 바꾼다.

## (a) 장 번호를 다리와 맞추기 — `desktop/connections.cjs` · `desktop/main.cjs` · `app/src/app/connections.ts`
**결함(코드로 확인):** 렌더러가 센 `data-frame-id`(external-picture `linkFrame`)는 `main.cjs latestOnly`가 렌더러로 넘기기 **전에** 버린 장을 세지 않는다 → 15장/초에서 타이머 틈마다 다리 번호보다 작아진다(PK-02 보고서 5절의 "latestOnly가 버린 장은 번호만 건너뜀"은 틀림 — 건너뛰는 것은 렌더러가 풀기 바빠 버린 장뿐). 데스크톱 `makePictureServer`의 `frames`(연결마다 CWR1을 셈)는 다리 `frames_sent`와 같다(같은 TCP 연결, 둘 다 새 연결에서 1부터).
```diff
 // connections.cjs  makePictureServer → adopt()
-          kinds.raw ? (x) => { countFrame(); h.onRaw(x); } : null, …
+          kinds.raw ? (x) => { countFrame(); h.onRaw({ ...x, seq: frames, session }); } : null, …
```
```diff
 // main.cjs  cw:blender-picture-start
-    (raw) => frames.offer({ width: raw.width, height: raw.height, rgba: new Uint8Array(raw.rgba.buffer, raw.rgba.byteOffset, raw.rgba.byteLength) }),
+    (raw) => frames.offer({ width: raw.width, height: raw.height, rgba: new Uint8Array(raw.rgba.buffer, raw.rgba.byteOffset, raw.rgba.byteLength), seq: raw.seq, session: raw.session }),
```
```diff
 // app/src/app/connections.ts
-  onBlenderFrame?(callback: (frame: { width: number; height: number; rgba: Uint8Array }) => void): () => void
+  onBlenderFrame?(callback: (frame: { width: number; height: number; rgba: Uint8Array; /** PK-06: 그 연결의 CWR1 순서(= 다리 장 번호) */ seq?: number; session?: number }) => void): () => void
```
`forwardBlenderToTd(raw)`는 `raw`의 새 칸을 쓰지 않으니 그대로. 렌더러 쪽은 이미 구현: `frameMeta()`가 둘 다 양의 정수일 때만 canvas에 `data-frame-bridge-id`·`data-frame-desktop-session`(없으면 지움). 이것 없이 누르면 "몇 번째 장인지 앱이 몰라 그 장을 고를 수 없어요"(앱 번호로 대신 묻지 않음).

## (b) 묻기 — `desktop/connections.cjs`
```js
/**
 * PK-06: read-only pick on a frame of THIS Blender connection (the bridge answers from that frame's own view/projection
 * matrices and object places; nothing in Blender is changed). A frame of an earlier connection is never asked: frame
 * numbers restart per connection, so the same number would name another picture.
 */
function blenderPick(input) {
  exactKeys(input, ['frameId', 'session', 'u', 'v'], 'Blender pick');
  const { frameId, session, u, v } = input;
  if (!Number.isInteger(frameId) || frameId < 1) throw new TypeError('frameId must be a positive integer');
  if (!Number.isInteger(session) || session < 1) throw new TypeError('session must be a positive integer');
  if (!isFiniteNumber(u) || !isFiniteNumber(v) || u < 0 || u >= 1 || v < 0 || v >= 1) throw new RangeError('u and v must be in [0, 1)');
  const h = blenderPicture.health();
  if (h.state === 'disconnected') return Promise.resolve({ status: 'not-connected', detail: '' });
  if (h.session !== session) return Promise.resolve({ status: 'rejected', detail: `그 장은 앞선 Blender 연결의 것이에요(지금 연결 ${h.session}) — 새 그림에서 다시 눌러 주세요` });
  return blenderPicture.request({ v: 1, pick: { frameId, u, v } }, 1500);
}
```
`module.exports`에 `blenderPick`. 1500 ms: 고르기는 사람이 기다리는 일이고 다리 쪽 계산은 물체 150개·인스턴스 4096개 상한(실제 시간은 real-app에서 잼). 옛 다리는 `pick` 명령을 모르니 `run()`이 None → 답 없음 → `unknown`(3초 아니고 1.5초) → 앱 문장 "Blender가 답하지 않았어요 …". (옛 다리는 ack가 없으면 data 없이 답하지도 않음 — `blenderPickResult`가 data 없는 applied를 "옛 판"으로 처리.)

## (c) IPC — `desktop/main.cjs` · `desktop/preload.cjs` · `app/src/app/connections.ts`
```diff
 // main.cjs 채널 목록(92행)
-… ['cw:blender-set', 'blenderSet'], …
+… ['cw:blender-set', 'blenderSet'], ['cw:blender-pick', 'blenderPick'], …
 // preload.cjs
+  blenderPick: payload => ipcRenderer.invoke('cw:blender-pick', payload),
 // connections.ts (CreativeConnections)
+  /** PK-06 읽기만: 그 장의 그 자리에 있는 실제 Blender 물체와 원인 후보(blender-pick.ts가 해석) */
+  blenderPick?(input: { frameId: number; session: number; u: number; v: number }): Promise<{ status: string; detail?: string; data?: unknown }>
```

## (d) 결과 화면에서 누르기 — `app/src/app/result-stage.tsx`
Blender 그림이 맨 앞(겹치기 아님)일 때 지금은 `onPick`이 없어 누름이 버려진다. 새 prop 하나:
```diff
+import { blenderPickAt } from '../loop/blender-pick.ts'
 …
+  /** PK-06: 맨 앞이 Blender 그림이면 그 그림의 그 자리를 Blender에 묻는다(읽기만) */
+  onBlenderPick?: (at: ReturnType<typeof blenderPickAt>) => void
 …
   const pointerDown = (e) => {
     if (controlDrag && …) { … }
+    if (external && !pickThrough && onBlenderPick && e.button === 0 && !blank) {
+      const bl = canvas.current!.parentElement?.querySelector<HTMLCanvasElement>('canvas[data-testid="blender-picture"]')
+      if (bl && !bl.hidden) { const r = bl.getBoundingClientRect(); onBlenderPick(blenderPickAt(bl.dataset, r.width, r.height, e.clientX - r.left, e.clientY - r.top)); return }
+    }
     if (!onPick || blank || !canPick || e.button !== 0) return
```
(`canPick`보다 앞 — 지금 Blender 화면에서는 canPick이 false.) 좌표는 Blender canvas 자신의 사각형 기준(`data-frame-view`가 그 canvas 안 CSS px). className에 `pickable`을 Blender일 때도 주면 손가락 모양이 맞음(선택).

## (e) 패널 — `app/src/app/App.tsx`
```tsx
import { blenderPickResult, blenderPickUnknown, type BlenderPickResult, type blenderPickAt } from '../loop/blender-pick.ts'
import { BlenderPickPanel } from './object-ui.tsx'
const [blenderPick, setBlenderPick] = useState<BlenderPickResult | null>(null)
const onBlenderPick = (at: ReturnType<typeof blenderPickAt>) => {
  const ask = window.creativeConnections?.blenderPick
  if (!at.request) { setBlenderPick(blenderPickUnknown(at.query, at.unknown ?? '고를 수 없어요')); return }
  if (!ask) { setBlenderPick(blenderPickUnknown(at.query, '이 실행본은 Blender 고르기를 아직 몰라요')); return }
  void ask(at.request).then((ans) => setBlenderPick(blenderPickResult(at.query, ans, snapshot.document)), (e: unknown) => setBlenderPick(blenderPickUnknown(at.query, `묻지 못했어요 · ${e instanceof Error ? e.message : '알 수 없는 오류'}`)))
}
// <ResultStage … onBlenderPick={frontPicture === 'blender' && !mixing && !sideBySide ? onBlenderPick : undefined} …>
// ObjectPanel 자리 옆(같은 조건 — 둘이 겹치지 않게 Blender 고르기가 있으면 앱 고르기는 지우거나 그 반대):
{started && blenderPick && !sideBySide && !libraryOpen && <BlenderPickPanel result={blenderPick} onClear={() => setBlenderPick(null)}
  onShowPath={() => { structureTabRequest.open('blender'); setView('structure') }}
  structurePaths={new Set(blenderStructure?.structure.ops.map((o) => o.path) ?? [])} />}
```
- pick-hint 문장(Blender일 때): `'Blender 화면을 눌러 실제 물체·그 모양을 만든 것 보기(읽기만) · 값 바꾸기·뜯기는 실제 구조에서'` (TD는 그대로 — PK-07).
- Esc가 고른 것을 지우는 곳에 `setBlenderPick(null)`도.
- 구조 화면에서 그 경로를 바로 골라 주는 길(`structureTabRequest.open(source, path?)`)은 지금 없음 — 있으면 `onShowPath(path)`의 path를 넘겨 주면 좋음(선택, 없으면 Blender 탭만 엶).

## 시험(통합 때 제안)
- 데스크톱 node(loopback): `picture-health.test.cjs`(내 파일)에 넣을 수 있음 — 이 요청 (a)(b)가 들어온 뒤 내가 이어서: 진짜 `makePictureServer` ↔ TCP ↔ 진짜 다리(가짜 bpy)로 onRaw `seq`가 다리 `frames_sent`와 같음 · `blenderPick` 세션 다르면 묻지 않음 · 옛 다리(명령 모름) → unknown 1.5초.
- e2e(Playwright, 총괄/A): 가짜 `creativeConnections.onBlenderFrame`(seq·session 포함)+`blenderPick`(fixture `app/src/loop/blender-pick.fixture.json`의 `exact` 돌려줌) → Blender 그림 클릭 → `[data-testid=blender-pick]`에 "맞은 물체 Front", `blender-pick-readonly` "읽기만", 모디파이어 줄의 "구조에서 보기" → 구조 화면 Blender 탭. 빈 테두리 클릭 → "그림 밖". seq 없는 프레임 → "몇 번째 장인지 앱이 몰라".

## 바꾸지 않으면
다리는 이미 답할 수 있지만 앱이 묻지 못한다 — 결과 화면에서 Blender 작품을 눌러 실제 물체·Geometry Nodes 입력·드라이버로 내려가는 길(DEF-04)이 닫힌 채. 쓰기는 하나도 늘지 않음(고르기는 읽기만, `LIVE_WRITE_SAFE` 무관).
