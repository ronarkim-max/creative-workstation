/**
 * RUE P2(12-02) — 작품 안 정의(abstraction·[clone] 정의)를 앱 안 Pd에 **파일 없이** 넣는 글.
 * 작품 파일의 patch(판 2 실행 글)는 그대로 두고(저장 꼴·검사 바뀜 없음), 엔진 그래프를 지을 때(loop/music-graph.ts) 그 앞에 붙인다:
 *   `__pdd x;` (앞 정의 지움) · 정의마다 `__pdd b <이름>;` + `__pdd t h<16진>;`…(Pd 원자 1000자 상한 — 490바이트 조각) + `__pdd e;`
 * 엔진(engine/puredata-lite/pd_engine.c pde_abs_loader)은 Pd가 모르는 이름의 상자를 만들 때 그 이름의 정의가 있으면 Pd의 abstraction과 같은 길로 짓는다.
 * 넣는 정의 = 작품이 고정한 판(use) 전부(정의 안에서 다른 정의를 써도 되게). 판이 없으면 넣지 않음(만들 때 Pd가 못 만들고 이유).
 */
import type { PdStore } from './pd-defs.ts'

const CHUNK = 490
const hex = (u8: Uint8Array, a: number, b: number) => { let h = ''; for (let i = a; i < b; i++) h += u8[i]!.toString(16).padStart(2, '0'); return h }
/** UTF-8 바이트(처리기 범위에 TextEncoder가 없을 수 있어 직접) */
function utf8(t: string): Uint8Array {
  const out: number[] = []
  for (const ch of t) {
    const c = ch.codePointAt(0)!
    if (c < 0x80) out.push(c)
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63))
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
  }
  return Uint8Array.from(out)
}

/** 작품이 고정한 판의 정의 → 엔진 앞글(없으면 '') */
export function pdDefsPrelude(store: Pick<PdStore, 'defs' | 'use'>): string {
  const use = store.use ?? {}, defs = store.defs ?? []
  const names = Object.keys(use).sort()
  if (!names.length) return ''
  const lines: string[] = ['__pdd x;']
  for (const n of names) {
    const d = defs.find((x) => x.name === n && x.version === use[n]); if (!d) continue
    const u8 = utf8(d.text)
    lines.push(`__pdd b ${n};`)
    for (let i = 0; i < u8.length; i += CHUNK) lines.push(`__pdd t h${hex(u8, i, Math.min(u8.length, i + CHUNK))};`)
    lines.push('__pdd e;')
  }
  return `${lines.join('\n')}\n`
}

/** 엔진이 받는 글 = 정의 앞글 + 실행 글(정본이 없으면 실행 글 그대로) */
export const pdEngineText = (store: PdStore) => (store.source !== undefined ? pdDefsPrelude(store) + store.patch : store.patch)
