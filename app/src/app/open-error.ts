/**
 * OPEN-ERROR-KO-01(2026-11-15, 실제 Windows에서 찾음 · 사용자 "코드로 해결"):
 * 작품 파일을 못 열었을 때 형식 검사기의 영어 원문만 보이던 것을 쉬운 말로 — 무엇이 문제인지 · 지금 작품은 그대로인지 · 무엇을 하면 되는지.
 * 원문(줄·글자 위치 포함)은 지우지 않고 괄호 안에 남긴다(정직한 진단 — 사람이 파일을 직접 고칠 때 필요).
 */
import type { ProjectFormatError } from '../model/format.ts'

const WHAT: Record<string, string> = {
  'invalid-input': '파일 내용을 글로 읽지 못했어요.',
  'too-large': '파일이 너무 커요(작품 파일 한도를 넘음).',
  'invalid-json': '파일이 중간에 잘렸거나 작품 파일(JSON)이 아니에요.',
  'too-deep': '파일 안 구조가 너무 깊게 겹쳐 있어요.',
  'unsupported-schema': '이 앱이 모르는 형식 판(버전)의 작품 파일이에요.',
  'dangerous-key': '파일에 안전하지 않은 이름이 들어 있어 읽지 않았어요.',
  'non-finite-number': '파일에 숫자가 아닌 값(무한대 등)이 들어 있어요.',
  'negative-zero': '파일에 허용하지 않는 숫자(-0)가 들어 있어요.',
  'non-json-value': '파일에 작품 파일이 쓰지 않는 값이 들어 있어요.',
  'invalid-shape': '작품 파일 모양이 맞지 않아요(빠졌거나 잘못된 칸).',
  'unknown-field': '작품 파일에 모르는 칸이 있어요.',
  'invalid-document': '작품 내용을 읽지 못했어요.',
}

/** 열기 실패 안내 한 줄. 위치(줄·글자)를 알 수 있으면 앞에 쉬운 말로 꺼내 둔다. */
export function openErrorMessage(err: ProjectFormatError): string {
  const what = WHAT[err.code] ?? '작품 파일을 읽지 못했어요.'
  const at = /line (\d+) column (\d+)/.exec(err.message)
  const where = at ? ` ${at[1]}번째 줄 ${at[2]}번째 글자 근처에서 멈췄어요.` : ''
  return `파일을 열지 못했어요 — ${what}${where} 지금 작품은 그대로예요. 파일이 다 받아졌는지 확인하거나 다른 사본을 여세요. (원문: ${err.message})`
}
