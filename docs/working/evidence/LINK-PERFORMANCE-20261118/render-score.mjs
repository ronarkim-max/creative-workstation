// Offline reference run. Requires the repository's Node runtime and an existing Blender executable.
// Run with an unused output filename. The output is mono Float32 LE, 24 kHz.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { gunzipSync } from 'node:zlib'
import { mkdtempSync, readFileSync, writeFileSync, openSync, writeSync, closeSync, rmSync } from 'node:fs'
import { parseProject } from '../../../../app/src/model/format.ts'
import { MUSIC_PPQ } from '../../../../app/src/model/music.ts'
import { BlendLink, musicPerformCopy } from '../../../../app/src/loop/blend-link.ts'
import { MusicPlayer } from '../../../../app/src/loop/music-player.ts'
import { musicDsp } from '../../../../app/src/worklets/music-dsp.ts'
import { driveDsp } from '../../../../app/src/worklets/drive-dsp.ts'
import { masterDsp } from '../../../../app/src/worklets/master-dsp.ts'
import { rackKernel } from '../../../../app/src/worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../../../../app/src/worklets/rack-impls.ts'

if (!process.argv[2]) throw Error('Pass a new .f32 output filename.')
const project = parseProject(readFileSync(new URL('./2400-beats.json', import.meta.url), 'utf8'))
if (!project.ok) throw Error(project.error.message)
const doc = project.document, music = doc.music
const links = Object.values(doc.composition.nodes).find(node => node.blend)?.blend.links
const tmp = mkdtempSync(join(tmpdir(), 'renat-score-'))
const scene = join(tmp, 'scene.blend')
const rate = 24000, framesPerBeat = rate * 60 / music.bpm
const writer = openSync(process.argv[2], 'wx')
let child
try {
  writeFileSync(scene, gunzipSync(readFileSync(new URL('./scene.blend.gz', import.meta.url))))
  const sidecar = fileURLToPath(new URL('../../../../integrations/blender_sidecar.py', import.meta.url))
  child = spawn('blender', ['-b', '--factory-startup', '--disable-autoexec', '-t', '2', '-P', sidecar, '--', '--stdio'], {stdio:['pipe','pipe','inherit']})
  const lines = createInterface({input:child.stdout})
  const ready = Promise.withResolvers(), pending = new Map()
  const fail = err => { ready.reject(err); for (const p of pending.values()) p.reject(err); pending.clear() }
  child.once('error', fail)
  child.once('exit', code => fail(Error('Blender exit '+code)))
  lines.on('line', line => {
    if (!line.startsWith('CWJ ')) return
    const r = JSON.parse(line.slice(4))
    if (r.note) ready.resolve()
    pending.get(r.id)?.resolve(r)
    pending.delete(r.id)
  })
  await ready.promise
  const request = req => {
    const p = Promise.withResolvers()
    pending.set(req.id,p);child.stdin.write(JSON.stringify(req)+'\n')
    return p.promise
  }
  const gen = {work:'concert',seq:0}
  const opened = await request({type:'open',id:0,gen,path:scene})
  if (!opened.ok) throw Error(opened.error)
  const player = new MusicPlayer(rate, () => musicDsp(rate,0,h=>rackKernel(h,RACK_IMPLS),masterDsp,driveDsp))
  const overrides = new Map()
  let ms = 0, evaluated
  const driver = new BlendLink(links,{
    gen:()=>gen,nowMs:()=>ms,send:request,
    onEvaluated:()=>evaluated.resolve(),
    onMusicParam:(target,value)=>overrides.set('bass',{...target,value}),
  },{minIntervalMs:0,musicMinIntervalMs:0})
  player.play(music,0,0)
  const left = new Float32Array(128), right = new Float32Array(128), mono = new Float32Array(framesPerBeat)
  for (let beat=0; beat<2400; beat++) {
    ms = beat * framesPerBeat / rate * 1000
    evaluated = Promise.withResolvers()
    const timer = setTimeout(()=>evaluated.reject(Error('No Blender measurement for beat '+beat)),10000)
    try { driver.feedMusic(music,beat*MUSIC_PPQ); driver.tick(); await evaluated.promise }
    finally { clearTimeout(timer) }
    player.setMusic(musicPerformCopy(music,overrides))
    for (let i=0; i<mono.length; i+=left.length) {
      const n = Math.min(left.length,mono.length-i)
      player.process(left,right,n,beat*mono.length+i)
      for (let j=0;j<n;j++) mono[i+j]=(left[j]+right[j])*0.5
    }
    writeSync(writer,Buffer.from(mono.buffer))
    player.dsp.report()
  }
} finally {
  closeSync(writer)
  if (child && child.exitCode === null && child.pid) {
    const ended = once(child,'exit')
    child.stdin.end()
    const timer = setTimeout(()=>child.kill(),3000)
    try { await ended } finally { clearTimeout(timer) }
  }
  rmSync(tmp,{recursive:true,force:true})
}
