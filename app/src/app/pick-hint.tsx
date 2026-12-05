/**
 * FX-16(사용자 2026-11-26 13:3x "코드로" — SURVEY_D_H H-05/H-D6): 결과 화면 아래 안내 글. App.tsx에서 옮김(상한 — 자기 파일로).
 * 내장 Blender 장면이 결과 화면 전체를 채울 때(큰 화면)는 그 화면의 실제 조작을 말한다 — 거기서 끌기는 시점 돌리기라
 * 예전 글 '끌어서 고르기'(앱 자체 그림의 상자 고르기)는 틀렸다. 상자 고르기는 그 화면에 없음(D-03 — 따로 할 일).
 */
import { useSyncExternalStore } from 'react'
import type { Project } from '../model/types.ts'
import { blendSync } from './blend-client.ts'
import { blendStageSize } from './blend-stage.tsx'
import { shownBlendNode } from './blend-tab.ts'
import { PICTURE_NAMES, type PictureKey } from './picture-names.ts'

export const BLEND_STAGE_HINT = '내장 Blender 장면: 끌기 = 둘러보기 · Shift+끌기 = 밀기 · 휠 = 다가가기 · 물체 누르기 = 고르기(Shift = 더 고르기) · G·R·S = 고치기'
export const APP_PICTURE_HINT = '마음에 드는 물체를 클릭하거나 끌어서 고르기 · Shift로 더하기'

/** 순수: 앞에 있는 그림 → 안내 글 */
export function pickHintText(front: PictureKey | null, blendBig: boolean): string {
  if (front === 'td') return 'TD 화면을 눌러 그 점을 만든 실제 TD 단계 보기(읽기만) · 단계 띠에서 크게 보기 · 뜯기·값 바꾸기·여기서부터 다시는 실제 구조에서'
  if (front === 'blender') return 'Blender 화면을 눌러 실제 물체·그 모양을 만든 것 보기(읽기만) · 값 바꾸기·뜯기는 실제 구조에서'
  if (front) return `${PICTURE_NAMES[front]} 화면은 그림 위를 눌러 고를 수 없어요(어느 물체인지 정확히 알 수 없어서) · 고르기·뜯기·바꾸기는 실제 구조에서`
  return blendBig ? BLEND_STAGE_HINT : APP_PICTURE_HINT
}

/** 결과 화면 안내 글 — 내장 장면 칸이 실제로 떠 있고 큰 화면일 때만 그 화면의 조작 글 */
export function PickHint({ front, project }: { front: PictureKey | null; project: Project }) {
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  const big = useSyncExternalStore(blendStageSize.subscribe, blendStageSize.big, blendStageSize.big)
  const id = shownBlendNode(project)
  return <span className="pick-hint">{pickHintText(front, big && !!id && !!blendSync.live(id))}</span>
}
