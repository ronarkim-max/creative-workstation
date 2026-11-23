/**
 * CW-704 · PK-12 (사용자 2026-11-16 21:59 ① "AI가 작품을 짓기"): AI가 쓴 **식 그림(GLSL)·식 소리(WASM)**를 앱이 먼저 만들어 보고(컴파일·실행),
 * 깨진 것은 문제 목록으로, 돌아간 것은 실제로 잰 특징(소리 RMS·피크·클립·주파수 / 그림 밝기·퍼짐·1초 사이 변화)을 사실로 AI에게 돌려준다.
 * 판정은 기술 사실만(보기 좋은가·취향 점수 없음 — Issue #40). 이 답이 건드린 노드만 본다(사람이 전에 둔 노드를 AI 탓으로 돌리지 않음).
 *  - shader-compile: 앱이 GLSL을 만들 수 없음(식 → 셰이더) 또는 실제 GPU 컴파일 오류(compileShader를 준 화면 경로에서만)
 *  - dsp-compile: 앱이 만든 WASM이 검증에 실패 · dsp-clip: 소리의 25% 넘게 −1..1을 넘어 잘림 · picture-flat: 두 순간 모두 한 색이고 움직임 없음
 * 소리·그림 특징은 근사(메인 쪽 다시 그리기 — 실제 오디오 장치·GPU 결과가 아님)라고 사실 글에 적는다.
 */
import { executeTransaction, type CommandState } from '../model/commands.ts'
import { parseExpr } from '../model/expr.ts'
import { exprWasmOf } from '../model/expr-wasm.ts'
import type { Project } from '../model/types.ts'
import type { Failure, Observe } from './ai-plan.ts'
import { isExprPicture, pictureFragment, pictureRaster } from './expr-picture.ts'
import { isExprVoice, pcmStats, renderExprVoice } from './expr-voice.ts'

export const CODE_PCM_SECONDS = 1.5, CODE_PCM_RATE = 16000, CLIP_SHARE_MAX = 0.25
const RASTER_W = 24, RASTER_H = 16
/** WASM 검사기(브라우저·Node 모두 있음 — 타입만 DOM 없이) */
const wasmValid = (globalThis as unknown as { WebAssembly?: { validate(b: Uint8Array): boolean } }).WebAssembly?.validate

/** GPU 컴파일러(화면 경로에서만 — WebGL2 셰이더 로그). 성공이면 null, 실패면 로그 글 */
export type CompileShader = (fragment: string) => string | null

function rasterStats(px: Uint8ClampedArray) {
  let sum = 0, sq = 0, n = 0
  for (let k = 0; k < px.length; k += 4) { const y = 0.299 * px[k]! + 0.587 * px[k + 1]! + 0.114 * px[k + 2]!; sum += y; sq += y * y; n++ }
  const mean = sum / (n || 1)
  return { mean, spread: Math.sqrt(Math.max(0, sq / (n || 1) - mean * mean)) }
}
function rasterChange(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let d = 0
  for (let k = 0; k < a.length; k += 4) d += Math.abs(a[k]! - b[k]!) + Math.abs(a[k + 1]! - b[k + 1]!) + Math.abs(a[k + 2]! - b[k + 2]!)
  return d / ((a.length / 4) * 3 || 1)
}
/** 주 주파수(근사): 0 교차로 */
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}kHz` : `${Math.round(v)}Hz`)

/** 이 답이 더하거나 바꾼 노드 id */
export function touchedNodes(ops: readonly { type: string; args: unknown }[]): Set<string> {
  const out = new Set<string>()
  for (const o of ops) {
    const a = o.args as { node?: { id?: string }; nodeId?: string }
    if (o.type === 'node.add' && a.node?.id) out.add(a.node.id)
    if ((o.type === 'node.code.set' || o.type === 'param.set') && a.nodeId) out.add(a.nodeId)
  }
  return out
}

/** 한 작품에서 그 노드들의 코드를 만들어 보고 잼(관찰기·실측 도구 공통) */
export function inspectCode(doc: Project, ids: ReadonlySet<string>, compileShader?: CompileShader): { facts: string[]; failures: Failure[] } {
  const facts: string[] = [], failures: Failure[] = []
  for (const id of ids) {
    const n = doc.composition.nodes[id]
    if (!n?.code) continue
    const src = n.code.source, name = `${n.label}(${id.slice(0, 8)})`
    if (isExprPicture(n)) {
      const frag = pictureFragment(src)
      if (!frag.ok) { failures.push({ code: 'shader-compile', text: `식 그림 ${name}: 셰이더로 못 만듦 — ${frag.why}`, at: { node: id }, fix: '그림 식은 u·v·t·x만 읽고, 상태(이름 =)·delay는 못 씀' }); continue }
      if (compileShader) { const log = compileShader(frag.fragment); if (log) { failures.push({ code: 'shader-compile', text: `식 그림 ${name}: GPU 컴파일 오류 — ${log.slice(0, 300)}`, at: { node: id } }); continue } }
      const a = pictureRaster(src, 0, 0, 1 / 30, RASTER_W, RASTER_H), b = pictureRaster(src, 0, 1, 1 / 30, RASTER_W, RASTER_H)
      if (typeof a === 'string' || typeof b === 'string') { failures.push({ code: 'shader-compile', text: `식 그림 ${name}: 그릴 수 없음 — ${typeof a === 'string' ? a : b}`, at: { node: id } }); continue }
      const sa = rasterStats(a), change = rasterChange(a, b)
      facts.push(`식 그림 ${name}(근사 ${RASTER_W}×${RASTER_H}): 밝기 평균 ${sa.mean.toFixed(0)}/255 · 퍼짐 ${sa.spread.toFixed(1)} · 1초 사이 화소 변화 ${change.toFixed(1)}`)
      if (sa.spread < 0.5 && change < 0.5) failures.push({ code: 'picture-flat', text: `식 그림 ${name}: 화면 전체가 한 색이고 1초 동안 바뀌지 않아요(밝기 ${sa.mean.toFixed(0)})`, at: { node: id }, fix: 'u·v(자리)나 t(시간)를 식에 넣으면 무늬·움직임이 생겨요' })
    } else if (isExprVoice(n)) {
      const parsed = parseExpr(src), wasm = parsed.ok ? exprWasmOf(src, parsed) : null
      if (wasm && wasmValid && !wasmValid(wasm)) { failures.push({ code: 'dsp-compile', text: `식 소리 ${name}: 앱이 만든 WASM이 검증에 실패`, at: { node: id } }); continue }
      const level = n.params.find((p) => p.id === 'level')?.base ?? 1
      const r = renderExprVoice(src, CODE_PCM_SECONDS, CODE_PCM_RATE, () => 0, level), s = pcmStats(r)
      facts.push(`식 소리 ${name}(근사 ${CODE_PCM_SECONDS}초·x=0): RMS ${s.rms.toFixed(3)} · 피크 ${s.peak.toFixed(2)} · 잘림 ${(s.clippedShare * 100).toFixed(0)}% · 0 교차 ${hz(s.zeroCrossHz)}${wasm ? ' · WASM' : ' · 닫힘 함수(WASM 아님)'}`)
      if (s.badShare > 0.01) failures.push({ code: 'numbers-broke', text: `식 소리 ${name}: 샘플의 ${(s.badShare * 100).toFixed(0)}%가 NaN·∞(0으로 냄)`, at: { node: id }, fix: '0으로 나누기·log(0)·너무 큰 거듭제곱을 피하세요' })
      if (s.clippedShare > CLIP_SHARE_MAX) failures.push({ code: 'dsp-clip', text: `식 소리 ${name}: 소리의 ${(s.clippedShare * 100).toFixed(0)}%가 −1..1을 넘어 잘려요(찌그러짐)`, at: { node: id }, fix: '식 전체에 0.3 같은 수를 곱하거나 tanh로 감싸세요' })
    }
  }
  return { facts, failures }
}

/** 관찰기: 제안을 적용해 본 판에서 그 답이 건드린 식 그림·식 소리만 만들어 보고 잼. inner(기존 관찰)와 합침 */
export function codeObserver(base: CommandState, inner?: Observe, compileShader?: CompileShader): Observe {
  return (o) => {
    const prev = inner ? inner(o) : { facts: [], problems: [], failures: [] as Failure[] }
    const r = executeTransaction(base, o.proposal.transaction)
    if (!r.ok) return prev
    const seen = inspectCode(r.state.document, touchedNodes(o.ops), compileShader)
    const failures = [...(prev.failures ?? prev.problems.map((text) => ({ code: 'observation' as const, text }))), ...seen.failures]
    return { facts: [...prev.facts, ...seen.facts], problems: failures.map((f) => f.text), failures }
  }
}
