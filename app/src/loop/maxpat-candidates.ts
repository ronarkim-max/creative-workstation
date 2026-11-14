/**
 * MAXPAT-FILE-ENTRY-01 (PK-15 요청 4절의 화면 입구 — 사용자 2026-11-14 "외부 프로젝트에서 원리를 꺼내 다른 작품에 적용하는 흐름").
 * 읽은 .maxpat 분석(maxpat-analyze)에서 **작품에 넣을 수 있는 원리 후보**를 찾아 화면이 그대로 보일 수 있게 묶는다. 새 분석 엔진이 아니다 —
 * 기존 `ruleFromMaxpat`·`compareRule`·`intervene`·`genFromBox`·`maxpatKnowledge`를 차례로 부를 뿐이다.
 *  · 값 사슬 후보: 모든 상자를 끝점으로 사슬을 걸어 보고(입구 번호까지 파일의 선) 옮겨지는 것 중 **가장 긴 사슬만** 남긴다
 *    (`scale → * 0.5 → mtof`가 있으면 그 앞부분 `scale → * 0.5`는 따로 세지 않음 — 화면에서 끝 상자를 바꿔 고를 수는 없지만 넣은 식은 사람이 고친다).
 *  · 후보마다 입력 100개를 Max 뜻 모형과 견준 결과(같은 개수·가장 큰 차이·반례) · 상자 하나씩 빼 본 변화 · 실수로 계산하는 변형(다르면 반례와 함께).
 *  · gen~ 상자: codebox를 우리 식 소리로(담은 @Param 값이 기본 · 코드 기본값은 'fresh').
 *  · 못 옮긴 곳은 이유와 자리를 그대로 남긴다(조용히 빼지 않음). 상태 있는 물체·고리·오른쪽 입구는 식으로 억지로 옮기지 않는다.
 * 정직: 비교는 **우리 Max 뜻 모형 위**(RECONSTRUCTED) — 실제 Max에서 잰 값이 아니다(실기기 R2 대기, 기록에 UNAVAILABLE로 남음).
 */
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import type { KnowledgeRecord } from './blend-toe-knowledge.ts'
import { genFromBox, genKnowledge, maxpatKnowledge, tearMaxpat, transplantGenOps, type MaxpatFragment } from './maxpat-capability.ts'
import type { MaxpatAnalysis } from './maxpat-analyze.ts'
import { compareRule, intervene, ruleFromMaxpat, type Contribution, type GenTranslation, type MaxpatRule, type RuleComparison } from './maxpat-rule.ts'
import { allBoxes } from './maxpat-source.ts'

/** 한 파일에서 끝점으로 걸어 볼 상자 수 상한(ASSUMPTION — 큰 패치에서 화면이 멈추지 않게. 넘으면 화면이 그렇다고 말함) */
export const MAXPAT_SCAN_MAX = 4000
export const MAXPAT_CANDIDATES_MAX = 24
/** 견줄 입력 100개: −20..147을 고르게 + 셋 중 하나는 소수(정수·실수 섞음 — MIDI 높이 범위와 음수를 함께) */
export const COMPARE_INPUTS: readonly number[] = Array.from({ length: 100 }, (_, i) => -20 + (167 * i) / 99 + (i % 3 === 1 ? 0.37 : 0))

export interface ChainCandidate {
  kind: 'maxpat-chain'; id: string; target: string
  rule: MaxpatRule; cmp: RuleComparison
  /** 실수로 계산하는 변형 — 정확 옮기기와 식이 다를 때만(같으면 null) */
  float: { rule: MaxpatRule; cmp: RuleComparison } | null
  contributions: Contribution[]
}
export interface GenCandidate { kind: 'gen'; id: string; target: string; text: string; captured: GenTranslation; fresh: GenTranslation | null }
export type MaxpatCandidate = ChainCandidate | GenCandidate
export interface Refusal { at: string; text: string; why: string }
export interface MaxpatCandidates { cands: MaxpatCandidate[]; refused: Refusal[]; scanned: number; total: number; more: number }

const chainKey = (r: MaxpatRule) => `${r.input.path}|${r.steps.map((s) => s.path).join('>')}`
/** 쓸모없는 거절(주석 · 계산이 아닌 숫자 상자 · 아무것도 안 들어오는 상자)은 빼고, 사람이 "왜 이건 안 되지"를 물을 만한 곳만 */
const NOISE = new Set(['comment', 'inlet', 'outlet', 'panel', 'message'])
const NOT_A_REFUSAL = /숫자 상자예요|들어오는 선이 없어요/

export function maxpatCandidates(a: MaxpatAnalysis): MaxpatCandidates {
  const boxes = allBoxes(a.source.root), scan = boxes.slice(0, MAXPAT_SCAN_MAX)
  const rules: { target: string; rule: MaxpatRule }[] = [], refused = new Map<string, Refusal>(), gens: GenCandidate[] = []
  for (const b of scan) {
    if (b.cls === 'gen~') {
      const captured = genFromBox(a, b.path)
      if ('error' in captured) { refused.set(b.path, { at: b.path, text: b.text ?? b.maxclass, why: captured.error }); continue }
      const fresh = genFromBox(a, b.path, 'fresh')
      gens.push({ kind: 'gen', id: `gen:${b.path}`, target: b.path, text: b.text ?? 'gen~', captured, fresh: 'error' in fresh || fresh.source === captured.source ? null : fresh })
      continue
    }
    const r = ruleFromMaxpat(a, b.path)
    if ('error' in r) {
      const at = r.at ?? b.path
      if (!NOISE.has(b.maxclass) && !NOT_A_REFUSAL.test(r.error) && !refused.has(at)) refused.set(at, { at, text: (at === b.path ? b.text : boxes.find((x) => x.path === at)?.text) ?? b.maxclass, why: r.error })
      continue
    }
    if (r.steps.length > 0) rules.push({ target: b.path, rule: r })
  }
  // 가장 긴 사슬만: 같은 입력에서 시작해 다른 후보의 앞부분인 것은 뺌
  const keys = rules.map((x) => chainKey(x.rule))
  const maximal = rules.filter((_, i) => !keys.some((k, j) => j !== i && k.startsWith(`${keys[i]}>`)))
  // 옮겨진 사슬에 든 상자의 거절은 지움(다른 끝점에서는 옮겨졌으니 "못 옮김"이 아님)
  for (const m of maximal) for (const s of m.rule.steps) refused.delete(s.path)
  for (const g of gens) refused.delete(g.target) // gen~은 식 소리 후보로 옮겨졌음
  const chains: ChainCandidate[] = []
  for (const m of maximal) {
    const cmp = compareRule(a, m.rule, m.target, COMPARE_INPUTS)
    const fr = ruleFromMaxpat(a, m.target, 'float')
    const float = 'error' in fr || fr.source === m.rule.source ? null : { rule: fr, cmp: compareRule(a, fr, m.target, COMPARE_INPUTS) }
    const iv = intervene(a, m.target, COMPARE_INPUTS)
    chains.push({ kind: 'maxpat-chain', id: `chain:${m.target}`, target: m.target, rule: m.rule, cmp, float, contributions: 'error' in iv ? [] : iv.contributions })
  }
  // 긴 사슬 먼저(더 많은 구조를 담은 것) · 같은 길이는 파일 순서
  chains.sort((x, y) => y.rule.steps.length - x.rule.steps.length)
  const all: MaxpatCandidate[] = [...chains, ...gens]
  return { cands: all.slice(0, MAXPAT_CANDIDATES_MAX), refused: [...refused.values()], scanned: scan.length, total: boxes.length, more: Math.max(0, all.length - MAXPAT_CANDIDATES_MAX) }
}

/** 그 후보의 조각(출처·경계 기록용). 사슬이 하위 패치를 지나면 끝 상자가 사는 패치에서 보이는 상자(하위 패치는 상자째)로 담는다. */
function fragmentOf(a: MaxpatAnalysis, target: string, stepPaths: readonly string[], id: string, now: number): MaxpatFragment {
  const cut = target.lastIndexOf('/'), patcher = cut <= 0 ? '/' : target.slice(0, cut), prefix = patcher === '/' ? '/' : `${patcher}/`
  const include = [...new Set(stepPaths.filter((p) => p.startsWith(prefix)).map((p) => prefix + p.slice(prefix.length).split('/')[0]!))]
  try { return tearMaxpat(a, patcher, include, target, { id, now }) } catch { return tearMaxpat(a, patcher, [], target, { id, now }) }
}

export type ChainMode = 'exact' | 'float'
/**
 * 후보 → 원리 기록(PK-16과 같은 KnowledgeRecord — 같은 검사기·같은 도구 길). 고른 옮기기(exact|float)가 본문, 다른 쪽은 "다른 설명"으로 남는다.
 * sourceHash: 데스크톱이 잰 **디스크 바이트** 지문이 있으면 그것(없으면 읽은 글의 지문 — 줄바꿈·BOM에 따라 다를 수 있어 화면이 구분해 말함).
 */
export function chainRecord(a: MaxpatAnalysis, c: ChainCandidate, mode: ChainMode, now: number, sourceHash: string | null = null): KnowledgeRecord {
  const main = mode === 'float' && c.float ? c.float : { rule: c.rule, cmp: c.cmp }
  const alt = mode === 'float' && c.float ? { rule: c.rule, cmp: c.cmp } : c.float
  const f = fragmentOf(a, c.target, main.rule.steps.map((s) => s.path), `maxfrag-${now.toString(36)}`, now)
  const k = maxpatKnowledge(a, f, main.rule, main.cmp, now, alt)
  return { ...k, sourceArtifactHash: sourceHash ?? k.sourceArtifactHash } as unknown as KnowledgeRecord
}
export function genRecord(a: MaxpatAnalysis, c: GenCandidate, state: 'captured' | 'fresh', now: number, sourceHash: string | null = null): { rec: KnowledgeRecord; gen: GenTranslation } {
  const gen = state === 'fresh' && c.fresh ? c.fresh : c.captured
  const f = fragmentOf(a, c.target, [c.target], `maxfrag-${now.toString(36)}`, now)
  const k = genKnowledge(a, f, c.target, gen, now)
  return { rec: { ...k, sourceArtifactHash: sourceHash ?? k.sourceArtifactHash } as unknown as KnowledgeRecord, gen }
}
/** gen 목소리를 이 작품의 결과 소리에 꽂는 Op(기존 transplantGenOps — 넣기는 부르는 쪽이 한 거래로) */
export function genOps(p: Project, c: GenCandidate, gen: GenTranslation, nodeId: string, principleId: string): Op[] | { error: string } {
  try { return transplantGenOps(p, gen, { id: nodeId, label: c.text, principleId }) } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
}
