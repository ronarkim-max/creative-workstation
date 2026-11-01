# CONNECT-001 실제 AI·외부 도구 연결 — 2026-11-01

사용자 최신 지시: GitHub의 남은 작업을 계속하며 AI, Max, TouchDesigner, Blender를 실제로 연결한다. 독립 EXE 출시는 중간 단계다. 기존 mock-only UI 범위는 이번 요청으로 갱신됐다. 설치·API 과금·인증정보 복사·sudo·권한 확대·서비스 등록·main 병합은 승인하지 않았다.

## 구현/검증

- Implemented by: Claude Opus5.5 Medium(기존 Pro, 도구 비활성)이 connections.cjs와 Blender bridge 작성. Work가 Electron IPC/React 제안 계층, Max/TD 예제와 테스트를 통합.
- Reviewed by: Work, 원문/기존 Proposal 의미/공식 API와 대조, crash-out 방식으로 실제 반례 실행. Claude 생성 코드를 실행 검증했다는 주장은 하지 않는다.
- Verified with: 타입·린트·166unit·8Playwright 통과. Node adapter5 + IPC2 시험 통과. 실제 Electron EXE에서 로컬 AI 요청→원본 불변 미리보기→적용→Undo 및 세 외부 전송/Blender 응답을 조작 시험. renderer Node 미노출, pageerror0.
- Max9: 내장 Node for Max만 사용, localhost7400 OSC. 실제 Max flonum에0.73 수신 확인. 패치 출력을 다시 읽는 inspect 경로 포함. 사용자 패치/오디오 장치 변경 없음.
- TouchDesigner2025.33230: 새 빈 전용 `.toe`, localhost7401 OSC In DAT→amount CHOP→preview TOP. 실제0.730000019 수신과 preview red 동일, errors 없음. 배포 폴더에서 파일 재실행 후 새로운0.42가 실제 CHOP 값에 반영됨. 기존 시험 인스턴스가 포트를 차지한 재실행 첫 시도는 실패했고, 이전 시험 창을 닫은 뒤 새 PID34160의 loopback 바인딩과 수신을 확인했다.
- Blender5.2.2 LTS: 새 factory 장면에 CW_Probe만 생성, localhost7402 inspect/set. 0.73 설정/재조회, 잘못된4요청 거부/기존값보존. 실제 표시 창에서도 응답. 임의 코드·파일·물체명 없음.
- AI는 기존 로컬 qwen3:4b-instruct, 고정 localhost endpoint, schema와 런타임 범위 검사, 동시요청/응답크기/90초 상한. 요청 전 base revision을 고정하고 대기 중 편집 충돌/문서 전환 오래된 응답 폐기를 확인. AI는 수치 제안만 하며 자동 실행하지 않는다.

## 수정한 실제 문제

1. 새 시험 코드의 Testing Library 옵션 오류를 타입 검사에서 발견해 수정.
2. Max OSC 문자열 padding을 독립 byte vector와 대조해 수신기 prefix1byte 오류 수정.
3. TD 설치판에 없는 layoutChildren 호출을 실제 실행에서 확인해 nodeX/nodeY 직접 배치로 수정. 수신값/preview는 정상, 배치 수정 후 파일 저장.
4. 자동 UI 승인 검토가 Desktop/NewProject.1.toe에서 실행을 거부했다. 새 빈 프로젝트를 작업 폴더 전용 `.toe`로 먼저 저장한 뒤 실행하여 해결. 사용자 원본은 변경하지 않았다.

## 범위와 다음 작업

- 첫 실제 연결이므로 전체 설계 완료가 아니다. 임의 Max/TD/Blender 작품의 원본 구조 읽기/편집/파일 호환, 외부 Undo는 미구현. 지금 OSC UI의 `전송`은 `상대 수신 확인`이 아니다. Blender는 요청 ID가 일치하는 실제 응답만 확인으로 표시한다.
- 로컬 소형 모델은 연결 경로 검증용이며 최종 모델 채택/품질 보증이 아니다. 코드/노드 생성, 자유로운 구조 실험, 실제 DSP/GPU 실행, Curve·모듈레이션·도킹 등은 다음 범위.
- 사용자 작품은 저장된 문서로 보존한다. 외부 장면 변경은 문서 Undo로 자동 복구되지 않으며 값을 명시적으로 다시 전송해야 한다.
- 같은 PC 프로세스에 대한 인증 경계는 아님. 세 수신기는 loopback만 바인딩. 설치/방화벽/서비스 등록 없음.
- Approval pending: 없음(현재 첫 연결 범위). 새 모델 다운로드/설치·과금·토큰·권한·최종 핵심 설계는 별도.
- 소스는 codex/ui28-prototype-demo 로컬 커밋 대상, main/push/merge 없음. Issue #30과 #7에 체크포인트 기록.

## 재현 자료

호스트 `outputs/connect30-verification/desktop-result.json`, `blender-result.json`, `external-result.json`, `desktop.png`. `work/desktop30-test.cjs`, `work/blender30-live.cjs`는 실제 앱 시험 도구. `desktop/*.test.cjs`는 저장소 안의 네트워크 없는 경계 시험. 포터블 산출물 `outputs/Creative-Workstation-Connect-001` 전체 폴더가 필요하며 기존 Electron ZIP을 재사용했다.
