// 11-19 PC 실측: 카드 글이 길고 파이썬 오류 조각·해시 이름이 섞였음 — 짧은 이름·짧은 오류 줄
import { describe, expect, it } from 'vitest'
import { shortSceneName } from './ai-first-scene.ts'
import { shortError } from './ai-xbuild-run.ts'

describe('카드 짧은 글', () => {
  it('해시 장면 이름 대신 짧은 이름', () => {
    expect(shortSceneName('C:\\x\\3f1c9a0b2d4e5f60718293a4b5c6d7e8f9a0b1c2.blend', 'solarpunk')).toBe('solarpunk 사본')
    expect(shortSceneName('C:\\x\\3f1c9a0b2d4e5f60718293a4b5c6d7e8.blend')).toBe('3D 장면 사본')
    expect(shortSceneName('/w/tree.blend')).toBe('tree')
    expect(shortSceneName('z'.repeat(50) + '.blend').length).toBe(32)
  })
  it('허브 오류: traceback·경로를 빼고 마지막 줄만', () => {
    const e = 'Traceback (most recent call last):\n  File "C:\\Users\\u\\pd-mcp-server\\.venv\\Lib\\site.py", line 3\nModuleNotFoundError: No module named mcp'
    const t = shortError(e)
    expect(t).toBe('ModuleNotFoundError: No module named mcp')
    expect(shortError('  File "C:\\Users\\u\\pd-mcp-server\\.venv\\Lib')).toBe('오류')
    expect(shortError('spawn C:\\Users\\u\\uv.exe ENOENT')).toBe('spawn … ENOENT')
  })
})
