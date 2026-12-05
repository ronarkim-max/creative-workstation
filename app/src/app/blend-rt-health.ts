/**
 * RT-BLANK-01 실시간 화면 건강 검사(PC P44 · Windows NVIDIA ANGLE D3D11 · 조수정 장 IV: 머리글은 "GPU 13.2 ms"를 재는데 3D 화면이 통째로 비어 회색 바탕만 보임 —
 * VM에선 재현 안 됨). 렌더러(blend-rt-renderer)가 장마다 부르고, 못 그리면 `fail`에 까닭을 적음 → blend-gl이 한 단 낮은 길로(지금 길 → 안전 길(P43 방식) → 스튜디오 빛).
 * 가끔만(처음 세 장 · 그 뒤 2 s마다 — readPixels·getError는 GPU를 기다리게 함): 차례마다 첫 GL 오류 · 캔버스 가운데 4×4 화소(FXAA는 늘 알파 1을 씀 → 알파가 다 0이면
 * 아무것도 안 그려진 것 — 어두운 장면의 검은 화소는 빈 화면으로 보지 않음) · 문맥 잃음.
 */
/** 렌더러가 마지막으로 못 만든 까닭(첫 줄 — 머리글에 글로) */
export const pipeErr = { last: '' }
export const rtPipelineError = () => pipeErr.last
/** 안전 길(RT_SAFE — P43 방식: 표본기 5칸 · PCF 고정 12탭 · 간접광 점·물 안쪽 되비침·노드 바위·톤 표 끔)의 그림자 칸 = P43 TIERS(높음 5 · 중간 4 · 낮음 3) */
export const SAFE_SHADOWS = [5, 4, 3] as const
export interface RtHealth { checks: number; fail: string | null; glError: string | null; blank: boolean }
const GL_ERR: Record<number, string> = { 0x0500: 'INVALID_ENUM', 0x0501: 'INVALID_VALUE', 0x0502: 'INVALID_OPERATION', 0x0505: 'OUT_OF_MEMORY', 0x0506: 'INVALID_FRAMEBUFFER_OPERATION', 0x9242: 'CONTEXT_LOST_WEBGL' }
/** 오류 글 첫 줄만(셰이더 기록은 길다 — 머리글엔 한 줄) */
export const firstLine = (x: unknown, max = 140) => { const t = String(x instanceof Error ? x.message : x).split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? ''; return t.length > max ? t.slice(0, max - 1) + '…' : t }

export function healthWatch(g: WebGL2RenderingContext, frames: () => number) {
  const health: RtHealth = { checks: 0, fail: null, glError: null, blank: false }
  let lastCheck = 0
  return {
    health,
    /** 한 장 그리기: draw(mark)를 부르고(예외는 잡아 fail로) · 검사하는 장이면 GL 오류·가운데 화소 */
    run(draw: (mark: (stage: string) => void) => void) {
      const check = frames() < 3 || performance.now() - lastCheck > 2000
      if (check) { lastCheck = performance.now(); health.checks++; for (let i = 0; i < 8 && g.getError() !== g.NO_ERROR; i++) { /* 앞 것 비움 */ } }
      const mark = (stage: string) => { if (!check || health.glError) return; const e = g.getError(); if (e !== g.NO_ERROR) health.glError = `${GL_ERR[e] ?? '0x' + e.toString(16)} @ ${stage}` }
      try { draw(mark) } catch (e) {
        health.fail = g.isContextLost() ? 'GPU 문맥 잃음' : `그리기 예외 ${firstLine(e, 100)}`
        g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindVertexArray(null); g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.depthMask(true); g.activeTexture(g.TEXTURE0); return
      }
      if (!check) return
      mark('캔버스')
      if (g.isContextLost()) { health.fail = 'GPU 문맥 잃음'; return }
      const cw = g.drawingBufferWidth, ch = g.drawingBufferHeight
      if (cw < 4 || ch < 4) return
      const px = new Uint8Array(64); g.bindFramebuffer(g.READ_FRAMEBUFFER, null); g.readPixels((cw >> 1) - 2, (ch >> 1) - 2, 4, 4, g.RGBA, g.UNSIGNED_BYTE, px)
      let a = 0; for (let i = 3; i < 64; i += 4) a = Math.max(a, px[i]!)
      health.blank = a === 0; if (health.blank && !health.fail) health.fail = `빈 화면(가운데 화소 알파 0${health.glError ? ` · ${health.glError}` : ''})`
    },
  }
}
