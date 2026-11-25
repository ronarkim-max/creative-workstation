CM-07 A/B/C 벤치 (Renat Table Code Mode 비교) — 사람 PC용 묶음
정본 문서: 저장소 docs/working/CODE_MODE_CM07_BENCH_20261125.md (브랜치 claude/cm-bench)

1) 먼저 배선 확인(모델 안 부름, 구독 사용 0):
   powershell -NoProfile -ExecutionPolicy Bypass -File .\run-bench.ps1 -Cli fake -Tasks B01,B02,B09
   → logs\cm-bench-<시각>\summary.md 에 '실모델 아님' 표시와 PASS 9개가 나와야 함.
2) 작은 실모델 판(기본: 과제 3개 × arm 3개 × 1회 = 9회, Blender만):
   powershell -NoProfile -ExecutionPolicy Bypass -File .\run-bench.ps1
   창 없이: wscript run-hidden.vbs   (끝나면 logs\last-run.txt 마지막 줄 'end ... exit 0')
3) 늘리기: -Reps 3 (27회) · -Tasks B01,B02,B09,B10 · -Model / -Effort 는 모든 회에 같게.
쓰는 것: PATH의 node · PATH의 claude(구독 로그인) · Blender(설치 앱 resources\blender\blender.exe 또는 Program Files\Blender Foundation 최신, -Blender로 지정 가능).
Pd 과제(B04·B05·B06)는 pd-serve.exe가 있어야 함(아직 Windows용 없음 → blocked로 기록).
종량제 API 키(ANTHROPIC_API_KEY 등)는 이 실행에서 지우고 부름. 자동 재시도 없음. 구독 한도 글이 보이면 나머지 회는 안 돎.
결과(logs 폴더)만 돌려주면 됨: runs.jsonl · summary.json · summary.md · last-run.txt
