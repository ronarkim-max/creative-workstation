// ISOLATE-01 "원리 하나만 잘라 내기" — 복잡한 Max 패치·GN 그룹에서 사람이 결과 하나나 원리 이름(Frame·하위 패치)을 고르면
// 그 값에 실제로 닿는 것만 남긴 **새 파일**을 만든다(원본은 읽기만). 자르는 규칙은 loop/principle-isolate.ts — 여기는 고르기·보여 주기·내려받기.
import { useMemo, useState } from 'react'
import type { GnGroup } from '../loop/blend-sidecar.ts'
import type { MaxpatAnalysis } from '../loop/maxpat-analyze.ts'
import { isolateGnFrame, isolateGnResult, isolateMaxOutput, isolateMaxSubpatch } from '../loop/principle-isolate.ts'

function save(name: string, text: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const safe = (s: string) => s.replace(/[^\w.-]+/g, '_').slice(0, 60)

interface Choice { key: string; label: string; run: () => { says: string; file: string; text: string; kept: string[] } | { error: string } }

function Picker({ title, choices }: { title: string; choices: Choice[] }) {
  const [pick, setPick] = useState(choices[0]?.key ?? ''), [shown, setShown] = useState<ReturnType<Choice['run']> | null>(null)
  if (!choices.length) return null
  const cur = choices.find((c) => c.key === pick) ?? choices[0]!
  return <details className="principle-isolate" data-testid="principle-isolate">
    <summary>{title}</summary>
    <p className="muted">고른 것의 값에 실제로 이어진 것만 남겨요(다른 결과에만 쓰이는 것·안 이어진 것은 빠짐). 새 파일로만 만들어요 — 원본은 그대로.</p>
    <label>무엇만 남길까 <select aria-label="남길 원리" value={cur.key} onChange={(e) => { setPick(e.target.value); setShown(null) }}>{choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
    {' '}<button onClick={() => setShown(cur.run())}>잘라 내기</button>
    {shown && ('error' in shown
      ? <p role="status" data-isolate="error">못 잘라요: {shown.error}</p>
      : <div data-isolate="ok"><p role="status">{shown.says}</p>
        <details><summary>남긴 것 {shown.kept.length}</summary><ul>{shown.kept.map((k) => <li key={k}><code>{k}</code></li>)}</ul></details>
        <button onClick={() => save(shown.file, shown.text)}>{shown.file} 내려받기</button></div>)}
  </details>
}

/** GN 그룹: 결과 = 선이 들어오는 숫자 소켓을 가진 노드(값을 받는 자리) · 원리 이름 = Frame 라벨 */
export function GnIsolatePicker({ group }: { group: GnGroup }) {
  const choices = useMemo<Choice[]>(() => {
    const math = new Set(group.nodes.filter((n) => n.type === 'ShaderNodeMath').map((n) => n.name))
    const takers = group.nodes.filter((n) => n.type !== 'ShaderNodeMath' && group.links.some((l) => l.to.node === n.name && math.has(l.from.node)))
    const frames = [...new Set(group.nodes.map((n) => n.frame).filter((f): f is string => !!f))]
    const done = (r: ReturnType<typeof isolateGnResult>, name: string) => ('error' in r ? r : { says: r.says, file: `${safe(name)}.gn-slice.json`, text: JSON.stringify(r.spec, null, 1), kept: [...r.nodes, ...r.inputs.map((q) => `입력 ${q}`), ...(r.time ? ['Scene Time'] : [])] })
    return [...frames.map((f) => ({ key: `f:${f}`, label: `원리 "${f}"(Frame)`, run: () => done(isolateGnFrame(group, f), f) })),
      ...takers.map((n) => ({ key: `n:${n.name}`, label: `결과 ${n.label || n.name}`, run: () => done(isolateGnResult(group, n.name), n.name) }))]
  }, [group])
  return <Picker title={`원리 하나만 잘라 내기 · ${group.name}`} choices={choices} />
}

/** Max 패치: 결과 = 나가는 선이 없는 숫자 상자 · 원리 이름 = 하위 패치 `p 이름` */
export function MaxIsolatePicker({ analysis, text }: { analysis: MaxpatAnalysis; text: string }) {
  const choices = useMemo<Choice[]>(() => {
    const out: Choice[] = [], subs: string[] = []
    const walk = (p: MaxpatAnalysis['source']['root']) => {
      for (const b of p.boxes) {
        if ((b.maxclass === 'flonum' || b.maxclass === 'number') && p.lines.some((l) => l.to.box === b.id) && !p.lines.some((l) => l.from.box === b.id)) out.push({ key: `o:${b.path}`, label: `출력 ${b.varname ?? b.path}`, run: () => done(isolateMaxOutput(analysis, text, b.path), b.varname ?? b.id) })
        if (b.cls === 'patcher' && b.args.length) subs.push(b.args.join(' '))
        if (b.sub) walk(b.sub)
      }
    }
    const done = (r: ReturnType<typeof isolateMaxOutput>, name: string) => ('error' in r ? r : { says: r.says, file: `${safe(name)}.isolated.maxpat`, text: r.text, kept: r.boxes })
    walk(analysis.source.root)
    return [...subs.map((s) => ({ key: `p:${s}`, label: `원리 "${s}"(하위 패치)`, run: () => done(isolateMaxSubpatch(analysis, text, s), s) })), ...out]
  }, [analysis, text])
  return <Picker title={`원리 하나만 잘라 내기 · ${analysis.source.name}`} choices={choices} />
}
