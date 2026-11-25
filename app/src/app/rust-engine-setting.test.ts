// RUST-ON-01 설정 한 줄: 기본 켬 · 이 컴퓨터에 기억(작품과 따로) · 줄 글이 지금 판(Rust wasm / JS(꺼 둠) / JS로 되돌아감 — 까닭) · 두 판 결과 비교 손잡이.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { PARTICLES_RS, setParticlesRsFactory } from '../loop/particles-rs.ts'
import { PUSH_RS, setPushRsFactory } from '../loop/push-rs.ts'
import { rustCompare, rustEngine, useRustEngineCommand } from './rust-engine-setting.ts'

afterEach(() => { rustEngine.set(true); setParticlesRsFactory(null); setPushRsFactory(null); localStorage.removeItem('cw.rustEngine.v1') })

describe('RUST-ON-01 Rust 계산 설정 한 줄', () => {
  it('기본 켬 · 줄 글이 Rust wasm(입자·밀어내기) · 누르면 끔 → JS(꺼 둠) · 이 컴퓨터에 기억 · 다시 누르면 켬', () => {
    expect(rustEngine.get()).toBe(true); expect(PARTICLES_RS.on).toBe(true); expect(PUSH_RS.on).toBe(true)
    const { result } = renderHook(() => useRustEngineCommand(null))
    expect(result.current.group).toBe('설정')
    expect(result.current.label).toMatch(/^Rust 계산 켜짐 — 입자: Rust wasm · 밀어내기\(CPU 길\): Rust wasm · 누르면 끄기/)
    act(() => result.current.run())
    expect(PARTICLES_RS.on).toBe(false); expect(PUSH_RS.on).toBe(false)
    expect(result.current.label).toMatch(/^Rust 계산 꺼짐 — 입자: JS\(꺼 둠\) · 밀어내기\(CPU 길\): JS\(꺼 둠\) · 누르면 켜기/)
    expect(JSON.parse(localStorage.getItem('cw.rustEngine.v1')!)).toEqual({ on: false })
    act(() => result.current.run())
    expect(PARTICLES_RS.on).toBe(true); expect(JSON.parse(localStorage.getItem('cw.rustEngine.v1')!)).toEqual({ on: true })
  })

  it('저장된 끔을 다음 실행에 읽음(모듈을 새로 올림)', async () => {
    localStorage.setItem('cw.rustEngine.v1', JSON.stringify({ on: false }))
    vi.resetModules()
    const m = await import('./rust-engine-setting.ts'), pr = await import('../loop/particles-rs.ts')
    expect(m.rustEngine.get()).toBe(false); expect(pr.PARTICLES_RS.on).toBe(false)
    localStorage.removeItem('cw.rustEngine.v1')
  })

  it('wasm을 못 쓰면 줄 글이 "JS로 되돌아감 — 까닭"(설정은 켬 그대로)', () => {
    setParticlesRsFactory(() => { throw new Error('인스턴스 실패') })
    // 만들 때 실패 → 되돌아감
    rustCompare(2)
    const d = rustEngine.describe()
    expect(d.on).toBe(true); expect(d.particles).toMatch(/^JS로 되돌아감 — wasm 판을 못 만듦: 인스턴스 실패/); expect(d.push).toBe('Rust wasm')
  })

  it('두 판 비교 손잡이: 같은 입력이면 Rust 판과 JS 판의 정렬도 흐름·입자 지문·밀어내기 지문이 같음 · 설정은 그대로', () => {
    const r = rustCompare(60)
    expect(r.rs.impl).toBe('rs'); expect(r.rs.bigImpl).toBe('rs'); expect(r.js.impl).toBe('js')
    expect(r.same).toBe(true)
    expect(PARTICLES_RS.on).toBe(true)
  })
})
