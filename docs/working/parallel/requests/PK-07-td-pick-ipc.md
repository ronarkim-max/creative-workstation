# 요청 PK-07-td-pick-ipc — TD 그림 위 클릭을 실제 TD 원인으로(데스크톱 IPC + 결과 화면 연결)

요청자: 작업자 A2(PK-07) · 2026-11-09 · 브랜치 `claude/pk-07-td-pick`
대상(총괄 소유): `desktop/connections.cjs` · `desktop/main.cjs` · `desktop/preload.cjs` · `app/src/app/connections.ts` · `app/src/app/App.tsx` · (B2 소유) `app/src/app/object-ui.tsx`

## 왜(원문)
BUILD_SPEC PK-07 종료 조건: "사용자가 최종 TD 작품의 화면을 클릭하면 '어느 실제 TD OP와 Blender source가 관여했는지' 근거 수준으로 확인" · §11 TD 전략 · DEF-04 · UAT-02(빛 번짐: 단일 원인이라 주장하지 않음).
지금(PK-05)은 TD 합성 그림 위 클릭이 "TD 기여 추정(엔진만)"에서 멈춤. TD 다리(이 PR)는 이미 `{"v":1,"pick":{...},"ack":id}`에 답(CWK1 `data`)을 하고,
앱 어댑터 `app/src/loop/td-pick.ts`가 그 답을 SelectionReply로 바꾼다. **빠진 것은 렌더러 → 데스크톱 → TD 한 길과 화면 연결뿐.**
바꾸지 않으면: 다리·어댑터는 시험만 되고 사람이 결과 화면에서 쓸 수 없음.

## 1. `desktop/connections.cjs` — `tdView` 아래에 추가, `module.exports`에 `tdPick` 추가
FrameParser는 이미 ack `data`(plain object)를 받는다(`ack,data,detail,status,v`) — 고칠 것 없음. 모양만 엄격히 검사하고 `request`(EXT-ACK-01, 3초)로 보낸다.
```js
/**
 * PK-07: "what made this point of the TD picture?" Read-only in TD (TOP.sample + our own Render Pick DAT inside /cw_probe).
 * u, v = place in the shown picture (0..1, v from the top), ageMs = how old the clicked picture was, view = the stage the app
 * asked TD to show (null = out_picture). The answer's data is checked again by the renderer (app/src/loop/td-pick.ts).
 */
function tdPick(input) {
  exactKeys(input, ['frameId', 'u', 'v', 'ageMs', 'view'], 'TD pick');
  const { frameId, u, v, ageMs, view } = input;
  if (!Number.isInteger(frameId) || frameId < 0) throw new TypeError('frameId must be a whole number >= 0');
  for (const [name, x] of [['u', u], ['v', v]]) if (!isFiniteNumber(x) || x < 0 || x >= 1) throw new RangeError(`${name} must be in [0, 1)`);
  if (!isFiniteNumber(ageMs) || ageMs < 0 || ageMs > 600000) throw new RangeError('ageMs must be 0..600000');
  if (view !== null && (typeof view !== 'string' || view.length > STRUCTURE_LIMITS.path || !TD_PATH.test(view))) throw new TypeError('view must be a TD path or null');
  return tdPicture.request({ v: 1, pick: { frameId, u, v, ageMs: Math.round(ageMs), view } });
}
```
(우회 실험 `contrib`는 **넣지 않음** — 아래 4절, 사람이 누르는 단추가 정해진 뒤.)

## 2. `desktop/main.cjs` — 채널 목록(92줄)에 한 쌍
`['cw:td-pick', 'tdPick'],`

## 3. `desktop/preload.cjs` — `tdView` 옆
```js
  tdPick: payload => ipcRenderer.invoke('cw:td-pick', payload),
```
`app/src/app/connections.ts` 형식(`tdView?` 옆):
```ts
  /** PK-07: TD 그림의 한 점을 무엇이 만들었나(읽기만). 답 data는 loop/td-pick.ts parseTdPickAnswer가 다시 검사 */
  tdPick?(input: import('../loop/td-pick.ts').TdPickCommand): Promise<import('../loop/td-pick.ts').TdPickResult>
```

## 4. 결과 화면 연결(`App.tsx` · `object-ui.tsx`)
`App.tsx` 189줄 `onThrough`를 바꿈(TD 그림 위 클릭마다 한 번 묻고, 새 클릭이 이김 — TD도 앞 고르기를 '바뀜'으로 답함):
```tsx
import { mergeTdIntoAppReply, replyFromTdPick, tdPickCommand, type TdSelection } from '../loop/td-pick.ts'
import { tdStructureStore, tdViewStore } from '../loop/td-structure.ts'
// …
  const [tdPick, setTdPick] = useState<TdSelection | null>(null)
  const pickSeq = useRef(0)
  const onThrough = (t: ThroughFrame) => {
    setThrough(t)
    const r = replyForPick(snapshot.document, emptySelection(), t)
    if (r.unknown && !/물체가 없어요/.test(r.unknown)) { notify(`고를 수 없어요 · ${r.unknown}`); setTdPick(null); return }
    const cmd = tdPickCommand(t, tdViewStore.get())
    const ask = window.creativeConnections?.tdPick
    if ('unknown' in cmd || !ask) { setTdPick(null); return }
    const seq = ++pickSeq.current, sent = performance.now()
    void ask(cmd).then((res) => {
      if (seq !== pickSeq.current) return // 더 새 클릭이 있음
      setTdPick(replyFromTdPick(r.query, res, { structure: tdStructureStore.get()?.structure ?? null, ageMs: cmd.ageMs, roundTripMs: performance.now() - sent }))
    }, (e: unknown) => { if (seq === pickSeq.current) setTdPick(replyFromTdPick(r.query, { status: 'unknown', detail: e instanceof Error ? e.message : String(e) })) })
  }
```
표시: ① 앱 물체도 골랐으면 `ObjectPanel`에 `tdPick` prop을 넘겨 `object-ui.tsx` 117줄을
```tsx
  const whoMade = useMemo(() => { const app = replyForPick(project, selection, through ?? undefined); return replyLines(tdPick ? mergeTdIntoAppReply(app, tdPick) : app) }, [project, selection, through, tdPick])
```
(B2 소유 — B2에게 전달 부탁, '누가 만들었나' 줄 모양은 그대로)
② 앱 물체 없이 TD만 골랐으면(지금은 알림만): 결과 화면 위 작은 목록(새 컴포넌트, 총괄이 자리 결정) — `replyLines(tdPick)` 줄들 + 단추 둘:
"구조에서 보기"(`structureTabRequest.open('td')` + `tdPick.chain` 경로들 강조 — 구조 화면이 이미 `tdUpstream`으로 강조하는 방식 재사용) ·
"Blender에서 이어 고르기"(`tdPick.follow`의 `engine:'blender'` u,v → PK-06 Blender 고르기, B2 계약이 나오면).
e2e 제안(`app/e2e/td-pick.spec.ts`, 가짜 `creativeConnections.tdPick`이 `td-pick.fixtures.json`의 `composite`를 돌려줌): TD 그림 위 클릭 → 목록에 "TOP 픽셀 · noiseTOP /cw_probe/look … 몫" · "Blender 그림(from_blender)" · "하나로 못 정함" 줄, 빈 테두리 클릭 → 알림만.

## 5. 나중(지금 하지 않음) — 사람이 누를 때만 도는 우회 실험
TD 다리에는 `{"v":1,"contrib":{"u","v","target"},"ack"}`가 있다: `/cw_probe/lab_N` **사본**에서 그 단계를 우회(또는 읽기만 하는 입력을 끊어) 그 점의 밝기 차이를 재고 사본을 지운다. 원본은 읽기만(fake-sdk 시험 `Contrib.*`).
PK-18 전이라 **앱이 저절로 보내지 않는다**(Python 시험 `test_the_app_never_sends_an_experiment_by_itself`가 app/src에서 보내는 곳이 td-pick.ts 밖에 없음을 지킴).
켜려면: 목록의 TD 후보 옆 "빼 보면?" 단추(사람이 한 번 누름) → `tdContrib`(1절과 같은 모양 검사, `{u,v,target}`, target은 최신 구조 경로) → `contribCandidate(target, res.data)`.
사용자 확인 대상인지: 사본 생성은 TD-WRITE 안전장치("우리 전용 COMP 안에만") 안이지만 GPU 비용이 있고 PK-18 순서상 총괄 판단.

## 6. 선택(계약 v0 확장 — 급하지 않음)
- `SelectionCandidate.follow?: { engine: EngineId; u: number; v: number }` — 지금은 td-pick.ts 반환의 `follow`에만 있음. PK-06(Blender 고르기)과 이을 때 계약에 두면 좋음.
- 장 번호 맞추기: 지금 앱 `frameId`는 앱이 받은 순서(데스크톱 latestOnly가 장을 버려 TD가 보낸 순서와 다름). 그래서 TD는 장 번호 대신 **장 나이(ageMs)와 네트워크가 바뀐 시각**으로 "그 장 뒤에 바뀜"을 판정한다. 정확히 맞추려면 `CWF2`(머리에 TD 보낸 번호 uint32) 제안 — FrameParser·external-picture 변경이라 총괄 판단.

## 시험
- 이미 이 PR: Python `test_touchdesigner.Pick.*`(11) · `Contrib.*`(3) · `Refresh.*` · `PickLoopback.test_pick_over_real_tcp`(진짜 TCP 7421, flock) · `PickFixture.*` · vitest `td-pick.test.ts`(11).
- 이 요청 반영 시 추가할 것: `desktop/connections.test.cjs`에 "tdPick: 모양 검사(u=1·frameId -1·view 상대경로 거절) + 가짜 TD 피어가 CWC1 pick에 CWK1 data로 답하면 그대로 돌려줌 + 답 없으면 3초 뒤 unknown" (flock).
