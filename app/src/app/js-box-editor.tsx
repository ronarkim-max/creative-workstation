/**
 * JS-BOX-01 자유 코드 노드의 Inspector: 글을 직접 고침(적용 = 실행 취소 한 칸) + 두 단계(검증 전/검증됨)를 그대로 보여 줌.
 * 사람이 여기서 직접 적용한 글은 사람이 본 글이다(검증됨). AI·받은 파일·붙여 넣은 조각이 가져온 글은 검증 전 — 상자 안에서만 돌고 값은 0으로 나간다.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { transaction } from './editing.ts'
import { JS_BOX, JS_BOX_START } from '../model/js-box.ts'
import { jsBox } from './js-box.ts'

const show = (v: number) => (Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(3))
export function JsBoxEditor({ nodeId, source, store, onError }: { nodeId: string; source: string; store: DocumentStore; onError: (message: string) => void }) {
  const [text, setText] = useState(source), [, tick] = useState(0)
  useSyncExternalStore(jsBox.subscribe, jsBox.version)
  useEffect(() => { const h = window.setInterval(() => tick((n) => n + 1), 250); return () => window.clearInterval(h) }, []) // 값은 바퀴마다 바뀜 — 화면 숫자는 초당 4번만
  const st = jsBox.state(nodeId), approved = jsBox.isApproved(source), tooLong = text.length > JS_BOX.maxSource
  // 적용이 된 뒤에만 "본 글"로 적는다(실패한 적용이 다른 노드의 확인을 건드리지 않게)
  const apply = () => { const r = store.dispatch(transaction([{ type: 'node.js.set', args: { nodeId, source: text } }], '자유 코드 바꾸기')); if (r.ok) jsBox.approve(text); else onError(r.error.message) }
  return <div className="inspector-code inspector-js" data-testid="js-box" data-js-status={st?.status ?? 'idle'} data-js-approved={approved} data-js-value={st ? st.value : 0} data-js-raw={st ? st.raw : 0}>
    <label>자유 코드(자바스크립트) <span className="muted"><code>step(x, t, dt)</code>가 숫자 하나를 돌려줌 · x = 들어온 값 · t = 초 · dt = 한 바퀴 · 상태는 글 안의 변수에. 격리 상자 안에서만 돌아요(인터넷·파일·다른 프로그램에 못 닿음 · 한 걸음 {JS_BOX.stepMs}ms · 기억 {JS_BOX.memory >> 20}MB까지). 조절값용이에요 — 소리 샘플마다는 못 쓰고, 값은 한 바퀴 늦게 와요. 소리를 파일로 그릴 때(WAV·버전 듣기)는 같은 약속으로 들어가요(글은 처음부터 다시 돌고, 안 본 글은 0). 뜯은 조각을 다시 돌려 견줄 때는 코드를 다시 돌리지 않고 그때 실제로 나간 값(기록)을 써요. 미리 계산하는 분석에는 0으로 들어가요.</span>
      <textarea aria-label="자유 코드" value={text} rows={7} spellCheck={false} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (!tooLong && text !== source) apply() } }} /></label>
    {tooLong && <p className="muted" role="status">너무 길어요 — {JS_BOX.maxSource}자까지</p>}
    <button disabled={tooLong || text === source} onClick={apply} title="내가 쓴 글로 바꾸고 바로 씀 · 실행 취소 한 칸 (Ctrl+Enter)">코드 적용</button>
    <p role="status" data-testid="js-box-status" className={approved ? undefined : 'muted'}>
      {!st ? '결과가 돌 때 상자에 올라가요' : st.status === 'unavailable' ? `상자를 쓸 수 없어요 — ${st.error ?? ''}` : st.status === 'loading' ? '상자에 올리는 중…' : st.status === 'error' ? `오류 — ${st.error ?? ''}` : st.status === 'halted' ? (st.error ?? '세웠어요') : approved ? `쓰는 중 · 값 ${show(st.value)} · 한 걸음 ${st.ms.toFixed(2)}ms${st.bad ? ` · 숫자가 아닌 값 ${st.bad}번(0으로)` : ''}` : `검증 전 — 상자 안에서만 돌고, 작품에는 0으로 나가요. 상자 안의 값 ${show(st.raw)}`}
    </p>
    {st && (st.status === 'halted' || st.status === 'error') && <button data-testid="js-box-retry" onClick={() => jsBox.retry(nodeId)} title="같은 글을 상자에 다시 올려 봄(상태는 처음부터)">다시 돌리기</button>}
    {!approved ? <button data-testid="js-box-approve" onClick={() => jsBox.approve(source)} title="AI가 썼거나 다른 데서 온 글이에요. 읽어 보고 누르면 이 값이 작품(소리·그림·바깥 프로그램)으로 나가요. 이 앱을 다시 열면 다시 물어요.">읽어 봤어요 — 이 코드 쓰기</button>
      : source !== JS_BOX_START && <button data-testid="js-box-revoke" onClick={() => jsBox.revoke(source)} title="값을 다시 0으로(상자 안에서는 계속 돎)">다시 막기</button>}
  </div>
}
