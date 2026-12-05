/**
 * CW-903 공통 숫자 칸(jsdom): 11-22 넓힘 — 한계 없는 값(Mapping 범위)과 막지 않는 조절 범위(TD·Blender·Max가 선언한 슬라이더 범위)도 같은 뜻.
 * 치는 동안 초안 · Enter = 반영 · Esc = 취소 · 숫자 아님 = 반영 안 하고 이유 · 화살표 한 칸 · 조절 범위 밖 = 반영하되 알림(막지 않음).
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NumberField } from './number-field.tsx'

const type = (el: HTMLElement, text: string, key = 'Enter') => { fireEvent.change(el, { target: { value: text } }); fireEvent.keyDown(el, { key }) }

describe('CW-903 NumberField', () => {
  it('한계 없음(min·max 비움): 음수·큰 값도 반영 · 숫자 아님은 이유 · Esc 취소 · 화살표는 눈금에 맞추지 않고 0.1씩(snap 끔)', () => {
    const onCommit = vi.fn()
    const { rerender } = render(<NumberField label="Mapping x inMin" value={0.2} step={0.1} snap={false} onCommit={onCommit} />)
    const el = screen.getByRole('spinbutton', { name: 'Mapping x inMin' })
    expect(el.getAttribute('aria-valuemin')).toBeNull(); expect(el.getAttribute('aria-valuemax')).toBeNull()
    type(el, '-1500'); expect(onCommit).toHaveBeenLastCalledWith(-1500)
    type(el, 'abc'); expect(onCommit).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('number-field-why').textContent).toBe('Mapping x inMin: 숫자가 아니에요 — 그대로 0.2')
    type(el, '7', 'Escape'); expect(onCommit).toHaveBeenCalledTimes(1); expect((el as HTMLInputElement).value).toBe('0.2')
    rerender(<NumberField label="Mapping x inMin" value={0.37} step={0.1} snap={false} onCommit={onCommit} />)
    fireEvent.keyDown(el, { key: 'ArrowUp' }); expect(onCommit).toHaveBeenLastCalledWith(0.47)
    fireEvent.keyDown(el, { key: 'ArrowDown', shiftKey: true }); expect(onCommit).toHaveBeenLastCalledWith(-0.63)
  })
  it('막지 않는 조절 범위(soft): 밖이어도 반영하고 알림(aria-invalid 아님) · 안이면 알림 없음 · 칸 제목에 범위', () => {
    const onCommit = vi.fn()
    render(<NumberField label="Amount 값" value={0.5} step={0.1} snap={false} soft={[0, 1]} softWhat="TD가 정한 조절 범위" onCommit={onCommit} />)
    const el = screen.getByRole('spinbutton', { name: 'Amount 값' })
    expect(el.getAttribute('title')).toBe('TD가 정한 조절 범위 0~1 (막지 않음)')
    type(el, '3'); expect(onCommit).toHaveBeenLastCalledWith(3)
    expect(screen.getByTestId('number-field-hint').textContent).toBe('Amount 값: TD가 정한 조절 범위 0~1 밖이에요 — 막지 않고 3(으)로 보냈어요')
    expect(el.getAttribute('aria-invalid')).toBeNull()
    type(el, '0.25'); expect(onCommit).toHaveBeenLastCalledWith(0.25); expect(screen.queryByTestId('number-field-hint')).toBeNull()
  })
  it('정해진 한계(기존 뜻 그대로): 한쪽만 있으면 그쪽만 말함', () => {
    const onCommit = vi.fn()
    render(<NumberField label="길이" value={4} min={1} integer onCommit={onCommit} />)
    const el = screen.getByRole('spinbutton', { name: '길이' })
    type(el, '0'); expect(onCommit).not.toHaveBeenCalled()
    expect(screen.getByTestId('number-field-why').textContent).toBe('길이: 1 이상이어야 해요 — 그대로 4')
    expect(el.getAttribute('aria-invalid')).toBe('true')
  })
})
