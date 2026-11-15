/**
 * 랙 모듈 구현 묶음(MUSIC-RACK): 이름 → 구현 함수. WAV·시험(Node)은 RACK_IMPLS를 그대로, 처리기(cw-music)는 RACK_IMPLS_SRC 글을 싣는다.
 * 새 모듈은 worklets/rack/<이름>.ts에 바깥을 가져오지 않는 함수로 만들고 여기 한 줄 더한다.
 */
import { adsrImpl, keysImpl, mixerImpl, outImpl, svfImpl } from './rack/core.ts'
import { coupeImpl } from './rack/coupe.ts'
import { fracasImpl } from './rack/fracas.ts'
import { qmodImpl } from './rack/qmod.ts'
import { tonImpl, vanneImpl } from './rack/ton-vanne.ts'
import { tresseImpl } from './rack/tresse.ts'
import { IMPLS_B } from './rack-impls-b.ts'
import { IMPLS_C } from './rack-impls-c.ts'
import { IMPLS_D } from './rack-impls-d.ts'
import { IMPLS_E } from './rack-impls-e.ts'

// oxlint-disable-next-line no-explicit-any
export const RACK_IMPLS: Record<string, (k: any) => (spec: any) => (io: any, n: number) => void> = {
  keys: keysImpl, out: outImpl, adsr: adsrImpl, svf: svfImpl, mixer: mixerImpl, ton: tonImpl, vanne: vanneImpl, fracas: fracasImpl, coupe: coupeImpl, qmod: qmodImpl, tresse: tresseImpl, ...IMPLS_B, ...IMPLS_C, ...IMPLS_D, ...IMPLS_E,
}
export const RACK_IMPLS_SRC = `{ ${Object.entries(RACK_IMPLS).map(([k, f]) => `${JSON.stringify(k)}: ${f.toString()}`).join(', ')} }`
