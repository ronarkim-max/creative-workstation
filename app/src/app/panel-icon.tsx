export function PanelIcon({ kind }: { kind: 'detach' | 'dock' | 'layout' | 'resize' | 'minimize' | 'restore' | 'reset' }) {
  const paths = {
    detach: 'M9 3h12v12M21 3 10 14M15 10v11H3V9h11',
    dock: 'M3 3h18v18H3zM3 9h18M9 9v12',
    layout: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    resize: 'm8 20 12-12M14 20l6-6M20 20h.01',
    minimize: 'M4 18h16', restore: 'M4 4h16v16H4zM4 9h16',
    reset: 'M4 10a8 8 0 1 1 1 8M4 3v7h7',
  }
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]} /></svg>
}
