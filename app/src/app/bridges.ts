/**
 * Ableton Live · Max 9 연결(2026-11-07, 사용자 "TD·Blender 연결하듯이"): 앱이 켜질 때 두 포트(7423·7424)에서 기다리고,
 * 그 프로그램이 붙으면 실제 구조를 구조 탭에, 실시간 값(Ableton 템포·박·재생·세기 / Max 소리 세기·UI 값)을 bridgeValues에.
 * 값 바꾸기·실행 취소는 TD·Blender와 같은 길(external-edits: 답을 기다리고, 그동안 바뀌었으면 덮지 않음).
 */
import { useEffect } from 'react'
import { structureStores } from '../loop/td-structure.ts'
import { carryMaxUids } from '../loop/target-resolve.ts'
import { appNotice } from './app-notice.ts'
import type { CreativeConnections } from './connections.ts'
import { liveInputs, liveInputTargets } from '../loop/live-input.ts'
import { appRunStore } from '../loop/app-run.ts'
import type { Project } from '../model/types.ts'

export type BridgeKey = 'ableton' | 'max'
export interface BridgeNow { state: 'off' | 'waiting' | 'connected'; values: (number | null)[]; at: number; /** 붙은 횟수(다시 붙으면 watch를 다시 보냄) */ connects: number }
const now: Record<BridgeKey, BridgeNow> = { ableton: { state: 'off', values: [], at: 0, connects: 0 }, max: { state: 'off', values: [], at: 0, connects: 0 } }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())
export const bridgeValues = {
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  get: (k: BridgeKey) => now[k],
  /** 시험·화면용 이름 붙인 값 */
  named(k: BridgeKey): { name: string; value: number | null }[] {
    const v = now[k].values
    if (k === 'ableton') return ['템포', '곡 위치(박)', '재생 중', '마스터 세기', '트랙 1 세기', '트랙 2 세기', '트랙 3 세기', '트랙 4 세기'].slice(0, v.length).map((name, i) => ({ name, value: v[i] ?? null }))
    return v.map((value, i) => ({ name: i === 0 ? '소리 세기' : `UI 값 ${i}`, value }))
  },
}
const NAME: Record<BridgeKey, string> = { ableton: 'Ableton', max: 'Max' }

export function useBridges(): void {
  useEffect(() => {
    const c = window.creativeConnections, offs: (() => void)[] = []
    const wire = (k: BridgeKey, start?: () => Promise<unknown>, onStructure?: CreativeConnections['onAbletonStructure'], onValues?: CreativeConnections['onAbletonValues'], onState?: CreativeConnections['onAbletonState']) => {
      if (!start) return
      // USER_ACTION_QUEUE 101: Max 상자를 지워 경로가 밀려도 저장된 id(obj-N)가 같은 상자를 같은 대상으로(carryMaxUids) — 다리가 다시 붙으면 앞 스냅숏을 잊음
      let carry = false
      offs.push(onStructure?.((s) => { structureStores[k].set(k === 'max' && carry ? carryMaxUids(structureStores.max.get()?.structure, s) : s); carry = true }) ?? (() => {}))
      offs.push(onValues?.((v) => { now[k] = { ...now[k], values: v, at: Date.now() }; emit() }) ?? (() => {}))
      offs.push(onState?.((st) => {
        if (st === 'connected' || st === 'waiting') { carry = false; now[k] = { ...now[k], state: st, connects: now[k].connects + (st === 'connected' ? 1 : 0) }; emit(); if (st === 'connected') appNotice(`${NAME[k]}에 연결됐어요 — 뒤에서 연결 유지 · 편집은 구조 화면의 "${NAME[k]} 실제 구조 · 세부 수정"`) }
        else appNotice(st.startsWith('refused:wrong-program') ? `${NAME[k]} 포트로 다른 프로그램(${st.slice(22)})이 붙으려 해서 받지 않았어요 — Live에서 지운 옛 CW Bridge 장치가 아직 살아 있으면 Live 세트를 새로 열면 사라져요` : st.startsWith('refused:malformed') ? `${NAME[k]}에서 온 메시지 모양이 틀려 그 연결을 끊었어요(${st.slice(18)}) — 다시 붙으면 이어져요` : `${NAME[k]} 포트로 받지 않은 연결이 왔어요(${st.slice(8)}) — ${NAME[k]} 쪽 연결 파일이 옛것이거나 다른 프로그램`)
      }) ?? (() => {}))
      now[k] = { ...now[k], state: 'waiting' }; emit()
      start().catch((e: unknown) => appNotice(`${NAME[k]} 연결 포트를 열 수 없어요: ${e instanceof Error ? e.message : String(e)}`))
    }
    if (c?.onAbletonWatch) offs.push(c.onAbletonWatch((w) => liveInputs.values(w)))
    // APP-RUN-01: 외부 앱 실행·연결 상태(편집 탭과 무관하게 앱이 켜져 있는 동안 계속) — 끊기면 알림(앱의 다리가 스스로 다시 붙음, 우리 포트는 켜질 때부터 계속 기다림)
    if (c?.onAppRunState) offs.push(c.onAppRunState((l) => appRunStore.set(l)))
    if (c?.onAppRunReconnect) offs.push(c.onAppRunReconnect((a) => appNotice(`${appRunStore.of(a)?.label ?? a} 연결이 끊겨 다시 잇는 중이에요 — 앱 쪽 다리가 스스로 다시 붙어요(오래 안 되면 앱을 다시 켜요)`)))
    void c?.appRunStatus?.().then((l) => appRunStore.set(l)).catch(() => undefined)
    if (c) {
      wire('ableton', c.startAbleton?.bind(c), c.onAbletonStructure?.bind(c), c.onAbletonValues?.bind(c), c.onAbletonState?.bind(c))
      wire('max', c.startMax?.bind(c), c.onMaxStructure?.bind(c), c.onMaxValues?.bind(c), c.onMaxState?.bind(c))
    }
    return () => offs.forEach((f) => f())
  }, [])
}

/**
 * PD-08A A3: 작품의 Live 입력 노드 목록이 바뀌거나 Live가 (다시) 붙으면 "이 값들을 보내 줘"(watch)를 다시 보낸다.
 * 같은 목록·같은 연결이면 보내지 않음. 답(범위)은 노드를 만들 때 이미 받았으므로 여기서는 쓰지 않는다.
 */
export function useLiveInputSync(project: Project): void {
  const targets = JSON.stringify(liveInputTargets(project).map((t) => [t.path, t.par]))
  useEffect(() => {
    const c = window.creativeConnections
    if (!c?.abletonWatch) return
    let sentFor = ''
    const send = () => {
      const st = now.ableton.state, k = `${st}|${targets}|${now.ableton.connects}`
      if (st !== 'connected' || k === sentFor) return
      sentFor = k
      const list = (JSON.parse(targets) as [string, string][]).map(([path, par]) => ({ path, par }))
      const rev = liveInputs.setOrder(list)
      void c.abletonWatch!({ targets: list, rev }).catch(() => { sentFor = '' })
    }
    send()
    return bridgeValues.subscribe(send)
  }, [targets])
}
