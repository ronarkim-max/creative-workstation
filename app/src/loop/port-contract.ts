/**
 * I119-B(#119 B절 첫 줄) — 외부 값 하나(포트)가 드러내는 계약: "실제 앱 대상, 읽기/쓰기, 값·이벤트 종류, 단위·범위, 준비/예약/적용 확인 가능 여부".
 * 기존 adapter-caps.ts(어댑터 원본과 대조하는 쓰기 표)를 **확장**한다 — 쓰기 길은 그 표에서 그대로 가져오고, 여기서는 나머지 칸만 더한다.
 * 각 칸은 어댑터 원본에서 확인한 사실만(port-contract.test.ts가 원본 글을 읽어 대조). 지원 수준을 부풀리지 않는다:
 *  - schedule(수신 쪽 예약): 지금 **어느 대상도** 예약 시각을 받아 그때 적용한다고 확인되지 않음 → 모두 false(이슈 "수신 쪽 예약이 확인되는 곳에서만 미리 예약").
 *  - confirm(적용 확인): 'reply'(받는 쪽이 적용 뒤 답) · 'readback'(다음 구조·값에서 되읽어 봄 — 다리는 '보냄'만 답함) · 'none'(보내고 끝 — 받았는지 모름).
 *  - stableId: 그 프로그램이 다시 열어도 같은 ID를 주는가. 'socket-identifier'(Blender GN 소켓) · 'none'(경로·이름 + 종류 확인 — target-resolve.ts).
 */
import { ADAPTER_CAPS, type BindingProgram } from './adapter-caps.ts'

export type PortTarget = BindingProgram | 'embedded-blender-gn' | 'embedded-pd' | 'seq-osc'
export interface PortContract {
  target: string
  read: boolean
  write: boolean
  kind: 'value' | 'event' | 'value+event'
  /** 단위·범위를 어디서 아나 */
  range: 'declared' | 'mapping' | 'none'
  schedule: false
  confirm: 'reply' | 'readback' | 'none'
  stableId: 'socket-identifier' | 'none'
  note: string
}
const w = (p: BindingProgram) => ADAPTER_CAPS[p].write !== null

export const PORT_CONTRACT: Record<PortTarget, PortContract> = {
  td: { target: 'TD CHOP 채널', read: true, write: w('td'), kind: 'value', range: 'mapping', schedule: false, confirm: 'none', stableId: 'none', note: '받기만(tdWatch). 범위는 잇기 매핑 lo·hi' },
  'td-par': { target: 'TD 연산자 값', read: true, write: w('td-par'), kind: 'value', range: 'declared', schedule: false, confirm: 'readback', stableId: 'none', note: 'tdSet은 보냄만 답함(sent) — 적용은 다음 구조에서 되읽음 · 범위는 TD가 선언한 것(TdPar.range)이 있을 때만' },
  blender: { target: 'Blender 다리 물체·모디파이어 값', read: true, write: w('blender'), kind: 'value', range: 'declared', schedule: false, confirm: 'readback', stableId: 'none', note: 'blenderSet은 보냄만 답함(sent) — 다음 구조에서 되읽음' },
  max: { target: 'Max UI 상자 value', read: true, write: w('max'), kind: 'value', range: 'declared', schedule: false, confirm: 'readback', stableId: 'none', note: 'maxBridgeSet은 보냄 · 다리 쓰기 기록(trace id)과 다음 값에서 되읽음' },
  ableton: { target: 'Live 곡·트랙·장치 값', read: true, write: w('ableton'), kind: 'value', range: 'declared', schedule: false, confirm: 'readback', stableId: 'none', note: '자동화·꺼진 파라미터는 다리가 실행 때 거절(adapter-caps runtimeRefusals)' },
  midi: { target: 'MIDI CC', read: true, write: w('midi'), kind: 'value', range: 'declared', schedule: false, confirm: 'none', stableId: 'none', note: '받기만 · CC 0..127' },
  pd: { target: '앱 안 Pd [s cw_out_…] 값(그물 받기 · Pd → Blender 잇기 원천)', read: true, write: w('pd'), kind: 'value', range: 'mapping', schedule: false, confirm: 'none', stableId: 'none', note: '받기만 · 음악 처리기 보고(trackOut, 약 4096프레임마다)로 옴 — 재생 중에만 · 트랙·[s]가 없으면 원천 없음' },
  mic: { target: '마이크 세기·음높이', read: true, write: w('mic'), kind: 'value', range: 'declared', schedule: false, confirm: 'none', stableId: 'none', note: '받기만' },
  'embedded-blender-gn': { target: '내장 Blender GN 그룹 입력', read: true, write: true, kind: 'value', range: 'declared', schedule: false, confirm: 'reply', stableId: 'socket-identifier', note: '사이드카가 적용 뒤 답(stamp면 실제 값 되읽기 readback) · min/max는 그룹 인터페이스 선언 · 소켓 identifier로 다시 찾음' },
  'embedded-pd': { target: '앱 안 Pd [r 이름] / [s cw_out_…]', read: true, write: true, kind: 'value+event', range: 'none', schedule: false, confirm: 'none', stableId: 'none', note: '처리기 메시지(답 없음) · [s cw_out_…]가 있으면 그 값으로 관찰 · 다음 64표본 블록에 적용(tools/pd-latency.test.ts 실측)' },
  'seq-osc': { target: '시퀀서 OSC(TD 7401·Max 7405)', read: false, write: true, kind: 'value+event', range: 'none', schedule: false, confirm: 'none', stableId: 'none', note: "UDP 보내고 끝 — 'streamed-unconfirmed'는 받았다는 뜻이 아님 · OSC 타임태그 없음(즉시)" },
}
