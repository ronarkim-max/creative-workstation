import { aiName } from './ai-name.ts'
import { executeTransaction, resourceKey, type Op } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import { MAX_LINK_ROUTES, linksOf, routeProblem } from '../model/links.ts'
import { createProposal, type Proposal } from '../model/session.ts'
import type { LinkRoute } from '../model/types.ts'
import { newRouteId } from '../loop/routes.ts'
import { structureStores } from '../loop/td-structure.ts'
import type { AIRouteAnswer, AIRouteChannel, AIRouteTarget } from './connections.ts'
import { transaction } from './editing.ts'

/** AI에게 보여 줄 실제 목록: TD 구조의 CHOP 채널, Blender 구조의 일반(constant) 숫자 값. 없으면 빈 목록. */
export function routeContext(): { channels: AIRouteChannel[]; targets: AIRouteTarget[] } {
  const td = structureStores.td.get()?.structure, bl = structureStores.blender.get()?.structure
  const channels = (td?.ops ?? []).filter((o) => o.family === 'CHOP').flatMap((o) => (o.chans ?? []).map((chan) => ({ path: o.path, chan, label: o.name }))).slice(0, 32)
  const targets = (bl?.ops ?? []).flatMap((o) => o.pars.filter((p) => p.mode === 'constant' && typeof p.value === 'number')
    .map((p) => ({ path: o.path, par: p.name, label: `${o.name} · ${p.label}`, value: p.value as number }))).slice(0, 64)
  return { channels, targets }
}

/**
 * COMBINE-01: 로컬 AI 답 → 작품 명령(link.route.add) 제안. 적용 전 검토(기존 제안·충돌·실행 취소 흐름 그대로).
 * 답은 데스크톱이 이미 번호·범위를 검사했지만 작품 규칙(개수·이름·범위)으로 한 번 더 확인한다.
 */
export function routeProposal(store: DocumentStore, answer: AIRouteAnswer): { proposal: Proposal; description: string } | { error: string } {
  const base = store.getCommittedState()
  const have = linksOf(base.document).routes.length
  if (have + answer.routes.length > MAX_LINK_ROUTES) return { error: `잇기는 ${MAX_LINK_ROUTES}개까지예요(지금 ${have}개, 제안 ${answer.routes.length}개).` }
  const routes: LinkRoute[] = answer.routes.map((r) => ({
    id: newRouteId(), from: { path: r.from.path, chan: r.from.chan }, to: { path: r.to.path, par: r.to.par, label: r.to.label },
    inMin: r.inMin, inMax: r.inMax, outMin: r.outMin, outMax: r.outMax,
    round: Number.isInteger(r.to.value) && Number.isInteger(r.outMin) && Number.isInteger(r.outMax), on: true,
  }))
  const bad = routes.map(routeProblem).find(Boolean)
  if (bad) return { error: `AI 제안이 잇기 규칙에 맞지 않아요(${bad}).` }
  const ops: Op[] = routes.map((route) => ({ type: 'link.route.add', args: { route } }))
  // v3: 잇기 더하기는 그래프의 노드·연결도 쓴다 → 같은 명령을 미리 해 본 쓰기 목록을 범위로(AI 제안은 정확히 그 잇기들이 닿는 곳만)
  const tx = { ...transaction(ops, `${aiName()} 잇기 제안`), origin: 'ai' as const }
  const dry = executeTransaction(base, tx)
  if (!dry.ok) return { error: `AI 제안을 작품에 넣어 보니 안 돼요: ${dry.error.message}` }
  const keys = [...new Set([...routes.map((r) => resourceKey(['link.route', r.id])), ...dry.entry.writeKeys])]
  const result = createProposal(base, tx, { readKeys: keys, scope: keys })
  if (!result.ok) return { error: result.error.message }
  const lines = answer.routes.map((r) => `TD ${r.from.label}.${r.from.chan} ${r.inMin}~${r.inMax} → Blender ${r.to.label} ${r.outMin}~${r.outMax}`)
  return { proposal: result.proposal, description: `${answer.summary}\n${lines.join('\n')}` }
}
