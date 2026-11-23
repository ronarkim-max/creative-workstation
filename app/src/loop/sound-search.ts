/**
 * CLAP-SLOT-01 소리 찾기(AI-STRUCT-CORE "CLAP(검색)" 자리) — **지금은 특징 검색 · CLAP 아님**.
 *
 * 진짜 CLAP(Contrastive Language-Audio Pretraining — LAION-CLAP·MS-CLAP: 글과 소리를 같은 벡터 공간에 넣어 "말로 소리 찾기")는 모델 가중치가 필요하다
 * → 이 세션에서는 내려받지 않음(요청표). 그 대신 지금 할 수 있는 정직한 검색:
 *  1) 소리마다 **실제로 잰 특징**(밝기 = 스펙트럼 무게중심 · 음량 = RMS dBFS · 길이 = 소리 있는 구간 · 리듬 = 초당 시작점 · 음높이 = YIN 중앙값 · 잡음 = 스펙트럼 평탄도 — 기하평균/산술평균, 순음 ≈ 0 · 흰 잡음 ≈ 1).
 *  2) 글 질의를 **규칙**으로 특징 조건으로 바꿈(예 "밝고 짧은" → 밝기 높음·길이 짧음). 모르는 낱말은 버리지 않고 "못 알아들은 말"로 돌려줌(아는 척 안 함).
 *  3) 찾은 소리 묶음 안에서 순위(백분위)로 점수 — 결과마다 왜 골랐는지(어느 특징이 몇 % 쪽인지).
 * CLAP가 붙으면: 같은 함수 자리(SoundSearchEngine)를 바꾼다 — 다리 계약은 아래 CLAP_BRIDGE(사용자 PC 실행기 127.0.0.1, 이 파일은 부르지 않음).
 * 공개 함수(다른 화면·AI 입구가 부를 이름): soundFeatures · parseSoundQuery · searchSounds · featureEngine · indexMusicCandidates · CLAP_BRIDGE.
 */
import { magSpectrum, spectralCentroid, yin } from './ddsp.ts'
import { renderMusic } from './music-render.ts'
import type { MusicSection } from '../model/music.ts'

export type FeatureId = 'brightness' | 'loudness' | 'length' | 'rhythm' | 'pitch' | 'noisiness'
export const FEATURE_LABEL: Record<FeatureId, string> = { brightness: '밝기', loudness: '음량', length: '길이', rhythm: '리듬(초당 시작점)', pitch: '음높이', noisiness: '잡음' }
export interface SoundFeatures { brightness: number; loudness: number; length: number; rhythm: number; pitch: number; noisiness: number }
export interface SoundItem { id: string; label: string; source: string; features: SoundFeatures }

/** 소리 하나(모노)의 특징 — 모두 실제 측정. 소리가 없으면 음량 −120·나머지 0 */
export function soundFeatures(x: Float32Array, sr: number): SoundFeatures {
  const n = x.length, hop = Math.max(64, Math.round(sr * 0.01))
  let s = 0
  for (let i = 0; i < n; i++) s += x[i]! * x[i]!
  const loud = 10 * Math.log10(s / Math.max(1, n) + 1e-12)
  const env: number[] = []
  for (let i = 0; i + hop <= n; i += hop) { let e = 0; for (let j = i; j < i + hop; j++) e += x[j]! * x[j]!; env.push(10 * Math.log10(e / hop + 1e-12)) }
  const peak = Math.max(-120, ...env), active = env.filter((e) => e > peak - 40).length * (hop / sr)
  let onsets = 0
  for (let k = 1; k < env.length; k++) if (env[k]! - env[k - 1]! > 6 && env[k]! > peak - 30) onsets++
  const dur = n / sr, f0: number[] = [], w = Math.min(2048, Math.max(256, Math.round(sr * 0.04)))
  for (let i = 0; i + w * 2 <= n; i += w) { const [f, ap] = yin(x, i, w, sr); if (f > 0 && ap < 0.2) f0.push(f) }
  f0.sort((a, b) => a - b)
  return {
    brightness: loud > -100 ? spectralCentroid(x, sr, 1024) : 0, loudness: Math.max(-120, loud), length: active,
    rhythm: dur > 0 ? onsets / dur : 0, pitch: f0.length ? f0[f0.length >> 1]! : 0, noisiness: flatness(x),
  }
}

/** 스펙트럼 평탄도(소리 있는 프레임 평균) — 소리가 없으면 0 */
function flatness(x: Float32Array, n = 1024): number {
  const win = new Float64Array(n); for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
  let sum = 0, frames = 0
  for (let st = 0; st + n <= x.length; st += n) {
    const m = magSpectrum(x, st, n, win)
    let lg = 0, ar = 0
    for (let k = 1; k < m.length; k++) { const pw = m[k]! * m[k]! + 1e-20; lg += Math.log(pw); ar += pw }
    const K = m.length - 1
    if (ar / K < 1e-10) continue
    sum += Math.exp(lg / K) / (ar / K); frames++
  }
  return frames ? sum / frames : 0
}

export interface QueryTerm { feature: FeatureId; dir: 1 | -1; weight: number; word: string }
/** 낱말 → 특징 방향(한국어·영어). 규칙은 이 표 하나 — 사람이 보고 고칠 수 있음 */
export const QUERY_WORDS: [RegExp, FeatureId, 1 | -1][] = [
  [/밝|화사|쨍|bright|brilliant/i, 'brightness', 1], [/어둡|탁한|먹먹|dark|dull|muffled/i, 'brightness', -1],
  [/짧|짤막|짧게|short|tiny|blip/i, 'length', -1], [/긴|길게|오래|long|sustain/i, 'length', 1],
  [/큰|세게|시끄|강한|loud|strong|heavy/i, 'loudness', 1], [/조용|작은|여린|부드|soft|quiet|gentle/i, 'loudness', -1],
  [/빠른|바쁜|촘촘|리듬 많|busy|fast|dense/i, 'rhythm', 1], [/느린|드문|여유|sparse|slow/i, 'rhythm', -1],
  [/높은 ?음|고음|높은|high|treble/i, 'pitch', 1], [/낮은 ?음|저음|베이스|낮은|low|bass|sub/i, 'pitch', -1],
  [/잡음|노이즈|거친|지글|noisy|noise|rough|grit/i, 'noisiness', 1], [/맑|깨끗|순수|tonal|clean|pure/i, 'noisiness', -1],
]
/** 글 질의 → 조건들 + 못 알아들은 말 */
export function parseSoundQuery(text: string): { terms: QueryTerm[]; unknown: string[] } {
  const words = text.split(/[\s,.·/]+/).map((w) => w.trim()).filter(Boolean)
  const terms: QueryTerm[] = [], unknown: string[] = []
  let boost = 1
  for (const w of words) {
    if (/^(아주|매우|엄청|정말|very|super)$/i.test(w)) { boost = 2; continue }
    const hit = QUERY_WORDS.find(([re]) => re.test(w))
    if (hit) { const [, feature, dir] = hit; const old = terms.find((t) => t.feature === feature); if (old) old.weight += boost; else terms.push({ feature, dir, weight: boost, word: w }); boost = 1 }
    else if (!/^(소리|느낌|같은|좀|조금|거|것|sound|like|a|the|with|and|찾아|줘|찾기|음)$/i.test(w)) unknown.push(w)
  }
  return { terms, unknown }
}

export interface SearchHit { id: string; label: string; source: string; score: number; reasons: string[] }
export interface SearchResult { engine: string; real: 'features'; hits: SearchHit[]; terms: QueryTerm[]; unknown: string[]; note: string }
export interface SoundSearchEngine { name: string; search(items: readonly SoundItem[], text: string, limit?: number): SearchResult }

/** 묶음 안 백분위(0..1) — 같은 값은 같은 자리 */
const percentile = (vals: number[], v: number) => (vals.length < 2 ? 0.5 : vals.filter((q) => q < v).length / (vals.length - 1))

export const featureEngine: SoundSearchEngine = {
  name: '특징 검색 · CLAP 아님',
  search(items, text, limit = 8) {
    const { terms, unknown } = parseSoundQuery(text)
    const cols = Object.fromEntries((Object.keys(FEATURE_LABEL) as FeatureId[]).map((f) => [f, items.map((it) => it.features[f])])) as Record<FeatureId, number[]>
    const hits = items.map((it) => {
      let score = 0
      const reasons = terms.map((t) => {
        // 음높이를 못 잰 소리(잡음·타격)는 "낮은 음"도 "높은 음"도 아님 — 0점, 이유에 그렇게(0 Hz를 가장 낮은 음으로 치지 않음)
        if (t.feature === 'pitch' && !(it.features.pitch > 0)) return '음높이 못 잼'
        const col = t.feature === 'pitch' ? cols.pitch.filter((v) => v > 0) : cols[t.feature]
        const p = percentile(col, it.features[t.feature]), pr = t.dir > 0 ? p : 1 - p; score += t.weight * pr; return `${FEATURE_LABEL[t.feature]} ${t.dir > 0 ? '높은' : '낮은'} 쪽 ${Math.round(pr * 100)}%`
      })
      return { id: it.id, label: it.label, source: it.source, score: terms.length ? score / terms.reduce((a, t) => a + t.weight, 0) : 0, reasons }
    }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit)
    return { engine: this.name, real: 'features', hits, terms, unknown, note: terms.length ? '실제로 잰 특징을 규칙으로 비교했어요(글과 소리를 함께 배운 모델이 아님)' : '알아들은 말이 없어요 — 밝은·짧은·큰·느린·낮은 음·잡음 같은 말을 써 보세요' }
  },
}
export const searchSounds = (items: readonly SoundItem[], text: string, limit?: number, engine: SoundSearchEngine = featureEngine) => engine.search(items, text, limit)

/** 음악 후보(MAP-Elites 후보·작품 음악) → 색인. 낮은 표본률로 한 마디만 그려 잼(빠르게) */
export function indexMusicCandidates(list: readonly { id: string; label: string; music: MusicSection }[], source = 'candidate', sampleRate = 8000): SoundItem[] {
  return list.map(({ id, label, music }) => {
    const r = renderMusic(music, { sampleRate, bars: 1, tail: 0 }), mono = new Float32Array(r.L.length)
    for (let i = 0; i < mono.length; i++) mono[i] = 0.5 * (r.L[i]! + r.R[i]!)
    return { id, label, source, features: soundFeatures(mono, sampleRate) }
  })
}

/**
 * CLAP 다리 계약(사용자 PC에서 CLAP 실행기를 띄웠을 때 — 이 앱은 아직 부르지 않음, 요청표):
 *  POST http://127.0.0.1:${port}/clap/text  {text}            → {embedding:number[], model}
 *  POST http://127.0.0.1:${port}/clap/audio {sr, samples:number[] (모노, ≤10초)} → {embedding:number[], model}
 * 앱 쪽은 소리마다 embedding을 저장해 두고 글 embedding과 코사인으로 순위 → 같은 SearchResult 모양(engine = 모델 이름, real = 'clap'으로 바뀜).
 * 바깥 주소·프록시·리다이렉트 없음(127.0.0.1만) · 원본 소리는 그 PC 안에서만.
 */
export const CLAP_BRIDGE = { host: '127.0.0.1', defaultPort: 8766, textPath: '/clap/text', audioPath: '/clap/audio', maxSeconds: 10, status: 'not-installed' as const }
