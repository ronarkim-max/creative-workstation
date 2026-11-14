/**
 * 여러 방식 미리 보고 고르기 (인터뷰 2라운드: "여러 방식 미리보기는 적극 사용, 눈에 잘 띄게").
 *
 * 라이브러리의 움직임을 3D 물체에 꽂기 전에, 세기·"똑같이 ↔ 새롭게" 조합이 다른 몇 가지 방식을
 * 나란히 돌려 보고 하나를 고른다. 보기만 할 때는 작품이 전혀 바뀌지 않는다.
 *
 * 정직성(MOCK): 후보는 정해진 간격으로 벌려 놓은 규칙 기반 대안이다. 실제 AI가 만든 것이 아니고,
 * 어느 것이 더 좋은지 순위·점수를 매기지 않는다(취향으로 수렴하지 않기 — MAP-02 "순위 없는 구조적 대안").
 */
import type { MotionMaterial } from '../model/types.ts'
import { motionValue, type PlugSettings } from './fragment.ts'

export interface PreviewVariant extends PlugSettings {
  id: string
  /** 화면에 보이는 짧은 이름 */
  label: string
  /** 한 줄 설명(쉬운 말) */
  hint: string
}

/** 후보 4개. 순서는 "그대로"에서 "많이 달라짐" 쪽이지만 좋고 나쁨의 순서가 아니다. */
export const PREVIEW_VARIANTS: readonly PreviewVariant[] = [
  { id: 'same', label: '똑같이', hint: '잡은 움직임을 그대로 되풀이해요', strength: 1, novelty: 0 },
  { id: 'near', label: '살짝 새롭게', hint: '같은 성격으로 조금씩 다르게', strength: 1, novelty: 0.35 },
  { id: 'far', label: '많이 새롭게', hint: '같은 성격이지만 매번 꽤 달라져요', strength: 1, novelty: 0.9 },
  { id: 'big', label: '크게 흔들기', hint: '세기를 키우고 새롭게도 해요', strength: 1.6, novelty: 0.5 },
]

/** 꽂을 때 쓰는 조각 ID(`frag-` + UUID)의 길이. 새롭게 만드는 배열이 이 길이로 갈리므로 미리보기도 같은 값을 쓴다. */
export const PLUG_SALT = 41

/** 시각 t에서 이 방식으로 움직일 때 물체의 속도 배율. 꽂은 뒤의 plugFactor(조각 1개)와 같은 계산이다. */
export function previewFactor(material: MotionMaterial, t: number, settings: PlugSettings, salt = PLUG_SALT): number {
  return Math.max(0, 1 + settings.strength * (motionValue(material, t, settings.novelty, salt) - 1))
}

/** 곡선 그림용: 시각 0부터 seconds초 동안 points개를 뽑는다. */
export function previewCurve(material: MotionMaterial, settings: PlugSettings, seconds: number, points = 60, salt = PLUG_SALT): number[] {
  const n = Math.max(2, Math.floor(points)), span = Math.max(0.1, seconds)
  return Array.from({ length: n }, (_, i) => previewFactor(material, (i / (n - 1)) * span, settings, salt))
}
