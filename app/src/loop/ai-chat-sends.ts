/**
 * AI-MAX-LINK-01(PC 실측 11-22 13:25 — 'Claude와 대화'로 Max에 잔향 패치를 지었는데 Claude가 밝힌 빈칸: "결정 면적이 Max로 자동으로 들어오지 않음(숫자 상자를 직접)"
 * · "박이 같은 주기일 뿐 위상까지 맞물린 건 아님(metro)"). 사용자 "코드로"(사전 승인 11-22 00:55 — 있는 기능을 AI가 못 쓴 결함).
 * 원인(코드): 대화의 답 검사는 ① 부를 때 찍어 둔 Max 구조로 send를 검사해서, Claude가 그 부름 안에 MCP로 지은 숫자 상자(/max/cwai_…)는 '없는 자리'였고
 * ② Max로 보내기를 늘 실행 안 하는 제안으로만 두었다(첫 짓기는 그물 보내기 노드로 — runMaxSends). ③ 대화 지시문은 그 길을 알리지 않았다.
 * 고침: 대화의 답 검사 = 검사하는 그 순간의 바깥 구조(worldNow) + Max가 이어져 있으면 첫 짓기와 같은 보내기 노드 변환. 적용은 대화의 규칙 그대로
 * (노드를 더하는 변경 = 'AI 적용' 설정대로 — 기본은 먼저 보여 주고 물음 · 실행 취소 한 칸). 순수(화면·다리 없음 — 바깥 구조는 넘겨받은 읽기 함수로).
 */
import type { CommandState } from '../model/commands.ts'
import type { PlanOutcome } from './ai-plan.ts'
import { planWorld, type WorldInputs } from './ai-world.ts'
import { runMaxSends } from './ai-xbuild-must.ts'

/** 대화의 답 검사(planWithRepair의 parse). world = 검사할 때마다 다시 읽는 바깥 구조 */
export function chatParse(world: () => WorldInputs) {
  return (raw: string, b: CommandState, makeId?: () => string): PlanOutcome => {
    const w = world(), o = planWorld(raw, b, w, makeId)
    if (!o.ok || !w.max) return o
    const r = runMaxSends(o, raw, b, makeId)
    // 대화에서는 보여 주고 물을 수도 있어서 '실행'이라고 미리 말하지 않음(적용되면 그때부터 보냄)
    return { ...r, summary: r.summary.replace(/Max로 보내기 (\d+)개 실행\(그물 — 실행 취소 한 칸\)/, 'Max로 계속 보내기 $1개(그물 보내기 노드 — 적용되면 보냄 · 실행 취소 한 칸)') }
  }
}

/** 대화 지시문에 붙이는 Max 줄(Max 다리가 이어져 있을 때만 — 토큰 아낌) */
export const CHAT_MAX_LINE = '- Max values from the work: build a number box in our Max patch with the max_* tools (flonum, varname cwai_<name>), then put {"send": {"from": "<app node>.<out port>", "app": "max", "path": "/max/cwai_<name>", "par": "value", "why": "<short>"}} in steps — the app then keeps sending that computed value into the box (a send node in the work; one undo). Only values the app computes can go (expr, oscillators, 3D form, particles); the in-app Blender measured area cannot reach Max yet — say so instead of claiming it.'
