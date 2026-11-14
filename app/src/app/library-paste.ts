import { buildAssembly, buildFragmentPaste, type AssemblyChoice, type FragmentEdits } from '../loop/cut.ts'
import { buildMotionPlug, plugTargets, type PlugSettings } from '../loop/fragment.ts'
import type { LibraryItem } from '../loop/library.ts'
import { buildRulePaste, buildScenePaste } from '../loop/paste.ts'
import type { DocumentStore, WorkspaceStore } from '../model/history.ts'
import { transaction } from './editing.ts'
import { pendingStateNote } from './fragment-state-feedback.ts'
import type { createFragmentStateHistory } from './fragment-state-history.ts'

/**
 * 라이브러리 항목을 지금 작품에 넣는 다섯 가지(꽂기 · 규칙 붙이기 · 고친 조각 붙이기 · 붙이고 잇기 · 장면 붙이기) — App.tsx에서 옮김(STRUCT-WIRING-01, 동작 그대로).
 * 모두 같은 모양: 조절 중이면 거절 → loop의 build*가 명령을 만듦 → 한 거래로 넣음(실행 취소 한 번) → 고른 것·알림.
 * 새 "라이브러리 → 작품" 동작은 App.tsx가 아니라 여기에 더한다.
 */
export function libraryPaste({ store, workspace, fragmentStates, notify, setError, showSplit }: {
  store: DocumentStore; workspace: WorkspaceStore; fragmentStates: ReturnType<typeof createFragmentStateHistory>
  notify: (text: string) => void; setError: (message: string) => void; showSplit: () => void
}) {
  /** 라이브러리 항목의 움직이는 방식을 3D 물체에 꽂는다 (없으면 만든다). 한 번 = Undo 1단계. */
  const plug = (item: LibraryItem, settings?: Partial<PlugSettings>, how = '', targetId?: string) => {
    try {
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 꽂아 주세요.')
      const plan = buildMotionPlug(store.getSnapshot().document, item, { fragment: `frag-${crypto.randomUUID()}`, shape: `shape-${crypto.randomUUID()}`, edge: `edge-${crypto.randomUUID()}` }, targetId, settings)
      const target = targetId ? plugTargets(store.getSnapshot().document).find(t => t.id === targetId) : undefined
      const r = store.dispatch(transaction(plan.ops, target ? `움직임 꽂기 → ${target.label}` : '움직임 꽂기'))
      if (!r.ok) throw Error(r.error.message)
      notify(`꽂았어요${how} · ${target?.kind === 'particles' ? `입자 빠르기가` : target?.kind === 'sound' ? '소리 FM 세기가("소리 켜기"로 실제로 들어 볼 수 있어요)' : '3D 물체가'} "${item.name}"처럼 움직여요 (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '꽂을 수 없습니다.') }
  }
  /** 뜯은 규칙 붙이기: 그 물체를 만들던 실제 그래프 부분을 지금 작품에 새 노드·연결로(한 번 = 실행 취소 1번). 결과에 잇는 건 사람이. */
  const pasteRule = (item: LibraryItem) => {
    try {
      if (!item.object) throw Error('이 항목에는 뜯은 규칙이 없어요(시간 통째로 잡은 것).')
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 붙여 주세요.')
      const plan = buildRulePaste(store.getSnapshot().document, item.object.ruleJson, crypto.randomUUID().slice(0, 8))
      const r = store.dispatch(transaction(plan.ops, `규칙 붙이기: ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`붙일 수 없어요: ${r.error.message}`)
      workspace.setSelection(plan.ids.slice(0, 1))
      notify(`규칙을 붙였어요 · 노드 ${plan.ids.length}개 · 결과에 이으려면 구조에서 연결하세요 (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '붙일 수 없어요.') }
  }
  /** PD-04/05: 작업대에서 고친 조각을 지금 작품에 붙이기(실행 취소 한 번) + 담은 상태는 붙인 노드가 돌기 시작하면 넣음 */
  const pasteFragment = (item: LibraryItem, edits: FragmentEdits) => {
    try {
      if (!item.object) throw Error('이 항목에는 뜯은 조각이 없어요.')
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 붙여 주세요.')
      const plan = buildFragmentPaste(store.getSnapshot().document, item.object.ruleJson, edits, crypto.randomUUID().slice(0, 8), item.object.state ?? [], { closure: item.object.closure ?? { sockets: [] } })
      const r = store.dispatch(transaction(plan.ops, `조각 붙이기(고친 대로): ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`붙일 수 없어요: ${r.error.message}`)
      fragmentStates.insert(store, r.entry, plan.stateFor)
      workspace.setSelection(plan.ids.slice(0, 1))
      const fixed = plan.ops.filter((o) => o.type === 'node.add' && String((o.args.node as { id: string }).id).startsWith('frag-const-')).length
      notify(`고친 조각을 붙였어요 · 노드 ${plan.ids.length}개${fixed ? ` · 잘린 입력 ${fixed}개는 작업대에서 넣은 고정 값으로` : ''}${plan.stateFor.size ? ` · ${pendingStateNote(plan.stateFor.size)}` : ''} · 결과·다른 매체에 이으려면 구조에서 연결하세요 (Ctrl+Z로 되돌리기)`)
      showSplit()
    } catch (e) { setError(e instanceof Error ? e.message : '붙일 수 없어요.') }
  }
  /** PD-05: 고친 조각을 붙이고 지금 작품의 다른 대상·매체에 바로 잇기(실행 취소 한 번) */
  const assembleFragment = (item: LibraryItem, edits: FragmentEdits, choice: AssemblyChoice) => {
    try {
      if (!item.object) throw Error('이 항목에는 뜯은 조각이 없어요.')
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 이어 주세요.')
      const a = buildAssembly(store.getSnapshot().document, item.object.ruleJson, edits, item.object.closure ?? { sockets: [] }, choice, crypto.randomUUID().slice(0, 8), item.object.state ?? [])
      const r = store.dispatch(transaction(a.ops, `조각 다시 잇기: ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`이을 수 없어요: ${r.error.message}`)
      fragmentStates.insert(store, r.entry, a.stateFor)
      workspace.setSelection(a.ids.slice(0, 1))
      notify(`조각을 붙이고 이었어요 · 노드 ${a.ids.length}개 · 연결 ${Object.keys(choice.sockets ?? {}).length + Object.keys(choice.outlets ?? {}).length}개${a.stateFor.size ? ` · ${pendingStateNote(a.stateFor.size)}` : ''} (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '이을 수 없어요.') }
  }
  /** 장면 그대로 붙이기: 잡은 순간 작품 전체(결과 출력 노드 빼고)를 자리·연결 그대로 새 노드로(실행 취소 1번). 결과에 잇는 건 사람이. */
  const pasteScene = (item: LibraryItem) => {
    try {
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 붙여 주세요.')
      const plan = buildScenePaste(store.getSnapshot().document, item.record.projectJson, crypto.randomUUID().slice(0, 8))
      const r = store.dispatch(transaction(plan.ops, `장면 붙이기: ${item.name}`.slice(0, 120)))
      if (!r.ok) throw Error(`붙일 수 없어요: ${r.error.message}`)
      workspace.setSelection(plan.ids.slice(0, 1))
      notify(`잡은 순간의 장면을 붙였어요 · 노드 ${plan.ids.length}개(결과 출력은 지금 작품 것 하나) · 결과에 이으려면 구조에서 연결하세요 (Ctrl+Z로 되돌리기)`)
    } catch (e) { setError(e instanceof Error ? e.message : '붙일 수 없어요.') }
  }
  return { plug, pasteRule, pasteFragment, assembleFragment, pasteScene }
}
