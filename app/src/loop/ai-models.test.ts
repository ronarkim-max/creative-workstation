import { describe, expect, it } from 'vitest'
import { choicesFor, modelCards, type AiModelsStatus } from './ai-models.ts'
import { route, type LayaProvider } from './ai-router.ts'

const role = (model: string | null) => ({ pick: 'auto', model, by: 'auto' as const, why: 'x' })
const STATUS: AiModelsStatus = {
  status: 'ok', at: 1,
  models: [{ name: 'cli:claude', size: null, family: 'Claude' }, { name: 'qwen3:14b', size: 9.3e9, family: '14.8B' }, { name: 'qwen2.5-coder:7b', size: 4.7e9, family: '7.6B' }],
  ollama: { status: 'ok' }, laya: { status: 'ok', model: 'laya-multilingual' },
  roles: { plan: role('qwen3:14b'), code: role('qwen2.5-coder:7b'), explain: role('qwen3:14b'), route: role('laya'), classify: role('laya') },
}

describe('AI-MODELS-02 모델 카드', () => {
  it('설치 상태는 찾은 것만: Ollama 모델·CLI·Laya는 찾았을 때만 설치됨 · 앱 안 AI는 늘 있음 · 재료 모델은 설치 전·결과만', () => {
    const cards = modelCards(STATUS), by = (id: string) => cards.find((c) => c.id === id)!
    expect(by('cli:claude').state).toBe('installed'); expect(by('cli:codex').state).toBe('not-installed'); expect(by('cli:codex').pickName).toBeNull()
    expect(by('qwen3:14b')).toMatchObject({ state: 'installed', runs: 'ollama', kind: 'structure' })
    expect(by('qwen2.5-coder:7b').roles[0]).toBe('code')
    expect(by('laya')).toMatchObject({ state: 'installed', kind: 'route', label: 'Laya — laya-multilingual' })
    for (const id of ['rules', 'map-elites', 'ddsp']) expect(by(id).state).toBe('builtin')
    for (const id of ['ace-step', 'rave', 'audiosep', 'sam3', 'vggt']) expect(by(id)).toMatchObject({ state: 'not-installed', kind: 'result', pickName: null })
    // 데스크톱이 아니면(찾기 없음): 아무것도 '설치됨'이라 하지 않음
    expect(modelCards(null).filter((c) => c.state === 'installed')).toEqual([])
    expect(modelCards({ ...STATUS, laya: { status: 'off', note: 'x' } }).find((c) => c.id === 'laya')!.state).toBe('off')
  })
  it('역할마다 고를 수 있는 것: 자동 먼저 · LLM 역할엔 LLM만 · 라우팅엔 Laya·규칙만', () => {
    const cards = modelCards(STATUS)
    expect(choicesFor('plan', cards).map((c) => c.value)).toEqual(['auto', 'cli:claude', 'qwen3:14b', 'qwen2.5-coder:7b'])
    expect(choicesFor('route', cards).map((c) => c.value)).toEqual(['auto', 'laya', 'rules'])
    expect(choicesFor('classify', cards).map((c) => c.value)).toEqual(['auto', 'laya'])
    expect(choicesFor('route', modelCards({ ...STATUS, laya: { status: 'off', note: 'x' } })).map((c) => c.value)).toEqual(['auto', 'rules'])
  })
})

describe('AI-MODELS-02 Laya 답과 규칙 답 나란히', () => {
  it('Laya가 답하면 같은 글의 규칙 답·Laya 확률이 함께 · 규칙만 쓰면 나란히 없음', async () => {
    const laya: LayaProvider = { classify: async () => ({ status: 'ok', id: 'explore', score: 0.8, model: 'laya-multilingual', scores: { explore: 0.8, tune: 0.15, open: 0.05, hacked: 0.9 } as Record<string, number> }) }
    // LAYA-HYBRID-01(11-16 실측으로 정함): 규칙이 확신하는 글 → 규칙이 고르고 Laya 답이 나란히
    const r = await route('더 밝게 해줘', {}, laya)
    expect(r.router).toBe('rules'); expect(r.type).toBe('tune')
    expect(r.alt).toMatchObject({ router: 'laya', type: 'explore', confidence: 0.8 })
    expect(r.scores).toEqual({ explore: 0.8, tune: 0.15, open: 0.05 }) // 목록 밖 유형은 버림
    // 규칙 단서 없는 글 → Laya가 고르고 규칙 답이 나란히
    const v = await route('음 그냥 이 느낌으로', {}, laya)
    expect(v.router).toBe('laya'); expect(v.type).toBe('explore')
    expect(v.alt).toMatchObject({ router: 'rules', type: 'open' })
    expect(v.scores).toEqual({ explore: 0.8, tune: 0.15, open: 0.05 })
    const off: LayaProvider = { classify: async () => ({ status: 'off', note: 'not running' }) }
    const f = await route('더 밝게 해줘', {}, off)
    expect(f.router).toBe('rules'); expect(f.alt).toBeUndefined()
  })
})
