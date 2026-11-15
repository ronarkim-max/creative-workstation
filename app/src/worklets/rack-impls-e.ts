/** 랙 모듈 구현 묶음 E — 이름 → 구현 함수(rack-impls.ts가 합침). xarrange·bac는 planned(구현 없음 — 출력 0) */
import { brinImpl } from './rack/brin.ts'
import { liasseImpl } from './rack/liasse.ts'
import { qmapImpl } from './rack/qmap.ts'
import { sortieImpl } from './rack/sortie.ts'

// oxlint-disable-next-line no-explicit-any
export const IMPLS_E: Record<string, (k: any) => (spec: any) => (io: any, n: number) => void> = { brin: brinImpl, sortie: sortieImpl, qmap: qmapImpl, liasse: liasseImpl }
