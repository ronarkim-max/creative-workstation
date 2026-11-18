import type { Project } from '../model/types.ts'
import { exprVoices, renderExprVoice } from './expr-voice.ts'
import { pictureLayers, pictureRaster } from './expr-picture.ts'
import { stereoWav } from './music-wav.ts'

function base64(bytes: Uint8Array | Uint8ClampedArray) {
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}

/** A portable excerpt of a standalone expression pair. The audio file is the playback clock. */
export async function expressionFilm(project: Project, yieldFrame: () => Promise<void>) {
  const fps = 24, seconds = 8, w = 64, h = 36, sr = 48000
  const voices = [...exprVoices(project, 0).voices], pictures = pictureLayers(project, 0).layers
  if (voices.length !== 1 || pictures.length !== 1) throw Error('결과에 식 소리 하나와 식 그림 하나를 연결해 주세요.')
  const [voiceId, voice] = voices[0]!, picture = pictures[0]!
  if (voice.error || picture.problem) throw Error(voice.error ?? picture.problem!)
  if (Object.values(project.composition.edges).some(e => [voiceId, picture.id].includes(e.target.nodeId))) throw Error('이 내보내기는 외부 조절 입력 없이 도는 식 한 쌍을 지원해요.')
  const sound = renderExprVoice(voice.source, seconds, sr, undefined, voice.level)
  if (sound.bad) throw Error('소리 식에서 계산할 수 없는 샘플이 생겼어요.')
  const frames: string[] = []
  for (let i = 0; i < seconds * fps; i++) {
    if (i % 8 === 0) await yieldFrame()
    const rgba = pictureRaster(picture.source, 0, i / fps, 1 / fps, w, h)
    if (typeof rgba === 'string') throw Error(rgba)
    frames.push(base64(rgba))
  }
  const wav = stereoWav(sound.pcm, sound.pcm, sr).bytes
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Renat Table · 식 소리와 그림</title>
<style>body{background:#111;color:white;margin:0;display:grid;min-height:100vh;place-content:center}canvas,audio{width:min(90vw,760px)}canvas{image-rendering:pixelated}</style>
<canvas width="${w}" height="${h}" aria-label="작품 영상"></canvas><audio controls src="data:audio/wav;base64,${base64(wav)}"></audio>
<script>const frames=${JSON.stringify(frames)},audio=document.querySelector('audio'),ctx=document.querySelector('canvas').getContext('2d');let last=-1,raf=0;
function draw(){const i=Math.min(frames.length-1,Math.floor(audio.currentTime*${fps}));if(i!==last){const data=Uint8ClampedArray.from(atob(frames[i]),c=>c.charCodeAt(0));ctx.putImageData(new ImageData(data,${w},${h}),0,0);last=i}}
function play(){draw();if(!audio.paused&&!audio.ended)raf=requestAnimationFrame(play)}audio.onplay=()=>{cancelAnimationFrame(raf);play()};audio.onseeked=draw;audio.onended=draw;draw();</script></html>`
}
