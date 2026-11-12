/**
 * PK-15 (EPL-01 · BUILD_SPEC §15 1~2·5단계, §15.1 Max) — 읽은 `.maxpat`(maxpat-source.ts)에서 **실제 생성 구조**를 조사한다(읽기만).
 *  - 의존: 하위 패치(p) · bpatcher(파일/패치 안) · poly~ 목소리 패치 · gen~(패치 안 dsp.gen / @gen 파일) · 추상화(.maxpat)·외부 객체 ·
 *    js/node.script 글 · buffer~ 소리 파일 · pattrstorage 파일 — 같이 받은 파일(bundle)에 있나 없나.
 *  - 이름으로 이어지는 길(send/receive · send~/receive~ · value) — 선 없이 이어지는 연결.
 *  - 상태(시간에 따라 쌓이는 물체) · 고리(되먹임: 지연이 있나 없나) · 저장된 상태(preset · parameter 처음 값 · pattr).
 *  - 코드(gen~ codebox 글 그대로).
 * 모든 사실에 근거 등급(BUILD_SPEC §15-5): SOURCE_VERIFIED(파일에 그렇게 적혀 있음) · RUNTIME_OBSERVED(실행 중 Max가 알려 줌) ·
 * EXPERIMENT_SUPPORTED(실제 Max의 사본에 개입해 잰 것 — **지금은 만들지 않음**: PK16-Q3, PK-18 실기기 T1~T6 뒤) · RECONSTRUCTED(우리가 짜 맞춘 뜻 —
 * 예: 이름 같은 send/receive를 잇기, Max 물체 설명에 따른 상태 여부, 우리 Max 뜻 모형 위 비교·빼 보기) · HYPOTHESIS(짐작) · UNAVAILABLE(모름 — 닫힌 외부 객체, 없는 파일).
 * (C4 2026-11-09: 등급 낱말을 앱 공통 EvidenceGrade로 맞춤 — 옛 'UNKNOWN' = 'UNAVAILABLE'. 우리 모형 위 실험은 원본 인과가 아니므로 RECONSTRUCTED, PK-16 blend-toe-knowledge와 같은 규칙.)
 * 새 저장소·새 엔진 없음: 결과는 기존 구조 모양(TdStructure)으로도 내어 기존 구조 화면·Max 계산 옮기기(max-to-expr)가 그대로 쓴다.
 */
import { allPatchers, parseMaxpat, type MaxBox, type MaxPatcher, type MaxpatSource } from './maxpat-source.ts'
import type { TdOp, TdPar, TdStructure } from './td-structure.ts'
import type { EvidenceGrade } from './executor-contract.ts'

/** 근거 등급 = 앱 공통(executor-contract EvidenceGrade — PK-14·PK-16과 같은 낱말). 모름(닫힌 외부 객체·없는 파일) = UNAVAILABLE */
export type Grade = EvidenceGrade
export const GRADE_SAYS: Record<Grade, string> = {
  SOURCE_VERIFIED: '파일에 그렇게 적혀 있음', RUNTIME_OBSERVED: '실행 중인 Max가 알려 줌', EXPERIMENT_SUPPORTED: '실제 Max(사본)에서 바꿔 보고 잼',
  RECONSTRUCTED: '우리가 짜 맞춘 뜻(확인 전)', HYPOTHESIS: '짐작', UNAVAILABLE: '모름',
}
export interface Fact { grade: Grade; at: string; says: string }

export type DepKind = 'subpatcher' | 'abstraction' | 'poly-voice' | 'bpatcher' | 'gen' | 'script' | 'audio-file' | 'pattr-file' | 'external' | 'unknown-class'
export interface Dependency { kind: DepKind; name: string; at: string; status: 'embedded' | 'provided' | 'missing' | 'unknown'; grade: Grade; detail: string }
export interface Bus { name: string; domain: 'control' | 'signal' | 'value'; senders: string[]; receivers: string[]; grade: Grade; detail: string }
export interface StateNeed { at: string; cls: string; why: string; grade: Grade }
/** setGate(OPEN-CORPUS 1번에서 배움): 지연 없는 제어 고리 안에서 `set`으로 값만 넣는 것으로 **보이는** 자리(그 상자 → 값을 받는 UI 상자). 추정 — 경고를 낮추는 근거로 쓰지 않는다(실제 Max 대조 전) */
export interface Loop { boxes: string[]; domain: 'signal' | 'control'; delayed: boolean; grade: Grade; detail: string; setGate?: { from: string; to: string }[] }
/** raw: preset이면 preset_data의 그 묶음 그대로([n, id, 종류, 형, 값…]) — 조각을 새 패치로 낼 때 담은 상태를 지어내지 않고 옮기려고(STATE-DEFAULT-01) */
export interface StoredValue { box: string; cls: string; value: number | string; raw?: (number | string)[] }
export interface StoredState { kind: 'preset' | 'parameter-initial' | 'pattrstorage' | 'autopattr'; at: string; slot?: number; values: StoredValue[]; grade: Grade; detail: string }
export interface CodeAsset { at: string; lang: 'genexpr' | 'max-expr' | 'script-file'; code: string | null; grade: Grade; detail: string }

export interface MaxpatAnalysis {
  source: MaxpatSource
  /** 같이 받은 추상화·목소리 패치(이름 → 그 파일의 분석) */
  abstractions: Record<string, MaxpatAnalysis>
  deps: Dependency[]
  buses: Bus[]
  state: StateNeed[]
  loops: Loop[]
  stored: StoredState[]
  code: CodeAsset[]
  facts: Fact[]
}

/** 값 하나를 가진 UI 상자(cw_max_patch.js UI와 같은 뜻 — x가 되는 곳) */
export const MAX_UI_VALUE = new Set(['number', 'flonum', 'slider', 'dial', 'toggle', 'live.dial', 'live.numbox', 'live.slider', 'live.toggle', 'kslider', 'rslider', 'multislider', 'umenu'])
/** 글이 없는 상자(보이기·꾸미기) */
const DISPLAY = new Set(['comment', 'panel', 'button', 'textbutton', 'ezdac~', 'ezadc~', 'meter~', 'scope~', 'number~', 'gain~', 'live.gain~', 'spectroscope~', 'fpic', 'jweb', 'textedit', 'live.text', 'live.menu', 'live.tab', 'message', 'preset', 'bpatcher', 'codebox', 'swatch', 'pictslider', 'nslider', 'matrixctrl', 'function', 'waveform~', 'live.comment', 'attrui', 'jit.pwindow', 'led', 'ubutton', 'tab', 'radiogroup', 'incdec', 'pictctrl', 'live.scope~', 'live.meter~', 'live.button'])
/**
 * 우리가 아는 Max/MSP 기본 물체(ASSUMPTION — Max 전체 목록이 아님: 이 목록에 없으면 "모름"으로 두지 지어내지 않음).
 * jit.* · mc.* · zl.* · live.* 앞머리는 그 무리로만 알아봄(안의 뜻은 해석하지 않음).
 */
const KNOWN = new Set(('+ - * / % !- !/ !% pow abs sqrt scale mtof ftom expr vexpr clip int float trigger bangbang select route routepass gate switch ggate gswitch pack pak unpack ' +
  'zl metro counter accum delay pipe line value pv send receive forward loadbang loadmess closebang inlet outlet patcher prepend append print random drunk urn uzi ' +
  'change togedge speedlim qlim deferlow defer onebang coll table js jsui node.script v8 v8ui pattr pattrstorage autopattr pattrforward pattrhub thispatcher sprintf tosymbol ' +
  'fromsymbol iter join timer cpuclock translate transport date key keyup midiin midiout notein noteout ctlin ctlout makenote stripnote poly poly~ thispoly~ in out in~ out~ ' +
  'buffer~ sfplay~ sfrecord~ groove~ play~ record~ cycle~ phasor~ saw~ rect~ tri~ noise~ pink~ line~ curve~ *~ +~ -~ /~ !-~ !/~ %~ sig~ snapshot~ dac~ adc~ tapin~ tapout~ ' +
  'delay~ onepole~ lores~ reson~ biquad~ svf~ slide~ rampsmooth~ clip~ tanh~ gen~ send~ receive~ mtof~ ftom~ abs~ sqrt~ pow~ scale~ selector~ gate~ matrix~ peakamp~ ' +
  'average~ zerox~ edge~ thresh~ sah~ train~ count~ delta~ change~ wave~ index~ peek~ poke~ lookup~ trapezoid~ kink~ triangle~ techno~ cross~ comb~ allpass~ teeth~ ' +
  'freqshift~ hilbert~ fft~ ifft~ pfft~ fftin~ fftout~ cartopol~ poltocar~ vectral~ live.thisdevice live.object live.path live.observer live.remote~ dict dict.unpack dict.pack ' +
  'udpsend udpreceive serial hi mousestate key metro tempo seq mtr detonate itable funbuff bucket histo prob anal past peak trough minimum maximum mean ' +
  'round int float i f expr~ trunc~ dspstate~ adstatus loadmess thisdevice bline tapout delta change past split maximum minimum').split(' ').filter(Boolean))
const FAMILY = /^(jit\.|mc\.|zl\.|live\.|dict\.|array\.|string\.|ears\.|bach\.)/
const isSignal = (b: MaxBox) => b.cls.endsWith('~') || b.outlettype.includes('signal') || b.outlettype.includes('multichannelsignal')

/** 시간에 따라 쌓이는 물체(Max 물체 설명에 따른 우리 목록 — RECONSTRUCTED, 실기기 대조 전) */
const STATEFUL: Record<string, string> = {
  counter: '셀 때마다 수를 쌓음', accum: '들어온 값을 더해 쌓음', value: '이름 붙인 값을 기억(다른 상자와 나눔)', pv: '이 패치 안에서 이름 붙인 값을 기억',
  int: '오른쪽 입력으로 받은 수를 기억', float: '오른쪽 입력으로 받은 수를 기억', metro: '시계(박자마다 bang)', delay: '시계(나중에 bang)', pipe: '시계(값을 늦춰 보냄)',
  line: '시간 따라 값이 움직임(지금 자리 기억)', 'line~': '시간 따라 신호가 움직임', 'curve~': '시간 따라 신호가 움직임', 'phasor~': '위상을 쌓음', 'cycle~': '위상을 쌓음',
  'saw~': '위상을 쌓음', 'rect~': '위상을 쌓음', 'tri~': '위상을 쌓음', 'tapin~': '지난 소리를 버퍼에 기억', 'delay~': '지난 신호를 기억', 'onepole~': '필터 기억',
  'lores~': '필터 기억', 'reson~': '필터 기억', 'biquad~': '필터 기억', 'svf~': '필터 기억', 'slide~': '지난 값 기억', 'rampsmooth~': '지난 값 기억', 'comb~': '지난 신호 기억',
  'allpass~': '지난 신호 기억', 'sah~': '잡은 값 기억', 'count~': '수를 쌓음', 'noise~': '난수 상태', 'pink~': '난수·필터 상태', drunk: '지난 자리에서 한 걸음(난수 상태)',
  random: '난수 상태', urn: '이미 뽑은 수를 기억', change: '지난 값과 비교', togedge: '지난 값과 비교', coll: '모은 자료를 기억', table: '표를 기억', 'buffer~': '소리 자료를 기억',
  pattr: '이름 붙인 값을 기억', zl: '모은 목록을 기억(모드에 따라)', 'poly~': '목소리마다 안쪽 상태', 'gen~': '안쪽 History·Delay·Data(코드 참고)', speedlim: '시계', qlim: '시계',
  'peakamp~': '최댓값 기억', 'average~': '지난 신호 평균', 'delta~': '지난 샘플과 비교', 'change~': '지난 샘플과 비교', 'edge~': '지난 샘플과 비교', past: '지난 값과 비교',
  'groove~': '재생 자리', 'play~': '재생 자리', 'sfplay~': '재생 자리', 'record~': '녹음 자리', seq: '기록한 사건', mtr: '기록한 사건', transport: '시계',
}
const CONTROL_DELAY = new Set(['delay', 'pipe', 'deferlow', 'defer', 'metro', 'qlim', 'speedlim', 'line'])
const SIGNAL_DELAY = new Set(['tapin~', 'tapout~', 'send~', 'receive~'])

/** 하위 패치 상자의 입구·출구 상자를 Max 순서(왼쪽부터 — 같은 x면 위부터)로 */
export function portBoxes(sub: MaxPatcher, which: 'in' | 'out'): MaxBox[] {
  // 보통 하위 패치: maxclass inlet·outlet 상자, 자리(왼쪽부터)로 번호 · poly~/pfft~·gen~ 안: in N · out~ N 글, N으로 번호
  const plain = sub.boxes.filter((b) => b.maxclass === (which === 'in' ? 'inlet' : 'outlet'))
  if (plain.length) return [...plain].sort((a, b) => (a.rect?.[0] ?? 0) - (b.rect?.[0] ?? 0) || (a.rect?.[1] ?? 0) - (b.rect?.[1] ?? 0))
  const names = which === 'in' ? new Set(['in', 'in~']) : new Set(['out', 'out~'])
  const numbered = sub.boxes.filter((b) => names.has(b.cls) && /^\d+$/.test(b.args[0] ?? ''))
  const out: MaxBox[] = []
  for (const b of numbered) out[Number(b.args[0]) - 1] = b
  return out
}

const baseName = (n: string) => n.replace(/^.*[\\/]/, '')
const has = (bundle: Record<string, string>, name: string) => Object.hasOwn(bundle, baseName(name))

/**
 * 분석. bundle = 같이 받은 다른 파일(파일 이름 → 글): 추상화·목소리 패치(.maxpat)는 그 자리에서 같이 읽고(깊이 4·같은 파일 두 번 안 읽음),
 * 그 밖의 파일(소리·스크립트)은 "있음"만 본다(내용을 해석하지 않음).
 */
export function analyzeMaxpat(source: MaxpatSource, bundle: Record<string, string> = {}, _seen: Set<string> = new Set([source.name]), _depth = 0): MaxpatAnalysis {
  const deps: Dependency[] = [], buses = new Map<string, Bus>(), state: StateNeed[] = [], stored: StoredState[] = [], code: CodeAsset[] = [], facts: Fact[] = []
  const abstractions: Record<string, MaxpatAnalysis> = {}
  const cache = new Map(source.dependencyCache.map((d) => [d.name, d]))
  const readAbstraction = (file: string, at: string, kind: DepKind): Dependency => {
    const name = baseName(file)
    if (has(bundle, name)) {
      if (!abstractions[name] && !_seen.has(name) && _depth < 4) {
        const r = parseMaxpat(bundle[name]!, name)
        if (r.ok) abstractions[name] = analyzeMaxpat(r.source, bundle, new Set([..._seen, name]), _depth + 1)
        else return { kind, name, at, status: 'unknown', grade: 'UNAVAILABLE', detail: `같이 받았지만 읽지 못함: ${r.error}` }
      }
      return { kind, name, at, status: 'provided', grade: 'SOURCE_VERIFIED', detail: `같이 받은 ${name}을(를) 함께 읽음` }
    }
    const said = cache.get(name)
    return { kind, name, at, status: 'missing', grade: said ? 'SOURCE_VERIFIED' : 'RECONSTRUCTED', detail: said ? `파일이 ${name}을(를) 쓴다고 적어 둠(dependency_cache) — 같이 받지 않아 안을 모름` : `${name}이(가) 필요해 보임(Max 찾기 규칙) — 같이 받지 않아 안을 모름` }
  }
  const bus = (name: string, domain: Bus['domain']) => { const k = `${domain}:${name}`; let b = buses.get(k); if (!b) { b = { name, domain, senders: [], receivers: [], grade: 'RECONSTRUCTED', detail: '' }; buses.set(k, b) } return b }

  for (const p of allPatchers(source.root)) {
    const inGen = p.classnamespace === 'dsp.gen' || p.classnamespace === 'rnbo'
    for (const b of p.boxes) {
      const a0 = b.args[0]
      // 하위 패치·bpatcher·poly~·gen~
      if (b.cls === 'patcher' && b.sub) deps.push({ kind: 'subpatcher', name: a0 ?? '(이름 없음)', at: b.path, status: 'embedded', grade: 'SOURCE_VERIFIED', detail: `하위 패치 — 상자 ${b.sub.boxes.length}개·연결 ${b.sub.lines.length}개를 함께 읽음` })
      if (b.maxclass === 'bpatcher') {
        if (b.sub) deps.push({ kind: 'bpatcher', name: typeof b.extra.name === 'string' ? b.extra.name : '(패치 안)', at: b.path, status: 'embedded', grade: 'SOURCE_VERIFIED', detail: `bpatcher(패치 안에 저장 — embed) — 상자 ${b.sub.boxes.length}개를 함께 읽음` })
        else if (typeof b.extra.name === 'string' && b.extra.name) deps.push(readAbstraction(b.extra.name, b.path, 'bpatcher'))
        else deps.push({ kind: 'bpatcher', name: '(모름)', at: b.path, status: 'unknown', grade: 'UNAVAILABLE', detail: 'bpatcher인데 파일 이름도 안쪽 패치도 없음' })
      }
      if (b.cls === 'poly~' || b.cls === 'pfft~') {
        if (a0) deps.push(readAbstraction(a0.endsWith('.maxpat') ? a0 : `${a0}.maxpat`, b.path, 'poly-voice'))
        if (b.cls === 'poly~') facts.push({ grade: 'SOURCE_VERIFIED', at: b.path, says: `poly~ 목소리 ${b.args[1] ?? '1(인자 없음)'}개 — 같은 패치 ${a0 ?? '?'}가 목소리마다 따로 상태를 가짐` })
      }
      if (b.cls === 'gen~' || b.cls === 'mc.gen~') {
        if (b.sub) deps.push({ kind: 'gen', name: b.attrs.gen?.[0] ?? '(패치 안)', at: b.path, status: 'embedded', grade: 'SOURCE_VERIFIED', detail: `gen~ 안쪽 패치(${b.sub.classnamespace}) — 상자 ${b.sub.boxes.length}개를 함께 읽음` })
        else if (b.attrs.gen?.[0]) { const f = `${b.attrs.gen[0]}.gendsp`; deps.push(has(bundle, f) ? { kind: 'gen', name: f, at: b.path, status: 'provided', grade: 'SOURCE_VERIFIED', detail: `${f}를 같이 받음(.gendsp 해석은 아직 안 함)` } : { kind: 'gen', name: f, at: b.path, status: 'missing', grade: 'SOURCE_VERIFIED', detail: `gen~ @gen ${b.attrs.gen[0]} — ${f}가 없어 안을 모름` }) }
      }
      if ((b.cls === 'js' || b.cls === 'jsui' || b.cls === 'node.script' || b.cls === 'v8' || b.cls === 'v8ui') && a0) {
        deps.push(has(bundle, a0) ? { kind: 'script', name: a0, at: b.path, status: 'provided', grade: 'SOURCE_VERIFIED', detail: `스크립트 ${a0}를 같이 받음(실행·해석하지 않음 — 글만 보관)` } : { kind: 'script', name: a0, at: b.path, status: 'missing', grade: 'SOURCE_VERIFIED', detail: `스크립트 ${a0} — 같이 받지 않아 무엇을 하는지 모름` })
        code.push({ at: b.path, lang: 'script-file', code: has(bundle, a0) ? bundle[baseName(a0)]! : null, grade: has(bundle, a0) ? 'SOURCE_VERIFIED' : 'UNAVAILABLE', detail: `${b.cls} ${a0}` })
      }
      if (b.cls === 'buffer~' && b.args[1]) deps.push({ kind: 'audio-file', name: b.args[1], at: b.path, status: has(bundle, b.args[1]) ? 'provided' : 'missing', grade: 'SOURCE_VERIFIED', detail: `buffer~ ${a0}이(가) 여는 소리 파일 — ${has(bundle, b.args[1]) ? '같이 받음' : '없음(옮긴 곳에서 다시 넣어야 함)'}` })
      if (b.cls === 'pattrstorage') {
        const f = `${a0 ?? 'pattrstorage'}.json`
        deps.push({ kind: 'pattr-file', name: f, at: b.path, status: has(bundle, f) ? 'provided' : 'unknown', grade: has(bundle, f) ? 'SOURCE_VERIFIED' : 'UNAVAILABLE', detail: has(bundle, f) ? `${f}를 같이 받음(해석은 아직 안 함)` : `pattrstorage ${a0 ?? ''}가 기억한 상태가 어디 있는지(${f} 또는 Max 안) 이 파일만으로는 모름` })
        stored.push({ kind: 'pattrstorage', at: b.path, values: [], grade: 'UNAVAILABLE', detail: `pattrstorage ${a0 ?? ''}@savemode ${b.attrs.savemode?.[0] ?? '?'} — 저장된 값은 이 파일에 없음` })
      }
      if (b.cls === 'autopattr') stored.push({ kind: 'autopattr', at: b.path, values: [], grade: 'SOURCE_VERIFIED', detail: '이 패치의 이름 붙은(varname) 상자들을 pattr로 내보냄 — 어떤 값이 저장됐는지는 pattrstorage 쪽' })
      // 모르는 물체: 추상화인지 외부 객체인지
      if (b.maxclass === 'newobj' && !inGen && !KNOWN.has(b.cls) && !FAMILY.test(b.cls) && !/^[\d.-]/.test(b.cls)) {
        const ext = [...cache.values()].find((d) => d.name.startsWith(`${b.cls}.`) && /\.(mxe64|mxe|mxo)$/.test(d.name))
        if (has(bundle, `${b.cls}.maxpat`) || cache.has(`${b.cls}.maxpat`)) deps.push(readAbstraction(`${b.cls}.maxpat`, b.path, 'abstraction'))
        else if (ext) deps.push({ kind: 'external', name: ext.name, at: b.path, status: 'unknown', grade: 'SOURCE_VERIFIED', detail: `외부 객체(컴파일된 ${ext.type ?? '바이너리'}) — 파일이 그렇게 적어 둠. 안의 계산은 닫혀 있어 읽을 수 없음(모름)` })
        else deps.push({ kind: 'unknown-class', name: b.cls, at: b.path, status: 'unknown', grade: 'UNAVAILABLE', detail: `"${b.cls}" — 우리가 아는 Max 물체가 아니고 같이 받은 파일에도 없음: 추상화인지 외부 객체인지 모름` })
      }
      if (b.maxclass !== 'newobj' && !inGen && !DISPLAY.has(b.maxclass) && !MAX_UI_VALUE.has(b.maxclass) && b.maxclass !== 'inlet' && b.maxclass !== 'outlet' && !FAMILY.test(b.maxclass))
        facts.push({ grade: 'UNAVAILABLE', at: b.path, says: `상자 종류 ${b.maxclass} — 우리가 아는 UI 상자가 아님(글·값을 해석하지 않고 그대로 담음)` })
      // 이름으로 이어지는 길
      if (!inGen && a0) {
        if (b.cls === 'send' || b.cls === 'forward') bus(a0, 'control').senders.push(b.path)
        if (b.cls === 'receive') bus(a0, 'control').receivers.push(b.path)
        if (b.cls === 'send~') bus(a0, 'signal').senders.push(b.path)
        if (b.cls === 'receive~') bus(a0, 'signal').receivers.push(b.path)
        if (b.cls === 'value' || b.cls === 'pv') { const v = bus(`${b.cls}:${a0}`, 'value'); v.senders.push(b.path); v.receivers.push(b.path) }
      }
      // 상태
      const why = STATEFUL[b.cls]
      if (why && !inGen) state.push({ at: b.path, cls: b.cls, why, grade: 'RECONSTRUCTED' })
      if (MAX_UI_VALUE.has(b.maxclass)) state.push({ at: b.path, cls: b.maxclass, why: '지금 보이는 값을 가짐(저장된 파일에는 처음 값만 — 실행 중 값은 모름)', grade: 'RECONSTRUCTED' })
      // gen~ 코드
      if (inGen && b.maxclass === 'codebox' && typeof b.extra.code === 'string') {
        code.push({ at: b.path, lang: 'genexpr', code: b.extra.code, grade: 'SOURCE_VERIFIED', detail: `gen~ codebox 글 그대로(${b.extra.code.split('\n').length}줄)` })
        for (const m of b.extra.code.matchAll(/\b(History|Delay|Data|Buffer)\s+(\w+)/g)) state.push({ at: b.path, cls: `gen ${m[1]}`, why: `gen 안의 ${m[1]} ${m[2]} — 샘플마다 이어지는 상태`, grade: 'SOURCE_VERIFIED' })
      }
      if (b.cls === 'expr' && b.text) code.push({ at: b.path, lang: 'max-expr', code: b.args.join(' '), grade: 'SOURCE_VERIFIED', detail: 'expr 글 그대로' })
      // 저장된 상태
      if (b.maxclass === 'preset' && Array.isArray(b.extra.preset_data)) {
        for (const slot of b.extra.preset_data) {
          if (typeof slot !== 'object' || slot === null) continue
          const s = slot as { number?: unknown; data?: unknown }
          const values = presetValues(s.data, p)
          stored.push({ kind: 'preset', at: b.path, ...(typeof s.number === 'number' ? { slot: s.number } : {}), values: values ?? [], grade: values ? 'RECONSTRUCTED' : 'UNAVAILABLE',
            detail: values ? `preset ${String(s.number)}번 — 값 ${values.length}개(preset_data를 [개수, id, 종류, 형, 값…] 묶음으로 읽음: 형식 공개 문서 없음)` : `preset ${String(s.number)}번 — preset_data 모양을 모름(읽지 않음)` })
        }
      }
      const saa = b.extra.saved_attribute_attributes as { valueof?: { parameter_initial?: unknown; parameter_initial_enable?: unknown; parameter_longname?: unknown } } | undefined
      const init = saa?.valueof?.parameter_initial
      if (b.extra.parameter_enable === 1 && Array.isArray(init) && init.length && (saa?.valueof?.parameter_initial_enable === 1)) {
        stored.push({ kind: 'parameter-initial', at: b.path, values: [{ box: b.path, cls: b.maxclass, value: typeof init[0] === 'number' || typeof init[0] === 'string' ? init[0] : String(init[0]) }], grade: 'SOURCE_VERIFIED', detail: `parameter 처음 값(${String(saa?.valueof?.parameter_longname ?? b.varname ?? b.id)})` })
      }
    }
  }
  for (const b of buses.values()) {
    b.detail = b.domain === 'value' ? `같은 이름의 ${b.name.split(':')[0]}끼리 값을 나눔 — ${b.senders.length}곳` :
      !b.senders.length ? `받는 곳만 있음(${b.receivers.length}) — 보내는 곳은 이 파일 밖(다른 열린 패치·Live)일 수 있음` :
      !b.receivers.length ? `보내는 곳만 있음(${b.senders.length}) — 받는 곳은 이 파일 밖일 수 있음` : `선 없이 이어짐: 보냄 ${b.senders.length} → 받음 ${b.receivers.length}(같은 이름 — 다른 열린 패치도 같은 이름을 쓰면 섞임)`
  }
  const busList = [...buses.values()]
  const loops = findLoops(source.root, busList)
  for (const l of loops) facts.push({ grade: l.grade, at: l.boxes[0] ?? '/', says: l.detail })
  for (const d of deps) facts.push({ grade: d.grade, at: d.at, says: `${d.kind} ${d.name}: ${d.detail}` })
  for (const i of source.issues) facts.push({ grade: 'SOURCE_VERIFIED', at: '/', says: i })
  return { source, abstractions, deps, buses: busList, state, loops, stored, code, facts }
}

/** preset_data의 data: [n, id, 종류, 형, 값…]이 n개짜리 묶음으로 이어진다고 보고 읽음 — 맞지 않으면 null(지어내지 않음) */
function presetValues(data: unknown, p: MaxPatcher): StoredValue[] | null {
  if (!Array.isArray(data)) return null
  const out: StoredValue[] = [], ids = new Map(p.boxes.map((b) => [b.id, b]))
  for (let i = 0; i < data.length;) {
    const n = data[i]
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 4 || i + n > data.length) return null
    const id = data[i + 1], cls = data[i + 2], v = data[i + 4]
    if (typeof id !== 'string' || typeof cls !== 'string') return null
    const b = ids.get(id)
    if (b && (typeof v === 'number' || typeof v === 'string')) { const chunk = data.slice(i, i + n) as unknown[]; out.push({ box: b.path, cls, value: v, ...(chunk.every((x) => typeof x === 'number' || typeof x === 'string') ? { raw: chunk as (number | string)[] } : {}) }) }
    i += n
  }
  return out
}

/**
 * 고리 찾기(Tarjan SCC) — 선 + 하위 패치 안팎(입구 k ↔ 안의 inlet k, 안의 outlet j ↔ 바깥 출구 j) + 이름 길(send → receive).
 * 신호 고리에 tapin~/tapout~·send~/receive~가 없으면 Max는 그 신호 사슬을 돌리지 않는다(RECONSTRUCTED — Max 문서의 규칙, 실기기 대조 전).
 * 제어 고리에 시계(delay·pipe·deferlow…)가 없으면 한 번 들어온 값이 끝없이 돌 수 있다(stack overflow — 실행 순서에 따라).
 */
export function findLoops(root: MaxPatcher, buses: readonly Bus[]): Loop[] {
  const edges = new Map<string, Set<string>>(), boxes = new Map<string, MaxBox>()
  const add = (a: string, b: string) => { let s = edges.get(a); if (!s) edges.set(a, s = new Set()); s.add(b) }
  const walk = (p: MaxPatcher) => {
    const byId = new Map(p.boxes.map((b) => [b.id, b]))
    for (const b of p.boxes) { boxes.set(b.path, b); if (b.sub) walk(b.sub) }
    const resolveFrom = (b: MaxBox, port: number): string[] => {
      if (b.sub && b.sub.classnamespace === 'box' && (b.cls === 'patcher' || b.maxclass === 'bpatcher')) { const o = portBoxes(b.sub, 'out')[port]; return o ? [o.path] : [] }
      return [b.path]
    }
    const resolveTo = (b: MaxBox, port: number): string[] => {
      if (b.sub && b.sub.classnamespace === 'box' && (b.cls === 'patcher' || b.maxclass === 'bpatcher')) { const i = portBoxes(b.sub, 'in')[port]; return i ? [i.path] : [] }
      return [b.path]
    }
    for (const l of p.lines) {
      const s = byId.get(l.from.box), d = byId.get(l.to.box)
      if (!s || !d || l.disabled) continue
      for (const a of resolveFrom(s, l.from.port)) for (const z of resolveTo(d, l.to.port)) add(a, z)
    }
  }
  walk(root)
  for (const b of buses) if (b.domain !== 'value') for (const s of b.senders) for (const r of b.receivers) add(s, r)
  // Tarjan
  let index = 0
  const idx = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], on = new Set<string>(), out: Loop[] = []
  const strong = (v: string) => {
    idx.set(v, index); low.set(v, index); index++; stack.push(v); on.add(v)
    for (const w of edges.get(v) ?? []) {
      if (!idx.has(w)) { strong(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)) } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, idx.get(w)!))
    }
    if (low.get(v) === idx.get(v)) {
      const comp: string[] = []
      let w: string
      do { w = stack.pop()!; on.delete(w); comp.push(w) } while (w !== v)
      const self = edges.get(v)?.has(v)
      if (comp.length > 1 || self) {
        const bs = comp.map((p) => boxes.get(p)).filter((b): b is MaxBox => !!b)
        const signal = bs.some(isSignal)
        const delayed = bs.some((b) => (signal ? SIGNAL_DELAY : CONTROL_DELAY).has(b.cls))
        // `set …`을 내보내는 상자(prepend set · "set …"으로 시작하는 메시지 상자) → 값을 받는 UI 상자(숫자·슬라이더·메시지 상자): 받는 쪽이 값만 바꾸고 내보내지 않을 것으로 **추정**(실제 Max에서 확인 전)
        const inComp = new Set(comp)
        const sends = (b: MaxBox) => (b.cls === 'prepend' && b.args[0] === 'set') || (b.maxclass === 'message' && /^set(\s|$)/.test(b.text ?? ''))
        const setGate = signal || delayed ? [] : bs.filter(sends).flatMap((b) => [...(edges.get(b.path) ?? [])].filter((to) => inComp.has(to) && (MAX_UI_VALUE.has(boxes.get(to)?.maxclass ?? '') || boxes.get(to)?.maxclass === 'message')).map((to) => ({ from: b.path, to })))
        // 그 자리들을 끊고도 고리가 남는가(다른 길로 도는 고리면 여전히 위험)
        const cut = new Set(setGate.map((g) => `${g.from}\u0000${g.to}`))
        const stillLoops = (() => {
          if (!setGate.length) return true
          const seen = new Set<string>(), path = new Set<string>()
          const dfs = (v: string): boolean => {
            if (path.has(v)) return true
            if (seen.has(v)) return false
            seen.add(v); path.add(v)
            for (const w of edges.get(v) ?? []) if (inComp.has(w) && !cut.has(`${v}\u0000${w}`) && dfs(w)) return true
            path.delete(v); return false
          }
          return comp.some((v) => dfs(v))
        })()
        comp.sort()
        out.push({ boxes: comp, domain: signal ? 'signal' : 'control', delayed, grade: 'RECONSTRUCTED', ...(setGate.length ? { setGate } : {}),
          detail: signal ? (delayed ? `신호 되먹임(${bs.map((b) => b.cls).join(' · ')}) — tapin~/tapout~·send~/receive~로 지연이 있어 Max가 돌림(지연 = 신호 벡터 이상)` : `지연 없는 신호 고리(${bs.map((b) => b.cls).join(' · ')}) — Max는 이 신호 사슬을 돌리지 않음(소리 안 남)`)
            // 독립 검토(Codex 2026-11-12) #4: 실제 Max에서 대조하기 전에는 경고를 **낮추지 않는다**(입구 번호도 안 보고, 받는 상자마다 set 뜻이 같은지도 확인 전).
            // 경고는 그대로 두고 "여기서 끊길 수도 있음"을 추정으로만 덧붙인다 — 사람이 그 자리를 보고 판단하게.
            : (delayed ? `시계가 낀 제어 되먹임(${bs.map((b) => b.cls).join(' · ')})` : `지연 없는 제어 고리(${bs.map((b) => b.cls).join(' · ')}) — 값이 들어오면 끝없이 돌 수 있음(stack overflow)${!setGate.length ? '' : stillLoops ? ' · set 자리가 있지만 다른 길로도 돎' : ` · 추정: \`set\`으로 값만 넣는 자리(${setGate.map((g) => `${boxes.get(g.from)?.cls} → ${boxes.get(g.to)?.maxclass}`).join(', ')})에서 끊길 수도 있음 — 실제 Max에서 확인 전(입구 번호·상자별 차이는 안 봄)`}`) })
      }
    }
  }
  for (const v of [...edges.keys()].sort()) if (!idx.has(v)) strong(v)
  return out
}

/** 이 상자의 그 입구로 들어오는 선들(하위 패치 안 inlet이면 바깥 상자의 그 입구로 거슬러 올라감은 maxpat-rule이 한다) */
export function linesInto(p: MaxPatcher, boxId: string, inlet?: number) {
  return p.lines.filter((l) => l.to.box === boxId && !l.disabled && (inlet === undefined || l.to.port === inlet))
}
/** 자리(path)로 상자와 그 상자가 사는 패치 */
export function locate(root: MaxPatcher, path: string): { box: MaxBox; patcher: MaxPatcher; parents: MaxBox[] } | null {
  const ids = path.split('/').filter(Boolean)
  let p: MaxPatcher | null = root
  const parents: MaxBox[] = []
  for (let k = 0; k < ids.length; k++) {
    const b: MaxBox | undefined = p?.boxes.find((x) => x.id === ids[k])
    if (!b || !p) return null
    if (k === ids.length - 1) return { box: b, patcher: p, parents }
    parents.push(b); p = b.sub
  }
  return null
}

/**
 * 한 패치를 앱의 공통 구조 모양으로(구조 화면·max-to-expr이 바로 씀). 입력은 **입구 번호 순서**(왼쪽 입구가 먼저 — 다리 스냅숏은 선 순서라 다름),
 * receive는 같은 이름 send를 refs로. 값: UI 상자의 parameter 처음 값만(실행 중 값은 파일에 없음).
 * 이름(name)은 상자 글 그대로 — 다리의 표시(⟨…⟩)가 없으므로 max-to-expr이 저장된 글로 옮긴다.
 */
export function toStructure(a: MaxpatAnalysis, patcherPath = '/'): TdStructure {
  const p = patcherPath === '/' ? a.source.root : locate(a.source.root, patcherPath)?.box.sub
  if (!p) throw new Error(`${patcherPath}: 그런 하위 패치가 없어요`)
  const byId = new Map(p.boxes.map((b) => [b.id, b]))
  const initial = new Map(a.stored.filter((s) => s.kind === 'parameter-initial').flatMap((s) => s.values.map((v) => [v.box, v.value] as const)))
  const ops: TdOp[] = []
  for (const b of p.boxes) {
    if (b.maxclass === 'comment' || b.maxclass === 'panel') continue
    const ins = [...p.lines].filter((l) => l.to.box === b.id && !l.disabled).sort((x, y) => x.to.port - y.to.port)
    const inputs = [...new Set(ins.map((l) => byId.get(l.from.box)?.path).filter((s): s is string => !!s))]
    const refs = b.cls === 'receive' || b.cls === 'receive~' ? a.buses.filter((u) => u.receivers.includes(b.path)).flatMap((u) => u.senders) : []
    const v = initial.get(b.path)
    const pars: TdPar[] = typeof v === 'number' ? [{ name: 'value', label: '처음 값(파일)', value: v, mode: 'constant' }] : []
    const r = b.rect ?? [0, 0, 0, 0]
    ops.push({ path: b.path, name: [...(b.text ?? b.maxclass)].map((c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('').slice(0, 128) || b.maxclass, type: b.maxclass === 'newobj' ? b.cls : b.maxclass, family: 'BOX', x: r[0] * 3, y: -r[1] * 4, inputs, refs, pars })
  }
  const outs = ops.filter((o) => !p.lines.some((l) => byId.get(l.from.box)?.path === o.path))
  return { v: 1, root: outs[0]?.path ?? ops[0]?.path ?? '/', ops }
}

/**
 * §15 "저장된 텍스트와 런타임 객체 사이에는 차이가 있을 수 있으므로 저장 버전/변경 여부를 명시" — 저장 파일(맨 위 패치)과
 * Max 다리(cw_max_patch.js)가 보낸 실행 중 구조를 상자 자리로 맞춰 본다(다리는 상자 id를 모름 → 자리 x = rect·3, y = −rect·4로 되짚음).
 * 다리의 표시 ⟨저장 전…⟩ = 패치가 저장 뒤 바뀜, ⟨글 모름…⟩ = 저장 파일에 없는 상자(저장 안 된 새 상자).
 */
export interface RuntimeCompare {
  matched: { saved: string; runtime: string; sameText: boolean; savedText: string; runtimeText: string }[]
  onlySaved: string[]
  onlyRuntime: { path: string; name: string }[]
  dirty: boolean
  grade: Grade
  says: string[]
}
export function compareRuntime(a: MaxpatAnalysis, runtime: TdStructure): RuntimeCompare {
  const mark = /\s*⟨[^⟩]*⟩/g
  const saved = a.source.root.boxes.filter((b) => b.maxclass !== 'comment' && b.maxclass !== 'panel' && b.rect)
  const key = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`
  const byPos = new Map(saved.map((b) => [key(b.rect![0], b.rect![1]), b]))
  const matched: RuntimeCompare['matched'] = [], onlyRuntime: RuntimeCompare['onlyRuntime'] = [], used = new Set<string>()
  let dirty = false
  for (const o of runtime.ops) {
    if (/⟨저장 전/.test(o.name)) dirty = true
    const b = byPos.get(key(o.x / 3, -o.y / 4))
    if (!b || used.has(b.path)) { onlyRuntime.push({ path: o.path, name: o.name }); continue }
    used.add(b.path)
    const rt = o.name.replace(mark, '').trim(), st = (b.text ?? b.maxclass).trim()
    matched.push({ saved: b.path, runtime: o.path, sameText: rt === st && !/⟨/.test(o.name), savedText: st, runtimeText: o.name })
  }
  const onlySaved = saved.filter((b) => !used.has(b.path)).map((b) => b.path)
  const says = [
    dirty ? '실행 중 패치가 저장 뒤 바뀜(다리가 ⟨저장 전⟩ 표시) — 파일의 글은 저장 때 것, 지금 상자와 다를 수 있음' : '다리: 저장 뒤 바뀐 표시 없음',
    ...onlyRuntime.map((o) => `${o.path} "${o.name.replace(mark, '')}" — 실행 중에만 있음(저장 안 된 새 상자 또는 자리가 옮겨짐)`),
    ...onlySaved.map((p) => `${p} — 파일에만 있음(그 뒤 지웠거나 옮겼거나, 다리가 안 보는 하위 패치·[js] 자신)`),
  ]
  return { matched, onlySaved, onlyRuntime, dirty, grade: 'RUNTIME_OBSERVED', says }
}
