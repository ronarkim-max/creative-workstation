/**
 * TIDE-ROCK-01: 법선 그림 둘 이상(Cycles rt-cycles-normals.py · 실시간 rt-compare --normals)의 바위 결 수치를 같은 사각형에서 찍음(rt-metrics normalStats).
 * --luma: 법선 대신 보통 그림의 휘도 평균·고주파(hvRatio — Cycles·실시간 그림을 같은 사각형에서)
 *   node tools/rt-normal-stats.ts --rect 'wall:0,0,0.4,0.3;mound:0.35,0.6,0.65,0.95' a.png b.png …  (+ --size 320x180: 다른 크기면 맞춰 줄임)
 */
import { readFileSync } from 'node:fs'
import { decodePng, hvRatio, normalStats, resize } from './rt-metrics.ts'

const argv = process.argv.slice(2), opt = (n: string, d: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1]! : d)
const rects = opt('--rect', 'all:0,0,1,1').split(';').filter(Boolean).map((x) => { const [n, r] = x.split(':'); return { name: n!, rect: r!.split(',').map(Number) as [number, number, number, number] } })
const size = argv.includes('--size') ? opt('--size', '').split('x').map(Number) : null
const files = argv.filter((x, i) => !x.startsWith('--') && !(i > 0 && argv[i - 1]!.startsWith('--')))
const f = (v: number, d = 2) => v.toFixed(d)
for (const file of files) {
  let im = decodePng(readFileSync(file)); if (size && (im.w !== size[0] || im.h !== size[1])) im = resize(im, size[0]!, size[1]!)
  if (argv.includes('--luma')) { for (const q of rects) { const s = hvRatio(im, q.rect); console.log(`${file.split('/').slice(-2).join('/')} ${q.name}: 휘도 평균 ${f(s.mean, 3)} · 고주파 ${f(s.hf, 4)} · 가로/세로 ${f(s.ratio)}`) } continue }
  for (const q of rects) { const s = normalStats(im, q.rect); console.log(`${file.split('/').slice(-2).join('/')} ${q.name}: 둘레 각 중앙 ${f(s.devMedian)}° · 90 % ${f(s.devP90)}° · 꺾임(>10°) ${f(s.edge * 100, 1)} % · 고주파 ${f(s.hf, 3)} · 화소 ${s.n}`) }
}
