/**
 * #118 남은 일 — 고른 물체 패널(object-ui ObjectPanel) 안의 한 절: 고른 **밀어내기 입자**를 움직이는 규칙.
 * 새 패널이 아니라 3D 형태의 "원인" 절(FormEditSection)과 같은 모양 — 입력마다 지금 무엇이 얼마나 들어오는지(실제 그래프 · 결과 바퀴가 쓴 값) +
 * 그 입자에 그 순간 걸린 식의 숫자 + "구조에서 보기"(노드·이어진 식/조절 노드로 이동 → 값·연결 고침은 기존 명령·실행 취소).
 * 정직: 위치·속도는 고른 순간(단계 tick) 값 — GPU 길은 그때 읽은 조각이고 지금 자리는 따라 읽지 않음(그리기 강조만 따라감).
 */
import { useEffect, useState } from 'react'
import type { Project } from '../model/types.ts'
import type { ObjectSelection } from '../loop/object.ts'
import type { SimLive } from '../loop/sim-live.ts'
import { PUSH_INPUTS } from '../loop/push-node.ts'
import { PUSH_PARAMS } from '../loop/push-field.ts'
import { pushForceAt, pushPickLive, pushPickValid } from '../loop/push-pick.ts'

const f3 = (v: readonly number[]) => v.map((x) => x.toFixed(3)).join(', ')

export function PushPickSection({ project, selection, simLive, onShowNode }: { project: Project; selection: ObjectSelection; simLive: SimLive; onShowNode: (id: string) => void }) {
  const [, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 400); return () => clearInterval(t) }, [])
  const { nodes, edges, edgeOrder } = project.composition
  return <section className="object-sim-edit" aria-label="밀어내기 입자의 규칙" data-testid="push-pick">
    {(selection.push ?? []).map((x) => {
      const node = nodes[x.nodeId], e = simLive.pushes.get(x.nodeId)
      if (!node || !pushPickValid(project, x)) return <p key={`${x.nodeId}:${x.id}`} className="muted" role="status">고른 밀어내기 장이 없어졌거나 입자 수·seed가 바뀌었어요 — 다시 골라 주세요.</p>
      const live = pushPickLive(simLive, x), s = e?.settings
      const force = s ? pushForceAt(s, x.pos) : null
      return <div key={`${x.nodeId}:${x.gen}:${x.id}`} data-push-id={x.id} data-push-gen={x.gen} data-push-live={live ? 'true' : 'false'}>
        <h3>고른 입자 #{x.id} <span className="muted">세대 {x.gen} · 단계 {x.tick} · {x.backend === 'webgpu' ? 'GPU에서 그 조각만 읽음' : 'CPU 배열'}</span></h3>
        {!live && <p className="muted" role="status">그 뒤 세대가 바뀌었어요(입자 수·seed 변경 또는 GPU를 처음부터 다시) — 이 번호는 이제 다른 입자예요. 아래 값은 고른 순간 것.</p>}
        <p className="muted" data-testid="push-pick-state">고른 순간 위치 ({f3(x.pos)}) · 속도 ({f3(x.vel)}) · 빠르기 {Math.hypot(...x.vel).toFixed(3)}</p>
        {force && s && <p className="muted" data-testid="push-pick-rule" data-inside={force.inside ? 'true' : 'false'}>
          규칙(식): a = Strength × max(0, 1 − d/Radius)² × 바깥 방향 → d {force.d.toFixed(3)} · Radius {s.radius.toFixed(3)} · Strength {s.strength.toFixed(3)}
          {force.inside ? ` → 반경 안 · 가속 ${force.a.toFixed(3)} (${f3(force.dir)} 쪽)` : ' → 반경 밖이라 이 규칙의 힘 0 (벽 반사·감쇠만)'}
        </p>}
        <ul className="object-rules" aria-label="밀어내기 입자의 원인">{PUSH_INPUTS.map((port) => {
          const ins = edgeOrder.map((id) => edges[id]).filter((ed) => ed && ed.target.nodeId === x.nodeId && ed.target.portId === port && nodes[ed.source.nodeId])
          const base = node.params.find((q) => q.id === port)?.base ?? 0, now = s ? s[port] : null
          return <li key={port} data-port={port}><span>{PUSH_PARAMS.find((d) => d.id === port)?.label ?? port} <span className="muted">값 {base}</span></span>
            {ins.length ? ins.map((ed) => <button key={ed!.id} className="link" onClick={() => onShowNode(ed!.source.nodeId)} title="구조에서 보기 — 이 입력을 만드는 노드">{nodes[ed!.source.nodeId]!.label}</button>) : <span className="muted">안 이어짐</span>}
            <span className="muted" data-value={now === null ? '' : now.toFixed(3)}>{now === null ? '' : `지금 ${now.toFixed(3)}`}</span></li>
        })}</ul>
        <div className="object-sim-ops"><button onClick={() => onShowNode(x.nodeId)} title="이 입자를 움직이는 규칙(값·조절 입력)을 구조에서 고쳐요 — 모든 입자에 앞으로 적용, 실행 취소 됨">앞으로의 규칙 · {node.label} 열기</button></div>
      </div>
    })}
  </section>
}
