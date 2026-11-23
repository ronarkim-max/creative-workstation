/** RT-VIEW-01 RT2 시험 묶음(e2e/blend-rt.spec.ts가 rolldown으로 묶어 빈 쪽에 넣음): 화면 스레드 렌더러 + 조수정 시험 장면 */
import { createRenderer, glStats } from './blend-gl.ts'
import { cameraMatrices } from './blend-orbit.ts'
import { fitOf } from './blend-view.ts'
import { rtSceneOf } from './blend-rt-scene.ts'
import { setRtShaderDefines } from './blend-rt-shaders.ts'
import { viewLutOf } from './blend-rt-tone.ts'
import { bounceOf } from './blend-rt-bounce.ts'
import { parseRtDebug, rtDebug, rtDiagSnapshot } from './blend-rt-debug.ts'
import { TIDEWELL_CAMERA, TIDEWELL_SCENE, meshesFromExport, tidewellLikeMeshes } from '../test/rt-fixture.ts'
;(globalThis as unknown as { __blendRt: unknown }).__blendRt = { createRenderer, glStats, cameraMatrices, fitOf, rtSceneOf, setRtShaderDefines, viewLutOf, bounceOf, parseRtDebug, rtDebug, rtDiagSnapshot, TIDEWELL_CAMERA, TIDEWELL_SCENE, meshesFromExport, tidewellLikeMeshes }
