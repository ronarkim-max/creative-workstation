import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ExternalPictureLayer } from './external-picture.tsx'
import { TdStructureView } from './td-structure-view.tsx'
import { BlendLinksPanel } from './blend-links-panel.tsx'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { installFakeBlend } from '../test/fake-blend-sidecar.ts'
import { importBlendScene } from './blend-client.ts'
import { solarpunkExample } from '../loop/solarpunk-example.ts'
import { usableLinks, playMusicOf } from './blend-link-run.ts'
import { isBlendNode } from '../model/blend.ts'

it('retries a busy port, shows refusal in the structure tab and clears it on connection', async () => {
  vi.useFakeTimers()
  let state = (_s: string) => {}
  const start = vi.fn().mockRejectedValueOnce(new Error('listen EADDRINUSE')).mockResolvedValue({})
  window.creativeConnections = { startTdPicture: start, stopTdPicture: async () => ({}), onTdFrame: () => () => {}, onTdPictureState: (f: typeof state) => { state = f; return () => {} } } as never
  try {
    const page = render(<><ExternalPictureLayer which="td" layer={{ visible: true, z: 1, blend: 'normal', opacity: 1, clearEdges: false }}/><TdStructureView /></>)
    await act(async () => {})
    expect(page.container.textContent).toContain('자동으로 다시 연결')
    expect(page.container.textContent).not.toContain('EADDRINUSE')
    await act(async () => { await vi.advanceTimersByTimeAsync(2100) })
    expect(start).toHaveBeenCalledTimes(2)
    act(() => state('refused:old-script'))
    expect(screen.getByRole('region', { name: 'TouchDesigner 구조' })).toHaveTextContent('옛것')
    act(() => state('connected'))
    expect(screen.getByRole('region', { name: 'TouchDesigner 구조' })).not.toHaveTextContent('옛것')
    page.unmount()
  } finally { vi.useRealTimers(); delete window.creativeConnections }
})

it('authors both directions starting from an unlinked imported scene and undoes them', async () => {
  installFakeBlend()
  const store = createDocumentStore(createSeedProject())
  let id = 0
  const example = solarpunkExample((p) => p + ++id)
  const r = await importBlendScene(store, undefined, { prepare: () => [{ type: 'music.set', args: { music: example.music } }] })
  if (r.ok !== true) throw Error('import failed')
  const view = () => <BlendLinksPanel project={store.getSnapshot().document} store={store} />
  const page = render(view())
  fireEvent.click(screen.getByRole('button', { name: '박 → 3D 잇기' })); page.rerender(view())
  const chance = screen.getByLabelText('박마다 연결될 확률 (%)')
  fireEvent.change(chance, { target: { value: '50' } }); fireEvent.blur(chance); page.rerender(view())
  const fade = screen.getByLabelText('연결 강도가 최대가 될 때까지 (박)')
  fireEvent.change(fade, { target: { value: '4' } }); fireEvent.blur(fade); page.rerender(view())
  fireEvent.click(screen.getByRole('button', { name: '3D → 음악 잇기' })); page.rerender(view())
  const project = store.getSnapshot().document, node = project.composition.nodes[r.nodeId]
  if (!isBlendNode(node)) throw Error('no node')
  const usable = usableLinks(node, playMusicOf(project))
  expect(usable.links.inputs).toHaveLength(1); expect(usable.links.outputs).toHaveLength(1)
  expect(usable.idle).toEqual({})
  expect(usable.links.inputs[0]?.source).toMatchObject({ chance: 0.5, fadeBeats: 4 })
  store.undo(); store.undo(); store.undo(); store.undo()
  expect(store.getSnapshot().document.composition.nodes[r.nodeId]?.blend?.links).toBeUndefined()
})
