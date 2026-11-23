// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — foudre(두 겹 필터). TPT 상태변수 필터 둘, 공진 고리 안에 tanh 드라이브(크기를 묶어 스스로 울려도 안정). 라우팅 4가지. 바깥을 가져오지 않음 */
/* eslint-disable */
// oxlint-disable
export function foudreImpl(K: any) {
  return (io: any) => {
    const X = io.ix, z = new Float64Array(2 * 2 * 2), fbk = new Float64Array(2)
    let seedKick = 1e-4 // 완전 무음에서도 스스로 울림이 시작되게 아주 작은 씨앗(추정 — 아날로그 잡음 대신)
    // 한 단: 입력 v0, 차단 g, 감쇠 k, 드라이브 → [lp, bp, hp]
    const step = (zi: number, v0: number, g: number, k: number, drv: number, outArr: Float64Array) => {
      const s1 = z[zi], s2 = z[zi + 1]
      const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2
      const v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
      // 고리 안 드라이브: 대역 상태를 부드럽게 묶음
      const v1s = drv > 0 ? Math.tanh(v1 * drv) / drv : v1
      z[zi] = 2 * v1s - s1; z[zi + 1] = 2 * v2 - s2
      outArr[0] = v2; outArr[1] = v1s; outArr[2] = v0 - k * v1s - v2
    }
    const o1 = new Float64Array(3), o2 = new Float64Array(3)
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], fm = io2.ins[1], vo = io2.ins[2], out = io2.outs[0]
      out.n = 1; out.st = true
      const route = Math.round(p[X.route]), ratio = Math.pow(2, p[X.spacing] * 4 - 2), res = p[X.res]
      const k = 2 - 1.98 * res // res 1 → k 0.02(série에서 Q ≈ 16 근처 이상 — 고리에서 스스로 울림)
      const drv = 0.2 + p[X.drive] * 2, lvl = Math.pow(10, p[X.level] / 20)
      for (let i = 0; i < n; i++) {
        const ctl = (io2.con[1] ? fm.L[0][i] : 0) + (io2.con[2] ? vo.L[0][i] * p[X.key] : 0)
        for (let side = 0; side < 2; side++) {
          let xin = 0; for (let c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i]
          xin = xin / 5 + seedKick
          const st = (side ? 0.5 : -0.5) * p[X.stereo] / 12
          const f1 = K.clamp(p[X.cut] * Math.pow(2, ctl + st), 10, K.SR * 0.45), f2 = K.clamp(f1 * ratio, 10, K.SR * 0.45)
          const g1 = Math.tan(Math.PI * f1 / K.SR), g2 = Math.tan(Math.PI * f2 / K.SR)
          const za = side * 4, zb = side * 4 + 2
          let y = 0
          if (route === 0) { step(za, xin, g1, k, drv, o1); step(zb, o1[0], g2, k, drv, o2); y = o2[0] } // série: 저역 → 저역
          else if (route === 1) { step(za, xin, g1, k, drv, o1); step(zb, xin, g2, k, drv, o2); y = o1[1] + o2[1] } // cœur: 병렬 대역 둘
          else if (route === 2) { step(za, xin, g1, k, drv, o1); step(zb, xin, g2, k, drv, o2); y = o1[0] + o2[2] } // meute: 저역 + 고역
          else { step(za, xin + fbk[side] * res * 1.2, g1, k, drv, o1); step(zb, o1[1], g2, k, drv, o2); fbk[side] = Math.tanh(o2[1] * drv) / drv; y = o2[1] } // boucle: 둘째 대역이 첫째로 되먹임
          const v = 5 * Math.tanh(y * lvl)
          if (side) out.R[0][i] = v; else out.L[0][i] = v
        }
        seedKick = 0
      }
    }
  }
}
