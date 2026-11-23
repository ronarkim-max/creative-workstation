/**
 * 바깥 입력 장부를 한 곳에서(결과 바퀴가 바깥 입력 노드의 지금 값을 물을 때): Live 값 → MIDI → 마이크 → 시연 패드(WEK-01) 차례.
 * App.tsx에 줄줄이 쓰던 것을 옮김(파일 크기 상한 · 새 입력을 더할 때 App을 늘리지 않게). 없으면 undefined(결과 바퀴가 0 — 지어내지 않음).
 */
import type { NodeId, Project } from '../model/types.ts'
import { liveInputs } from './live-input.ts'
import { midiInputs } from './midi-input.ts'
import { micInputs } from './mic-input.ts'
import { pointerInputs } from './pointer-input.ts'

export const externalValueFor = (doc: Project, id: NodeId): number | undefined =>
  liveInputs.valueFor(doc, id) ?? midiInputs.valueFor(doc, id) ?? micInputs.valueFor(doc, id) ?? pointerInputs.valueFor(doc, id)
