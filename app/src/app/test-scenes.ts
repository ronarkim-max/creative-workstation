/**
 * EXTERNAL-BASE-01(사용자 2026-11-16 14:5x): "mock가 존재하면 안되니까 … 작품을 외부 워크스테이션에 기반으로 만드는게 지금의 방향성" ·
 * "지금 MOCK 예제를 외부 앱 기반으로 교체".
 *
 * - 사용자에게 보이는 시작 화면·명령 검색의 예제는 외부 앱(TouchDesigner·Blender·Max·Live)이 실제로 계산하는 것뿐(세계수 · 네 프로그램 그물).
 * - 앱 안 계산 길을 지키는 화면 시험용 고정 장면(예전 '예제로'·'입자 → 소리 예제'·'작품 1')은 **시험 전용 입구**로만 남는다:
 *   이 저장소 열쇠가 '1'일 때만 시작 카드에 "시험 장면(사용자 목록에 없음)" 줄이 보인다. 화면 시험 고정틀(e2e/fixtures.ts)만 켠다 —
 *   사용자가 이 열쇠를 켜는 길은 앱에 없다. (묶인 앱 시험은 주소에 `?start=`을 못 붙여서 카드를 눌러야 하므로 열쇠로 둔다.)
 */
import type { Project } from '../model/types.ts'
import { resultFormIds } from '../loop/form3d.ts'
import { resultSimIds } from '../loop/particles.ts'
import { isBlendNode } from '../model/blend.ts'
import { resultPictureIds } from '../loop/expr-picture.ts'
import { orbitOnResult } from '../loop/orbit.ts'

export const TEST_SCENES_KEY = 'cw.testScenes.v1'
export function testScenesOn(): boolean {
  try { return localStorage.getItem(TEST_SCENES_KEY) === '1' } catch { return false }
}

/** 결과 화면의 앱 자신의 그림이 무엇인지(진실 표시) — 외부 앱 잇기만 있는 작품은 MOCK이 아니라 '외부 앱 대기'. */
export function ownPictureOf(doc: Project): string {
  // AI-SHOW-BLEND-01(사용자 11-20 23:03): 내장 Blender 장면이 있으면 그 장면이 결과 화면 앞(blend-stage.tsx) — MOCK이라고 하지 않음
  if (doc.composition.nodeOrder.some((id) => isBlendNode(doc.composition.nodes[id]))) return '내장 Blender 실제 장면'
  if (resultFormIds(doc).length) return '앱 안 실제 3D·입자 계산 그림'
  if (resultSimIds(doc).length) return '앱 안 실제 입자 계산 그림'
  const c = doc.composition
  if (c.nodeOrder.some((id) => c.nodes[id]?.kind === 'external')) return '외부 앱 대기'
  if (c.nodeOrder.every((id) => c.nodes[id]?.kind === 'output')) return '빈 작품(그림 없음)' // 세계수·그물을 이을 앱이 없을 때·AI 새 작품 전
  // MOCK-REMOVE-01(사용자 11-20 23:26): MOCK 그림은 없어짐 — 앱이 그리는 것을 이름대로
  if (resultPictureIds(doc).length) return '앱 안 실제 식 그림'
  if (orbitOnResult(doc)) return '앱 그림(궤도 입자 · 연결대로)'
  return '앱 그림 없음'
}
