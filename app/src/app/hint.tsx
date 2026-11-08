/**
 * PD-11 짧은 도움말(툴팁) — React Aria Components(Adobe, Apache-2.0)의 TooltipTrigger·Tooltip·Focusable.
 * 마우스를 잠깐 올리거나 키보드로 초점이 가면 뜨고, Esc·떠나면 닫힘(접근성 규칙은 React Aria가 지킴).
 * 우리 식: 재질 배경 · 12px 글 · 단축키는 고정폭. 안의 단추는 그대로(이름·역할 바뀌지 않음).
 */
import type { DOMAttributes, ReactElement } from 'react'
import { Focusable, Tooltip, TooltipTrigger } from 'react-aria-components'

export function Hint({ text, children }: { text: string; children: ReactElement<DOMAttributes<HTMLElement>, string> }) {
  return <TooltipTrigger delay={450} closeDelay={60}>
    <Focusable>{children}</Focusable>
    <Tooltip className="hint-tooltip" offset={8} placement="bottom">{text}</Tooltip>
  </TooltipTrigger>
}
