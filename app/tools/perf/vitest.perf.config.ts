/**
 * PERF-MAP-01 측정 전용 vitest 설정 — 평소 시험(`npm test`·`check`)에는 들어가지 않는다(*.perf.ts는 기본 include 밖).
 * vite 플러그인(?b64·?raw 가져오기)이 필요한 제품 모듈을 Node에서 그대로 부르기 위해 vitest를 실행기로만 쓴다.
 *   cd app && npx vitest run -c tools/perf/vitest.perf.config.ts                  # 전부
 *   PERF_ONLY=particles PERF_PROF=1 npx vitest run -c tools/perf/vitest.perf.config.ts   # 한 영역 + .cpuprofile
 */
import { defineConfig, mergeConfig } from 'vitest/config'
import base from '../../vite.config.ts'

const prof = process.env.PERF_PROF ? ['--cpu-prof', `--cpu-prof-dir=${process.env.PERF_PROF_DIR ?? '.check/perf-prof'}`] : []
const { projects: _p, ...baseTest } = (base as { test?: Record<string, unknown> }).test ?? {}
export default mergeConfig({ ...base, test: baseTest }, defineConfig({
  test: {
    include: ['tools/perf/**/*.perf.ts'],
    environment: 'node',
    setupFiles: [],
    testTimeout: 600_000,
    pool: 'forks',
    maxWorkers: 1,
    execArgv: ['--expose-gc', ...prof],
  },
}))
