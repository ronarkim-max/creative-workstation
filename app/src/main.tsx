import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// PD-11: 글꼴은 앱에 넣어 설치 없이 동작(둘 다 SIL OFL). UI = Pretendard Variable(필요한 글자 조각만 불러오는 dynamic subset), 숫자·이름표 = JetBrains Mono.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import './index.css'
import { App } from './app/App.tsx'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('#root 요소를 찾을 수 없습니다. index.html을 확인하세요.')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
