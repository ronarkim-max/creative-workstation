/**
 * REF-ATTACH-01(#111) 갈래 C — 프롬프트에서 "어느 자료의 어느 부분을 어디에" 읽기.
 * 예: "사진의 색감은 입자에, 영상 4~10초의 떨림은 리듬에, Max 패치의 변조 구조는 소리에 써줘"
 *   → [사진 1 · palette → particles] · [영상 1 · motion·period · 4–10초 → rhythm] · [프로젝트(max) 1 · modulation → sound]
 * 규칙으로 읽는다(모델 없이 — 같은 글이면 같은 지시). 못 읽은 자료는 "자료 전체 참고"(features 비움, 대상 없음)로 남겨 계획이 자유롭게 쓴다.
 * 지어내지 않음: 글에 없는 구간·대상은 붙이지 않는다.
 */
import type { AnalysisStatus, RefAttachment, RefDirective, RefKind, ProjectFormat, TimeSpan } from './ref-evidence.ts'

type Medium = NonNullable<RefDirective['medium']>

const KIND_WORDS: [RegExp, RefKind, ProjectFormat?][] = [
  [/max\s*패치|maxpat|max\s*patch/i, 'project', 'max'],
  [/(touch\s*designer|터치\s*디자이너|\.toe|\btd\b)\s*(프로젝트|파일|project)?/i, 'project', 'td'],
  [/(blender|블렌더|\.blend)\s*(프로젝트|파일|장면|project|scene)?/i, 'project', 'blender'],
  [/르네트|renat|\.cw\.json/i, 'project', 'renat'],
  [/프로젝트|패치|project|patch/i, 'project'],
  [/동영상|영상|비디오|video|clip|movie/i, 'video'],
  [/사진|이미지|그림 파일|photo|image|picture|pic\b/i, 'image'],
]
/** 근거 feature 이름(ref-evidence EVIDENCE_FEATURES)으로 */
const FEATURE_WORDS: [RegExp, string[]][] = [
  [/색감|색상|색깔|컬러|색(?![^\s]*(조|의\s*수))|palette|colou?rs?|hue/i, ['palette']],
  [/밝기|명암|대비|brightness|contrast|tone/i, ['brightness']],
  [/형태|배치|구도|모양|layout|shape|composition/i, ['layout']],
  [/질감|결|texture|grain/i, ['texture']],
  [/떨림|흔들림|진동|jitter|shake|tremble|vibrat/i, ['motion', 'period']],
  [/움직임|동작|모션|motion|movement/i, ['motion']],
  [/반복|주기|period|cycle|repeat/i, ['period']],
  [/박자|템포|tempo|bpm|beat|소리|오디오|사운드|audio|sound/i, ['audio-tempo', 'onsets']],
  [/변조|modulation|\bfm\b/i, ['modulation']],
  [/연결|입력\s*→\s*출력|입출력|관계|그래프|구조|connections?|graph|structure|relation/i, ['graph']],
  [/식|수식|expression|formula/i, ['expr']],
]
const TARGET_WORDS: [RegExp, Medium][] = [
  [/입자|파티클|particles?/i, 'particles'],
  [/리듬|박자|템포|rhythm|beat|tempo|groove/i, 'rhythm'],
  [/소리|사운드|음색|오디오|음악|sound|audio|voice|timbre/i, 'sound'],
  [/3d|형태|표면|입체|form|surface/i, 'three-d'],
  [/움직임|모션|motion|movement/i, 'motion'],
  [/그림|화면|영상|이미지|색|picture|image|visual|screen/i, 'picture'],
  [/구조|연결|그래프|structure|graph|wiring/i, 'structure'],
]
const ORDINAL: [RegExp, number][] = [
  [/(첫|첫째|첫\s*번째|1\s*번째?|1st|first)/i, 1], [/(두\s*번째|둘째|2\s*번째?|2nd|second)/i, 2], [/(세\s*번째|셋째|3\s*번째?|3rd|third)/i, 3],
  [/(네\s*번째|넷째|4\s*번째?|4th|fourth)/i, 4], [/(다섯\s*번째|5\s*번째?|5th|fifth)/i, 5],
]

/** "4~10초" · "0:04–0:10" · "4s-10s" · "4초부터 10초" → 초 */
export function parseSpan(text: string): TimeSpan | undefined {
  const t = '(\\d+:\\d{1,2}(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)'
  const m = new RegExp(`${t}\\s*(?:초|s|sec|seconds?)?\\s*(?:~|-|–|—|부터|to|에서)\\s*${t}\\s*(?:초|s|sec|seconds?)?(?:\\s*까지)?`, 'i').exec(text)
  if (!m) return undefined
  const sec = (s: string) => s.includes(':') ? Number(s.split(':')[0]) * 60 + Number(s.split(':')[1]) : Number(s)
  const from = sec(m[1]!), to = sec(m[2]!)
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return undefined
  // 시간 단위 표시가 없고 "m:ss"도 아니면 — 이 글이 다른 숫자 범위(예: 값 0.2~0.8)일 수 있다. 영상 문맥이 아니면 쓰지 않는다(부르는 쪽이 판단)
  return { from, to }
}

function splitClauses(prompt: string): string[] {
  return prompt.split(/[,，;；\n]|\.(?=\s|$)|(?:\s|^)(?:그리고|또|and|then)\s/i).map((s) => s.trim()).filter(Boolean)
}

/** 절 하나를 [자료 쪽, 대상 쪽]으로 — 한국어 "…은/는/을/를 … 에/으로/로", 영어 "use … for/to/into/on …" */
function sides(clause: string): [string, string] {
  const ko = /^(.*?)(?:은|는|을|를)\s+(.+?)(?:에다|에게|에서|에|으로|로)(?:\s|$)/.exec(clause)
  if (ko) return [ko[1]!, ko[2]!]
  const en = /^(.*?)\b(?:for|to|into|on|as)\s+(?:the\s+)?(.+)$/i.exec(clause)
  if (en) return [en[1]!, en[2]!]
  return [clause, '']
}

/**
 * 자료별 지시. 같은 종류가 여럿인데 순번이 없으면 그 종류 모두에 같은 지시(지어낸 순번을 붙이지 않음).
 * 지시가 하나도 닿지 않은 자료는 features 빈 "자료 전체 참고".
 */
export function parseDirectives(prompt: string, attachments: readonly RefAttachment[]): RefDirective[] {
  const out: RefDirective[] = []
  for (const clause of splitClauses(prompt)) {
    const [src, dst] = sides(clause)
    const kind = KIND_WORDS.find(([re]) => re.test(src))
    if (!kind) continue
    const [, k, fmt] = kind
    const ord = ORDINAL.find(([re]) => re.test(src))?.[1]
    const pool = attachments.filter((a) => a.kind === k && (!fmt || k !== 'project' || !a.format || a.format === fmt))
    const hits = ord ? pool.filter((a) => a.ordinal === ord) : pool
    if (!hits.length) continue
    const features = [...new Set(FEATURE_WORDS.filter(([re]) => re.test(src)).flatMap(([, f]) => f))]
    const span = k === 'video' ? parseSpan(src) : undefined
    const target = dst.trim().replace(/\s*(써|쓰|사용|반영|넣어|적용)[^\s]*.*$/, '').trim()
    const medium = TARGET_WORDS.find(([re]) => re.test(target))?.[1]
    for (const a of hits) out.push({ attachmentId: a.id, features, ...(span ? { span } : {}), target: target || '전체 참고', ...(medium ? { medium } : {}) })
  }
  for (const a of attachments) if (!out.some((d) => d.attachmentId === a.id)) out.push({ attachmentId: a.id, features: [], target: '전체 참고' })
  return out
}

const KIND_KO: Record<RefKind, string> = { image: '사진', video: '영상', project: '프로젝트' }
const MEDIUM_KO: Record<Medium, string> = { particles: '입자', picture: '그림', sound: '소리', rhythm: '리듬', motion: '움직임', 'three-d': '3D', structure: '구조' }
export const fmtSpan = (s: TimeSpan) => { const f = (x: number) => `${Math.floor(x / 60)}:${(x % 60).toFixed(x % 1 ? 1 : 0).padStart(x % 1 ? 4 : 2, '0')}`; return `${f(s.from)}–${f(s.to)}` }
/** 사람이 읽는 한 줄 — 미리보기·AI 글 공통 */
export function directiveLine(d: RefDirective, attachments: readonly RefAttachment[]): string {
  const a = attachments.find((x) => x.id === d.attachmentId)
  const head = a ? `${KIND_KO[a.kind]} ${a.ordinal}(${a.name})` : d.attachmentId
  return `${head}${d.span ? ` ${fmtSpan(d.span)}` : ''}${d.features.length ? ` · ${d.features.join('·')}` : ' · 전체'} → ${d.medium ? MEDIUM_KO[d.medium] : d.target}`
}
export { KIND_KO, MEDIUM_KO }

/** 분석기에 넘길 구간(사람이 적은 "4~10초") — 자료 id마다. 분석기(ref-analyze deps.spans)가 그 구간만의 근거(…:ask4-10)를 따로 냄 */
export function spansFor(prompt: string, attachments: readonly RefAttachment[]): Map<string, TimeSpan[]> {
  const out = new Map<string, TimeSpan[]>()
  for (const d of parseDirectives(prompt, attachments)) if (d.span) out.set(d.attachmentId, [...(out.get(d.attachmentId) ?? []), d.span])
  return out
}

/** 사람이 적은 구간 중 아직 근거가 없는 것 — 분석은 붙일 때(프롬프트 전) 돌아 구간을 모름 → 만들 때 이것만 구간을 주고 다시 읽음(0.05초 안이면 같은 구간) */
export function spansMissing(status: AnalysisStatus, want: readonly TimeSpan[]): TimeSpan[] {
  const have = status.state === 'ok' || status.state === 'partial' ? status.evidence.flatMap((e) => e.span ? [e.span] : []) : []
  return want.filter((w) => !have.some((h) => Math.abs(h.from - w.from) < 0.05 && Math.abs(h.to - w.to) < 0.05))
}
