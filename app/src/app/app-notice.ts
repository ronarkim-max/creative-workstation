/** 앱 알림 이벤트(App이 듣고 알림으로 띄운다): 글을 보여 줄 자리가 곧 사라지는 경우(예: 지운 복사본)에 쓴다. */
export const APP_NOTICE_EVENT = 'cw-app-notice'
export const appNotice = (text: string) => { window.dispatchEvent(new CustomEvent(APP_NOTICE_EVENT, { detail: text })) }
