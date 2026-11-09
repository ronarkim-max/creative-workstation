/**
 * PK-07 TouchDesigner 합성 결과의 대상·원인 고르기 — 앱 쪽 어댑터(BUILD_SPEC §11 TD 전략·DEF-04·WEB-01, 2026-11-09).
 *
 * 사람이 결과 화면의 TD 그림(out_picture 또는 보던 단계)에서 한 점을 누르면, TD 다리(integrations/td_pick.py, /cw_probe/pick_code)가
 * 그 점에서 거슬러 올라가며 **읽기만** 해서 답한다(CWK1 data). 여기서는 그 답을 공통 선택 계약(SelectionReply)으로 바꾼다.
 * 두 종류를 섞지 않는다:
 *  - **렌더 고르기**(Render Pick DAT, Render TOP의 3D 표면): 그 자리 물체의 경로·인스턴스·위치 — 그 물체가 거기 있었다는 관찰.
 *  - **TOP 픽셀**(TOP.sample): 그 단계가 그 자리에 가졌던 값 — 그 단계 하나가 결과를 만들었다는 뜻이 아님.
 * 근거 등급(executor-contract EvidenceGrade):
 *  - RUNTIME_OBSERVED: 그 자리를 정확히 따라가 실제로 읽은 값·물체(자리 옮김·번짐·모르는 단계를 지나지 않음).
 *  - RECONSTRUCTED: 몫(weight)이 합성 식(over·screen·add …)에서 나왔고 그 식이 관찰한 결과 값을 다시 만들어 냄(식 검사 'fits').
 *  - HYPOTHESIS: 번짐을 거슬러 간 원천·되먹임(앞 장들)·자리를 모르는 이동·모르는 단계(GLSL 등) 뒤 · 식이 안 맞음.
 *  - UNAVAILABLE: 보호된(개인) COMP 안 · 렌더 고르기 답 없음.
 *  - EXPERIMENT_SUPPORTED: 사본 우회 실험(contrib — 사람이 요청할 때만, 앱이 저절로 보내지 않음).
 * 픽셀 값은 TD가 **답한 때**의 것(고른 장보다 조금 뒤) — 그 차이를 답에 적는다. 오래된 장·그 장 뒤 네트워크가 바뀜·다른 단계를 봄 → unknown + 이유.
 * 저장하지 않음(작업공간 상태). 계약 모양은 바꾸지 않음(추가 정보 follow·chain은 이 모듈의 반환에만).
 * ASSUMPTION(Claude, 2026-11-09): 답 기다림은 데스크톱 기본 3초(EXT-ACK-01) · 오래된 장 기준 1.5초(PK-05와 같음).
 */
import type { EvidenceGrade, EngineId, OwnerRef } from './executor-contract.ts'
import { framePixel, type SelectionCandidate, type SelectionReply } from './selection-contract.ts'
import type { ThroughFrame } from './result-selection.ts'
import type { TdStructure } from './td-structure.ts'

export type TdPickRole = 'source' | 'render' | 'time' | 'spread' | 'blend' | 'switch' | 'select' | 'move' | 'pass' | 'unknown' | 'from-blender' | 'from-app' | 'protected' | 'other' | ''
export interface TdRenderPick { path: string | null; instance: number | null; position: number[] | null; normal: number[] | null; uv: number[] | null; depth: number | null; color: number[] | null; cols: Record<string, string> }
export interface TdPickStep {
  path: string; type: string; family: string; role: TdPickRole
  rgba: [number, number, number, number] | null
  /** TD 좌표(v 아래→위) */
  uv: [number, number]
  map: 'same' | 'computed' | 'moved' | 'spread' | 'outside'
  from: number; input: number
  share: number | null; weight: number | null
  check: 'fits' | 'misfit' | null
  hyp: boolean; note: string
  operand?: string; spreadFrom?: [number, number]; flipRows?: boolean
  pick?: TdRenderPick | { none: string }
}
export interface TdPickAnswer {
  v: 1; frameId: number; uv: [number, number]; shown: string | null; tdFrame: number
  sentPictures: number; pictureAgoMs: number | null; shapeAgoMs: number | null
  unknown?: string; steps?: TdPickStep[]; truncated?: boolean
}
/** 데스크톱 request()의 답(EXT-ACK-01): applied | rejected | unknown(시간 안에 답 없음·연결 끊김) | not-connected */
export interface TdPickResult { status: 'applied' | 'rejected' | 'unknown' | 'not-connected'; detail: string; data?: unknown }
export interface TdPickCommand { frameId: number; u: number; v: number; ageMs: number; view: string | null }
/** 다른 엔진에서 이어 고를 자리(그림 왼쪽 위 기준 u,v 0..1): Blender 그림 → Blender 고르기(PK-06) · 앱 그림 → 앱 고르기 */
export interface TdFollow { engine: 'blender' | 'app'; u: number; v: number; weight: number | null }
export interface TdSelection extends SelectionReply { follow: TdFollow[]; chain: TdPickStep[]; answeredLateMs: number | null }

const STALE_MS = 1500
const r3 = (x: number) => Math.round(x * 1000) / 1000

/**
 * 결과 화면 클릭 → TD에 보낼 pick. 그림 밖(빈 테두리)·오래된 장이면 보내지 않고 이유(PK-05 replyForPick과 같은 판정).
 * view = 지금 앱이 TD에 보여 달라고 한 단계(tdViewStore, null = out_picture).
 */
export function tdPickCommand(t: ThroughFrame, view: string | null): TdPickCommand | { unknown: string } {
  if (!framePixel(t.frame, t.x, t.y)) return { unknown: '그림 밖(빈 테두리)을 골랐어요' }
  const ageMs = Math.max(0, Math.round(t.now - t.frame.receivedAt))
  if (ageMs > (t.staleMs ?? STALE_MS)) return { unknown: `TouchDesigner 그림이 ${Math.round(ageMs / 100) / 10}초 전 장이라(새 장이 안 옴) 지금 무엇이 그 자리에 있는지 몰라요` }
  const u = (t.x - t.frame.view.x) / t.frame.view.w, v = (t.y - t.frame.view.y) / t.frame.view.h
  return { frameId: t.frame.frameId, u: Math.min(0.999999, Math.max(0, u)), v: Math.min(0.999999, Math.max(0, v)), ageMs, view }
}

// ---------------------------------------------------------------- TD 답 검사(믿지 않는 입력: 모양·길이·유한 수)
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const str = (x: unknown, max = 512): x is string => typeof x === 'string' && x.length <= max
const nums = (x: unknown, n?: number): x is number[] => Array.isArray(x) && x.every(num) && (n === undefined || x.length === n)
const ROLES = new Set<TdPickRole>(['source', 'render', 'time', 'spread', 'blend', 'switch', 'select', 'move', 'pass', 'unknown', 'from-blender', 'from-app', 'protected', 'other', ''])
const MAPS = new Set(['same', 'computed', 'moved', 'spread', 'outside'])

function parseStep(s: unknown, i: number): TdPickStep | string {
  if (!isObj(s)) return `단계 ${i} 모양`
  if (!str(s.path, 256) || !s.path.startsWith('/') || !str(s.type, 64) || !str(s.family, 16) || !ROLES.has(s.role as TdPickRole)) return `단계 ${i} 이름`
  if (!(s.rgba === null || nums(s.rgba, 4)) || !nums(s.uv, 2) || !MAPS.has(s.map as string)) return `단계 ${i} 값`
  if (!(Number.isInteger(s.from) && (s.from as number) >= -1 && (s.from as number) < i) || !(Number.isInteger(s.input) && (s.input as number) >= -1 && (s.input as number) < 64)) return `단계 ${i} 연결`
  const unit = (x: unknown) => x === null || (num(x) && x >= 0 && x <= 1.0001)
  if (!unit(s.share) || !unit(s.weight) || !(s.check === null || s.check === 'fits' || s.check === 'misfit') || typeof s.hyp !== 'boolean' || !str(s.note, 512)) return `단계 ${i} 근거`
  if (i === 0 ? s.from !== -1 : s.from === -1) return `단계 ${i} 연결`
  const out: TdPickStep = { path: s.path, type: s.type, family: s.family, role: s.role as TdPickRole, rgba: s.rgba as TdPickStep['rgba'], uv: s.uv as [number, number], map: s.map as TdPickStep['map'], from: s.from as number, input: s.input as number, share: s.share as number | null, weight: s.weight as number | null, check: s.check as TdPickStep['check'], hyp: s.hyp, note: s.note }
  if (s.operand !== undefined) { if (!str(s.operand, 64)) return `단계 ${i} 합성`; out.operand = s.operand }
  if (s.spreadFrom !== undefined) { if (!nums(s.spreadFrom, 2)) return `단계 ${i} 번짐`; out.spreadFrom = s.spreadFrom as [number, number] }
  if (s.flipRows !== undefined) { if (typeof s.flipRows !== 'boolean') return `단계 ${i} 뒤집기`; out.flipRows = s.flipRows }
  if (s.pick !== undefined) {
    const p = s.pick
    if (isObj(p) && 'none' in p) { if (!str(p.none, 256)) return `단계 ${i} 렌더 고르기`; out.pick = { none: p.none } }
    else if (isObj(p)) {
      const vec = (x: unknown) => x === null || nums(x)
      if (!(p.path === null || (str(p.path, 256) && p.path.startsWith('/'))) || !(p.instance === null || Number.isInteger(p.instance)) || !vec(p.position) || !vec(p.normal) || !vec(p.uv) || !(p.depth === null || num(p.depth)) || !vec(p.color) || !isObj(p.cols)) return `단계 ${i} 렌더 고르기`
      const cols: Record<string, string> = {}
      for (const [k, v] of Object.entries(p.cols).slice(0, 24)) if (str(k, 64) && str(v, 120)) cols[k] = v
      out.pick = { path: p.path as string | null, instance: p.instance as number | null, position: p.position as number[] | null, normal: p.normal as number[] | null, uv: p.uv as number[] | null, depth: p.depth as number | null, color: p.color as number[] | null, cols }
    } else return `단계 ${i} 렌더 고르기`
  }
  return out
}

export function parseTdPickAnswer(data: unknown): TdPickAnswer | string {
  if (!isObj(data) || data.v !== 1) return '답 모양'
  if (!(Number.isInteger(data.frameId) && (data.frameId as number) >= 0) || !nums(data.uv, 2) || !(data.shown === null || (str(data.shown, 256) && data.shown.startsWith('/'))) || !num(data.tdFrame) || !Number.isInteger(data.sentPictures)) return '답 머리'
  const ms = (x: unknown) => x === null || (num(x) && x >= 0)
  if (!ms(data.pictureAgoMs) || !ms(data.shapeAgoMs)) return '답 시각'
  const a: TdPickAnswer = { v: 1, frameId: data.frameId as number, uv: data.uv as [number, number], shown: data.shown as string | null, tdFrame: data.tdFrame, sentPictures: data.sentPictures as number, pictureAgoMs: data.pictureAgoMs as number | null, shapeAgoMs: data.shapeAgoMs as number | null }
  if (data.unknown !== undefined) { if (!str(data.unknown, 400)) return '모름 이유'; a.unknown = data.unknown }
  if (data.steps !== undefined) {
    if (!Array.isArray(data.steps) || data.steps.length > 64 || !data.steps.length) return '단계 목록'
    const steps: TdPickStep[] = []
    for (let i = 0; i < data.steps.length; i++) { const s = parseStep(data.steps[i], i); if (typeof s === 'string') return s; steps.push(s) }
    a.steps = steps
    if (data.truncated !== undefined) { if (typeof data.truncated !== 'boolean') return '잘림'; a.truncated = data.truncated }
  }
  if (!a.unknown && !a.steps) return '단계도 모름 이유도 없음'
  return a
}

// ---------------------------------------------------------------- TD 답 → 선택 계약
const UNKNOWN_KO: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/clicked is ([\d.]+) s old/, (m) => `고른 장이 ${m[1]}초 전 것이라 지금 그 자리에 무엇이 있는지 몰라요`],
  [/network changed (\d+) ms ago/, (m) => `고른 장 뒤(${m[1]}ms 전)에 TouchDesigner 네트워크가 바뀌어 그 장의 원인을 말할 수 없어요 — 다시 골라 주세요`],
  [/the app shows (\S+) but TouchDesigner now shows (\S+)/, (m) => `앱은 ${m[1]} 단계를 보는데 TD는 지금 ${m[2]}를 보여 줘요(단계가 바뀜)`],
  [/private \(protected\)/, () => '보이는 그림이 보호된(개인) TD 컴포넌트 안에 있어 들여다보지 않아요'],
  [/view_src selects no TOP/, () => 'TD가 보여 주는 TOP이 없어요'],
  [/newer pick replaced/, () => '새로 고른 점으로 바뀌었어요'],
  [/connection closed/, () => 'TD 연결이 끊겨 답을 못 받았어요'],
]
const unknownKo = (t: string) => { for (const [re, f] of UNKNOWN_KO) { const m = t.match(re); if (m) return f(m) } return `TouchDesigner: ${t}` }

const fmt = (c: readonly number[] | null) => (c ? c.slice(0, 3).map((x) => x.toFixed(2)).join(' ') : '—')
const pct = (w: number | null) => (w === null ? '' : ` · 몫 ${Math.round(w * 100)}%`)
/** TD 좌표(v 아래→위) → 그림 왼쪽 위 기준. Blender 그림은 아래 줄부터 와서 TD에 그대로 복사됨(FLIP_ROWS=false가 기본) */
const topDown = (uv: [number, number], flip = false): [number, number] => [r3(uv[0]), r3(flip ? uv[1] : 1 - uv[1])]

function grade(s: TdPickStep): EvidenceGrade {
  if (s.hyp || s.map === 'moved' || s.map === 'spread') return 'HYPOTHESIS'
  if (s.weight !== null && s.weight < 0.9999) return 'RECONSTRUCTED'
  return 'RUNTIME_OBSERVED'
}

function owner(engineId: EngineId, objectPath: string | undefined, known: (p: string) => boolean): OwnerRef {
  // 앱이 받은 TD 구조에 있는 OP는 값 고치기(tdSet)로 닿을 수 있음 — 여기서는 읽기만(writePermission false)
  return { engineId, ...(objectPath ? { objectPath } : {}), access: objectPath && known(objectPath) ? 'ADAPTER_ADDRESSABLE' : 'OBSERVABLE_ONLY', readPermission: true, writePermission: false }
}

/**
 * TD의 답(데스크톱 request 결과) → SelectionReply + 이어 고를 자리(follow) + 거친 사슬(chain, 구조 화면 강조용).
 * structure = 앱이 가진 최신 TD 구조(있으면: 사슬의 OP가 거기 없으면 '앱 구조가 옛것'이라고 적음).
 */
export function replyFromTdPick(query: SelectionReply['query'], result: TdPickResult, opts: { structure?: TdStructure | null; ageMs?: number; roundTripMs?: number } = {}): TdSelection {
  const empty = (unknown: string): TdSelection => ({ query, candidates: [], unknown, follow: [], chain: [], answeredLateMs: null })
  if (result.status === 'not-connected') return empty('TouchDesigner가 이어져 있지 않아요')
  if (result.status === 'unknown') return empty(`TouchDesigner 답을 못 받았어요 · ${result.detail}`)
  if (result.status === 'rejected') return empty(/refresh_bridge/.test(result.detail) ? 'TD에 고르기 코드가 아직 없어요 — touchdesigner_refresh_bridge.py를 한 번 실행해 주세요' : `TouchDesigner가 거절했어요 · ${result.detail}`)
  const a = parseTdPickAnswer(result.data)
  if (typeof a === 'string') return empty(`TouchDesigner 답 모양이 틀려 쓰지 않았어요(${a})`)
  if (a.unknown) return empty(unknownKo(a.unknown))
  const steps = a.steps!
  const late = opts.ageMs !== undefined || opts.roundTripMs !== undefined ? Math.round((opts.ageMs ?? 0) + (opts.roundTripMs ?? 0)) : null
  const paths = new Set(opts.structure?.ops.map((o) => o.path) ?? [])
  const known = (p: string) => paths.has(p)
  const missing = opts.structure ? steps.filter((s) => s.role !== 'protected' && !s.path.startsWith('/cw_probe/') && !known(s.path)).map((s) => s.path) : []
  const candidates: (SelectionCandidate & { order: number })[] = [], follow: TdFollow[] = []
  const add = (c: SelectionCandidate, order: number) => { if (c.weight === undefined) delete c.weight; candidates.push({ ...c, order }) }
  for (const s of steps) {
    const w = s.weight ?? undefined
    const value = `그 자리 값 ${fmt(s.rgba)}`
    switch (s.role) {
      case 'render': {
        const p = s.pick
        if (p && 'path' in p && p.path) {
          const at = p.position ? ` · 위치 ${p.position.map((x) => x.toFixed(2)).join(', ')}` : ''
          add({ owner: owner('td', p.path, known), evidence: grade(s), ...(w !== undefined ? { weight: w } : {}), why: `렌더 고르기(3D 표면) · ${p.path}${p.instance !== null ? ` · 인스턴스 ${p.instance}` : ''}${at}${p.depth !== null ? ` · 깊이 ${p.depth.toFixed(3)}` : ''} — ${s.path}가 그린 그 자리의 물체${s.hyp ? '(그 자리까지의 길이 추정)' : ''}` }, 0)
        } else if (p && 'path' in p) add({ owner: owner('td', s.path, known), evidence: 'RUNTIME_OBSERVED', why: `렌더 고르기 · ${s.path}: 그 자리에 물체가 없어요(배경) · ${value}` }, 1)
        else add({ owner: owner('td', s.path, known), evidence: 'UNAVAILABLE', why: `렌더 고르기 · ${s.path}: ${p && 'none' in p ? p.none : '답 없음'}` }, 5)
        break
      }
      case 'source': add({ owner: owner('td', s.path, known), evidence: grade(s), ...(w !== undefined ? { weight: w } : {}), why: `TOP 픽셀 · ${s.type} ${s.path} · ${value}${pct(s.weight)}${s.map === 'computed' ? ' · 옮김·회전을 거슬러 실제 자리' : ''}${s.hyp ? ' · 그 자리까지의 길이 추정' : ''}` }, 1); break
      case 'from-blender': {
        const [u, v] = topDown(s.uv, s.flipRows)
        follow.push({ engine: 'blender', u, v, weight: s.weight })
        add({ owner: owner('blender', undefined, known), evidence: grade(s), ...(w !== undefined ? { weight: w } : {}), why: `TOP 픽셀 · Blender 그림(from_blender)의 그 자리(u ${u} v ${v}) · ${value}${pct(s.weight)} — 어느 Blender 물체인지는 Blender 고르기로 이어서` }, 1)
        break
      }
      case 'from-app': {
        const [u, v] = topDown(s.uv)
        follow.push({ engine: 'app', u, v, weight: s.weight })
        add({ owner: owner('app-gpu', undefined, known), evidence: grade(s), ...(w !== undefined ? { weight: w } : {}), why: `TOP 픽셀 · 앱 그림(from_app)의 그 자리 · ${value}${pct(s.weight)}` }, 1)
        break
      }
      case 'time': add({ owner: owner('td', s.path, known), evidence: 'HYPOTHESIS', why: `시간 되먹임 · ${s.type} ${s.path}: 앞 장들이 쌓인 값(${value}) — 지금 입력만으로 설명 못 해요 · ${s.note}` }, 2); break
      case 'spread': add({ owner: owner('td', s.path, known), evidence: s.hyp ? 'HYPOTHESIS' : 'RUNTIME_OBSERVED', why: s.spreadFrom ? `번짐 · ${s.type} ${s.path}: 이 자리 빛은 근처 밝은 곳(u ${r3(s.spreadFrom[0])} v ${r3(1 - s.spreadFrom[1])})에서 퍼진 것으로 보여요(추정 — 번짐은 여러 점을 섞음) · ${value}` : `번짐 · ${s.type} ${s.path}: 주변 픽셀을 섞어요 · ${value}` }, 2); break
      case 'blend': add({ owner: owner('td', s.path, known), evidence: s.hyp ? 'HYPOTHESIS' : 'RUNTIME_OBSERVED', why: `합성 · ${s.type} ${s.path} '${s.operand ?? '?'}' · ${value} · ${s.check === 'fits' ? '식이 관찰 값과 맞음 → 입력 몫 재구성' : s.check === 'misfit' ? '식이 관찰 값과 안 맞음(입력 자리·시각이 다를 수 있음) → 몫 없음' : s.note || '몫 없음'}` }, 3); break
      case 'unknown': add({ owner: owner('td', s.path, known), evidence: 'HYPOTHESIS', why: `TOP 픽셀 · ${s.type} ${s.path}: 이 단계가 픽셀을 어떻게 만드는지 몰라요(코드·셰이더) · ${value}` }, 3); break
      case 'protected': add({ owner: { engineId: 'td', objectPath: s.path, access: 'OBSERVABLE_ONLY', readPermission: false, writePermission: false }, evidence: 'UNAVAILABLE', why: `보호된 네트워크 · ${s.note || s.path} — 안을 들여다보지 않아요` }, 4); break
      default: break // pass·move·select·switch·other = 지나는 단계(chain에 있음)
    }
  }
  candidates.sort((x, y) => x.order - y.order || (y.weight ?? -1) - (x.weight ?? -1))
  const out: SelectionCandidate[] = candidates.map(({ order: _o, ...c }) => c)
  const when = late !== null ? `픽셀 값은 TD가 답한 때 것(고른 장보다 약 ${late}ms 뒤 — 움직이는 작품이면 조금 다를 수 있음)` : '픽셀 값은 TD가 답한 때 것(고른 장보다 조금 뒤)'
  const notes = [when, ...(a.truncated ? ['앞쪽 24단계까지만 따라갔어요'] : []), ...(missing.length ? [`앱이 가진 TD 구조에 없는 단계 ${missing.length}개(${missing.slice(0, 3).join(', ')}) — 구조가 아직 안 왔거나 바뀜`] : [])]
  const reply: TdSelection = { query, candidates: out, follow, chain: steps, answeredLateMs: late }
  if (!out.length) return { ...reply, unknown: `그 자리를 만든 TD 단계를 찾지 못했어요 · ${notes.join(' · ')}` }
  reply.ambiguous = out.length > 1 ? `한 점에 TD 단계 ${out.length}개가 관여 — 몫은 합성 식이 관찰 값을 다시 만들 때만(재구성), 번짐·되먹임은 추정 · ${notes.join(' · ')}` : notes.join(' · ')
  return reply
}

/**
 * 앱 쪽 답(replyForPick: 앱이 그린 물체는 정확 + TD 자리표시 HYPOTHESIS)과 TD 답을 합친다: TD 자리표시를 실제 TD 후보로 바꾼다.
 * TD가 모른다고 하면 자리표시는 그대로 두고 그 이유를 덧붙인다(앱 물체는 계속 정확).
 */
export function mergeTdIntoAppReply(app: SelectionReply, td: TdSelection): SelectionReply & { follow: TdFollow[] } {
  const placeholder = (c: SelectionCandidate) => c.owner.engineId === 'td' && !c.owner.objectPath && c.evidence === 'HYPOTHESIS'
  if (td.unknown) {
    if (app.unknown) return { ...app, unknown: `${app.unknown} · TD: ${td.unknown}`, follow: [] }
    return { ...app, ambiguous: [app.ambiguous, `TD 쪽은 모름 · ${td.unknown}`].filter(Boolean).join(' · '), follow: [] }
  }
  const own = app.unknown ? [] : app.candidates.filter((c) => !placeholder(c))
  const candidates = [...own, ...td.candidates]
  const ambiguous = [own.length ? '앱이 그린 물체(정확)와 TD 단계가 한 픽셀에 섞인 합성' : '', td.ambiguous ?? ''].filter(Boolean).join(' · ')
  return { query: app.query, candidates, follow: td.follow, ...(candidates.length > 1 || ambiguous ? { ambiguous } : {}) }
}

// ---------------------------------------------------------------- 우회 실험(사본에서만 — 사람이 요청할 때만; 앱이 저절로 보내지 않음)
/** TD로 보낼 실험 명령 모양(데스크톱 tdContrib — requests/PK-07-td-pick-ipc.md). u,v는 그림 왼쪽 위 기준. */
export function contribCommand(u: number, v: number, target: string): { contrib: { u: number; v: number; target: string } } {
  return { contrib: { u, v, target } }
}
/** 실험 답 → 후보 하나(EXPERIMENT_SUPPORTED: 사본에서 그 단계를 빼거나 우회했더니 그 점의 밝기가 delta만큼 변함) */
export function contribCandidate(target: string, data: unknown): SelectionCandidate | null {
  if (!isObj(data) || !(data.kind === 'bypass' || data.kind === 'without') || !num(data.delta) || typeof data.copyMatches !== 'boolean' || data.target !== target) return null
  const base = data.copyMatches ? '' : ' · 사본이 원래 그림과 달라(시간·되먹임) 실험 바탕이 약함'
  return {
    owner: { engineId: 'td', objectPath: target, access: 'OBSERVABLE_ONLY', readPermission: true, writePermission: false },
    evidence: data.copyMatches ? 'EXPERIMENT_SUPPORTED' : 'HYPOTHESIS',
    weight: Math.min(1, Math.abs(data.delta)),
    why: `우회 실험(사본) · ${target}을 ${data.kind === 'bypass' ? '우회' : '뺐더니'} 그 점 밝기가 ${data.delta >= 0 ? '' : '+'}${Math.abs(data.delta).toFixed(3)} ${data.delta >= 0 ? '줄었어요' : '늘었어요'}${base}`,
  }
}
