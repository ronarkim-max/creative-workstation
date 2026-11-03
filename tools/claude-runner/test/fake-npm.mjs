#!/usr/bin/env node
// 테스트용 가짜 npm: 호출 기록만 남긴다(실제 설치·네트워크 없음). 마커가 있으면 npm ci가 실행된 것.
import { appendFileSync } from 'node:fs';
appendFileSync(process.env.HOME + '/npm.log', process.argv.slice(2).join(' ') + '\n');
