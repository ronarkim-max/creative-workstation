/**
 * D3 원음 외부 전송 금지 · 장치를 여는 곳 하나(등급: static — 코드 경계를 읽어 확인. 실행 경로 시험은 src/app/mic-d3.test.tsx · tools/d3-mic.test.ts).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

describe('D3 원음 외부 전송 금지 — 코드 경계(정적)', () => {
  const SRC = resolve(import.meta.dirname, '../src'), files: string[] = []
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f) && !/\.test\./.test(f)) files.push(p) } }
  walk(SRC)
  const rel = (p: string) => p.slice(SRC.length + 1).replace(/\\/g, '/')
  it('마이크 장치를 여는 곳은 app/mic-device.ts 하나 · MediaRecorder·MediaStream 녹음 없음', () => {
    expect(files.filter((f) => /getUserMedia\s*\(/.test(readFileSync(f, 'utf8'))).map(rel)).toEqual(['app/mic-device.ts'])
    expect(files.filter((f) => /createMediaStreamSource|new MediaRecorder/.test(readFileSync(f, 'utf8'))).map(rel)).toEqual(['app/mic-device.ts'])
    expect(readFileSync(join(SRC, 'app/mic-device.ts'), 'utf8')).not.toMatch(/new MediaRecorder/)
  })
  it('마이크 코드(mic-device·mic-mode)는 네트워크·다리·창 메시지로 보내지 않음 — Capture 자산은 앱 관리 사본(keepSample) 길만', () => {
    for (const f of ['app/mic-device.ts', 'app/mic-mode.tsx']) {
      const t = readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(t).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|RTCPeerConnection|creativeConnections|window\.postMessage|\.port\.postMessage/)
    }
    // 앱 관리 사본(데스크톱)도 로컬 파일만 — 네트워크 모듈 없음
    const store = readFileSync(resolve(SRC, '../../desktop/sample-store.cjs'), 'utf8')
    expect(store).not.toMatch(/require\(['"](node:)?(https?|net|tls|dgram)['"]\)|\bfetch\s*\(/)
  })
  it('처리기: 마이크 입력(둘째 입력)은 Pd 원천(micIn)과 Capture 녹음(source mic)에만 · OSC·바깥 앱 보내기 모듈은 그 값을 읽지 않음', () => {
    const cw = readFileSync(join(SRC, 'worklets/cw-music.ts'), 'utf8')
    expect((cw.match(/inputs\[1\]/g) ?? []).length).toBe(1)
    expect(cw).toMatch(/this\.e\.micIn\(mi/)
    const io = readFileSync(join(SRC, 'worklets/music-pd-io.ts'), 'utf8')
    expect(io).toMatch(/micL/)
    for (const f of files.filter((x) => /osc|bridge|stream|td-|max-|blend-/.test(rel(x)))) expect(readFileSync(f, 'utf8')).not.toMatch(/micIn|micBus|PD_MIC_SOURCE/)
  })

  it('검토 2번 넓힘: Capture 녹음 자산이 일반 표본 길(세션 PCM·renderMusic)로 퍼지는 곳 — 읽는 파일 목록이 정해져 있고(새로 읽는 곳이 생기면 이 시험이 멈춰 검토하게) · 그 어느 파일도 네트워크·바깥 앱·AI로 보내지 않음', () => {
    const strip = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    const imports = (f: string, m: string) => new RegExp(`from '[^']*${m}(\\.ts)?'`).test(readFileSync(f, 'utf8'))
    const pcm = files.filter((f) => /\bsessionSamples\b|\bsamplesFor\b/.test(strip(f)) || imports(f, 'music-render'))
    const hop = files.filter((f) => pcm.some((p) => { const base = rel(p).replace(/\.tsx?$/, '').split('/').pop()!; return base !== 'music-render' && /^(loop)\//.test(rel(p)) && imports(f, base) }))
    const reach = [...new Set([...pcm, ...hop])].map(rel).sort()
    expect(reach).toEqual([ // 검토로 확인한 목록(로컬 재생·분석·사람이 누르는 파일 저장만) — 바뀌면 그 파일을 읽고 여기 고침
      'app/ai-router-panel.tsx', 'app/blend-trace-panel.tsx', 'app/cross-chain-section.tsx', 'app/mic-held.ts', 'app/music-chain.tsx', 'app/music-editor.tsx', 'app/music-export-row.tsx', 'app/music-export-worker.ts', 'app/music-export.ts',
      'app/music-rack.tsx', 'app/music-sample-store.ts', 'app/music-shared.ts', 'app/music-transport.ts', 'loop/map-elites.ts', 'loop/music-export-encode.ts', 'loop/music-graph.ts', 'loop/music-player.ts', 'loop/music-render.ts', 'loop/sound-search.ts',
    ])
    const SEND = /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|RTCPeerConnection|window\.postMessage|askLocalAI|streamMotion|streamSignals|sendMax|sendTd|sendOsc|creativeConnections[?!]?\.(?!sample\b|layaClassify\b)[a-zA-Z]+/
    for (const f of reach) expect(strip(join(SRC, f)), f).not.toMatch(SEND)
    // 예외 둘(내용 확인): 앱 관리 사본 다리(keep·load·drop — 로컬 파일) · ai-router-panel의 Laya 분류는 지시 글만(소리 아님)
    expect(strip(join(SRC, 'app/ai-router-panel.tsx'))).toMatch(/layaClassify!\(i\)/)
    expect(strip(join(SRC, 'app/ai-router-panel.tsx'))).toMatch(/classify: \(i: \{ text: string; labels/)
    // 처리기로 보내는 PCM은 소리 스레드 안에서만 쓰임(cw-music → music-dsp samples) — 처리기 코드에 바깥 보내기 없음
    for (const f of ['worklets/cw-music.ts', 'worklets/music-dsp.ts', 'worklets/music-pd-io.ts']) expect(strip(join(SRC, f)), f).not.toMatch(/\bfetch\s*\(|WebSocket|XMLHttpRequest/)
  })
})
