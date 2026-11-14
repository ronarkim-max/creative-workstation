# PK-02 요청: 그림 상태 묻기 IPC · 최소화 이유 문장 · REAL_APP 2B 줄 추가

요청자: 작업자 B (PK-02, 브랜치 `claude/pk-02-blender`). 바꿀 파일은 모두 총괄 소유(`desktop/connections.cjs`·`main.cjs`·`preload.cjs`·`app/src/app/connections.ts`·`docs/working/REAL_APP_CHECKLIST.md`).
작업자 쪽(다리·화면)은 이 요청 없이도 동작하게 이미 넣었다 — 승인되면 화면이 정확한 이유까지 말한다.

## 1. 왜 (스펙 원문)
- §16.1-4 "Blender가 '실행 중', 브리지 TCP가 '연결 중', 새 JPEG가 '생성됨', 앱이 '디코드/표시함' 네 개 상태를 별도 텔레메트리로 … 모두 `connected` 한 배지로 뭉개지 않음."
- §16.1-7 "불가능하면 '화면 보이지 않을 때 정지'를 사용자에게 명시".
- 지금 다리의 그림 상태(`{"picture":"status"}`)는 **짓기 뒤**(`pictureAfterBuild`)에만 묻는다. 짓기 없이 Blender를 최소화하면 결과 화면은 이유를 모른다.
  화면(`external-picture.tsx`)은 이제 "이어져 있는데 3초 넘게 안 보임"이면 `window.creativeConnections.blenderPictureStatus?.()`를 **있으면** 한 번 부른다(없으면 네 상태까지만 보임).
- 다리가 새로 `timerIdle`(타이머 그리기가 못 그린 이유: `'the 3D view is 0x0 px - Blender window minimized?'` / `'no 3D view is open in any Blender window'`)·`fileLoads`·`file`(파일 이름만)을 status `data`에 넣는다. 지금 `describePictureStatus`는 최소화로 3D 화면이 0 px인 경우 `원인을 특정하지 못했어요`로 떨어진다(타이머가 그리지 않으니 실패도 까만 장도 없음).

## 2. 정확한 변경

### (a) `desktop/connections.cjs` — 새 함수 + export
```js
/** PK-02 §16.1-4/7: 짓기와 상관없이 지금 그림 상태를 물어 사람에게 보일 이유 한 줄(연결 없으면 묻지 않음). */
async function blenderPictureStatus() {
  const h = blenderPicture.health();
  if (h.state === 'disconnected') return { health: h, reason: describePictureStatus(null, h, h) };
  const st = await blenderPicture.request({ v: 1, picture: 'status' }, 3000);
  const now = blenderPicture.health();
  return { health: now, reason: describePictureStatus(st, now, h), ...(st && st.data ? { bridge: st.data } : {}) };
}
```
`module.exports`에 `blenderPictureStatus` 추가.

### (b) `describePictureStatus` — 두 줄 추가·한 줄 고침 (pic.fails 검사 바로 뒤)
```diff
-  if (timer.fails > 0 && /black|empty/.test(String(timer.error))) return `Blender 창이 가려지거나 최소화되어 빈 화면만 나와요 — Blender 창을 보이게 하면 돌아와요${wasFlowing}`;
+  if (timer.fails > 0 && /black|empty/.test(String(timer.error))) return `Blender 창이 최소화(또는 가려짐)되어 Blender가 빈 화면만 그려요 — 그동안 그림이 멈춰요. Blender 창을 다시 띄우면 돌아와요${wasFlowing}`;
+  if (/minimized/.test(String(d.timerIdle || ''))) return `Blender 창이 최소화되어 3D 화면 크기가 0이에요 — 최소화된 동안은 그림이 멈춰요(창을 다시 띄우면 돌아와요)${wasFlowing}`;
+  if (/no 3D view/.test(String(d.timerIdle || ''))) return `Blender 창에 3D 화면(3D Viewport)이 하나도 없어요 — 3D 뷰를 열면 그림이 와요${wasFlowing}`;
```
이유: "가려지거나"는 fake-sdk 시험상 가린 창은 타이머 길로 계속 그려지므로(B2-5 기대 "가림: 그림 계속") 주 원인은 최소화. 실제 GPU에서 가린 창도 까맣다면 real-app 2B-5에서 문장을 다시 본다. "멈춰요"를 앞에 둬서 §16.1-7의 "보이지 않을 때 정지"를 명시.

### (c) `desktop/main.cjs`
```js
ipcMain.handle('cw:blender-picture-status', (event) => { assertTrustedFrame(event); return connections.blenderPictureStatus(); });
```
### (d) `desktop/preload.cjs` (startBlenderPicture 옆)
```js
  blenderPictureStatus: () => ipcRenderer.invoke('cw:blender-picture-status'),
```
### (e) `app/src/app/connections.ts` (onBlenderPictureState 옆)
```ts
  /** PK-02: 지금 Blender 그림 상태(다리에 묻고 사람에게 보일 이유 한 줄). 연결 없으면 묻지 않고 이유만. */
  blenderPictureStatus?(): Promise<{ health: { state: string; session: number; frames: number }; reason: string; bridge?: Record<string, unknown> }>
```
(화면 쪽은 지금 `window.creativeConnections as unknown as { blenderPictureStatus?: … }`로 읽음 — (e)가 들어가면 그 형 변환을 지우는 것은 내가 다음 PR에서.)

## 3. 시험(내 파일 `desktop/picture-health.test.cjs`에 승인 뒤 넣을 것 — 지금 넣으면 (b) 전이라 실패)
```js
test('이유 문장: 최소화로 3D 화면 0px · 3D 뷰 없음 (timerIdle)', () => {
  const ok = (data) => ({ status: 'applied', detail: '', data });
  const h = { state: 'stale', frames: 40 };
  assert.match(describePictureStatus(ok({ picture: { fails: 0 }, timer: { fails: 0 }, framesDrawn: 40, framesSent: 40, timerIdle: 'the 3D view is 0x0 px - Blender window minimized?' }), h, { frames: 40 }), /최소화된 동안은 그림이 멈춰요/);
  assert.match(describePictureStatus(ok({ picture: { fails: 0 }, timer: { fails: 0 }, framesDrawn: 40, framesSent: 40, timerIdle: 'no 3D view is open in any Blender window' }), h, { frames: 40 }), /3D 화면\(3D Viewport\)이 하나도 없어요/);
});
```
그리고 기존 시험 `이유 문장: 창이 가려져 빈 화면 …`의 `/가려지거나 최소화/` → `/최소화\(또는 가려짐\)/`.

## 4. `REAL_APP_CHECKLIST.md` 2B에 덧붙일 줄
| # | 할 것 | 통과 기준 |
|---|---|---|
| B2-8 | 그림이 오는 동안 Blender에서 File > Open으로 **다른 저장 파일** 열기(사본) → 그다음 File > New | 결과 화면 그림이 새 파일로 바뀜(앱을 다시 켜지 않음) · 구조가 새 파일 물체로 · Blender 콘솔 "another file was opened … still serving" · 저장 파일에는 CW_Probe가 **생기지 않음**(New에는 생김) · 열기 전에 보낸 값 고치기는 "opened another file" 거절 |
| B2-9 | Blender 최소화(짓기 없이) 3초 이상 | 결과 화면 상태 줄에 네 상태(실행 예 · 연결 예 · 새 장 아니오(N장 뒤 X초째) · 표시 아니오) + 이 요청 승인 뒤 "최소화된 동안은 그림이 멈춰요" · 다시 띄우면 돌아오고 줄이 사라짐 |
| B2-10 | Blender를 강제로 끈 뒤 결과 화면 | "Blender 실행 모름(…구별하지 못해요)" — '꺼짐'이라고 단정하지 않음 |

---
(총괄 기록란)

승인 — 총괄이 (a)~(e)·(b) 문장·시험·2B 줄 B2-8~10을 그대로 반영(통합 브랜치, 아래 커밋).
