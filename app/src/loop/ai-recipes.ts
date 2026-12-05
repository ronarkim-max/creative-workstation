/**
 * SPEED-SLIM-01(사용자 2026-11-21 14:50 "작품 만드는 시간이 너무 느리니까 … 빨리빨리 할 수 있는 방법 생각해봐. 그렇게 수정해봐"):
 * 첫 짓기의 **시작 조각** — 결과(Result)의 소리·그림까지 이미 닿는 검사된 단계 묶음. Claude가 MCP 도구 app_recipe 한 번으로 넣으면
 * 몇 초 안에 실제로 돌아가는 작품이 생기고, 그다음 요청에 맞게 고친다(식·값·노드 더하기 — 보통 노드라 사람도 바로 고침).
 * - 같은 단계 말(planFromAI)·같은 검사·실행 취소 한 칸(ai-live-work.ts answerWork). 숨긴 것 없음.
 * - 틀이 아니라 출발점: 지시문은 "요청에 맞게 식을 바꿔 넣고 고쳐라"고만 말함(기성 창작법 강제 아님 — 두 작업 흐름·열린 창작).
 * ASSUMPTION SPEED-RECIPES: 앱 안 노드만(Blender·Pd·TD는 각 MCP 도구로). 식 글은 사람이 준 값(law·voice·picture)으로 바꿀 수 있음.
 */
export type RecipeName = 'form-breath' | 'swarm-voice' | 'picture-voice' | 'fm-form'
export interface RecipeParams { law?: string; voice?: string; picture?: string }

/** 한 줄 설명(AI 지시문 · 도구 설명) */
export const RECIPE_TEXT: Record<RecipeName, string> = {
  'form-breath': 'law(expr) → 3D form pulse · particles → form field · form → Result.image · voice(expr-voice, driven by law) → Result.audio',
  'swarm-voice': 'particles → Result.image · particle coherence → voice(expr-voice) → Result.audio',
  'picture-voice': 'law(expr) → picture(expr-picture, per-pixel u,v,t) → Result.image · law → voice → Result.audio',
  'fm-form': 'law → 3D form push · form energy → FM(audio).mod → Result.audio · form → Result.image',
}

const LAW = 'b = 0.5 + 0.5 * sin(2 * pi * 0.2 * t); b'
const VOICE = 'ph = (ph + (110 + 220 * x) * dt) % 1; 0.3 * sin(2 * pi * ph)'
const PICTURE = '0.5 + 0.5 * sin(10 * u + 6 * v + t * (1 + x))'

/** 이름 → 단계(planFromAI에 그대로) · 모르는 이름이면 null */
export function recipeSteps(name: string, p: RecipeParams = {}): unknown[] | null {
  const law = p.law ?? LAW, voice = p.voice ?? VOICE, picture = p.picture ?? PICTURE
  switch (name) {
    case 'form-breath': return [
      { add: 'expr', as: 'law', label: '숨', code: law },
      { add: 'sim', as: 'swarm', label: '입자' },
      { add: 'form3d', as: 'form', label: '3D 형태' },
      { add: 'expr-voice', as: 'voice', label: '소리', code: voice },
      { connect: { from: '$law.out', to: '$form.pulse' } },
      { connect: { from: '$swarm.out', to: '$form.field' } },
      { connect: { from: '$form.out', to: 'node-result.image' } },
      { connect: { from: '$law.out', to: '$voice.in' } },
      { connect: { from: '$voice.out', to: 'node-result.audio' } },
    ]
    case 'swarm-voice': return [
      { add: 'sim', as: 'swarm', label: '입자' },
      { add: 'expr-voice', as: 'voice', label: '소리', code: voice },
      { connect: { from: '$swarm.out', to: 'node-result.image' } },
      { connect: { from: '$swarm.coherence', to: '$voice.in' } },
      { connect: { from: '$voice.out', to: 'node-result.audio' } },
    ]
    case 'picture-voice': return [
      { add: 'expr', as: 'law', label: '법칙', code: law },
      { add: 'expr-picture', as: 'pic', label: '그림', code: picture },
      { add: 'expr-voice', as: 'voice', label: '소리', code: voice },
      { connect: { from: '$law.out', to: '$pic.in' } },
      { connect: { from: '$pic.out', to: 'node-result.image' } },
      { connect: { from: '$law.out', to: '$voice.in' } },
      { connect: { from: '$voice.out', to: 'node-result.audio' } },
    ]
    case 'fm-form': return [
      { add: 'expr', as: 'law', label: '밀기', code: law },
      { add: 'form3d', as: 'form', label: '3D 형태' },
      { add: 'audio', as: 'fm', label: 'FM 소리' },
      { connect: { from: '$law.out', to: '$form.push' } },
      { connect: { from: '$form.energy', to: '$fm.mod' } },
      { connect: { from: '$form.out', to: 'node-result.image' } },
      { connect: { from: '$fm.out', to: 'node-result.audio' } },
    ]
    default: return null
  }
}
export const RECIPE_NAMES = Object.keys(RECIPE_TEXT) as RecipeName[]
