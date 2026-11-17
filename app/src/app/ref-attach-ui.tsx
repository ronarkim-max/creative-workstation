/**
 * REF-ATTACH-01(#111) 갈래 A — 시작 카드의 '참고 자료 추가'(파일 고르기 + 끌어 놓기, 여러 개) · 첨부 목록 · 빼기 · 다시 읽기 · 빠지는 자료 확인.
 * 상태 기계는 loop/ref-attach.ts. 분석기는 ref-analyze-port.ts(갈래 B가 합칠 때 바꿈).
 * - 항목마다 AbortController: 빼거나 모두 비우면 진행 중 분석을 끊고, 늦은 결과는 (id, 세대)가 안 맞아 버려짐 — 다른 요청에 섞이지 않음.
 * - 화면이 사라지면(작품을 시작해 시작 카드가 닫힘) 남은 분석을 모두 끊음.
 */
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { addRefs, clearRefs, emptyRefList, mb, refTitle, removeRef, replaceRefStatus, retryRef, setRefStatus, statusText, usableRefs, type RefItem, type RefList } from '../loop/ref-attach.ts'
import { spansFor, spansMissing } from '../loop/ref-directives.ts'
import type { AnalyzedRef } from '../loop/ref-evidence.ts'
import { ANALYZER, type RefAnalyzer } from './ref-analyze-port.ts'

/** 받는 파일 형식(파일 고르기 창의 거르개 — 끌어 놓기는 무엇이든 받고 목록에서 '쓸 수 없음'으로 알림) */
const REF_ACCEPT = 'image/*,video/*,.cw.json,.json,.maxpat,.maxhelp,.amxd,.toe,.tox,.blend'

export function useRefAttach(analyze: RefAnalyzer = ANALYZER) {
  const [list, setList] = useState<RefList>(emptyRefList)
  // listRef가 진실: 바꿀 때마다 같이 고침(렌더 뒤 효과로 listRef = list를 하면 그사이 들어온 분석 결과를 옛 목록으로 덮어 결과가 사라짐 — e2e에서 '읽는 중'에 멈추던 것)
  const listRef = useRef(list)
  const files = useRef(new Map<string, File>()), ctrl = useRef(new Map<string, AbortController>())
  const run = useCallback((it: RefItem) => {
    const f = files.current.get(it.attachment.id); if (!f) return
    ctrl.current.get(it.attachment.id)?.abort()
    const c = new AbortController(); ctrl.current.set(it.attachment.id, c)
    const gen = it.gen
    analyze(f, it.attachment, c.signal)
      .catch((e: unknown) => ({ state: 'failed' as const, why: e instanceof Error ? (e.name === 'AbortError' ? '취소됨' : e.message) : String(e) }))
      .then((status) => { if (c.signal.aborted) return; const n = setRefStatus(listRef.current, it.attachment.id, gen, status); listRef.current = n; setList(n) })
  }, [analyze])
  const add = useCallback((incoming: readonly File[]) => {
    if (!incoming.length) return
    const { list: next, added } = addRefs(listRef.current, incoming)
    next.items.slice(-incoming.length).forEach((it, i) => files.current.set(it.attachment.id, incoming[i]!))
    listRef.current = next; setList(next)
    for (const it of added) run(it)
  }, [run])
  const remove = useCallback((id: string) => { ctrl.current.get(id)?.abort(); ctrl.current.delete(id); files.current.delete(id); const n = removeRef(listRef.current, id); listRef.current = n; setList(n) }, [])
  const retry = useCallback((id: string) => { const r = retryRef(listRef.current, id); if (!r.item) return; listRef.current = r.list; setList(r.list); run(r.item) }, [run])
  const clear = useCallback(() => { for (const c of ctrl.current.values()) c.abort(); ctrl.current.clear(); files.current.clear(); const n = clearRefs(listRef.current); listRef.current = n; setList(n) }, [])
  // C: 분석은 붙일 때 돌고 구간("영상 4~10초")은 프롬프트에서 나중에 정해짐 → 만들 때 지시를 읽어, 아직 그 구간 근거가 없는 자료만 구간을 주고 다시 읽음.
  // (목록 세대, 항목 세대)가 그대로일 때만 바꿈 — 그사이 빼기·비우기·다시 읽기를 했으면 늦은 결과는 버림. 다시 읽기가 실패하면 원래 근거 그대로(구간 근거 없음 → 계획이 ref-wrong-span으로 알림).
  const forPrompt = useCallback(async (request: string): Promise<AnalyzedRef[]> => {
    const start = listRef.current, use = start.items.filter((x) => x.status.state === 'ok' || x.status.state === 'partial')
    const spans = spansFor(request, use.map((x) => x.attachment))
    const jobs = use.flatMap((it) => { const miss = spansMissing(it.status, spans.get(it.attachment.id) ?? []); const f = files.current.get(it.attachment.id); return miss.length && f ? [{ it, f, want: spans.get(it.attachment.id)! }] : [] })
    await Promise.all(jobs.map(async ({ it, f, want }) => {
      const key = `${it.attachment.id}:spans`, c = new AbortController(); ctrl.current.get(key)?.abort(); ctrl.current.set(key, c)
      try {
        const status = await analyze(f, it.attachment, c.signal, { spans: want })
        if (c.signal.aborted) return
        const n = replaceRefStatus(listRef.current, start.gen, it.attachment.id, it.gen, status); listRef.current = n; setList(n)
      } catch { /* 원래 근거 그대로 */ } finally { if (ctrl.current.get(key) === c) ctrl.current.delete(key) }
    }))
    return usableRefs(listRef.current)
  }, [analyze])
  useEffect(() => () => { for (const c of ctrl.current.values()) c.abort() }, [])
  return { list, add, remove, retry, clear, forPrompt }
}

export type RefAttachState = ReturnType<typeof useRefAttach>

/** 첨부 칸 — 시작 카드 AI 요청란 아래 */
export function RefAttachBox({ refs }: { refs: RefAttachState }) {
  const { list, add, remove, retry, clear } = refs
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]) }
  return <div className={`start-refs${over ? ' over' : ''}`} role="group" aria-label="참고 자료" data-testid="ref-drop"
    onDragOver={(e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={drop}>
    <div className="start-refs-head">
      <button type="button" onClick={() => input.current?.click()}>참고 자료 추가</button>
      <span className="muted">사진·영상·기존 프로젝트(.cw.json·.maxpat·.toe·.blend)를 여러 개 — 끌어 놓아도 돼요 · 원본은 읽기만</span>
      {list.items.length > 1 && <button type="button" onClick={clear}>모두 빼기</button>}
      <input ref={input} type="file" multiple accept={REF_ACCEPT} hidden aria-label="참고 자료 파일 고르기" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = '' }} />
    </div>
    {list.items.length > 0 && <ul aria-label="붙인 참고 자료">{list.items.map((it) =>
      <li key={it.attachment.id} data-state={it.status.state} aria-label={`${refTitle(it.attachment)} ${it.display}`}>
        <b>{refTitle(it.attachment)}</b> <span>{it.display}</span> <span className="muted">{mb(it.attachment.bytes)}</span>
        <span className="ref-status" role={it.status.state === 'failed' || it.status.state === 'unsupported' ? 'alert' : undefined}>{statusText(it.status)}</span>
        {(it.status.state === 'failed') && <button type="button" onClick={() => retry(it.attachment.id)} aria-label={`${refTitle(it.attachment)} 다시 읽기`}>다시 읽기</button>}
        <button type="button" onClick={() => remove(it.attachment.id)} aria-label={`${refTitle(it.attachment)} 빼기`}>빼기</button>
      </li>)}</ul>}
    {list.items.length > 0 && <p className="muted">프롬프트에서 "사진 1의 색", "영상 1 0:04–0:10의 움직임", "프로젝트 1의 변조 구조"처럼 자료마다 쓸 부분을 적을 수 있어요.</p>}
  </div>
}
