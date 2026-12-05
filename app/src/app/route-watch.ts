/**
 * FX-19 일부(SURVEY_A_F D-4 · A-03, 사용자 "모두 코드로"): TD 채널 지켜보기 요청을 TD 다리의 받기 규칙에 맞춘다.
 * TD 다리(integrations/touchdesigner_setup.py `_apply_watch`)는 **TD가 마지막으로 보낸 구조에 있는 경로만** 받고 나머지는 빼서 목록을 당긴다.
 * 값(`_watch_message`)은 받은 목록 차례대로 온다 — 앱(route-runner)은 자기가 보낸 목록 차례로 값을 맞춘다. 그래서 전에는
 *  ① TD가 다시 켜져 구조를 보내기 전에 앱이 '이어짐'에서 보낸 요청은 통째로 버려지고, 앱은 목록이 같아 다시 안 보냄 → 값이 영영 안 옴.
 *  ② 앱 목록 앞쪽에 TD 구조에 없는 채널(사람이 지운 CHOP·그림 길 밖 CHOP의 잇기)이 있으면 TD가 당겨 보내 뒤 채널 값이 한 칸씩 밀림
 *     (그물 TD 받기 spin에 엉뚱한 값 또는 없음 → 사건 칸 '못 봄' — PC R2·R5의 증상과 같은 꼴. PC 원인 확정은 PC 확인 순서로).
 * 고침(앱 쪽 — TD 다리는 그대로): 앱이 받은 TD 구조가 있으면 그 안의 경로만 요청한다(다리와 같은 규칙 → 차례가 같음).
 * 구조의 경로가 바뀌어 요청이 달라지면, 그리고 (다시) 이어진 뒤 첫 구조를 받으면 요청을 다시 보낸다.
 * ASSUMPTION ROUTE-WATCH-STRUCT: 앱이 받은 구조와 TD의 '마지막 구조'는 1초 안쪽으로 같다 — 사이에 사라진 경로는 다음 구조에서 다시 맞춰짐.
 */
import type { TdStructure } from '../loop/td-structure.ts'

export interface WatchChannel { path: string; chan: string }
export const WATCH_MAX = 8

/** 보낼 지켜보기 목록: 잇기(base) 먼저, 그다음 그물·미리 보기(extra) · 겹침 없이 · TD 구조를 받았으면 그 안의 경로만 · 앞 8개 */
export function watchRequest(base: readonly WatchChannel[], extra: readonly WatchChannel[], td: TdStructure | null | undefined): WatchChannel[] {
  const paths = td ? new Set(td.ops.map((o) => o.path)) : null
  const out: WatchChannel[] = []
  for (const c of [...base, ...extra]) {
    if (out.some((x) => x.path === c.path && x.chan === c.chan)) continue
    if (paths && !paths.has(c.path)) continue
    out.push(c)
  }
  return out.slice(0, WATCH_MAX)
}

/** TD 다리가 받는 목록(시험·설명용 — 다리 규칙 그대로): 그 구조에 있는 경로만, 빼고 당김 */
export function bridgeAccepts(req: readonly WatchChannel[], snapshotPaths: ReadonlySet<string>): WatchChannel[] {
  return req.slice(0, WATCH_MAX).filter((c) => snapshotPaths.has(c.path))
}
