/** CW-704: 화면 경로의 실제 GPU 셰이더 컴파일(WebGL2) — AI가 쓴 식 그림의 GLSL을 실제 드라이버로 컴파일해 로그를 고치기 반복에 넣는다 */
import type { CompileShader } from '../loop/ai-code-observe.ts'

/** 화면 경로의 실제 GPU 컴파일(WebGL2). 쓸 수 없는 환경이면 undefined(앱이 만든 셰이더 글 검사만) */
export function webglCompiler(): CompileShader | undefined {
  if (typeof document === 'undefined') return undefined
  let gl: WebGL2RenderingContext | null = null
  try { gl = document.createElement('canvas').getContext('webgl2') } catch { gl = null }
  if (!gl) return undefined
  return (fragment) => {
    const sh = gl!.createShader(gl!.FRAGMENT_SHADER)
    if (!sh) return null
    gl!.shaderSource(sh, fragment); gl!.compileShader(sh)
    const ok = gl!.getShaderParameter(sh, gl!.COMPILE_STATUS), log = ok ? null : (gl!.getShaderInfoLog(sh) || '컴파일 실패(로그 없음)')
    gl!.deleteShader(sh)
    return log
  }
}
