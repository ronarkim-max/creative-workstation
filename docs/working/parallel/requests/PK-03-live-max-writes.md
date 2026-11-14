# PK-03 요청: Live·Max 쓰기 trace id · Max 쓰기 기록/되돌리기 · (선택) 판에 에코·거절 이유

작업자 C(PK-03) → 총괄. 총괄 소유 파일이라 고치지 않았다. 아래 없이도 PK-03 다리 쪽은 돌아간다(다리가 자기 순번으로 trace를 남기고, 앱 trace와는 값·시각으로 맞춤).

## 1. 그물 쓰기에 trace id 싣기 (§16.2-2 "쓰기 하나에 id → 다리 → 적용 → 다음 읽기")
- 왜: 지금 `bridgeSet`(streaming, confirm 없음)은 `path·par·value`만 보냄 → 다리 trace의 `id`가 늘 null. 앱 `meshTrace`(mesh-runner.ts)의 `m1, m2 …`와 다리 `stats.trace[].id`를 그대로 잇고 싶음.
- 무엇(`desktop/connections.cjs` `bridgeSet`):
```diff
-  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value'];
+  const keys = Object.hasOwn(input ?? {}, 'confirm') ? ['path', 'par', 'value', 'confirm', ...(Object.hasOwn(input, 'expect') ? ['expect'] : [])] : ['path', 'par', 'value', ...(Object.hasOwn(input ?? {}, 'id') ? ['id'] : [])];
 ...
+  if (Object.hasOwn(input, 'id') && (typeof input.id !== 'string' || !/^m[0-9a-z]{1,12}$/.test(input.id))) throw new TypeError('id must be a mesh trace id');
-  return { status: server.command({ v: 1, set: { path, par, value } }) ? 'sent' : 'not-connected', path, par, value };
+  const id = Object.hasOwn(input, 'id') ? { id: input.id } : {};
+  return { status: server.command({ v: 1, set: { path, par, value, ...id } }) ? 'sent' : 'not-connected', path, par, value };
```
- `app/src/app/connections.ts`: `abletonSet?`·`maxSet?` 입력에 `id?: string`.
- 승인되면 작업자 C가 `mesh-runner.ts` `send()`에서 `id: tr.id`를 넘김(지금은 안 넘김 — 넘기면 exactKeys가 거절).
- 다리(cw_live.js·cw_max_patch.js)는 이미 `set.id`를 읽어 trace에 적음(32자까지). TD·Blender 다리는 이번 범위 밖.
- 시험: shell/bridges 시험에 "streaming set에 id → 다리 trace에 같은 id" 하나(작업자 C가 bridges.test.cjs에 더함). 잘못된 id는 TypeError.

## 2. Max 쓰기 기록·되돌리기 `maxBridgeWrites` (MESH-01 대조 "고칠 것 ① 그물을 멈춰도 … Max … 값을 원래대로 안 돌림")
- 다리는 됨: `cw_max_patch.js`가 `{"v":1,"maxWrites":"stats"|"restore"}`에 답함(Live `liveWrites`와 같은 모양 — CAS, 사람이 바꾼 값은 둠).
- 무엇: `connections.cjs`
```js
/** PK-03: Max 다리의 쓰기 기록 — 'stats' | 'restore'(우리가 넣은 값 그대로인 곳만 원래 값으로) */
function maxBridgeWrites(input) {
  exactKeys(input, ['action'], 'Max writes');
  if (input.action !== 'stats' && input.action !== 'restore') throw new TypeError('action must be stats or restore');
  return maxBridge.request({ v: 1, maxWrites: input.action });
}
```
  + exports, `main.cjs` IPC `['cw:max-bridge-writes', 'maxBridgeWrites']`, `preload.cjs`의 max 쪽 `['maxBridgeWrites', (p) => ipcRenderer.invoke('cw:max-bridge-writes', p)]`, `connections.ts` `maxBridgeWrites?(input: { action: 'stats' | 'restore' }): Promise<ExternalResult & { data?: Record<string, unknown> }>`, shell 시험 IPC 목록.
- `mesh-runner.ts`는 이미 어댑터로 부름(`maxBridgeWrites`가 있으면 그물 멈출 때 restore) — 지금은 없어서 아무것도 안 함.
- **결정 필요(총괄)**: 이것은 그물을 멈출 때의 자동 되돌리기 쓰기(보상 동작)다. Live는 이미 하고 있음(PK-03 1단계). "PK-18 전 새 자동 쓰기 금지"에 걸리는지 총괄이 판단 — 걸린다면 1번만 반영하고 2번은 IPC만 두고 mesh-runner 호출을 내가 지움.

## 3. (선택) 판에 보이기 — `app/src/app/mesh-panel.tsx`(소유자 표에 없음 → 총괄)
- `MeshNow.loopback`·`echo`(mesh-runner.ts가 이미 채움): 받기 노드가 우리가 보내는 같은 값을 읽으면 "우리 값이 돌아옴(에코)" 작은 글.
- `abletonLiveWrites stats`의 `refusedBy`(값마다 거절 이유 — 자동화·매크로·state 2)를 그 보내기 줄에 — 지금은 'refused'만 보임. 사람이 우회할 길(Live에서 자동화 지우기·다른 노브 고르기)이 이유 글에 들어 있음.

- (PENDING-USER 권장안 — PK-03.md 2단계 보완) 그물이 멈출 때 자동으로 되돌리지 않고 판에 "그물이 Live/Max에 넣은 값 N개 — 원래대로" 선택. 사용자가 고르면 mesh-runner의 자동 restore를 끄고 이 버튼이 `abletonLiveWrites({action:'restore'})`(·`maxBridgeWrites`)를 부르게 바꿈(내 몫). 결정 전에는 지금 동작(자동 CAS restore) 유지.

## 4. 바꾸지 않은 것
- `LIVE_WRITE_SAFE`(mesh.ts) — false 그대로. CWV1 values 모양(connections.cjs FrameParser가 키를 엄격히 봄 → 다리가 새 키를 넣으면 연결이 끊김) — 그래서 에코 근거는 values가 아니라 `liveWrites stats`에 실음.

승인(총괄 2026-11-09): #1 trace id 반영(bridgeSet·connections.ts·mesh-runner send). #2 maxBridgeWrites IPC 반영 — 단 그물 멈춤 **자동** 되돌리기는 끔(새 자동 쓰기, PK-18 전 금지 + 부분 채택 보호): mesh-runner MESH_AUTO_RESTORE=false, 사람이 고를 때만 restoreMeshWrites. 사용자 결정 MESH-RESTORE-Q(권장: 기본 안 되돌림 + "원래대로" 선택). #3 판 표시는 총괄 다음 일.
