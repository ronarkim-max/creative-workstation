/**
 * BLEND-EMBED-01(#112) 합침 — 시작 카드의 '내장 Blender 예제 · 솔라펑크 가지'와 잇기 실행을 App에 잇는 훅(App.tsx를 키우지 않게 여기).
 * 사용자 원문(2026-11-17 08:52): "시퀀서 박으로 Geometry Nodes 입력을 움직이고, 3D에서 계산된 값을 다시 신스 파라미터에 연결하는 예제도 하나 만들어줘."
 * 예제 = 배포본에 든 실제 .blend(integrations/blender-embed/examples)를 **가져오기와 같은 길**(앱 관리 사본 → 내장 Blender가 읽음)로 넣고,
 * 같은 실행 취소 한 칸에 음악(킥·하이햇·FM 베이스)과 잇기(킥 박 → Spread · 가지 면적 → FM 변조 지수)를 넣는다. MOCK 없음.
 * 내장 Blender가 없으면 단추가 꺼지고 이유를 말한다(가짜 값으로 대신하지 않음 — EXTERNAL-BASE-01).
 */
import { useEffect, useState } from 'react'
import { solarpunkExample, SOLARPUNK_INPUT, SOLARPUNK_REF } from '../loop/solarpunk-example.ts'
import type { BlendScene } from '../loop/blend-sidecar.ts'
import type { Op } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import { measurePort, type BlendSpec } from '../model/blend.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { blendAvailability, blendBridge, blendSync, importBlendScene, type BlendStatusReply } from './blend-client.ts'
import { blendLinkRun } from './blend-link-run.ts'
import { newMusicId } from './music-shared.ts'
import { appNotice } from './app-notice.ts'

export const SOLARPUNK_WORK_NAME = '솔라펑크 가지 — 내장 Blender · 시퀀서'

/** 진짜로 읽힌 장면이 예제의 관계를 담고 있는지 확인하고(아니면 이유와 함께 멈춤) 음악·잇기 명령을 만든다 */
export function solarpunkOps(node: GraphNode & { blend: BlendSpec }, scene: BlendScene, newId: (p: string) => string = newMusicId): Op[] {
  const { object, modifier, group } = SOLARPUNK_REF
  const g = scene.groups.find((x) => x.name === group)
  if (!scene.objects.some((o) => o.name === object && o.modifiers.some((m) => m.name === modifier && m.group === group)) || !g) throw new Error(`예제 장면에 '${object}'의 Geometry Nodes 그룹 '${group}'이 없어요`)
  if (!node.blend.exposed.some((x) => x.input === SOLARPUNK_INPUT && x.ref.object === object)) throw new Error(`예제 장면의 그룹에 숫자 입력 '${SOLARPUNK_INPUT}'이 없어요`)
  if (!node.ports.some((p) => p.id === measurePort(object, 'area'))) throw new Error(`예제 장면에 '${object}' 면적 출력이 없어요`)
  const { music, links } = solarpunkExample(newId)
  return [{ type: 'music.set', args: { music } }, { type: 'blend.links', args: { nodeId: node.id, links } }]
}

/**
 * @param project 지금 작품(바뀔 때마다 사이드카·잇기를 맞춤)
 * @param begin 새 작품으로 바꾸기(사람이 저장 안 한 작품을 지키는 물음 포함) — 바꿨으면 그 저장소
 */
export function useBlendStart(project: Project, begin: (name: string) => Promise<DocumentStore | null>): { onBlendExample?: () => void; blendWhy?: string } {
  const [avail, setAvail] = useState<BlendStatusReply>({ state: 'missing', why: '이 실행본에는 내장 Blender가 없어요(데스크톱 앱에서만)' })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const b = blendBridge(); if (!b?.blendStatus || !b.blendImport) return
    let live = true
    const read = () => { void b.blendStatus!().then((r) => { if (live) setAvail(blendAvailability(r)) }, () => undefined) }
    read()
    const off = b.onBlendState?.(read)
    return () => { live = false; off?.() }
  }, [])
  useEffect(() => { blendSync.update(project); blendLinkRun.setProject(project) }, [project])
  useEffect(() => () => blendLinkRun.dispose(), [])
  const usable = avail.state === 'ready' || avail.state === 'starting'
  if (!usable) return { blendWhy: avail.why ?? '이 실행본에는 내장 Blender가 없어요' }
  if (busy) return { blendWhy: '예제 장면을 내장 Blender로 읽는 중…' }
  return {
    onBlendExample: () => {
      setBusy(true)
      void importBlendScene(() => begin(SOLARPUNK_WORK_NAME), { x: 80, y: 80 }, { example: 'solarpunk', label: '내장 Blender 예제: 솔라펑크 가지', prepare: (node, scene) => solarpunkOps(node, scene) })
        .then((r) => {
          setBusy(false)
          if (r.ok === true) appNotice('솔라펑크 가지 예제 — 음악을 재생하면 킥 박이 가지를 벌리고, 계산된 가지 면적이 베이스 FM 변조 지수를 움직여요')
          else if (r.ok === false) { appNotice(`내장 Blender 예제를 못 열었어요 · ${r.why}`) }
        }, (e) => { setBusy(false); appNotice(`내장 Blender 예제를 못 열었어요 · ${e instanceof Error ? e.message : String(e)}`) })
    },
  }
}
