// 시험 전용 입구(BLEND-EMBED-01 #112 합침): #111 첨부 분석기 + 내장 Blender 읽기(deps.blend)를 rolldown IIFE로 묶어 묶인 앱 화면에 싣는다 — 제품 화면에는 없음
import { analyzeRef } from '../loop/ref-analyze.ts'
import { blendReadAttachment } from './blend-client.ts'
;(globalThis as { __blendRef?: unknown }).__blendRef = { analyzeRef, blendReadAttachment }
