/** 랙 모듈 구현 묶음 C — 이름 → 구현 함수(rack-impls.ts가 합침) */
import { atelierImpl } from './rack/atelier.ts'
import { envoiImpl } from './rack/envoi.ts'
import { gammeImpl } from './rack/gamme.ts'
import { grilleImpl } from './rack/grille.ts'
import { qmodpImpl } from './rack/qmodp.ts'
import { quatreImpl } from './rack/quatre.ts'
import { sillageImpl } from './rack/sillage.ts'
import { voletImpl } from './rack/volet.ts'

// oxlint-disable-next-line no-explicit-any
export const IMPLS_C: Record<string, (k: any) => (spec: any) => (io: any, n: number) => void> = {
  volet: voletImpl, grille: grilleImpl, sillage: sillageImpl, atelier: atelierImpl, gamme: gammeImpl, qmodp: qmodpImpl, quatre: quatreImpl, envoi: envoiImpl,
}
