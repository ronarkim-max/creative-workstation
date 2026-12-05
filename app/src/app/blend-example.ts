/**
 * BLEND-EMBED-01(#112) 합침 — 내장 Blender 잇기 실행을 App에 잇는 훅(App.tsx를 키우지 않게 여기) + **시험 전용** 장면 입구.
 * 예제 제거(사용자 2026-11-21 19:09 — DECISION_REQUESTS 같은 날 항목): 사용자에게 보이는 내장 Blender 예제와 배포본 예제 장면은 없다.
 * 진짜 Blender 종단 시험(가져오기 길 · GN 편집 · 박 → GN 입력 · 평가 면적 → FM)을 지키려고 시험 장면 입구만 남는다:
 * 시험 열쇠(test-scenes.ts)가 켜졌을 때만 단추가 보이고, 장면 파일은 데스크톱이 CW_TEST_BLEND로 받은 시험 자산(app/e2e/assets/blend)뿐 — 배포본에는 없음.
 * 같은 실행 취소 한 칸에 음악(킥·하이햇·FM 베이스)과 잇기(킥 박 → Spread · 면적 → FM 변조 지수)를 넣는다. MOCK 없음.
 */
import { noteObservedVersion } from './ai-knowledge.ts'
import { useEffect, useState } from 'react'
import { beatAreaExample, GN_LINK_INPUT, GN_LINK_REF } from '../loop/beat-area-example.ts'
import type { BlendScene } from '../loop/blend-sidecar.ts'
import type { Op } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import { measurePort, type BlendSpec } from '../model/blend.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { blendAvailability, blendBridge, blendSync, importBlendScene, type BlendStatusReply } from './blend-client.ts'
import { blendLinkRun } from './blend-link-run.ts'
import { newMusicId } from './music-shared.ts'
import { appNotice } from './app-notice.ts'

import { testScenesOn } from './test-scenes.ts'

export const BLEND_TEST_WORK_NAME = '시험 장면 — 내장 Blender · 시퀀서'

/** 진짜로 읽힌 장면이 예제의 관계를 담고 있는지 확인하고(아니면 이유와 함께 멈춤) 음악·잇기 명령을 만든다 */
export function beatAreaOps(node: GraphNode & { blend: BlendSpec }, scene: BlendScene, newId: (p: string) => string = newMusicId): Op[] {
  const { object, modifier, group } = GN_LINK_REF
  const g = scene.groups.find((x) => x.name === group)
  if (!scene.objects.some((o) => o.name === object && o.modifiers.some((m) => m.name === modifier && m.group === group)) || !g) throw new Error(`시험 장면에 '${object}'의 Geometry Nodes 그룹 '${group}'이 없어요`)
  if (!node.blend.exposed.some((x) => x.input === GN_LINK_INPUT && x.ref.object === object)) throw new Error(`시험 장면의 그룹에 숫자 입력 '${GN_LINK_INPUT}'이 없어요`)
  if (!node.ports.some((p) => p.id === measurePort(object, 'area'))) throw new Error(`시험 장면에 '${object}' 면적 출력이 없어요`)
  const { music, links } = beatAreaExample(newId)
  return [{ type: 'music.set', args: { music } }, { type: 'blend.links', args: { nodeId: node.id, links } }]
}

/**
 * @param project 지금 작품(바뀔 때마다 사이드카·잇기를 맞춤)
 * @param begin 새 작품으로 바꾸기(사람이 저장 안 한 작품을 지키는 물음 포함) — 바꿨으면 그 저장소
 */
export function useBlendStart(project: Project, begin: (name: string) => Promise<DocumentStore | null>): { onBlendTest?: () => void; blendWhy?: string } {
  const [avail, setAvail] = useState<BlendStatusReply>({ state: 'missing', why: '이 실행본에는 내장 Blender가 없어요(데스크톱 앱에서만)' })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const b = blendBridge(); if (!b?.blendStatus || !b.blendImport) return
    let live = true
    const read = () => { void b.blendStatus!().then((r) => { const a = blendAvailability(r); noteObservedVersion('blender', a.version); if (live) setAvail(a) }, () => undefined) } // 검토 항목 6: 관측한 판만 AI 기록 문맥에
    read()
    const off = b.onBlendState?.(read)
    return () => { live = false; off?.() }
  }, [])
  useEffect(() => { blendSync.update(project); blendLinkRun.setProject(project) }, [project])
  useEffect(() => () => blendLinkRun.dispose(), [])
  if (!testScenesOn()) return {}
  const usable = avail.state === 'ready' || avail.state === 'starting'
  if (!usable) return { blendWhy: avail.why ?? '이 실행본에는 내장 Blender가 없어요' }
  if (busy) return { blendWhy: '시험 장면을 내장 Blender로 읽는 중…' }
  return {
    onBlendTest: () => {
      setBusy(true)
      void importBlendScene(() => begin(BLEND_TEST_WORK_NAME), { x: 80, y: 80 }, { example: 'test', label: '내장 Blender 시험 장면', prepare: (node, scene) => beatAreaOps(node, scene) })
        .then((r) => {
          setBusy(false)
          if (r.ok === true) appNotice('시험 장면 — 음악을 재생하면 킥 박이 Spread를 움직이고, 계산된 면적이 베이스 FM 변조 지수를 움직여요')
          else if (r.ok === false) { appNotice(`내장 Blender 시험 장면을 못 열었어요 · ${r.why}`) }
        }, (e) => { setBusy(false); appNotice(`내장 Blender 시험 장면을 못 열었어요 · ${e instanceof Error ? e.message : String(e)}`) })
    },
  }
}
