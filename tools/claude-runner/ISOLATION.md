# 2026-11-01 implementation update (supersedes historical status below)

Credential-free `--check-only` is now implemented and locally tested. Full agent/Issue
pipeline integration is still NOT IMPLEMENTED. Old `--once` is disabled on this branch.
See [CHECK_STAGE.md](CHECK_STAGE.md) for evidence, exact boundaries and residual risks.
Original/copy credential mounts remain unimplemented; interactive workflow is temporary.
Single-file bind does not guarantee credential refresh: read-only writes and atomic file
replacement require version-specific testing. Neither original nor copy prevents token reads.
The historical PoC results below remain evidence of the earlier state, not current coverage.

---

## Historical reference (superseded where noted above)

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

---
# bwrap PoC 결과 (2026-11-01, 승인됨: 설치·sudo·계정 변경 없음, Claude API 호출 없음)
재현: `tools/claude-runner/poc/bwrap-poc.sh` (14개 무해 검사, 하나라도 실패하면 비0 종료 = fail-closed). 환경: WSL2, bubblewrap 0.11.1, 일반 사용자 권한, **unprivileged user namespace 동작 확인됨**.

## 검증(check) 단계 — 실제 시험 결과
| 항목 | 결과 |
|---|---|
| 홈 디렉터리·홈 내 파일·`~/.config/gh`·`~/.claude` 비가시 | **통과** (프로브 파일 읽기 실패) |
| `/usr` 읽기 전용, 작업 디렉터리만 쓰기 | **통과** |
| 외부 네트워크·DNS 차단 (`--unshare-all`), loopback만 유지 | **통과** |
| 환경변수 비상속 (`--clearenv`) | **통과** — `--clearenv` 없이는 `GH_TOKEN` 등이 그대로 보인다(실측). 필수 |
| 호스트 프로세스 비가시 (PID ns) | **통과** |
| 실제 앱 `npm run check` (typecheck·lint·vitest·build·Playwright/chromium) 샌드박스 내부 실행 | **종료 코드 0, e2e 1/1** (읽기 전용 `ms-playwright` 캐시 바인드, 최소 `/etc/hosts`, 사전 설치된 `node_modules`) |
첫 시도는 `localhost` 해석 실패(`/etc/hosts` 없음)로 실패 → 최소 hosts 파일 바인드로 해결. 격리를 풀지 않았다.

## Claude 실행 단계 — 신뢰 경계 검토
- 샌드박스 안에서 `claude --version` 실행 가능(API 호출 없음). 홈을 숨기면 `claude auth status`는 `loggedIn:false` — 즉 **경계가 실제로 작동하며, 로그인하려면 자격증명을 의도적으로 노출해야 한다.**
- **구조적 제약(과장 금지)**: Claude는 Anthropic 엔드포인트와 통신해야 하므로 네트워크를 끌 수 없고, 구독 OAuth 자격증명(`~/.claude/.credentials.json`)을 읽을 수 있어야 한다. 따라서 Claude 단계의 bwrap은 **파일시스템 경계만** 제공한다: `gh`/SSH 키/다른 저장소/홈 전체/ 호스트 프로세스로부터 격리. **자격증명 자체의 유출과 네트워크를 통한 외부 전송은 막지 못한다**(도메인 단위 egress 제어에는 프록시/방화벽이 필요 — 미설치, 미승인).
- 자격증명 전달 방식과 각 한계 (**미결정, 사용자 승인 필요**):
  1. 해당 파일 1개만 샌드박스에 바인드 — 토큰 갱신이 반영되지만 프롬프트 인젝션 시 토큰이 노출될 수 있음.
  2. 사본을 전달 — 원본은 보호되나 refresh token 회전 시 원본이 무효화될 수 있음(미검증).
  3. 인터랙티브 세션이 직접 작업 수행(현재 사용 방식, 격리 없음).
- 러너는 이미 `gh` 토큰과 `git push`를 Claude에게 주지 않고 환경을 최소화한다. 샌드박스는 여기에 "작업 트리 밖 파일 읽기/쓰기"를 OS 수준으로 차단하는 층을 더한다.
- **통합 상태**: PoC 스크립트만 추가됨. **러너 본체에는 아직 bwrap이 통합되지 않았다**(NOT IMPLEMENTED). 통합 시 원칙: bwrap 실행 실패 → 작업 실패 처리, **비격리 fallback 금지**.

## 미해결 위험 (명시)
1. 러너 미통합: 현재 `--once`는 여전히 격리 없이 check/Claude 실행. 무인 운영 금지 유지.
2. Claude 단계의 자격증명 노출 + 네트워크 유출 가능성(위 참조).
3. **실행 중 중단 제어 없음**: `spawnSync`로 대기하므로 실행 중 `claude-paused` 라벨/PAUSE 파일은 즉시 중단하지 못한다(시작 전 차단만). 폴링 단계 전에 비동기 실행 + 라벨/PAUSE 주기 점검 + 프로세스 그룹 종료 + 안전한 상태 전이를 설계·시험해야 한다.
4. Playwright chromium은 샌드박스 중첩 환경에서 동작했으나 다른 머신/WSL 커널에서 보장되지 않음. `ms-playwright` 캐시는 신뢰 가능한 읽기 전용 입력으로 가정.
5. 사전 설치 `node_modules` 스냅샷 생성(`npm ci --ignore-scripts`)은 아직 비격리·네트워크 사용 단계 — 승인된 lockfile일 때만 사람이 수행.
