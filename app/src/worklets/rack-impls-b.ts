/** 랙 모듈 구현 묶음 B — 이름 → 구현 함수(rack-impls.ts가 합침) */
import { biaisImpl } from './rack/biais.ts'
import { foudreImpl } from './rack/foudre.ts'
import { frappeImpl } from './rack/frappe.ts'
import { nefImpl } from './rack/nef.ts'
import { pliImpl } from './rack/pli.ts'
import { presseImpl } from './rack/presse.ts'
import { rubanImpl } from './rack/ruban.ts'
import { scieImpl } from './rack/scie.ts'

// oxlint-disable-next-line no-explicit-any
export const IMPLS_B: Record<string, (k: any) => (spec: any) => (io: any, n: number) => void> = {
  scie: scieImpl, frappe: frappeImpl, nef: nefImpl, pli: pliImpl, presse: presseImpl, biais: biaisImpl, foudre: foudreImpl, ruban: rubanImpl,
}
