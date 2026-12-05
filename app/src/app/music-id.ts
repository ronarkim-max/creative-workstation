/** 음악 칸 id(music-shared.ts에서 옮김 — 소리 처리기를 싣지 않고 쓰게: Code Mode 후보 cm-candidates.ts) */
export const newMusicId = (p: string): string => `${p}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
