import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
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
