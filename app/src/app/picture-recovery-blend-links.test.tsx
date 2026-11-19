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
import { musicTransport } from './music-shared.ts'
import { beatAnimation } from '../loop/beat-animation.ts'
import { MUSIC_PPQ } from '../model/music.ts'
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
  const rate = screen.getByLabelText('시간층 속도 (배)')
  fireEvent.change(rate, { target: { value: '0.5' } }); fireEvent.blur(rate); page.rerender(view())
  const fade = screen.getByLabelText('연결 강도가 최대가 될 때까지 (박)')
  fireEvent.change(fade, { target: { value: '4' } }); fireEvent.blur(fade); page.rerender(view())
  fireEvent.click(screen.getByRole('button', { name: '3D → 음악 잇기' })); page.rerender(view())
  const project = store.getSnapshot().document, node = project.composition.nodes[r.nodeId]
  if (!isBlendNode(node)) throw Error('no node')
  const usable = usableLinks(node, playMusicOf(project))
  expect(usable.links.inputs).toHaveLength(1); expect(usable.links.outputs).toHaveLength(1)
  expect(usable.idle).toEqual({})
  expect(usable.links.inputs[0]?.source).toMatchObject({ chance: 0.5, rate: 0.5, fadeBeats: 4 })
  const details = screen.getByText('박을 SVG 애니메이션으로 변환').closest('details')!
  details.open = true
  fireEvent(details, new Event('toggle'))
  expect(await screen.findByRole('button', { name: '움직이는 SVG 저장' })).toBeEnabled()
  expect(details).toHaveTextContent('속도 0.5배')
  expect(details).toHaveTextContent('3D 입력 단위')
  const link = usable.links.inputs[0]!
  if (link.source.kind !== 'step-envelope') throw Error('missing beat source')
  const { svg } = beatAnimation({ ...example.music, bars: 1, tempoMap: [{ tick: 0, bpm: 120 }, { tick: MUSIC_PPQ, bpm: 60 }] }, link.id, { ...link.source, rate: 1, gateLoop: [true, false, false, false] })
  const animation = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('animate')!
  const keys = animation.getAttribute('keyTimes')!.split(';').map(Number)
  const radius = animation.getAttribute('values')!.split(';').map(Number)
  expect(animation.getAttribute('dur')).toBe('3.5s')
  expect(animation.getAttribute('fill')).toBe('freeze')
  expect(keys).toHaveLength(129)
  expect(keys[32]).toBeCloseTo(0.5 / 3.5)
  expect(keys[64]).toBeCloseTo(1.5 / 3.5)
  expect(keys.at(-1)).toBe(1)
  expect(radius[0]).toBe(8)
  expect(radius.slice(32, 128).every(v => v === 8)).toBe(true)
  const original = store.getSnapshot().document
  const performance = screen.getByText('연결 연주와 기록').closest('details')!
  performance.open = true
  const chooseBeat = (beat: number) => fireEvent.change(screen.getByLabelText('편집 위치 (박)'), { target: { value: String(beat) } })
  const change = (label: string, value: string) => { fireEvent.change(screen.getByLabelText(label), { target: { value } }); page.rerender(view()) }
  chooseBeat(2)
  fireEvent.click(screen.getByRole('button', {name:'자율 변화'})); page.rerender(view())
  change('자율 최솟값','0.25')
  change('자율 최댓값','0.65')
  chooseBeat(6)
  change('자율 최솟값','0.1')
  change('자율 최댓값','0.95')
  change('기록한 순간', String(2*MUSIC_PPQ))
  const beforeMix = store.getSnapshot().document
  fireEvent.click(screen.getByRole('button',{name:'범위·허용 박만 현재 순간에 가져오기'})); page.rerender(view())
  expect(screen.getByLabelText('자율 최댓값')).toHaveValue(0.65)
  store.undo(); page.rerender(view())
  expect(store.getSnapshot().document).toBe(beforeMix)
  expect(screen.getByLabelText('자율 최댓값')).toHaveValue(0.95)
  const previousTransport = musicTransport.state
  const clock = vi.spyOn(musicTransport, 'heardTick').mockReturnValue(11.25 * MUSIC_PPQ)
  try {
    musicTransport.state = 'playing'
    fireEvent.click(screen.getByLabelText('재생 위치에 조작 기록'))
    fireEvent.click(screen.getByRole('button', { name: '직접 연주' })); page.rerender(view())
    const source = store.getSnapshot().document.composition.nodes[r.nodeId]?.blend?.links?.inputs[0]?.source
    expect(source?.kind === 'step-envelope' && source.score?.cues.at(-1)).toMatchObject({ tick: 11.25*MUSIC_PPQ, mode: 'manual' })
  } finally { clock.mockRestore(); musicTransport.state = previousTransport }
  while (store.getSnapshot().document !== original && store.getHistory().past.length) store.undo()
  for (let i = 0; i < 5; i++) store.undo()
  expect(store.getSnapshot().document.composition.nodes[r.nodeId]?.blend?.links).toBeUndefined()
})
