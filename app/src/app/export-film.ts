import type { PaletteCommand } from './command-palette.tsx'
import type { Project } from '../model/types.ts'

export function filmCommand(project: Project, icon: PaletteCommand['icon'], disabledWhy: PaletteCommand['disabledWhy'], notify: (message: string) => void): PaletteCommand {
  return { id: 'export-expression-film', group: '파일', label: '식 소리·그림 한 쌍 8초 내보내기 (HTML)', icon, keywords: ['영상', 'export'], disabledWhy,
    run: () => { void saveFilm(project).catch(e => notify(e instanceof Error ? e.message : '영상을 내보내지 못했어요.')) } }
}

async function saveFilm(project: Project) {
  const { expressionFilm } = await import('../loop/expression-film.ts')
  const html = await expressionFilm(project, () => new Promise(resolve => setTimeout(resolve, 0)))
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  a.href = url
  a.download = 'renat-table-film.html'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
