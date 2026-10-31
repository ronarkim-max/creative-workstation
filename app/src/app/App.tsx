import { StackCheckCanvas } from './StackCheckCanvas.tsx'

/**
 * UI-001-T01 앱 셸.
 *
 * ASSUMPTION(T01): 이 화면 구성은 실행·빌드·테스트 기반을 검증하기 위한 임시 셸이다.
 * Result View / Structure View / Inspector 배치는 UI-001-T03 이후 별도 Task에서 설계한다.
 */
export function App() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1 className="app-title">Creative Workstation</h1>
        <span className="app-subtitle">UI Prototype v0</span>
        <span
          className="mock-badge"
          role="status"
          title="실제 DSP·GPU 엔진과 AI 모델은 연결되어 있지 않습니다."
        >
          MOCK · 엔진/AI 미연결
        </span>
      </header>
      <main className="app-main" aria-label="작업 영역">
        <StackCheckCanvas />
      </main>
    </div>
  )
}
