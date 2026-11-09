/**
 * PK-15 `.maxpat` 읽기(읽기만). 등급: unit — fixture는 Max가 저장하는 모양을 따라 이 저장소에서 쓴 것(실제 Max 9 저장본과의 대조는 실기기 R1).
 * 확인하는 뜻: 상자·연결(입구 번호까지)·하위 패치·모르는 키를 버리지 않고 읽음 · 깨진 파일은 일부만 읽은 척하지 않고 거절 · 지문은 표준 SHA-256.
 */
import { describe, expect, it } from 'vitest'
import { allBoxes, allPatchers, maxAtoms, parseMaxpat, sha256Hex } from './maxpat-source.ts'
import A from './fixtures/maxpat/A-irregular.maxpat?raw'
import broken from './fixtures/maxpat/broken.maxpat?raw'

const parsed = () => { const r = parseMaxpat(A, 'A-irregular.maxpat'); if (!r.ok) throw new Error(r.error); return r.source }

describe('PK-15 .maxpat 읽기 — 실제 구조 그대로', () => {
  it('상자·연결(몇 번째 출구 → 몇 번째 입구)·하위 패치(p · bpatcher embed · gen~)를 경로로 읽는다', () => {
    const s = parsed()
    expect(s.appversion).toEqual({ major: 9, minor: 0, revision: 7 })
    expect(allPatchers(s.root).map((p) => [p.path, p.classnamespace])).toEqual([['/', 'box'], ['/obj-40', 'box'], ['/obj-56', 'dsp.gen'], ['/obj-62', 'box']])
    const mul = s.root.boxes.find((b) => b.id === 'obj-21')!
    expect(mul).toMatchObject({ cls: '*', args: ['0.25'], text: '* 0.25', path: '/obj-21' })
    expect(s.root.lines.filter((l) => l.to.box === 'obj-21').map((l) => [l.from.box, l.to.port])).toEqual([['obj-20', 0], ['obj-22', 1]])
    expect(allBoxes(s.root).find((b) => b.path === '/obj-40/obj-2')).toMatchObject({ cls: '*', args: ['1.5'] })
    expect(s.root.boxes.find((b) => b.id === 'obj-40')).toMatchObject({ cls: 'patcher', head: 'p', args: ['ratios'] })
    expect(s.root.boxes.find((b) => b.id === 'obj-71')).toMatchObject({ cls: 'pattrstorage', args: ['memory'], attrs: { savemode: ['0'] } })
    expect(s.boxCount).toBe(allBoxes(s.root).length)
    expect(s.issues).toEqual([])
  })
  it('해석하지 않은 키도 버리지 않음(gen 코드·preset_data·saved_attribute_attributes·bpatcher name) — 그대로 extra에', () => {
    const s = parsed(), raw = JSON.parse(A).patcher
    const gen = allBoxes(s.root).find((b) => b.path === '/obj-56/obj-1')!
    expect(gen.extra.code).toBe(raw.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-56').box.patcher.boxes[0].box.code)
    expect(s.root.boxes.find((b) => b.id === 'obj-70')!.extra.preset_data).toEqual(raw.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-70').box.preset_data)
    expect(s.root.boxes.find((b) => b.id === 'obj-61')!.extra).toMatchObject({ name: 'panel_ctrl.maxpat', embed: 0 })
    expect(s.dependencyCache.map((d) => d.name)).toEqual(['voice.maxpat', 'panel_ctrl.maxpat', 'helper.js', 'fl.chaos~.mxe64'])
    expect(s.root.extra.autosave).toBe(0)
  })
  it('깨진 파일·패치가 아닌 JSON은 거절(일부만 읽은 척하지 않음) · 없는 상자를 가리키는 연결은 버리지 않고 알림', () => {
    expect(parseMaxpat(broken, 'broken.maxpat')).toMatchObject({ ok: false, error: expect.stringContaining('JSON') })
    expect(parseMaxpat('{"name":"x"}', 'x.json')).toMatchObject({ ok: false, error: expect.stringContaining('patcher') })
    expect(parseMaxpat('{"patcher":{"boxes":"no"}}', 'x.maxpat')).toMatchObject({ ok: false })
    const r = parseMaxpat(JSON.stringify({ patcher: { boxes: [{ box: { id: 'a', maxclass: 'newobj', text: '+ 1' } }, { box: { id: 'a', maxclass: 'newobj', text: 'dup' } }, { box: { id: 'b/../x', maxclass: 'newobj' } }], lines: [{ patchline: { source: ['a', 0], destination: ['zz', 0] } }] } }), 'odd.maxpat')
    if (!r.ok) throw new Error(r.error)
    expect(r.source.root.boxes.map((b) => b.id)).toEqual(['a'])
    expect(r.source.issues.join('|')).toMatch(/같은 id a.*\|.*쓸 수 없는 글자.*\|.*없는 상자/)
  })
  it('상자 글 낱말: "…"는 한 낱말, \\, 글자 그대로 · 모르는 Max 5 이전 글 형식은 JSON 아님으로 거절', () => {
    expect(maxAtoms('sprintf "%s and %s" 1')).toEqual(['sprintf', '%s and %s', '1'])
    expect(maxAtoms('expr $f1 \\, 2')).toEqual(['expr', '$f1', ',', '2'])
    expect(parseMaxpat('max v2;\n#N vpatcher 10 59 610 459;', 'old.pat')).toMatchObject({ ok: false })
  })
  it('지문 = 표준 SHA-256(WebCrypto와 같음) — 한글·빈 글·64바이트 경계·큰 글', async () => {
    const web = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('')
    for (const t of ['', 'abc', '한글 패치', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), A, 'x'.repeat(200_000)]) expect(sha256Hex(t)).toBe(await web(t))
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad') // FIPS 180-2 부록 B.1
    expect(parsed().sha256).toBe(await web(A))
  })
})
