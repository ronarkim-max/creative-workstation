/**
 * FX-01(FINAL-COMPLETION 11-26 · SURVEY_A_F D-1 · F-07 — 사용자 "모두 코드로"): 앱이 꺼진 뒤 끝나지 않은 여러 앱 묶음을 다시 켠 앱이 되돌린다.
 * 엔진(`loop/external-group.ts` recover — Saga 보상, TXN-RECOVER-BACK)과 기록(`app/external-group.ts` GroupStore)은 이미 있었고
 * **제품에서 부르는 곳이 없었다**. 이 파일은 새 체계가 아니라 그 둘을 앱 시작·다리 연결에 잇는 줄이다.
 *
 *  - 언제: 앱이 뜬 뒤 한 번, 그리고 바깥 앱(TD·Blender·Max·Live) 구조가 새로 올 때마다(= 그 앱 다리가 붙어 말하고 있음).
 *  - 무엇에: 지난 실행의 묶음 중 끝나지 않은 것(running·rolling-back·undoing). 엔진이 '보내는 중'을 '됐는지 모름'으로 바꾸고 거꾸로 되돌린다.
 *  - 길(ports): 실행 취소와 같은 묶음 길(`undo-group.ts` groupPorts — PK-18 거래·CAS 그대로). 단 **지금 말하는 앱만** 넣는다.
 *    안 붙은 앱이 필요한 묶음은 엔진이 waiting으로 두고(아무것도 보내지 않음) 그 앱이 붙으면 다시 본다.
 *  - CAS(바뀌지 않은 규칙): 우리가 넣은 값 그대로일 때만 원래 값으로. 사람이 그 사이 바꾼 값은 덮지 않고 걸음 이름·이유로 알린다(needs-person).
 *  - 알림: 기존 알림 줄(appNotice) — 새 패널 없음. 기다림은 묶음마다 한 번, 결과는 묶음마다 한 번.
 *
 * ASSUMPTION GROUP-RECOVER-READY(Claude 11-26): "다리가 붙었다" = 이번 실행에서 그 앱 구조를 한 번이라도 받음(structureStores — 이 실행 메모리에만 있음).
 *   구조를 받아야 관찰(observe)로 '됐는지 모름' 걸음을 정리할 수 있어서다. 받은 뒤 끊겼으면 보내기가 '연결 안 됨'으로 거절 → needs-person으로 정직하게 남음.
 *   작품 걸음(internal·embedded-blender)은 작품이 열려 있으면 준비됨 — 지난 실행의 작품 실행 취소 기록은 없으므로 그 걸음은 손대지 않고 알림(docEntryPort의 conflict).
 */
import { useEffect, useRef } from 'react'
import type { Group, Ports, StepEngine } from '../loop/external-group.ts'
import { structureStores, type StructureSource } from '../loop/td-structure.ts'
import type { DocumentStore } from '../model/history.ts'
import { appNotice } from './app-notice.ts'
import { appRunStore, type RunApp } from '../loop/app-run.ts'
import { bridgeValues, type BridgeKey } from './bridges.ts'
import { externalGroups, type GroupStore } from './external-group.ts'
import { APP_NAME, appsOf, groupPorts, problems } from './undo-group.ts'

const SRC: Partial<Record<StepEngine, StructureSource>> = { td: 'td', blender: 'blender', max: 'max', live: 'ableton' }
type Bridge = { blendRequest?: unknown; cmAdopt?: unknown } | undefined
const bridge = (): Bridge => (globalThis as unknown as { creativeConnections?: Bridge }).creativeConnections

const RUN: Partial<Record<StructureSource, RunApp>> = { td: 'touchdesigner', blender: 'blender', max: 'max' }
const BRIDGE: Partial<Record<StructureSource, BridgeKey>> = { max: 'max', ableton: 'ableton' }
/**
 * 그 앱이 **지금** 이어져 있나(Codex 검토: 구조를 한 번 받은 것만으로는 아님). 데스크톱 앱 실행기(appRunStore)가 그 앱을 보고 있으면 'connected'일 때만,
 * Max·Live 다리 상태(bridgeValues)가 'waiting'(끊김)이면 아님. 둘 다 모르면(브라우저·가짜 다리) 구조를 받은 것으로.
 */
export function connectedNow(s: StructureSource): boolean {
  const run = RUN[s] ? appRunStore.of(RUN[s]!) : undefined
  if (run && run.state !== 'connected') return false
  const br = BRIDGE[s] ? bridgeValues.get(BRIDGE[s]!) : undefined
  return !(br && br.state === 'waiting')
}
/** 지금 말하는 엔진만 남긴 길(나머지는 엔진이 waiting으로 둠) */
export function readyPorts(all: Ports, store: DocumentStore | null, has: (s: StructureSource) => boolean = (s) => structureStores[s].get() !== null, b: Bridge = bridge()): Ports {
  const out: Ports = {}
  for (const [k, port] of Object.entries(all) as [StepEngine, Ports[StepEngine]][]) {
    const src = SRC[k]
    const ok = src ? has(src) && connectedNow(src) : k === 'internal' || k === 'embedded-blender' ? !!store : k === 'cm-blender' ? !!b?.blendRequest : k === 'cm-ext' ? !!b?.cmAdopt : false
    if (ok && port) out[k] = port
  }
  return out
}

/** 되돌린 묶음 하나의 알림 글. 되돌림(undone)과 '적용되지 않았던 것으로 확인'(not-applied)을 따로 센다(Codex 검토 ①) */
export function recoveredText(g: Group): string {
  const n = g.steps.length, apps = appsOf(g).join('·')
  const undone = g.state.filter((s) => s === 'undone').length, never = g.state.filter((s) => s === 'not-applied').length
  const head = `지난 실행에서 끝나지 않은 묶음 「${g.label}」(${apps})`
  const neverNote = never ? ` · ${never}곳은 적용되지 않았던 것으로 확인(보낼 것 없음)` : ''
  if (g.phase === 'rolled-back' || g.phase === 'undone') {
    const rest = n - undone - never
    return `${head} — ${undone ? `앞서 바뀐 ${undone}곳을 원래 값으로 되돌렸어요(앱이 답함)` : '바뀐 곳이 없었어요'}${neverNote}${rest > 0 ? ` · ${rest}곳은 보내지 않았거나 그대로였어요` : ''} · 이 기록은 작품 파일이 아니라 이 컴퓨터의 작업 기록이에요`
  }
  return `${head} — ${undone + never}/${n}곳만 원래 값(되돌림 ${undone}${never ? ` · 적용 안 됐던 것 ${never}` : ''}) · ${problems(g)}`
}
const waitingText = (g: Group, missing: string[]) => `지난 실행에서 끝나지 않은 여러 앱 묶음 「${g.label}」 — ${missing.join('·')} 연결을 기다려요 · 붙으면 우리가 넣은 값 그대로인 곳만 원래 값으로 되돌려요(그새 사람이 바꾼 값은 덮지 않음)`

/** 한 번 보기. told = 이번 실행에서 이미 기다림을 알린 묶음 */
export async function recoverOnce(groups: GroupStore, ports: Ports, told: Set<string>, say: (t: string) => void = appNotice): Promise<{ recovered: Group[]; waiting: Group[] }> {
  const r = await groups.recover(ports)
  for (const g of r.recovered) say(recoveredText(g))
  for (const g of r.waiting) {
    if (told.has(g.id)) continue
    told.add(g.id)
    const need = [...new Set(g.steps.filter((s, i) => !ports[s.engine] && !['pending', 'refused', 'conflict', 'undone', 'not-applied'].includes(g.state[i]!)).map((s) => APP_NAME[s.engine] ?? s.engine))]
    say(waitingText(g, need))
  }
  return r
}

/** 앱에 하나: 뜬 뒤 한 번 + 바깥 앱 구조가 올 때마다. 겹쳐 돌지 않게 한 줄로. */
export function useGroupRecovery(store: DocumentStore | null): void {
  const ref = useRef(store)
  useEffect(() => { ref.current = store })
  useEffect(() => {
    const told = new Set<string>()
    let busy = false, again = false, live = true
    const go = async () => {
      if (busy) { again = true; return }
      busy = true
      try { do { again = false; if (!externalGroups.all().some((g) => g.run !== externalGroups.runId && !['committed', 'rolled-back', 'needs-person', 'undone'].includes(g.phase))) break; await recoverOnce(externalGroups, readyPorts(groupPorts(ref.current), ref.current), told) } while (again && live) } catch { /* 다음 연결에서 다시 */ } finally { busy = false }
    }
    const t = setTimeout(() => { void go() }, 0)
    // 연결 사건: 바깥 앱 구조가 옴 · 앱 실행기 상태 · Max·Live 다리 상태(다시 이어짐)
    const offs = [...(Object.keys(structureStores) as StructureSource[]).map((s) => structureStores[s].subscribe(() => { void go() })), appRunStore.subscribe(() => { void go() }), bridgeValues.subscribe(() => { void go() })]
    return () => { live = false; clearTimeout(t); offs.forEach((f) => f()) }
  }, [])
}
