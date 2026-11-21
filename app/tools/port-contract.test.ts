// I119-B 포트 계약 — 표의 칸을 어댑터 원본 글과 대조(원본이 바뀌면 실패). 지원 수준을 부풀리지 않았는지 본다.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PORT_CONTRACT } from '../src/loop/port-contract.ts'
import { ADAPTER_CAPS } from '../src/loop/adapter-caps.ts'

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8')

describe('I119-B 포트 계약(adapter-caps 확장) — 원본 대조', () => {
  it('쓰기 칸은 adapter-caps 쓰기 길과 같음', () => {
    for (const p of Object.keys(ADAPTER_CAPS) as (keyof typeof ADAPTER_CAPS)[]) expect(PORT_CONTRACT[p].write).toBe(ADAPTER_CAPS[p].write !== null)
  })
  it("TD·Blender 다리 쓰기는 '보냄'만 답함 → confirm readback(적용했다고 말하지 않음)", () => {
    expect(src('desktop/connections-td.cjs')).toMatch(/set: \{ path, par, value \} \}\) \? 'sent' : 'not-connected'/)
    expect(src('desktop/connections-blender.cjs')).toMatch(/set: \{ path, par, value \} \}\) \? 'sent' : 'not-connected'/)
    for (const p of ['td-par', 'blender', 'max', 'ableton'] as const) expect(PORT_CONTRACT[p].confirm).toBe('readback')
  })
  it("시퀀서 OSC는 'streamed-unconfirmed'(보내고 끝) · 타임태그 없음 → confirm none · schedule false", () => {
    const s = src('desktop/connections-seq.cjs')
    expect(s).toContain("status: 'streamed-unconfirmed'")
    expect(s).not.toMatch(/#bundle/) // OSC 번들(타임태그)을 만들지 않음
    expect(PORT_CONTRACT['seq-osc']).toMatchObject({ confirm: 'none', schedule: false })
  })
  it('내장 Blender: 사이드카가 되읽기(readback)와 소켓 identifier를 줌 → reply · socket-identifier', () => {
    const s = src('integrations/blender_sidecar.py')
    expect(s).toContain("'readback': readback")
    expect(s).toContain("'id': str(it.identifier)")
    expect(PORT_CONTRACT['embedded-blender-gn']).toMatchObject({ confirm: 'reply', stableId: 'socket-identifier' })
  })
  it('예약(수신 쪽에서 그 시각에 적용)이 확인된 대상은 아직 없음 — 모두 false', () => {
    expect(Object.values(PORT_CONTRACT).every((c) => c.schedule === false)).toBe(true)
  })
})
