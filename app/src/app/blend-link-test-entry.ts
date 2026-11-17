// 시험 전용 입구(BLEND-EMBED-01 #112 갈래 C): 잇기 계층·예제·느린 가짜 사이드카를 rolldown IIFE로 묶어 진짜 Chromium에 싣는다 — 제품 화면에는 없음
import { BlendLink, fakeSlowSidecar, musicPerformCopy, branchArea, mapRange } from '../loop/blend-link.ts'
import { solarpunkExample } from '../loop/solarpunk-example.ts'
;(globalThis as { __blendLink?: unknown }).__blendLink = { BlendLink, fakeSlowSidecar, musicPerformCopy, branchArea, mapRange, solarpunkExample }
