// RustAnything 시험용 얇은 겉(제품 코드 아님): 상태 있는 masterDsp를 순수 함수로 감쌈.
import { masterDsp } from '../../app/src/worklets/master-dsp.ts' // 시험 때는 같은 폴더 사본(src/master-dsp.ts)이었음
export function masterRender(sampleRate: number, clipOn: boolean, limOn: boolean, ceiling: number, input: number[]): number[] {
  const m = masterDsp(sampleRate)
  m.set({ clipOn, clipAt: 0.8, clipW: 0.2, limOn, ceiling, release: 0.1 })
  const out: number[] = []
  for (let i = 0; i < input.length; i++) { const x = Number.isFinite(input[i]) ? input[i] : 0; m.step(x, -x * 0.5); out.push(m.io.l, m.io.r) }
  return out
}
export function kWeightShelf(sampleRate: number): number[] {
  return Array.from(masterDsp(sampleRate).k.shelf as ArrayLike<number>)
}
