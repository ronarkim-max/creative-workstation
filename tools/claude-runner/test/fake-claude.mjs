#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
const mode = readFileSync(process.env.HOME + '/fake-mode', 'utf8').trim(); // childEnv가 환경변수를 걸러내므로 파일로 전달
if (mode === 'fail') { console.error('boom'); process.exit(1); }
if (mode === 'hang') setTimeout(() => {}, 60000);
if (mode === 'ok') { mkdirSync('docs', { recursive: true }); writeFileSync('docs/hello.md', 'hello\n'); }
if (mode === 'forbidden') { mkdirSync('docs/archive', { recursive: true }); writeFileSync('docs/archive/x.md', 'x\n'); }
if (mode !== 'hang') console.log('fake summary');
