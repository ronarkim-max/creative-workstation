/**
 * PK-15 `.maxpat` 실제 생성 구조 조사(§15.1 Max: box·patchline·nested patcher·arguments·send/receive·abstraction/external).
 * 등급: unit(이 저장소 fixture). 확인하는 뜻: 의존·상태·고리·저장된 상태를 찾되 **아는 것/짜 맞춘 것/모르는 것**을 섞지 않음 ·
 * 기존 구조 모양(TdStructure)으로 내어 옛 옮기기(max-to-expr)가 그대로 씀 · 저장 파일과 실행 중 구조(다리 스냅숏)의 차이를 숨기지 않음.
 */
import { describe, expect, it } from 'vitest'
import { analyzeMaxpat, compareRuntime, toStructure } from './maxpat-analyze.ts'
import { parseMaxpat } from './maxpat-source.ts'
import { maxRule } from './max-to-expr.ts'
import A from './fixtures/maxpat/A-irregular.maxpat?raw'
import C from './fixtures/maxpat/C-saved-before-edit.maxpat?raw'
import voice from './fixtures/maxpat/voice.maxpat?raw'

const analyze = (text = A, bundle: Record<string, string> = { 'voice.maxpat': voice }) => { const r = parseMaxpat(text, 'A-irregular.maxpat'); if (!r.ok) throw new Error(r.error); return analyzeMaxpat(r.source, bundle) }

describe('PK-15 의존: 같이 받은 것·없는 것·모르는 것', () => {
  it('하위 패치·bpatcher·poly~ 목소리·gen~·외부 객체·스크립트·소리 파일·pattr를 각각 등급과 함께', () => {
    const a = analyze()
    const dep = (at: string) => a.deps.filter((d) => d.at === at).map((d) => [d.kind, d.name, d.status, d.grade])
    expect(dep('/obj-40')).toEqual([['subpatcher', 'ratios', 'embedded', 'SOURCE_VERIFIED']])
    expect(dep('/obj-60')).toEqual([['poly-voice', 'voice.maxpat', 'provided', 'SOURCE_VERIFIED']])
    expect(dep('/obj-61')).toEqual([['bpatcher', 'panel_ctrl.maxpat', 'missing', 'SOURCE_VERIFIED']]) // 파일이 dependency_cache에 적어 둠, 안은 모름
    expect(dep('/obj-62')).toEqual([['bpatcher', '(패치 안)', 'embedded', 'SOURCE_VERIFIED']])
    expect(dep('/obj-56')).toEqual([['gen', '(패치 안)', 'embedded', 'SOURCE_VERIFIED']])
    expect(dep('/obj-63')).toEqual([['external', 'fl.chaos~.mxe64', 'unknown', 'SOURCE_VERIFIED']])
    expect(a.deps.find((d) => d.at === '/obj-63')!.detail).toContain('닫혀 있어 읽을 수 없음')
    expect(dep('/obj-91')).toEqual([['script', 'helper.js', 'missing', 'SOURCE_VERIFIED']])
    expect(dep('/obj-90')).toEqual([['audio-file', 'drums.wav', 'missing', 'SOURCE_VERIFIED']])
    expect(dep('/obj-71')).toEqual([['pattr-file', 'memory.json', 'unknown', 'UNAVAILABLE']])
    // 같이 받은 목소리 패치도 읽힘(그 안의 in 1 → mtof → cycle~ …)
    expect(a.abstractions['voice.maxpat']!.source.root.boxes.map((b) => b.cls)).toEqual(['in', 'mtof', 'cycle~', '*~', 'out~', 'thispoly~'])
  })
  it('목소리 패치를 같이 주지 않으면 "없음" · 파일이 적지도 않은 모르는 물체는 "추상화인지 외부 객체인지 모름"(지어내지 않음)', () => {
    const a = analyze(A, {})
    expect(a.deps.find((d) => d.at === '/obj-60')).toMatchObject({ status: 'missing', grade: 'SOURCE_VERIFIED' })
    const raw = JSON.parse(A); raw.patcher.dependency_cache = []
    const b = analyze(JSON.stringify(raw), {})
    expect(b.deps.find((d) => d.at === '/obj-63')).toMatchObject({ kind: 'unknown-class', status: 'unknown', grade: 'UNAVAILABLE', detail: expect.stringContaining('추상화인지 외부 객체인지 모름') })
    expect(b.deps.find((d) => d.at === '/obj-61')).toMatchObject({ status: 'missing', grade: 'RECONSTRUCTED' })
  })
})

describe('OPEN-CORPUS 1번에서 배운 것(R3): textbutton · set으로 끊기는 제어 고리', () => {
  const box = (id: string, maxclass: string, text?: string) => ({ box: { id, maxclass, ...(text ? { text } : {}), numinlets: 2, numoutlets: 1, outlettype: [''], patching_rect: [0, 0, 50, 20] } })
  const line = (a: string, b: string) => ({ patchline: { source: [a, 0], destination: [b, 0] } })
  const patch = (boxes: unknown[], lines: unknown[]) => JSON.stringify({ patcher: { fileversion: 1, appversion: { major: 8, minor: 6, revision: 0 }, classnamespace: 'box', boxes, lines } })
  const ring = [box('obj-1', 'flonum'), box('obj-2', 'newobj', 'prepend set'), box('obj-3', 'flonum'), box('obj-4', 'newobj', '+ 1.')]
  it('prepend set → 숫자 상자를 지나는 고리: 경고는 낮추지 않고(독립 검토 #4) "끊길 수도 있음"을 추정으로만 덧붙임 · 다른 길로도 돌면 그렇게 말함', () => {
    const cutting = analyze(patch(ring, [line('obj-1', 'obj-2'), line('obj-2', 'obj-3'), line('obj-3', 'obj-4'), line('obj-4', 'obj-1')]), {})
    expect(cutting.loops).toHaveLength(1)
    expect(cutting.loops[0]!.setGate).toEqual([{ from: '/obj-2', to: '/obj-3' }])
    expect(cutting.loops[0]!.detail).toContain('stack overflow') // 경고 그대로
    expect(cutting.loops[0]!.detail).toContain('추정:'); expect(cutting.loops[0]!.detail).toContain('끊길 수도 있음'); expect(cutting.loops[0]!.detail).toContain('실제 Max에서 확인 전')
    const other = analyze(patch(ring, [line('obj-1', 'obj-2'), line('obj-2', 'obj-3'), line('obj-3', 'obj-4'), line('obj-4', 'obj-1'), line('obj-1', 'obj-4')]), {})
    expect(other.loops[0]!.detail).toContain('stack overflow'); expect(other.loops[0]!.detail).toContain('다른 길로도 돎')
    // set이 UI 상자가 아닌 계산 상자로 가면 끊는다고 하지 않는다(그 상자가 set을 어떻게 받는지 모름)
    const calc = analyze(patch([box('obj-1', 'flonum'), box('obj-2', 'newobj', 'prepend set'), box('obj-4', 'newobj', '+ 1.')], [line('obj-1', 'obj-2'), line('obj-2', 'obj-4'), line('obj-4', 'obj-1')]), {})
    expect(calc.loops[0]!.setGate).toBeUndefined(); expect(calc.loops[0]!.detail).toContain('stack overflow')
  })
  it('textbutton은 아는 UI 상자(모른다고 하지 않음) — 정말 모르는 상자는 여전히 모른다고', () => {
    const a = analyze(patch([box('obj-1', 'textbutton'), box('obj-2', 'mystery.ui')], []), {})
    const unknown = a.facts.filter((f) => f.says.includes('우리가 아는 UI 상자가 아님')).map((f) => f.at)
    expect(unknown).toEqual(['/obj-2'])
  })
})

describe('PK-15 이름 길·상태·고리·저장된 상태·코드', () => {
  it('send/receive는 선 없이 이어짐(같은 이름 — 다른 열린 패치도 섞일 수 있다고 말함)', () => {
    const a = analyze()
    expect(a.buses).toEqual([expect.objectContaining({ name: 'freq', domain: 'control', senders: ['/obj-16'], receivers: ['/obj-64'], grade: 'RECONSTRUCTED', detail: expect.stringContaining('다른 열린 패치') })])
  })
  it('고리 셋: 지연 있는 신호 되먹임(tapin~/tapout~) · 지연 없는 신호 고리(Max가 안 돌림) · 지연 없는 제어 고리', () => {
    const a = analyze()
    const loops = a.loops.map((l) => [l.domain, l.delayed, l.boxes])
    expect(loops).toEqual(expect.arrayContaining([
      ['signal', true, ['/obj-52', '/obj-53', '/obj-54']],
      ['signal', false, ['/obj-82', '/obj-83']],
      ['control', false, ['/obj-80', '/obj-81']],
    ]))
    expect(loops).toHaveLength(3)
    expect(a.loops.find((l) => !l.delayed && l.domain === 'signal')!.detail).toContain('돌리지 않음')
  })
  it('상태: counter·metro·tapin~·gen History(코드에서 — SOURCE_VERIFIED)·UI 지금 값(파일엔 처음 값만)', () => {
    const a = analyze()
    const at = (p: string) => a.state.filter((s) => s.at === p).map((s) => [s.cls, s.grade])
    expect(at('/obj-32')).toEqual([['counter', 'RECONSTRUCTED']])
    expect(at('/obj-31')).toEqual([['metro', 'RECONSTRUCTED']])
    expect(at('/obj-56/obj-1')).toEqual([['gen History', 'SOURCE_VERIFIED'], ['gen History', 'SOURCE_VERIFIED']])
    expect(a.state.find((s) => s.at === '/obj-10')!.why).toContain('실행 중 값은 모름')
  })
  it('저장된 상태: preset 두 칸(값까지 — 형식 문서가 없어 RECONSTRUCTED) · parameter 처음 값 · pattrstorage는 이 파일에 없음(UNAVAILABLE)', () => {
    const a = analyze()
    expect(a.stored.filter((s) => s.kind === 'preset').map((s) => [s.slot, s.values.map((v) => [v.box, v.value]), s.grade])).toEqual([
      [1, [['/obj-10', 64], ['/obj-22', 0.25]], 'RECONSTRUCTED'], [2, [['/obj-10', 96], ['/obj-22', 0.75]], 'RECONSTRUCTED']])
    expect(a.stored.find((s) => s.kind === 'parameter-initial')).toMatchObject({ at: '/obj-74', values: [{ value: 0.25 }], grade: 'SOURCE_VERIFIED' })
    expect(a.stored.find((s) => s.kind === 'pattrstorage')).toMatchObject({ grade: 'UNAVAILABLE' })
    // 모양이 다른 preset_data는 읽은 척하지 않음
    const raw = JSON.parse(A); raw.patcher.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-70').box.preset_data = [{ number: 1, data: [3, 'obj-10'] }]
    expect(analyze(JSON.stringify(raw)).stored.find((s) => s.kind === 'preset')).toMatchObject({ values: [], grade: 'UNAVAILABLE' })
  })
  it('코드: gen~ codebox 글 그대로 · expr 글 · 없는 스크립트는 글 없음(UNAVAILABLE)', () => {
    const a = analyze(), raw = JSON.parse(A)
    const gen = a.code.find((c) => c.lang === 'genexpr')!
    expect(gen.code).toBe(raw.patcher.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-56').box.patcher.boxes[0].box.code)
    expect(a.code.filter((c) => c.lang === 'max-expr').map((c) => c.code)).toEqual(['$f1 * 24 + 48', '($i1 * 7) % 16'])
    expect(a.code.find((c) => c.lang === 'script-file')).toMatchObject({ code: null, grade: 'UNAVAILABLE' })
  })
})

describe('PK-15 기존 구조 모양으로(새 시스템 없음) · 저장본 대 실행 중', () => {
  it('입력은 입구 번호 순서(왼쪽이 먼저) · receive는 send를 refs로 · 옛 옮기기(max-to-expr)가 그대로 씀', () => {
    const a = analyze(), s = toStructure(a)
    const op = (p: string) => s.ops.find((o) => o.path === p)!
    expect(op('/obj-21').inputs).toEqual(['/obj-20', '/obj-22'])
    expect(op('/obj-64').refs).toEqual(['/obj-16'])
    expect(op('/obj-74').pars).toEqual([{ name: 'value', label: '처음 값(파일)', value: 0.25, mode: 'constant' }])
    expect(s.ops.some((o) => o.type === 'comment')).toBe(false)
    const r = maxRule(s.ops, '/obj-14'); if ('error' in r) throw new Error(r.error)
    expect(r.boxes).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof'])
    expect(toStructure(a, '/obj-40').ops.map((o) => o.name)).toEqual(['inlet', '* 1.5', 'outlet'])
    expect(() => toStructure(a, '/obj-99')).toThrow()
  })
  it('§15 저장본 ≠ 실행 중: 다리가 "저장 전"·"글 모름"을 표시한 상자와 저장 뒤 새 상자를 그대로 말함', () => {
    const r = parseMaxpat(C, 'C.maxpat'); if (!r.ok) throw new Error(r.error)
    const a = analyzeMaxpat(r.source)
    // cw_max_patch.js snapshot과 같은 모양(자리 x = rect·3, y = −rect·4 · 이름 = 글 + 표시)
    const op = (path: string, name: string, rx: number, ry: number, inputs: string[] = []) => ({ path, name, type: 'box', family: 'BOX', x: rx * 3, y: -ry * 4, inputs, refs: [], pars: [] })
    const runtime = { v: 1 as const, root: '/max', ops: [op('/max/o0', 'flonum', 30, 260), op('/max/o1', '* 0.5 ⟨저장 전 — 지금 상자와 다를 수 있음⟩', 30, 300, ['/max/o0']), op('/max/o2', 'mtof ⟨저장 전 — 지금 상자와 다를 수 있음⟩', 30, 340, ['/max/o1']), op('/max/o3', 'newobj ⟨글 모름: 저장 안 된 상자 — 패치를 저장하면 보여요⟩', 120, 300)] }
    const c = compareRuntime(a, runtime)
    expect(c.dirty).toBe(true)
    expect(c.grade).toBe('RUNTIME_OBSERVED')
    expect(c.matched.map((m) => [m.saved, m.runtime, m.sameText])).toEqual([['/obj-1', '/max/o0', true], ['/obj-2', '/max/o1', false], ['/obj-3', '/max/o2', false]])
    expect(c.onlyRuntime).toEqual([{ path: '/max/o3', name: expect.stringContaining('글 모름') }])
    expect(c.says[0]).toContain('저장 뒤 바뀜')
    const clean = compareRuntime(a, { ...runtime, ops: runtime.ops.slice(0, 3).map((o) => ({ ...o, name: o.name.replace(/\s*⟨[^⟩]*⟩/, '') })) })
    expect([clean.dirty, clean.matched.every((m) => m.sameText), clean.onlyRuntime, clean.onlySaved]).toEqual([false, true, [], []])
  })
})
