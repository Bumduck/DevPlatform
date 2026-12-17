# 인수인계 및 AI 전환

## AI 없이 이어서 개발
README 실행 환경 확인 → CURRENT_STATUS/TODO의 다음 작업 확인 → REQUIREMENTS/ARCHITECTURE/ADR 읽기 → 작업 계획 및 파일 범위 작성 → 별도 브랜치 → IDE 수정 → 프로젝트 고유 검증 명령 실행 → diff 및 리뷰 → 승인/통합. 개발 플랫폼이 없어도 Git 및 프로젝트 자체 명령으로 가능해야 한다.

## 다른 AI로 전환
AGENTS.md를 직접 전달할 수 있으며 원본 규칙 `docs/standards/DEVELOPMENT.md`와 작업 계획/현재 SHA/diff/테스트 로그를 제공한다. 사용 중인 AI 세션을 그대로 이전할 수 있다고 가정하지 않는다. 새로운 AI 제품 공식 연동 방식과 권한은 도입 전 검증한다. 현재는 Codex용 진입점만 준비되어 있고 다른 제품 자동 연동은 미구현.

## 작업별 필수 인수인계
동작 원리 / 파일 및 주요 함수 역할 / 호출 흐름 / 데이터 모델 / 변경 방법 / 테스트 방법 / 디버깅 절차 / 위험 및 제약 / 복구 방법 / 미완료 항목. 사람이 따라 할 수 있는 예시 명령을 제공한다.

## DP-001 직접 유지보수

1. DevPlatform 루트에서 `git status -sb`, `git rev-parse HEAD`로 시작점을 확인한다. 작업별 변경 파일은 [DP-001 결과](../development/DP-001-result.md)를 참고한다. 미추적 파일은 `git diff`에 나오지 않으므로 `git status --short -uall`로 함께 확인한다.
2. `node src/cli/index.mjs doctor`로 npm 출력 없이 진단한다. CLI의 `main`이 명령과 인자 수를 확인하고 `printDiagnosis`가 애플리케이션의 `doctor(localRuntime)` 결과를 표시한다. 작업 상태나 설정 파일을 저장하지 않는다.
3. 진단 결과는 `{ ok, nodeVersion, nodeSupported, git }`이다. `git.status`는 성공 시 `ok`와 숫자 버전 `version`, 실행 파일 누락 시 `missing`, 그 외 오류 시 `failed`를 사용한다. 지원되는 Node와 Git 확인이 모두 성공해야 `ok`가 참이다.
4. Node 기준을 변경할 때는 `supportsNode`, package.json의 engines, 부트스트랩 조건, CLI 안내와 경계값 테스트를 함께 점검한다. Git 출력 형식은 `interpretGitVersion`과 `tests/local-runtime.test.mjs`에서 확인한다. 애플리케이션 테스트에는 실제 프로세스 대신 `{ nodeVersion, checkGit }` 대역을 전달한다.
5. 진단 실패 시 같은 터미널에서 `node --version`, `git --version`을 실행한다. Git 누락 시 설치와 PATH를, 그 외 실패 시 비표준 출력, 실행 권한과 응답 시간을 점검한다. 어댑터는 셸 없이 5초 제한과 표준 출력 4096바이트 한도를 적용한다. 필요하면 IDE에서 `doctor`와 `interpretGitVersion`에 중단점을 둔다. 환경 변수와 외부 출력 원문을 공유하지 않는다.
6. `npm test`와 `npm run verify`를 실행한다. 회귀가 발생하면 작업 전 상태와 차이를 비교해 해당 변경만 수동으로 복구하고 다시 검증한다. 공통 파일이나 다른 작업과 겹치면 편집을 멈추고 [충돌 절차](../workflows/CONCURRENCY.md)를 따른다. 사용자 변경을 일괄 초기화하지 않는다.

## DP-001 검증본과 후속 작업

- [PR #1](https://github.com/Bumduck/DevPlatform/pull/1)의 구현 커밋은 `2023e93427c0da176be02b8a8e223ba9bc1da68c`다. [실행 기록](../development/DP-001-result.md)과 [PowerShell 절차](../development/LOCAL_CLOUD.md)를 함께 참고한다.
- 병합 후 기존 PC의 작업 사본에서 `git status --short`로 변경을 먼저 확인한다. 변경이 있으면 보존하고 중단한다. `git fetch origin refs/heads/main:refs/remotes/origin/main`으로 단일 브랜치 복제본에서도 main을 가져올 수 있다.
- 로컬 main이 있으면 `git switch main`, 없으면 `git switch -c main origin/main`을 실행한다. `git merge --ff-only origin/main`이 실패하면 분기 이력을 먼저 확인한다. 강제 동기화하지 않는다.
- `git rev-parse HEAD`로 병합 커밋을 확인하고 `npm.cmd --offline run verify`를 실행한다. DP-001 기준은 17개 통과, 실패·건너뜀 0개다.
- 이후 G02에서 DP-002~004와 Windows 사용자 검증을 완료했다.

## G02 수동 작업 이어받기

[DP-002](../development/DP-002.md)의 상태와 승인 계약을 검토하고 [DP-003](../development/DP-003.md)의 예제에 따라 JSON을 복사한다. 계획 변경과 승인 철회 시 이전 승인을 재사용하지 않는다. handover에 현재 중단 지점, 남은 변경, 검증 증거와 차단 사유를 남기고 새 Markdown을 생성한다. 다른 사람이나 도구는 Git 상태와 범위를 독립적으로 대조하고 충돌이 있으면 수정을 중단한다.

### G02 검증과 수정 위치

1. [정식 릴리스 노트](../releases/v0.1.0.md)를 확인한다. 고정 버전은 새 폴더에 `git clone --branch v0.1.0 --single-branch https://github.com/Bumduck/DevPlatform.git DevPlatform-0.1.0`으로 가져온다. 태그로 복제하면 HEAD가 분리되므로 수정은 승인된 작업 브랜치에서 진행한다. 최신 main 갱신 시에는 위 fast-forward 절차를 사용한다.
2. 계약 변경은 schemas/domain-v1.schema.json 및 src/domain/contracts.mjs에서 검토한다. 승인 오류는 src/domain/workflow.mjs의 subjectHash, transition에 중단점을 두고 revision, attempt, 기준 SHA, 현재 검토 결과를 대조한다. 중첩된 사본을 수정한 후에는 다시 검증한다.
3. 수동 절차만 바꾸려면 예제 사본의 project.policy와 handover를 편집하고 새 파일명으로 다시 내보낸다. 기본 점검 항목은 templates/profiles.json, Markdown 생성은 src/application/context.mjs, 파일 오류와 종료 코드는 src/cli/export.mjs에서 확인한다.
4. `node --test tests/contracts.test.mjs tests/workflow.test.mjs`, `node --test tests/context.test.mjs tests/release.test.mjs`와 전체 `npm --offline run verify`를 차례로 실행한다. 실패한 경우 수정한 파일의 diff와 원본 사본을 대조한다. 기존 작업을 덮어쓰거나 공유 브랜치를 초기화하지 않는다.
5. 인증 정보와 사용자 파일은 인계하지 않는다. 새 기준 SHA와 변경 범위, 남은 검증 및 Windows 사용자 확인 여부를 기록한다. 변경된 후보를 이전 승인으로 병합하지 않는다.

## G03 수동 인수인계

1. 새 사본에서 [v0.2.0 설치 및 실습](../releases/v0.2.0.md)을 따른다. 상태 경로는 저장소와 분리한다. 소스만 복제해도 기존 프로젝트는 플랫폼을 설치하지 않고 직접 실행할 수 있다.
2. CLI 변경은 src/cli/local.mjs, 이력과 계획 승인은 application/registry.mjs의 checkState와 step, 기록 실패는 adapters/state-store.mjs의 update를 추적한다. JSON 원본·작업 사본을 먼저 보관하고 [상태 복구](../development/DP-005.md)를 따른다.
3. 조회 문제는 [Git 경계](../development/DP-006.md)의 검사 순서, 작업 공간 문제는 [소유권과 파일 대조](../development/DP-007.md)의 report와 verify를 확인한다. 작업을 임의로 삭제하거나 다른 도구의 작업 공간을 가져오지 않는다.
4. `node --test tests/registry.test.mjs tests/git.test.mjs tests/eol.test.mjs tests/worktree.test.mjs`와 `npm --offline run verify`를 반복한다. 변경이 있다면 새 SHA를 명시하여 검토와 승인을 받는다. [Windows 승인 기준](../development/G03.md)은 a9c3791이다. DP-008은 미착수다.

장애 시 IDE와 작성자를 멈추고 개인 상태 폴더·작업 파일·원본 Git 관리 정보를 먼저 백업한다. 원본에서 `git worktree list --porcelain`과 CLI의 `worktree list`를 비교한다. 불일치 시 정리를 중단한다. 보관한 작업은 recovery의 files에서 필요한 파일만 새 경로로 복사해 보존 브랜치와 대조한다. 관리 파일은 덮어쓰지 않는다. 줄바꿈 문제는 설정 변경 전에 `git inspect`의 첫 결과와 `git ls-files --eol`을 기록한다.
