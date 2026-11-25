import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// PD-11: 글꼴을 앱 안에 넣음(설치·인터넷 없이 Electron에서도) — Pretendard Variable·JetBrains Mono, 둘 다 OFL-1.1
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import './index.css'
import { App } from './app/App.tsx'
import { MusicHost } from './app/music-host.tsx'
import { WorldTimelineHost } from './app/world-timeline.tsx' // WORLD-TIME-01: 월드 타임라인(어느 보기에서나)
import './app/soak-run.ts' // SOAK-01 장시간 구동 기록기(전역 __cwSoak · 데스크톱 CW_SOAK일 때만 스스로 시작 — 화면 없음)
import './app/push-field-run.ts' // #118 CPU↔WebGPU 대조 입구(전역 __cwPushField — 화면 없음)
import './app/theme.ts'
import { installDesktopDownload } from './app/desktop-download.ts'
import './app/theme-r5.css' // UX-R5-01: 맨 마지막(다른 모든 CSS 위)
import './app/ux-r5.css'
import './app/ux-r5b.css' // UX-R5-02 타일·작은 단추·⋯ 칸

installDesktopDownload((window as { creativeConnections?: Parameters<typeof installDesktopDownload>[0] }).creativeConnections) // SAVE-WIN-01

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('#root 요소를 찾을 수 없습니다. index.html을 확인하세요.')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
    <MusicHost />
    <WorldTimelineHost />
  </StrictMode>,
)
