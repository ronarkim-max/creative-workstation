Code Mode 벤치(2차 CMO · A/B+/C+/H) — 사람 PC용 묶음
정본 문서: 저장소 docs/working/CODE_MODE_CM07_BENCH_20261125.md '2차(CMO)' 절 (브랜치 claude/cmo-bench)

1) 먼저 배선 확인(모델 안 부름, 구독 사용 0):
   powershell -NoProfile -ExecutionPolicy Bypass -File .\run-bench.ps1 -Cli fake
   → logs\cm-bench-<시각>\summary.md 에 '실모델 아님' 표시. B01·B02·B09 A/B+/C+ PASS, M03 A·C+ PASS 기대.
   M03 B+ 는 FAIL이 정상(MCP만 arm에는 작품 후보 길이 없음 — 문서 참고). M01은 Max가 켜져 있어야(없으면 blocked) · M01 B+/C+는 Max 쓰기 허락이 없어 FAIL 예상.
2) 1차 실모델 판(기본: B01·B02·B09·M01·M03 × A·B+·C+ × 1회 = 최대 15회):
   powershell -NoProfile -ExecutionPolicy Bypass -File .\run-bench.ps1
   창 없이: wscript run-hidden.vbs   (끝나면 logs\last-run.txt 마지막 줄 'end ... exit 0')
   예산 상한(하네스가 강제): 15회 · 입력 토큰 합 300만 · CLI 시간 합 15분 — 먼저 닿는 것에서 멈춤. 구독 한도 글이 보이면 그 자리에서 끊고 멈춤.
3) H(Router 추천 + 직접 도구): -Arms A,B+,C+,H (1차 15회 범위 밖 — 추가 판에서)
쓰는 것: PATH의 node(22 이상) · PATH의 claude(구독 로그인) · Blender(설치 앱 resources\blender\blender.exe 또는 Program Files\Blender Foundation 최신, -Blender로 지정 가능)
 · M01: Max 9 + creative_workstation_max_mcp.maxpat(에이전트 127.0.0.1:5002) + 앱이 쓰는 uv·MCP 서버 폴더(Documents\Creative-Workstation\mcp\...). 벤치가 더한 cwai_ 물체는 회 끝에 지움.
 · 벤치 중에는 Renat Table 앱의 AI 부름을 쓰지 말 것(같은 Max 에이전트·9876 포트).
Pd 과제(B04·B05·B06)는 pd-serve.exe가 있어야 함(아직 Windows용 없음 → blocked).
종량제 API 키(ANTHROPIC_API_KEY 등)는 이 실행에서 지우고 부름. 자동 재시도 없음.
결과(logs 폴더)만 돌려주면 됨: runs.jsonl · summary.json · summary.md · last-run.txt
