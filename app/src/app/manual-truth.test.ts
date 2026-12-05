// CW-008 문서 진실성: 매뉴얼이 지금 실제로 되는 것보다 적게도, 많게도 말하지 않는다.
import { describe, expect, it } from 'vitest'
import { MANUAL } from './manual-data'
import { CATALOG } from '../loop/templates.ts'
import { BLEND_LABEL, BLEND_MODES } from '../model/image-layers.ts'
import { MAX_ITEMS } from '../loop/library.ts'
import { MAXPAT_WRITE_ENABLED } from '../loop/maxpat-capability.ts'
import { parseExpr } from '../model/expr.ts'

const byId = (id: string) => MANUAL.find((e) => e.id === id)!.body

describe('CW-008 매뉴얼 진실성', () => {
  it('노드 편집: 소리·조절 노드는 실제 소리 계산에 쓰임 · MOCK-REMOVE-01: Mock이라는 말이 없고 잡음은 정해진 식이라고 말함', () => {
    const body = byId('nodes')
    expect(body).not.toContain('실행하지 않습니다')
    expect(body).toContain('실제 소리')
    expect(body).not.toMatch(/mock/i); expect(body).toContain('정해진 식')
  })
  it('결과 보기: 실제 소리는 "소리 켜기" 뒤 · 그릴 것이 없으면 비워 둠(가짜 그림 없음 — MOCK-REMOVE-01)', () => {
    expect(byId('result')).toContain('실제 소리(Web Audio)')
    expect(byId('result')).not.toMatch(/mock/i); expect(byId('result')).toContain('가짜 그림 없음')
    expect(MANUAL.map((e) => e.body).join(' ')).not.toMatch(/\bmock\b/i)
  })
  // ---- R1~R4에서 늘어난 기능(2026-11-14 대조): 매뉴얼의 말이 코드의 상수·글과 맞는지
  it('노드 편집: 실제로 계산되는 종류(입자·3D 형태·발진기·식·식 소리·식 그림·자유 코드)를 말하고, "나머지는 Mock"이라고 뭉뚱그리지 않는다', () => {
    const body = byId('nodes')
    for (const w of ['실제 입자 시뮬레이션', '3D 형태', '결합 발진기', '식 소리', '식 그림', '자유 코드']) expect(body, w).toContain(w)
    expect(body).not.toContain('나머지(입자 등)는 Mock')
    // 그 종류들이 실제로 추가할 수 있는 노드 목록에 있다
    const labels = CATALOG.map(([, label]) => label).join(' | ')
    for (const w of ['입자 시뮬레이션(실제)', '식(글로 쓴 규칙)', '식 소리', '식 그림', '자유 코드', '결합 발진기', '형태(실제 표면 계산']) expect(labels, w).toContain(w)
  })
  it('글로 쓴 규칙: 식 그림은 레이어처럼 여러 장(상한 없음 · 매뉴얼의 합치는 방식 = 코드의 방식 목록 · IMAGE-LAYERS-01) · u·v는 그림 식에서만(다른 식에서는 이름으로 못 씀) · 자유 코드는 읽고 누른 글만', () => {
    const body = byId('code')
    expect(body).toContain('식 그림은 레이어처럼 여러 장'); expect(body).not.toContain('한 화면에 식 그림은 한 장')
    for (const m of BLEND_MODES) expect(body, m).toContain(BLEND_LABEL[m])
    expect(parseExpr('u + v', { picture: true }).ok).toBe(true); expect(parseExpr('u + v').ok).toBe(false); expect(body).toContain('식 그림에서만 u(가로)·v(세로)')
    expect(body).toContain('안 본 글의 값은 0'); expect(body).toContain('앱을 다시 열면 다시 묻습니다')
  })
  it('라이브러리·실행 취소: 매뉴얼의 숫자가 코드의 상한과 같다', () => {
    expect(byId('library')).toContain(`${MAX_ITEMS}개까지`)
  })
  it('없는 것을 있다고 하지 않는다: Max 파일은 조각 담기·내보내기·원본 고치기가 아직 없다고 말하고(원본 쓰기 스위치는 꺼져 있음), 비교가 실제 Max 값이 아니라고 말한다', () => {
    const body = byId('maxfile')
    expect(MAXPAT_WRITE_ENABLED).toBe(false)
    expect(body).toContain('아직 없습니다'); expect(body).toContain('실제 Max에서 잰 값이 아닙니다'); expect(body).toContain('읽기만')
  })
  it('조각 작업대·도구·AI: 기록 재현과 다시 계산을 구분하고, 도구는 역할로 찾으며, 모의 제안은 실제 AI가 아니라고 말한다', () => {
    expect(byId('bench')).toContain('다시 실행하지 않고'); expect(byId('bench')).toContain('안 본 글은 0')
    expect(byId('tools')).toContain('역할(종류·포트·값)'); expect(byId('tools')).toContain('쓰지 않습니다')
    expect(byId('ai')).toContain('실제 AI가 아닙니다'); expect(byId('ai')).not.toContain('로컬 Qwen 모델이 만든')
  })
  it('모든 항목이 목차에 있고 id가 겹치지 않는다', () => {
    const ids = MANUAL.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ['code', 'bench', 'tools', 'maxfile']) expect(ids).toContain(id)
  })
})
