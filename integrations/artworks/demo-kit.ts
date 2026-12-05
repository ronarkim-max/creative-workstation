/**
 * 데모 5종(DEMO-01~05 · 사용자 12-02 09:40 "간단하고 작게 … 장점 하나씩 따로") 짓기 글이 함께 쓰는 것.
 * 짓는 법은 기존 작품(interplay·tidewell)과 같다: 앱의 실제 명령(store.dispatch — 사람·AI가 화면·MCP로 보내는 Op)만으로 짓고, 손으로 고친 JSON 없음.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createDocumentStore } from '../../app/src/model/history.ts'
import { aiCanvasProject } from '../../app/src/loop/templates.ts'
import { blendSceneNode, type BlendAsset } from '../../app/src/model/blend.ts'
import { serializeProject } from '../../app/src/model/session.ts'
import { validateProject } from '../../app/src/model/validate.ts'
import type { Op } from '../../app/src/model/commands.ts'
import type { GraphNode, Project } from '../../app/src/model/types.ts'
import { readSceneWithSidecar, type SceneRead } from './tidewell/project/build_project.ts'

export const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')

/** 작품 하나 짓기: run(라벨, 명령들) = 실행 취소 한 칸씩 · 끝에 검사 */
export function demoStore(name: string) {
  const store = createDocumentStore(aiCanvasProject(name))
  let ops = 0, k = 0
  const run = (label: string, list: Op[]) => { const r = store.dispatch({ id: `demo-${++k}`, label, origin: 'user', ops: list }); if (!r.ok) throw new Error(`${label}: ${r.error.message}`); ops += list.length }
  const finish = (): { project: Project; json: string; ops: number } => {
    const project = store.getSnapshot().document
    const bad = validateProject(project); if (bad.length) throw new Error(`작품 검사 실패: ${JSON.stringify(bad.slice(0, 3))}`)
    return { project, json: serializeProject(project), ops }
  }
  return { store, run, finish, doc: () => store.getSnapshot().document }
}

/** 장면 읽기: --read면 진짜 내장 Blender 사이드카(CW_BLENDER_SIDECAR)로 읽어 sceneJson에 남김 · 아니면 남긴 것(지문이 .blend와 같은지 확인) */
export function sceneFor(blend: string, sceneJson: string): SceneRead {
  if (process.argv.includes('--read') || !existsSync(sceneJson)) {
    const py = process.env.CW_BLENDER_SIDECAR ?? process.env.CW_BPY_PYTHON
    if (!py) throw new Error('장면을 읽으려면 CW_BLENDER_SIDECAR(bpy가 깔린 python)')
    writeFileSync(sceneJson, JSON.stringify(readSceneWithSidecar(py, blend), null, 1) + '\n')
  }
  const scene = JSON.parse(readFileSync(sceneJson, 'utf8')) as SceneRead
  if (scene.file.sha256 !== sha256(readFileSync(blend))) throw new Error(`${sceneJson}이 지금 .blend와 다름 — --read로 다시 읽기`)
  return scene
}

/** 앱 가져오기(blend-client importBlendScene)와 같은 장면 노드 */
export function blendNodeOf(scene: SceneRead, tag: string): GraphNode {
  const asset: BlendAsset = { copy: `${scene.file.sha256}.blend`, source: { name: scene.file.name, sha256: scene.file.sha256 }, blenderVersion: scene.file.blenderVersion }
  const groups = scene.objects.flatMap((o) => o.modifiers.filter((m) => m.group).map((m) => ({ ref: { object: o.name, modifier: m.name, group: m.group! }, iface: scene.groups.find((g) => g.name === m.group)?.interface ?? [] })))
  return blendSceneNode(`node-blend-${scene.file.sha256.slice(0, 8)}-${tag}`, asset, groups, scene.objects.filter((o) => o.type === 'MESH').map((o) => o.name).slice(0, 8))
}

export const isMain = (url: string) => !!process.argv[1] && new URL(url).pathname === process.argv[1]
