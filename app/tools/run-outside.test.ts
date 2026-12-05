// check:outside 실행기(run-outside.ts) — 파일 단위 시간(cw-outside-file-timeout) 나누기·junit 합치기
import { describe, expect, it } from 'vitest'
import { fileTimeout, mergeJunit, slowFlags, splitArgs } from './run-outside.ts'
import { join } from 'node:path'

const flags = ['--test-concurrency=1', '--test-timeout=30000', '--test-reporter=dot', '--test-reporter-destination=stdout', '--test-reporter=junit', '--test-reporter-destination=.check/outside-node.xml']

describe('run-outside', () => {
  it('머리에 한도를 적은 파일만 따로 · 나머지는 30초 그대로', () => {
    const t = (f: string) => (f.endsWith('slow.test.cjs') ? 900000 : null)
    const r = splitArgs([...flags, 'a.test.cjs', 'slow.test.cjs', 'b.test.cjs'], t)
    expect(r.flags).toEqual(flags)
    expect(r.normal).toEqual(['a.test.cjs', 'b.test.cjs'])
    expect([...r.slow]).toEqual([[900000, ['slow.test.cjs']]])
  })
  it('따로 도는 실행은 --test-timeout과 junit 받는 곳만 바뀜', () => {
    const f = slowFlags(flags, 900000, (p) => p.replace(/\.xml$/, '.slow.xml'))
    expect(f).toContain('--test-timeout=900000'); expect(f).not.toContain('--test-timeout=30000')
    expect(f).toContain('--test-reporter-destination=.check/outside-node.slow.xml'); expect(f).toContain('--test-reporter-destination=stdout')
  })
  it('junit 둘을 하나로(실패 칸 그대로)', () => {
    const a = '<?xml version="1.0"?>\n<testsuites>\n<testcase name="x"/>\n</testsuites>\n'
    const b = '<?xml version="1.0"?>\n<testsuites>\n<testcase name="y"><failure/></testcase>\n</testsuites>\n'
    const m = mergeJunit(a, b)
    expect(m.match(/<testsuites>/g)?.length).toBe(1); expect(m).toContain('name="x"'); expect(m).toContain('<failure/>')
    expect(mergeJunit('', b)).toBe(b)
  })
  it('pd-ext-gen 파일은 한도를 선언함 · 범위 밖 값은 무시', () => {
    expect(fileTimeout(join(__dirname, '..', '..', 'desktop', 'pd-ext-gen.test.cjs'))).toBe(900000)
    expect(fileTimeout(join(__dirname, '..', '..', 'desktop', 'cm-write.test.cjs'))).toBe(null)
  })
})
