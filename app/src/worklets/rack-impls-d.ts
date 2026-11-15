/** 랙 모듈 구현 묶음 D — 이름 → 구현 함수(rack-impls.ts가 합침) */
import { clavierImpl } from './rack/clavier.ts'
import { cordeImpl } from './rack/corde.ts'
import { cribleImpl } from './rack/crible.ts'
import { essaimImpl } from './rack/essaim.ts'
import { trameImpl } from './rack/trame.ts'

// oxlint-disable-next-line no-explicit-any
export const IMPLS_D: Record<string, (k: any) => (spec: any) => (io: any, n: number) => void> = {
  corde: cordeImpl, crible: cribleImpl, essaim: essaimImpl, trame: trameImpl, clavier: clavierImpl,
}
