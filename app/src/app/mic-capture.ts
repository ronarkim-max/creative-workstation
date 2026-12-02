/** D3 Capture 녹음을 로컬 작품 자산으로(mic-mode.tsx가 부름) */
import type { MusicApi } from './music-shared.ts'
import { newMusicId } from './music-shared.ts'
import type { MicSetting } from '../model/music-mic.ts'
import type { Recording } from './music-record.ts'
import { addFileAsset } from '../model/music-edit.ts'
import { sha256Hex, stereoWav, readWav } from '../loop/music-wav.ts'
import { dropSample, keepSample } from './music-sample-store.ts'
import { musicTransport } from './music-shared.ts'

/** Capture 녹음 → 로컬 작품 자산(앱 관리 사본) + 작품의 mic.rec(한 칸). 원음은 앱 데이터(데스크톱 userData/samples · 브라우저 IndexedDB)에만 */
export async function keepCapture(api: MusicApi, r: Recording): Promise<string> {
  if (!r.L.length || r.beat0 === undefined) return '녹음한 것이 없어요'
  const { bytes } = stereoWav(r.L, r.R, r.sampleRate, { bits: 32, dither: false }) // 32비트 실수 = 처리기가 받은 표본 그대로(줄이지 않음)
  const pcm = readWav(bytes), sha = await sha256Hex(bytes)
  const kept = await keepSample(null, bytes, sha, pcm)
  const frames = r.L.length, seconds = frames / r.sampleRate
  const ok = api.apply((m) => {
    const a = addFileAsset(m, { name: `마이크 Capture ${new Date().toISOString().slice(0, 19).replace('T', ' ')}.wav`, bytes: bytes.byteLength, sha256: sha, seconds }, newMusicId)
    const mic: MicSetting = { mode: m.mic?.mode ?? 'capture', channels: m.mic?.channels ?? 2, rec: { asset: a.assetId, beat0: Math.max(0, r.beat0!), bpm: m.bpm, sampleRate: r.sampleRate, frames } }
    return { ...a.music, mic }
  }, '마이크 Capture 녹음 남김')
  return !ok ? '작품에 넣지 못했어요' : `마이크 Capture ${seconds.toFixed(2)}초를 작품 자산으로 남겼어요${kept.where === 'none' ? `(사본을 못 만듦 — 이 세션에서만: ${kept.why ?? ''})` : ` · ${kept.where === 'desktop' ? '앱 데이터' : '이 브라우저 저장소'}에만(전송 없음)`}${r.dropped ? ` · ⚠ ${r.dropped}프레임 못 받음` : ''} · Pd 입력에서 '마이크 녹음'을 고르면 실시간 = WAV`
}


/**
 * D3 검토 M3: Capture 녹음 지우기(사람이 확인한 뒤 — mic-mode.tsx의 확인 창). 원음을 앱 데이터(사본·브라우저 저장소·이 세션 메모리·소리 처리기)에서 지우고 되살리지 않음 표에 남김.
 * 작품: mic.rec를 빼고, 그 자산을 다른 곳(샘플 모듈)이 안 쓰면 자산도 뺌(실행 취소 한 칸 — 되돌려도 소리는 안 돌아오고 '지운 녹음'으로 보임).
 */
export async function dropCapture(api: MusicApi, assetId: string): Promise<string> {
  const a = api.music.assets.find((x) => x.id === assetId), sha = a?.file?.sha256
  if (!a || !sha) return '지울 녹음이 없어요'
  const r = await dropSample(sha)
  musicTransport.dropSample(assetId)
  api.apply((m) => {
    const used = m.tracks.some((t) => t.chain.some((x) => x.sample === assetId)) || m.ret.chain.some((x) => x.sample === assetId)
    const mic: MicSetting | undefined = m.mic ? (m.mic.rec?.asset === assetId ? { mode: m.mic.mode, channels: m.mic.channels } : m.mic) : undefined
    const base = { ...m, assets: used ? m.assets : m.assets.filter((x) => x.id !== assetId) }
    if (mic) return { ...base, mic }
    const { mic: _m, ...rest } = base; return rest
  }, '마이크 Capture 녹음 지움')
  return r.ok ? `녹음 "${a.name}"을 지웠어요 — 앱 데이터에서도 지움(옛 판·자동 저장을 열어도 되살리지 않아요)` : `작품에서는 뺐지만 앱 데이터에서 지우지 못했어요: ${r.why}`
}
