/**
 * Q-20 "잠깐 꺼 보기"(인터뷰 3라운드 "원인 후보를 하나씩 꺼 보며 확인"): 고른 조절 노드를 실제 소리 계산에서 잠깐 0으로.
 * 작품에는 저장하지 않는다(듣기 설정 — 소리 엔진의 이것만 듣기·잠깐 끄기와 같은 성격). 실행 취소 대상 아님, 다시 누르면 돌아옴.
 * 숨기지 않는다: 결과 화면 소리 표시에 "잠깐 꺼 본 것 N개"가 보인다. 새 작품을 열면 비운다(남의 작품 노드 ID에 남지 않게).
 */
let off: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()
const publish = (next: ReadonlySet<string>) => { off = next; listeners.forEach((f) => f()) }
export const causeProbe = {
  get: () => off,
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
  toggle(id: string) { const next = new Set(off); if (next.has(id)) next.delete(id); else next.add(id); publish(next) },
  clear() { if (off.size) publish(new Set()) },
}
