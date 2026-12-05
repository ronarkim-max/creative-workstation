import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { TAP_WORKLET } from './src/worklets/cw-tap.ts'
import { EXPR_VOICE_WORKLET } from './src/worklets/cw-expr-voice.ts'
import { SCHED_FM_WORKLET } from './src/worklets/cw-sched-fm.ts'
import { buildMusicWorklet } from './tools/music-worklet-bundle.ts'

/** 소리 처리기를 앱 자신의 파일로 내보낸다(빌드: assets/*-worklet.js · 개발 서버: 같은 주소로 응답). blob:/data: 아님 → 배포본 CSP 'self' 안.
 * 음악 처리기(cw-music)는 MUSIC-PRO 3부터 rolldown 묶음(tools/music-worklet-bundle.ts) — 빌드 때 한 번, 개발 서버는 첫 요청 때 묶고 src가 바뀌면 다시 묶음 */
function cwWorklets(): Plugin {
  const files: Record<string, string> = { 'cw-tap-worklet.js': TAP_WORKLET, 'cw-expr-voice-worklet.js': EXPR_VOICE_WORKLET, 'cw-sched-fm-worklet.js': SCHED_FM_WORKLET /* EXP-SAMPLE-SCHED-01 실험 */ }
  const bundled: Record<string, () => Promise<string>> = { 'cw-music-worklet.js': buildMusicWorklet /* MUSIC-V1 · MUSIC-PRO 3 */ }
  const cache = new Map<string, Promise<string>>()
  const get = (name: string) => { let p = cache.get(name); if (!p) { p = bundled[name]!(); cache.set(name, p); p.catch(() => cache.delete(name)) } return p }
  return {
    name: 'cw-worklets',
    configureServer(server) {
      server.watcher.on('change', (f) => { if (f.includes('/src/')) cache.clear() })
      server.middlewares.use((req, res, next) => {
        const name = req.url?.split('?')[0]?.split('/assets/')[1]
        if (name && files[name] !== undefined) { res.setHeader('Content-Type', 'text/javascript'); res.end(files[name]); return }
        if (name && bundled[name]) { get(name).then((code) => { res.setHeader('Content-Type', 'text/javascript'); res.end(code) }, (e: unknown) => { res.statusCode = 500; res.end(String(e)) }); return }
        next()
      })
    },
    async generateBundle() {
      for (const [name, source] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `assets/${name}`, source })
      for (const name of Object.keys(bundled)) this.emitFile({ type: 'asset', fileName: `assets/${name}`, source: await get(name) })
    },
  }
}

/** CARDINAL-WASM-01: `파일.wasm?b64` → 그 바이트의 base64 글(export default). 배포본 CSP가 connect-src 'none'이라 fetch로 못 읽고,
 * 'wasm-unsafe-eval'은 이미 있어 바이트에서 컴파일은 됨 — 앱 묶음 JS 안에 싣는다(카디널 엔진 wasm). */
function cwWasmB64(): Plugin {
  return {
    name: 'cw-wasm-b64',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (!source.endsWith('.wasm?b64')) return null
      const r = await this.resolve(source.slice(0, -4), importer, { skipSelf: true })
      return r ? `${r.id}?b64` : null
    },
    async load(id) {
      if (!id.endsWith('.wasm?b64')) return null
      const { readFileSync } = await import('node:fs')
      const file = id.slice(0, -4)
      this.addWatchFile(file)
      return `export default ${JSON.stringify(readFileSync(file).toString('base64'))}`
    },
  }
}

/**
 * 배포본(Windows 묶음)이 index.html에 넣는 CSP — desktop-package.ps1·tools/package-windows.sh와 같은 글(시험 tools/csp-parity.test.ts가 지킴).
 * real-app 2026-11-09: 브라우저 화면 시험에는 이 CSP가 없어, 배포본에서만 막히는 것(blob: 처리기 → 소리 고르기·식 소리가 조용히 꺼짐)을 못 잡았다.
 * 이제 화면 시험이 도는 vite preview도 같은 CSP를 머리글로 보낸다 — "시험한 것 = 나가는 것".
 */
// EXPR-WASM-01(사용자 승인 2026-11-13 "보안 설정 한 줄"): script-src에 'wasm-unsafe-eval' 하나만 더함 — 식 트리에서 우리가 짠 WebAssembly 바이트를 소리 스레드에 올리기 위해.
// 'unsafe-eval'(eval·new Function)은 여전히 없다. 묶는 스크립트(tools/package-*.sh)의 CSP와 글자까지 같아야 한다(tools/csp.test.ts).
// REF-ATTACH-01(#111): media-src 'self' blob: — 첨부한 영상(사람이 고른 파일)을 이 페이지가 만든 blob: 주소로 열어 프레임·소리를 읽기 위함(바깥 주소 아님)
export const PACKAGED_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cwWorklets(), cwWasmB64()],
  // RUST-ON-01: 다시 돌려 보기 스레드(replay-worker → SimLive → particles-rs)도 Rust wasm(?b64)을 싣는다 — 스레드 묶음은 위 plugins를 안 씀(없으면 빌드 실패)
  worker: { plugins: () => [cwWasmB64()] },
  build: {
    // PK-01(Windows 실행본 시험에서 찾음): 작은 글꼴 조각을 data: URL로 넣으면 데스크톱 CSP(font-src 'self')가 막는다.
    // CSP를 넓히지 않고 글꼴은 늘 파일로 둔다(다른 작은 파일은 Vite 기본대로).
    assetsInlineLimit: (file: string) => (/\.(woff2?|ttf|otf)$/i.test(file) ? false : undefined),
  },
  preview: { headers: { 'Content-Security-Policy': PACKAGED_CSP } },
  test: {
    // Keep generated caches in the disposable writable cache overlay during isolated checks.
    fsModuleCachePath: './node_modules/.vite/vitest-modules',
    setupFiles: ['./src/test/setup.ts'],
    // 검사 최적화(2026-11-05): 화면이 없는 순수 로직(model·loop·tools)은 Node 환경, 화면(app)은 jsdom.
    // 전에는 모든 파일이 jsdom을 만들어 시간의 62%를 썼다. 시험 파일·개수는 같다(두 묶음 합 = 전체, check-tests가 확인).
    projects: [
      { extends: true, test: { name: 'logic', environment: 'node', include: ['src/model/**/*.test.{ts,tsx}', 'src/loop/**/*.test.{ts,tsx}', 'tools/**/*.test.ts'] } },
      { extends: true, test: { name: 'dom', environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], exclude: ['src/model/**', 'src/loop/**', '**/node_modules/**'] } },
    ],
  },
})
