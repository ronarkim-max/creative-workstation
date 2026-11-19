/**
 * 11-19 PC 실측(대응표 정직성): 요청 한 부분이 바깥 앱(Max·TD·Pd·Blender)을 부르는데 그 앱 짓기가 실패·못 지음이어도, 앱 안 노드가 그 몫을
 * 대신 움직이면 대응표에 '확인됨'만 보였다. 앱 이름을 부른 부분은 그 앱이 정말 지어졌는지로 판정하고, 앱 안 대신은 따로 적는다.
 * 판정은 기술 사실만(지었음/못 지음/모름) — 앱 이름 찾기는 요청 글의 낱말(원어·한글)만 본다.
 */
import type { IntentRow } from '../loop/ai-intent.ts'
import { XAPP_NAMES } from '../loop/ai-xbuild.ts'
import type { AppBuilt } from './ai-build-progress.ts'

const APPS = [
  { key: 'max', short: 'Max', re: /(^|[^a-z])max([^a-z]|$)|맥스/i, instead: '소리로' },
  { key: 'td', short: 'TD', re: /touch ?designer|(^|[^a-z])td([^a-z]|$)|터치 ?디자이너/i, instead: '그림으로' },
  { key: 'pd', short: 'Pd', re: /pure ?data|(^|[^a-z])pd([^a-z]|$)|퓨어 ?데이터/i, instead: '소리로' },
  { key: 'blender', short: 'Blender', re: /blender|블렌더/i, instead: '3D로' },
] as const

export interface IntentStatus { ok: boolean; text: string }

/**
 * apps: 카드의 '앱마다 지은 것'(없으면 바깥 짓기를 안 함 = 못 지음). pending: 아직 바깥 앱을 짓기 전(도는 중).
 * scene: 앱 안 Blender 장면을 열었음(첫 짓기 장면) — Blender를 부른 부분은 그것으로 지어진 것으로 봄.
 */
export function intentStatus(row: IntentRow, ctx: { apps?: readonly AppBuilt[]; pending?: boolean; scene?: boolean }): IntentStatus {
  const named = APPS.filter((a) => a.re.test(row.part))
  const inApp = row.ok ? '확인됨' : '안 됨'
  if (!named.length) return { ok: row.ok, text: inApp }
  const state = (a: (typeof APPS)[number]): AppBuilt['status'] | 'pending' => {
    if (ctx.pending) return 'pending'
    const b = ctx.apps?.find((x) => x.app === XAPP_NAMES[a.key])
    if (b) return b.status
    return a.key === 'blender' && ctx.scene ? 'built' : 'skipped'
  }
  const st = named.map((a) => ({ a, s: state(a) }))
  const missing = st.filter((x) => x.s === 'failed' || x.s === 'skipped'), unknown = st.filter((x) => x.s === 'unknown'), pending = st.filter((x) => x.s === 'pending')
  const sub = row.ok ? ` · 앱 안 ${[...new Set(named.map((a) => a.instead))].join('·')} 대신 — 확인됨` : ''
  if (missing.length) return { ok: false, text: `안 됨 — ${missing.map((x) => x.a.short).join('·')} 없음${sub}` }
  if (unknown.length) return { ok: false, text: `모름 — ${unknown.map((x) => x.a.short).join('·')} 됐는지 모름${sub}` }
  if (pending.length) return { ok: false, text: `${inApp}(앱 안) · ${pending.map((x) => x.a.short).join('·')} 짓기 전` }
  return { ok: row.ok, text: inApp }
}
