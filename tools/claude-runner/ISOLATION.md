# claude-runner 격리 설계 (Issue #5) — 상태: PROPOSED (설계만, 아무것도 설치·적용하지 않음)

## 코드/문서 상태 구분
| 항목 | 상태 |
|---|---|
| 검증 이전 변경 종류 게이트(매니페스트·lockfile·`.npmrc`·설정·hook) | **IMPLEMENTED + TESTED** (가짜 gh/claude/npm 테스트 50개) |
| 경로 안전(-z 파싱, 이름 변경 원본, 삭제, 대소문자/`./`/`..`, symlink, 숨은 ignored 파일) | **IMPLEMENTED + TESTED** |
| `npm ci --ignore-scripts` | **IMPLEMENTED**; 실제 앱에서 `--ignore-scripts --offline` 설치 + `npm run check` 종료 코드 0 확인(임시 복사본) |
| 검증 후 동일 게이트 재검사 | **IMPLEMENTED + TESTED** |
| OS 수준 격리 / 별도 계정 / 네트워크 차단 | **PROPOSED (미구현)** |
| 상시 폴링 | **NOT IMPLEMENTED** (별도 승인 필요) |

## 남는 위협 (게이트로 해결되지 않음)
`npm run check`는 `vitest`·`playwright`·`vite build`를 통해 **에이전트가 쓴 `*.test.ts(x)`, `e2e/*.spec.ts`, `app/src/**` 코드를 그대로 실행**한다. 이는 "일반 UI/TS 수정 허용"이라는 요구와 양립 불가능한 잔여 위험이며 경로 게이트로 막을 수 없다. 이 코드는 러너 사용자 권한으로 실행되어 홈 디렉터리·`gh` 토큰·SSH 키·네트워크에 접근 가능하다. → 무인 운영 전에 아래 격리가 필요하다. 현재는 **사람이 지켜보는 `--once`** 에서만 사용.
또한 `--allowedTools`는 권한 규칙이지 샌드박스가 아니다.

## 최소 권한 목표
1. **프로세스/계정**: 전용 로컬 사용자(예: `crunner`)로 claude·npm·check 실행. 홈 비공개, `gh`/git 인증 정보 없음. push·PR은 러너(권한 있는 쪽)가 **검증 완료 후** 별도 단계에서 수행.
2. **파일시스템**: worktree와 npm 캐시만 쓰기 가능, 나머지(홈, `~/.ssh`, `~/.config/gh`, `~/.claude` 자격증명) 읽기 불가. 단 claude 자체는 구독 로그인 자격증명이 필요 → claude 단계와 check 단계를 **분리**(check 단계에는 자격증명 미노출).
3. **네트워크**: check 단계는 네트워크 차단(의존성은 lockfile 기준 사전 설치된 스냅샷 사용). claude 단계는 Anthropic 엔드포인트만 필요.
4. **토큰 유출 방지**: 자식 프로세스 환경은 이미 최소 변수만 전달(`childEnv`). check 단계에는 `GH_TOKEN`·claude 자격증명 없음, 로그에 값 출력 금지(구현됨).
5. **승인된 dependency snapshot**: 사람이 검토·승인한 `package-lock.json`으로 만든 `node_modules`를 읽기 전용으로 마운트하고, 에이전트가 매니페스트/lockfile을 바꾸면(게이트에서 이미 보류) 스냅샷 재생성은 사람이 수행. 이렇게 하면 `npm ci` 자체를 에이전트 코드 경로에서 제거할 수 있다.

## WSL2에서의 현실적 선택지 (이 머신 확인: `bwrap`·`unshare`·`systemd-run` 있음, docker·podman·firejail 없음 — 설치 여부는 **미확인·미실행**)
| 방안 | 장점 | 단점/비용 |
|---|---|---|
| **A. bubblewrap(`bwrap`) 로 check 단계 감쌈** (이미 설치됨, 새 앱 불필요) | 네트워크 네임스페이스 차단(`--unshare-net`), 읽기 전용 바인드, 홈 숨김. 권한 확대 없음 | 일부 WSL2 커널/배포에서 unprivileged userns 제약 가능 → **실제 동작은 미검증**. Playwright(chromium)는 샌드박스 중첩·`/dev/shm`·GPU 설정 필요해 복잡 |
| **B. 별도 로컬 사용자 + 파일 권한** | 단순, 추가 도구 없음 | 계정 생성에 sudo(권한 확대) 필요 → **승인 필요**. 네트워크는 별도 차단 수단(nftables/uid owner) 필요 |
| **C. rootless Docker/Podman 컨테이너** | 재현성, 이미지로 스냅샷 고정 | 새 앱 설치(승인 필요), WSL2 리소스 사용량·복잡도 증가, 브라우저 테스트 이미지 크기 |
| **D. 별도 VM/별도 머신** | 가장 강한 격리 | 비용·운영 부담 최대, 개인 개발 단계에 과함 |

**권고(승인 대상 아님, 제안)**: A로 "check 단계만" 샌드박싱 PoC(네트워크 차단 + 읽기 전용 + 홈 숨김)를 먼저 시도하고, 동작하지 않으면 B+C 비교를 다시 제안. 새 설치·sudo·계정 생성은 사용자 승인 전 실행하지 않는다.

## 승인 필요 목록 (아직 아무것도 승인되지 않음)
- 새 앱 설치(docker/podman 등), 전용 OS 계정 생성(sudo), 네트워크 규칙 변경
- 상시 폴링/서비스 등록 (간격 ≥60초, 단일 인스턴스, stop switch 유지, 1회 시도·재시도 없음, 로그인 만료/한도 시 정지 전제)
