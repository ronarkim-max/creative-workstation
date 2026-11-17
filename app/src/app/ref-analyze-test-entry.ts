// 시험 전용 입구(REF-ATTACH-01 #111 갈래 B): 분석기를 rolldown IIFE로 묶어 진짜 Chromium(배포본 미리보기 페이지)에 싣는다 — 제품 화면에는 없음
import { analyzeRef } from '../loop/ref-analyze.ts'
;(globalThis as { __refAnalyze?: unknown }).__refAnalyze = { analyzeRef }
