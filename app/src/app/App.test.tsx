import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App.tsx'

describe('App shell (UI-001-T01)', () => {
  it('앱 제목을 렌더한다', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Creative Workstation' })).toBeInTheDocument()
  })

  it('엔진/AI가 Mock임을 항상 표시한다', () => {
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('MOCK')
  })

  it('임시 스택 확인 캔버스가 작품 데이터가 아님을 표시한다', () => {
    render(<App />)
    expect(screen.getByLabelText('기술 스택 확인 캔버스')).toHaveTextContent('작품 데이터가 아닙니다')
  })
})
