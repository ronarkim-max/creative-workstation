/**
 * AI-ROUTER-01 — LLM이 아닌 라우터: 요청 한 줄을 "정해진 작업 유형 + 도구"로 나누고, 열린 창작·코드 작성은 LLM에 넘긴다.
 *
 * 사용자 결정: LAYA-01(2026-11-08 "라야 같은 LLM이 아닌 AI를 쓰기로 한 거는 라야를 쓰는 걸로") · AI-STRUCT-CORE(Laya = 라우팅) ·
 * AI-MODELS-20261108(투입 순서 Laya → MAP-Elites → DDSP → 추가 재료) · 11-16 "Laya로 정해진 작업 유형과 도구를 고르고, 열린 창작·코드 작성은 LLM에 맡겨".
 *
 * 정직한 경계:
 *  - 실제 Laya(convaiinnovations/laya, 322M 다국어 도구 선택 모델 — archive 28)는 가중치 내려받기·실행기가 필요하다. 이 세션에서는 받지 않았다.
 *    그래서 두 갈래: ① `LayaProvider`(사용자 PC에서 Laya를 띄운 loopback 주소가 있으면 그 답을 씀) ② 없으면 `ruleRoute`(이 파일의 규칙 라우터).
 *    규칙 라우터의 답에는 언제나 `router: 'rules'`가 붙고 화면에 "규칙 라우터 · Laya 아님"으로 보인다. Laya라고 부르지 않는다.
 *  - 라우터는 미학 판정자가 아니다(archive 28 원칙 3): 실험을 거르거나 점수 매기지 않고, 고를 수 없으면 LLM(열린 창작)으로 넘긴다.
 *  - 라우터가 고른 도구는 제안일 뿐 — 사람이 다른 도구를 직접 고를 수 있다(화면).
 */

/** 정해진 작업 유형(닫힌 목록) — 그 밖은 'open'(LLM) */
export type TaskType = 'tune' | 'structure' | 'route' | 'explore' | 'resynth' | 'material' | 'open'

/** 도구 — LLM 도구는 기존 구독 CLI·Ollama 다리(desktop/connections.cjs)를 그대로 쓴다 */
export type ToolId =
  | 'llm-params' // askLocalAI — 기존 값 고치기(LLM이 숫자 제안, 앱이 범위 검사)
  | 'llm-plan' // askLocalAIPlan — 노드 더하기·잇기·식(새 계산 법칙) 쓰기 = 열린 창작·코드 작성
  | 'llm-routes' // askLocalAIRoutes — TD 값 → Blender 값 잇기
  | 'map-elites' // 비LLM — 작품 값 공간을 넓게 탐색(loop/map-elites.ts)
  | 'ddsp' // 비LLM — 소리를 하모닉+잡음 구조로 뜯어 다시 합성(loop/ddsp.ts)
  | 'material' // 구조 없는 재료 모델(ACE-Step·RAVE … — loop/ai-materials.ts, 설치 전)

export const TOOL_OF: Record<TaskType, ToolId> = {
  tune: 'llm-params', structure: 'llm-plan', route: 'llm-routes', explore: 'map-elites', resynth: 'ddsp', material: 'material', open: 'llm-plan',
}

export const TASK_LABEL: Record<TaskType, string> = {
  tune: '값 고치기', structure: '구조 바꾸기(노드·연결)', route: 'TD → Blender 잇기', explore: '다양하게 탐색', resynth: '소리 뜯어 다시 합성', material: '재료 생성(구조 없음)', open: '열린 창작·코드 작성',
}

export const TOOL_LABEL: Record<ToolId, string> = {
  'llm-params': 'LLM 값 제안', 'llm-plan': 'LLM 구조·식 제안', 'llm-routes': 'LLM 잇기 제안', 'map-elites': 'MAP-Elites 탐색', ddsp: 'DDSP 분석·재합성', material: '재료 모델(설치 전)',
}

/** LLM을 쓰는 도구인가(이득 측정에서 'LLM 호출 수'로 셈) */
export const USES_LLM: Record<ToolId, boolean> = { 'llm-params': true, 'llm-plan': true, 'llm-routes': true, 'map-elites': false, ddsp: false, material: false }

export interface RouteContext {
  /** TD 채널·Blender 값이 다 있어 잇기를 할 수 있는가 */
  canRoute?: boolean
  /** 작품에 음악(트랙)이 있는가 — 탐색·재합성 대상 */
  hasMusic?: boolean
}

export interface RouteDecision {
  type: TaskType
  tool: ToolId
  /** 0..1 — 1등과 2등 점수 차이로 잰 확신(규칙 라우터). Laya면 그 모델 점수 */
  confidence: number
  /** 누가 골랐나 — 'rules'는 이 파일, 'laya'는 사용자 PC의 Laya */
  router: 'rules' | 'laya'
  /** 왜(맞은 단서) — 화면에 그대로 */
  reason: string
  /** 확신이 낮아 LLM(열린 창작)으로 넘겼나 */
  escalated: boolean
  /** 고르는 데 걸린 시간(ms) */
  ms: number
  /** AI-MODELS-02: Laya가 답했을 때 같은 글에 대한 규칙 라우터 답(나란히 — 이득 비교·사람이 보고 고름). 규칙만 썼으면 없음 */
  alt?: { router: 'rules' | 'laya'; type: TaskType; confidence: number; reason: string }
  /** Laya가 준 유형별 확률(있으면) */
  scores?: Partial<Record<TaskType, number>>
}

/** 단서: 정규식 하나가 맞으면 그 유형에 무게를 더함. 한국어·영어 둘 다(사용자는 한국어로 말함) */
const CUES: { type: TaskType; re: RegExp; w: number; why: string }[] = [
  // 탐색 — "여러 개", "막 해 봐", "변형 많이", "다양하게"
  { type: 'explore', re: /여러\s*(개|가지|버전|후보)|다양(하게|한)|막\s*해\s*봐|마구|이것저것|변형(을|들)?\s*(많이|여러|잔뜩)|후보(를|들)?\s*(많이|잔뜩|여러)|탐색|훑어|variations?|explore|diverse|many versions|surprise me|뭐가\s*나오는지/i, w: 3, why: '여러 후보·탐색' },
  { type: 'explore', re: /랜덤|무작위|random/i, w: 1.5, why: '무작위' },
  // 재합성 — 소리를 분석·뜯기·흉내
  { type: 'resynth', re: /(소리|음색|사운드|오디오|샘플|녹음|wav).{0,12}(분석|뜯|분해|해체|추출|따라|흉내|닮|재합성|다시\s*합성|복제|배음)|재합성|resynth|analy[sz]e (the )?(sound|audio|timbre)|배음.{0,6}(구조|분석|뽑)|하모닉|harmonic|f0|피치\s*곡선|음높이\s*곡선/i, w: 3, why: '소리 분석·재합성' },
  { type: 'resynth', re: /(이|그)\s*소리(처럼|를\s*닮게)|같은\s*음색|timbre/i, w: 1.5, why: '이 소리처럼' },
  // 재료 생성 — 구조 없는 결과(음악 오디오 생성·분리·깊이 추정…)
  { type: 'material', re: /(노래|곡|음악|트랙|비트)\s*(를|을)?\s*(통째로|새로)?\s*(생성|만들어\s*줘|뽑아|작곡)|(가사|보컬).{0,8}(생성|부르)|ace-?step|rave\b|audiosep|sam\s*3|vggt|(소리|악기)\s*분리|stem|깊이\s*(지도|추정)|depth map|generate (a )?(song|track|music)/i, w: 3, why: '재료 생성(구조 없음)' },
  // 잇기 — TD → Blender
  { type: 'route', re: /(td|터치\s*디자이너|touchdesigner).{0,20}(blender|블렌더)|(blender|블렌더).{0,20}(td|터디|터치)|잇(기|자|어)|연결(해|시켜)\s*(줘|서)|이어\s*(줘|붙여)|drive .* with|map .* to/i, w: 2.5, why: 'TD·Blender 잇기' },
  // 구조 — 노드·연결·새 법칙·코드
  { type: 'structure', re: /노드|연결\s*(구조|그래프)|그래프|구조(를|를\s*바꿔|바꿔|추가)|추가해|넣어\s*줘|새\s*(모듈|노드|경로|체인)|체인|되먹임|피드백\s*루프|add (a )?node|connect|wire|graph/i, w: 2, why: '노드·연결' },
  { type: 'open', re: /식(을|으로)?\s*(써|만들|짜)|코드|함수|알고리즘|법칙|규칙(을|으로)\s*(새로|만들)|발명|새로운\s*(계산|소리\s*법칙|현상|방식)|셰이더|shader|glsl|script|code|algorithm|invent|write a/i, w: 3, why: '새 법칙·코드' },
  { type: 'open', re: /아무도|처음\s*보는|없던|기괴|이상한|미친|낯선|weird|never (heard|seen)/i, w: 1.5, why: '없던 것' },
  // 값 고치기 — 더/덜, 올려/내려, 숫자
  { type: 'tune', re: /(^|\s)더\s*(밝|어둡|크|작|빠르|느리|세|약|강|부드럽|거칠|높|낮)|(^|\s)덜\s*\S+|(올려|내려|키워|줄여|낮춰|높여)\s*(줘)?|조금|살짝|약간|\d+\s*(%|퍼센트|bpm|db|hz)|brighter|darker|louder|quieter|faster|slower|more|less|increase|decrease|turn (it )?(up|down)/i, w: 2, why: '더/덜·올려/내려' },
  { type: 'tune', re: /값|파라미터|매개변수|컷오프|cutoff|볼륨|음량|템포|tempo|bpm|레조넌스|resonance|게인|gain|드라이브|drive/i, w: 1, why: '값 이름' },
]

/** 확신 문턱: 1등과 2등 점수 차이가 이보다 작거나 아무 단서도 없으면 LLM(열린 창작)으로 넘김 */
export const ESCALATE_BELOW = 0.25

/** 규칙 라우터 — 결정적(같은 글 = 같은 답), 비LLM, 네트워크 없음. **Laya 아님.** */
export function ruleRoute(text: string, ctx: RouteContext = {}, now: () => number = () => 0): RouteDecision {
  const t0 = now()
  const score: Record<TaskType, number> = { tune: 0, structure: 0, route: 0, explore: 0, resynth: 0, material: 0, open: 0 }
  const why: Partial<Record<TaskType, string[]>> = {}
  for (const c of CUES) if (c.re.test(text)) { score[c.type] += c.w; (why[c.type] ??= []).push(c.why) }
  // 맥락: 잇기는 TD·Blender 둘 다 있을 때만 고를 수 있음(없으면 그 점수를 구조로 — 앱 안에서 잇기)
  if (!ctx.canRoute && score.route > 0) { score.structure += score.route * 0.5; score.route = 0 }
  const ranked = (Object.keys(score) as TaskType[]).sort((a, b) => score[b] - score[a])
  const top = ranked[0]!, second = ranked[1]!
  const total = ranked.reduce((s, k) => s + score[k], 0)
  const confidence = total > 0 ? (score[top] - score[second]) / total : 0
  const escalated = total === 0 || confidence < ESCALATE_BELOW
  const type: TaskType = escalated ? 'open' : top
  const reason = total === 0 ? '맞는 단서 없음 → 열린 창작(LLM)' : escalated ? `${TASK_LABEL[top]}·${TASK_LABEL[second]} 사이에서 애매함 → 열린 창작(LLM)` : (why[top] ?? []).join(' · ')
  return { type, tool: TOOL_OF[type], confidence, router: 'rules', reason, escalated, ms: now() - t0 }
}

/** 사용자 PC에서 Laya를 띄운 경우의 다리(desktop/laya.cjs). 없으면 규칙 라우터 */
export interface LayaProvider {
  /** labels 중 하나를 고른 답(모델 점수 포함). 꺼져 있으면 status 'off' */
  classify(input: { text: string; labels: { id: TaskType; description: string }[] }): Promise<{ status: 'ok'; id: string; score: number; model: string; scores?: Record<string, number> } | { status: 'off'; note: string }>
}

/** Laya에 주는 유형 설명(도구 선택 모델은 설명 글과 요청을 맞춰 봄) */
export const LAYA_LABELS: { id: TaskType; description: string }[] = [
  { id: 'tune', description: 'change the values of existing parameters (brighter, louder, faster, a number)' },
  { id: 'structure', description: 'add or connect nodes / modules in the graph' },
  { id: 'route', description: 'connect a TouchDesigner channel to drive a Blender value' },
  { id: 'explore', description: 'make many different variations to explore, without a fixed goal' },
  { id: 'resynth', description: 'analyse a sound into harmonics and noise and resynthesise or imitate it' },
  { id: 'material', description: 'generate finished audio / images / 3D material with a generative model' },
  { id: 'open', description: 'invent a new law, write code or an expression, or anything not listed' },
]

const TASK_IDS = new Set<string>(LAYA_LABELS.map((l) => l.id))

/** Laya 확신 문턱: 고른 유형의 확률이 이보다 낮으면 열린 창작(LLM)으로 — 7개 중 하나라 무작위 = 0.14 */
export const LAYA_ESCALATE_BELOW = 0.5

/**
 * 라우팅(LAYA-HYBRID-01, 11-16 실측으로 정함): 규칙이 확신하면 규칙, 규칙이 애매하거나 단서가 없을 때(열린 창작으로 넘길 판) Laya에 물음.
 * 실측(사용자 PC, laya 0.4.34 · 47문장 과제 묶음 · 규칙은 같은 묶음에 맞춰 만들어서 규칙에 유리함): 규칙 95.7% · Laya 단독 66.0% · 이 섞기 97.9%(dev 100% · held 95%).
 * Laya는 늘 같이 묻고(약 80~140 ms, CPU) 그 답을 alt로 남김 — 어느 쪽이 골랐는지 화면에 나란히(이득 비교 기록).
 */
export async function route(text: string, ctx: RouteContext = {}, laya?: LayaProvider | null, now: () => number = () => Date.now()): Promise<RouteDecision & { fallbackNote?: string }> {
  if (laya) {
    const t0 = now()
    const rules = ruleRoute(text, ctx)
    try {
      const r = await laya.classify({ text, labels: LAYA_LABELS })
      if (r.status === 'ok' && TASK_IDS.has(r.id)) {
        let ltype = r.id as TaskType
        if (ltype === 'route' && !ctx.canRoute) ltype = 'structure'
        const lowLaya = r.score < LAYA_ESCALATE_BELOW
        const ms = now() - t0
        const scores = r.scores ? Object.fromEntries(Object.entries(r.scores).filter(([k]) => TASK_IDS.has(k))) as Partial<Record<TaskType, number>> : undefined
        if (!rules.escalated) {
          // 규칙이 확신 — 규칙을 쓰고 Laya 답은 나란히
          return { ...rules, ms, reason: `${rules.reason} (규칙이 확신 — Laya는 ${TASK_LABEL[ltype]} ${r.score.toFixed(2)})`,
            alt: { router: 'laya', type: lowLaya ? 'open' : ltype, confidence: r.score, reason: `Laya(${r.model})` }, ...(scores ? { scores } : {}) }
        }
        const type: TaskType = lowLaya ? 'open' : ltype
        return { type, tool: TOOL_OF[type], confidence: r.score, router: 'laya', reason: `규칙이 애매 → Laya(${r.model}) ${lowLaya ? `확신 낮음(${r.score.toFixed(2)}) → 열린 창작(LLM)` : `골랐음 ${r.score.toFixed(2)}`}`, escalated: lowLaya, ms,
          alt: { router: 'rules', type: rules.type, confidence: rules.confidence, reason: rules.reason }, ...(scores ? { scores } : {}) }
      }
      const note = r.status === 'off' ? `Laya 꺼짐: ${r.note}` : `Laya 답이 목록 밖(${r.id})`
      return { ...ruleRoute(text, ctx, now), fallbackNote: note }
    } catch (e) {
      return { ...ruleRoute(text, ctx, now), fallbackNote: `Laya 오류: ${e instanceof Error ? e.message : String(e)}` }
    }
  }
  return ruleRoute(text, ctx, now)
}
