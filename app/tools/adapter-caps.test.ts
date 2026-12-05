/**
 * PK-04 5차: 외부 값 쓰기 권한의 표(adapter-caps)가 **실제 어댑터 원본**과 같은 말을 하는지 원본 글을 읽어 대조한다(표가 몰래 어긋나지 않게).
 * 대조하는 원본: desktop/preload.cjs(연결 이름 → IPC) · desktop/main.cjs(IPC → 처리 함수) · desktop/connections-*.cjs(처리 함수의 입력 모양) ·
 * integrations/touchdesigner_setup.py `_apply_set` · integrations/blender_bridge.py `apply_blender_set`·구조 index ·
 * integrations/live-max/cw_max_patch.js `UI`·`applyTo` · integrations/live-max/cw_live.js `lom`·`target`·`applySet` · app/src/app/mesh-runner.ts 보내는 길.
 * 등급: unit(원본 글 대조 + 가짜 구조) — 실제 프로그램이 받아 주는지는 Windows 실기기(요청 표 29).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ADAPTER_CAPS, BLENDER_TRANSFORM_PAR, BLENDER_WRITABLE_FAMILIES, LIVE_DEVICE_PAR, LIVE_PATH, LIVE_SONG_WRITABLE, LIVE_TRACK_WRITABLE, MAX_UI_CLASSES, type BindingProgram } from '../src/loop/adapter-caps.ts'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const src = (p: string) => readFileSync(repo + p, 'utf8')
/** 한 함수의 몸(다음 같은 깊이의 함수 정의 전까지) */
function body(text: string, start: RegExp): string {
  const m = start.exec(text); if (!m) throw new Error(`없음: ${start}`)
  const rest = text.slice(m.index + m[0].length), next = /\n(?:def |function |const \w+ = |async function )/.exec(rest)
  return m[0] + (next ? rest.slice(0, next.index) : rest)
}
const PROGRAMS: BindingProgram[] = ['td', 'td-par', 'blender', 'max', 'ableton', 'midi', 'mic', 'pd' /* PD-OUT-01: 앱 안 Pd [s cw_out_…] 받기만 */]

describe('PK-04 5차 어댑터 능력 표 ↔ 어댑터 원본', () => {
  it('표는 묶음 종류(ExternalBinding.program)를 모두 덮음 · 쓰는 길이 없는 것은 TD 채널·MIDI·마이크뿐', () => {
    expect(Object.keys(ADAPTER_CAPS).sort()).toEqual([...PROGRAMS].sort())
    const types = src('app/src/model/types.ts'), union = body(types, /export type ExternalBinding =/)
    expect([...union.matchAll(/program: '([\w-]+)'/g)].map((m) => m[1]).sort()).toEqual([...PROGRAMS].sort())
    expect(PROGRAMS.filter((p) => !ADAPTER_CAPS[p].write).sort()).toEqual(['mic', 'midi', 'pd', 'td'])
  })

  it('쓰는 길마다: preload가 그 연결 이름을 그 IPC로 내놓고 · main이 그 IPC를 그 처리 함수로 · 처리 함수가 desktop에 있고 path·par·value를 받음', () => {
    const preload = src('desktop/preload.cjs'), main = src('desktop/main.cjs')
    const desktop = ['connections-td.cjs', 'connections-blender.cjs', 'connections-live-max.cjs'].map((f) => src(`desktop/${f}`)).join('\n')
    for (const p of PROGRAMS) {
      const w = ADAPTER_CAPS[p].write; if (!w) continue
      // preload: 직접(tdSet: … 'cw:td-set') 또는 Live·Max 묶음(`${name}Set` → `cw:${name}-set`, name ∈ ['ableton','max'])
      const direct = new RegExp(`${w.connection}: payload => ipcRenderer\\.invoke\\('${w.channel}'`).test(preload)
      const name = w.connection.replace(/Set$/, '')
      const grouped = /\['ableton', 'max'\]\.flatMap/.test(preload) && ['ableton', 'max'].includes(name) && preload.includes('[`${name}Set`, (payload) => ipcRenderer.invoke(`cw:${name}-set`, payload)]') && w.channel === `cw:${name}-set`
      expect(direct || grouped, `${p}: preload ${w.connection} → ${w.channel}`).toBe(true)
      expect(main.includes(`['${w.channel}', '${w.handler}']`), `${p}: main ${w.channel} → ${w.handler}`).toBe(true)
      expect(new RegExp(`(function ${w.handler}\\(|const ${w.handler} = )`).test(desktop), `${p}: desktop ${w.handler}`).toBe(true)
      const prog = src(w.programSide.file)
      expect(new RegExp(`(def|function) ${w.programSide.fn}\\(`).test(prog), `${p}: ${w.programSide.file} ${w.programSide.fn}`).toBe(true)
    }
    // TD 채널에는 쓰는 길이 없음: tdSet은 par(값 이름)를 요구하고 chan을 받지 않음
    const tdSet = body(src('desktop/connections-td.cjs'), /function tdSet\(input\) \{/)
    expect(tdSet).toMatch(/\['path', 'par', 'value'\]/); expect(tdSet).not.toMatch(/\bchan\b/)
  })

  it('그물 중계기는 표의 연결로만 보냄(표를 import) · trace id는 Live·Max만', () => {
    const runner = src('app/src/app/mesh-runner.ts')
    expect(runner).toMatch(/import \{ ADAPTER_CAPS \} from '\.\.\/loop\/adapter-caps\.ts'/)
    expect(runner).toMatch(/ADAPTER_CAPS\[b\.program\]\.write/)
    expect(runner).not.toMatch(/c\.(tdSet|maxSet|blenderSet|abletonSet)\?\.\(/) // 따로 고른 길이 남아 있지 않음
    expect(PROGRAMS.filter((p) => ADAPTER_CAPS[p].write?.traceId).sort()).toEqual(['ableton', 'max'])
    const types = src('app/src/app/connections.ts')
    for (const p of PROGRAMS) { const w = ADAPTER_CAPS[p].write; if (!w) continue
      const sig = new RegExp(`${w.connection}\\?\\(input: \\{[^}]*\\}`).exec(types)?.[0] ?? ''
      expect(sig, `${w.connection} 형식`).toMatch(/path: string; par: string; value: number \| boolean/)
      expect(/\bid\?: string/.test(sig), `${w.connection} trace id 칸`).toBe(w.traceId)
    }
  })

  it('TD: _apply_set은 마지막 구조에 있는 연산자 · constant 모드 값만(식은 덮지 않음)', () => {
    const f = body(src('integrations/touchdesigner_setup.py'), /def _apply_set\(change\):/)
    expect(f).toMatch(/path not in _snapshot_paths/)
    expect(f).toMatch(/"constant" not in str\(getattr\(par, "mode", ""\)\)\.lower\(\)/)
    expect(f).toMatch(/not isinstance\(par\.eval\(\), str\)/)
  })

  it('Blender: 고칠 수 있는 자리 = 구조 index의 물체·모디파이어 · 위치·돌기·크기 한 축 · 모디파이어 INT/FLOAT/BOOLEAN · 드라이버로 움직이는 값 제외', () => {
    const bb = src('integrations/blender_bridge.py')
    expect(/^TRANSFORM_PAR = re\.compile\(r'\(location\|rotation_euler\|scale\)_\(\[xyz\]\)'\)/m.test(bb)).toBe(true)
    expect(BLENDER_TRANSFORM_PAR.source).toBe('^(location|rotation_euler|scale)_([xyz])$')
    const kinds = [...bb.matchAll(/index\[\w+\] = \('(\w+)'/g)].map((m) => m[1]).sort()
    expect(kinds).toEqual(['mod', 'obj'])
    // index 'obj' → 구조 family 'OBJ', 'mod' → 'MOD'(같은 path_for)
    expect(bb).toMatch(/'family': 'OBJ'/); expect(bb).toMatch(/'family': 'MOD'/)
    expect([...BLENDER_WRITABLE_FAMILIES].sort()).toEqual(['MOD', 'OBJ'])
    const f = body(bb, /def apply_blender_set\(change, index\):/)
    expect(f).toMatch(/if path not in index/)
    expect(f).toMatch(/prop\.type not in \('INT', 'FLOAT', 'BOOLEAN'\)/)
    expect(f).toMatch(/in driven/)
    expect(f).toMatch(/name\.startswith\('_'\)/)
    // 드라이버 값은 구조에서 'expression'으로 보임 — 표의 구조 판정이 그것으로 거름
    expect(bb).toMatch(/if data_path in driven:\s*\n\s*return \{[^}]*'mode': 'expression'/)
  })

  it('Max: UI 상자 목록과 value만 바꾸는 규칙 · 구조에서 value 값은 UI 상자만 가짐', () => {
    const mp = src('integrations/live-max/cw_max_patch.js')
    const ui = /var UI = \{([^}]*)\}/.exec(mp)![1]!
    const truthy = [...ui.matchAll(/'?([\w.]+)'?: (\d)/g)].filter((m) => m[2] !== '0').map((m) => m[1]).sort()
    expect(truthy).toEqual([...MAX_UI_CLASSES].sort())
    const f = body(mp, /function applyTo\(o, set\) \{/)
    expect(f).toMatch(/set\.par !== 'value'/); expect(f).toMatch(/!UI\[o\.maxclass\]/)
    expect(mp).toMatch(/if \(UI\[o\.maxclass\]\) \{ var v = num\(o\.getvalueof\(\)\); if \(v !== null\) pars\.push\(\{ name: 'value'/)
  })

  it('Live: lom 경로 모양 · target이 받는 값(곡·트랙·장치) · 클립은 쓰지 않음', () => {
    const lv = src('integrations/live-max/cw_live.js')
    expect(lv.includes(`var m = /${LIVE_PATH.source}/.exec(path);`)).toBe(true)
    const t = body(lv, /function target\(path, p, forRead, streaming\) \{/)
    expect(t).toMatch(new RegExp(LIVE_SONG_WRITABLE.slice(1).map((x) => `p === '${x}'`).join(' \\|\\| ')))
    expect(t).toMatch(new RegExp(`p === '${LIVE_SONG_WRITABLE[0]}'`))
    expect(t).toMatch(/\/\\\/d\\d\+\$\/\.test\(path\)/)
    expect(t.includes(`var m = /${LIVE_DEVICE_PAR.source}/.exec(p || '')`)).toBe(true)
    expect(t).toMatch(/p === 'volume' \|\| p === 'panning'/); expect(t).toMatch(/p === 'mute' && path !== '\/live\/master'/)
    expect([...LIVE_TRACK_WRITABLE]).toEqual(['volume', 'panning', 'mute'])
    expect(t).toMatch(/return 'unknown track value '/) // 그 밖(클립 length·is_playing 등)은 거절
  })
})

