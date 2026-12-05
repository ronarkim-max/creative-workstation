/** SOUND-TEST-01: build_project.ts 결과를 sound-test.cw.json으로 씀(저장소 뿌리에서 node integrations/artworks/sound-test/project/write_project.ts) */
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSoundTestProject } from './build_project.ts'

const OUT_FILE = resolve(dirname(fileURLToPath(import.meta.url)), 'sound-test.cw.json')
const r = buildSoundTestProject()
writeFileSync(OUT_FILE, r.json)
console.log(JSON.stringify({ out: OUT_FILE, ops: r.ops, tracks: r.project.music?.tracks.map((t) => t.name) }))
