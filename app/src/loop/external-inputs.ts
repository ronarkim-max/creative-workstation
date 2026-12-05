/**
 * 바깥 입력 장부를 한 곳에서(결과 바퀴가 바깥 입력 노드의 지금 값을 물을 때): Live 값 → MIDI → 마이크 → 시연 패드(WEK-01) → TD 받기 차례.
 * FIX-TF-01(DEMO-05): TD 받기 노드(TD 되돌림 /cw/td · 그물 TD 받기)는 그물 중계기가 읽는 tdChannelValues를 같이 읽는다(새 장부 없음) —
 * 예전엔 여기에 없어 식 그림·소리 입력이 늘 0이었다. 값 = 그물과 같은 normalizedRead · 오래된(TD_BACK_FRESH_MS) 값은 undefined.
 * RUE P1-io(Pd → 앱 안 시각): 그물 Pd 받기 노드([s cw_out_…] — 하나로 보기에서 Pd [s]의 '값'을 우리 노드에 이으면 생김)는 pdOut(처리기 보고 trackOut을
 * 메인 스레드에서 쥔 마지막 값 — 약 85 ms마다 · 재생 중에만)을 읽는다. 전에는 여기에 없어 식 그림·결과 화면 입력이 늘 0이었다. 값 = normalizedRead(그물과 같음) ·
 * 트랙·[s]가 작품에 없거나(pdSourceState) 재생이 멈춰 값이 지워졌으면 undefined(0 — 지어내지 않음). Pd는 바뀔 때만 보내므로 오래된 값도 지금 값(시간 한도 없음 — PD-OUT-01과 같음).
 * App.tsx에 줄줄이 쓰던 것을 옮김(파일 크기 상한 · 새 입력을 더할 때 App을 늘리지 않게). 없으면 undefined(결과 바퀴가 0 — 지어내지 않음).
 */
import type { NodeId, Project } from '../model/types.ts'
import { liveInputs } from './live-input.ts'
import { midiInputs } from './midi-input.ts'
import { micInputs } from './mic-input.ts'
import { pointerInputs } from './pointer-input.ts'
import { isMeshRead, normalizedRead } from './mesh.ts'
import { TD_BACK_FRESH_MS, tdChannelValues } from './td-back.ts'
import { pdOut, pdSendNames } from './pd-out.ts'
import { eventOpValue } from './event-ops-live.ts'
import { pdTrackOfPath } from '../model/links.ts'

function tdReadValue(doc: Project, id: NodeId): number | undefined {
  const n = doc.composition.nodes[id]
  if (!isMeshRead(n) || n.external.program !== 'td' || !('chan' in n.external)) return undefined
  const v = tdChannelValues.get(`${n.external.path}\u0000${n.external.chan}`)
  return v && Date.now() - v.at < TD_BACK_FRESH_MS ? normalizedRead(n, v.value) : undefined
}

/** 검토 D3: 트랙마다 마지막으로 본 패치 글 → 그 글의 [s cw_out_…] 이름(글이 바뀔 때만 다시 훑음 — 64000자 패치를 매 프레임 훑지 않게). 같은 뜻 = pdSourceState 'ok' */
const sendNames = new Map<string, { patch: string; names: Set<string> }>()
function pdHasSend(doc: Project, path: string, chan: string): boolean {
  const id = pdTrackOfPath(path), t = id ? doc.music?.tracks.find((x) => x.id === id) : undefined
  if (!id || !t?.pd) return false
  let c = sendNames.get(id)
  if (!c || c.patch !== t.pd.patch) { c = { patch: t.pd.patch, names: new Set(pdSendNames(t.pd.patch)) }; sendNames.set(id, c) }
  return c.names.has(chan)
}
export function pdReadValue(doc: Project, id: NodeId): number | undefined {
  const n = doc.composition.nodes[id]
  if (!isMeshRead(n) || n.external.program !== 'pd' || !('chan' in n.external)) return undefined
  if (n.external.events !== undefined) return pdHasSend(doc, n.external.path, n.external.chan) ? (() => { const v = eventOpValue(id, n.external.path, n.external.chan, n.external.events!); return v === undefined ? undefined : normalizedRead(n, v) })() : undefined // D4: 사건 연산(Counter·S&H·Pulse …) — 마지막 수 값 대신
  const v = pdOut.get(n.external.path, n.external.chan) // 값이 없으면(재생 전·멈춤) 패치 글을 보지 않음
  if (!v || !pdHasSend(doc, n.external.path, n.external.chan)) return undefined
  return normalizedRead(n, v.value)
}

export const externalValueFor = (doc: Project, id: NodeId): number | undefined =>
  liveInputs.valueFor(doc, id) ?? midiInputs.valueFor(doc, id) ?? micInputs.valueFor(doc, id) ?? pointerInputs.valueFor(doc, id) ?? tdReadValue(doc, id) ?? pdReadValue(doc, id)
