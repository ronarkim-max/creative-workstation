/** SCENE-PICK-01(PC 12-04): Blender를 빼고 골랐고 붙인 장면도 없으면 첫 짓기가 빈 3D 장면을 열지 않음(결과 화면이 TD 그림 대신 빈 장면을 보이던 것) */
import { afterEach, expect, it, vi } from 'vitest'
import { aiApps } from './ai-apps-state.ts'

afterEach(() => { aiApps.reset(); vi.restoreAllMocks(); vi.resetModules() })

it('Blender 뺌 → 열지 않음(text null · 여는 함수 안 부름) · 알아서면 엶', async () => {
  const open = vi.fn(async () => ({ ok: false as const, why: '시험' }))
  vi.doMock('./blend-client.ts', () => ({ blendBridge: () => ({ blendImport: () => undefined }), openBlendNode: open, adoptOpened: () => undefined, closeOpenedScene: async () => undefined }))
  vi.doMock('./ai-attach.ts', () => ({ attachedBlend: () => null }))
  const { ensureFirstScene } = await import('./ai-first-scene.ts')
  aiApps.setAuto(false); aiApps.toggle('blender') // music·td·pd·max만
  expect(aiApps.picked()).not.toContain('blender')
  expect(await ensureFirstScene()).toEqual({ text: null })
  expect(open).not.toHaveBeenCalled()
  aiApps.setAuto(true)
  await ensureFirstScene()
  expect(open).toHaveBeenCalledTimes(1)
})
