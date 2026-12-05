/** UX-R5-01: 위 막대의 테마 단추(밝은 판 ↔ 어두운 판). 누르면 바로 바뀌고 이 컴퓨터에 기억 */
import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { theme, THEME_LABEL } from './theme.ts'

export function ThemeToggle() {
  const now = useSyncExternalStore(theme.subscribe, theme.get)
  const next = now === 'dark' ? 'light' : 'dark'
  const Icon = now === 'dark' ? Sun : Moon
  return <button className="icon-button theme-toggle" aria-label={`${THEME_LABEL[next]}으로`} title={`${THEME_LABEL[next]}으로 바꾸기 (지금 ${THEME_LABEL[now]})`} onClick={() => theme.toggle()}>
    <Icon aria-hidden="true" size={15} strokeWidth={1.6} />
  </button>
}
