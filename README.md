# DevPlatform

**0.2.0-rc.1 · Windows 사용자 검증 대기** · [후보 사용법](docs/releases/v0.2-rc.md) · [G03 검증 기록](docs/development/G03.md) · [이전 정식 버전](docs/releases/v0.1.0.md)

게임과 게임 엔진을 우선 지원하는 AI 독립형 로컬 개발 도구다. 직접 개발을 위한 프로젝트·작업 저장, Git 조회, 수동 작업 공간과 인수인계를 제공한다. 자동 예약, 충돌 해결, 병합, AI 호출은 제공하지 않는다.

## AI 없이 시작하기

Node.js 22 이상(npm 포함)과 Git 2.37 이상을 설치하고 DevPlatform 저장소 루트에서 실행한다. 외부 패키지 설치, AI 계정, API 키, 서버가 필요 없다. Windows PowerShell에서 npm 스크립트 실행이 차단되면 아래 `npm`을 `npm.cmd`로 바꾼다.

```sh
node --version
git --version
npm run dev -- help
npm run dev -- version
npm run dev -- doctor
npm --offline run verify
```

- `help`는 명령 목록과 사용법을 표시한다. 명령을 생략해도 같은 결과가 나온다.
- `version`은 `package.json`의 현재 후보 버전 `0.2.0-rc.1`을 표시한다.
- `doctor`는 실행 중인 Node.js 버전과 `git --version`의 숫자 버전(예를 들어 2.56.1)을 표시한다. 저장소를 수정하지 않는다. 운영체제가 찾은 Git을 실행하므로 신뢰하는 작업 경로와 PATH를 사용한다. Git을 찾지 못하면 설치와 PATH를 확인한 뒤 터미널을 다시 연다. Node.js 자체가 없으면 CLI를 시작할 수 없다.
- `verify`는 기존 필수 파일과 요구사항 검사 후 Node 내장 테스트를 모두 실행한다. 파일 누락 시 숨김 디렉터리 `.agents/skills/`가 포함됐는지 확인한다.

CLI 출력만 필요하면 `node src/cli/index.mjs doctor`처럼 직접 호출한다. 성공은 표준 출력과 종료 코드 0, 진단 실패는 표준 오류와 1, 알 수 없는 명령이나 추가 인자는 표준 오류와 2를 반환한다. npm은 명령행을 별도로 표시할 수 있으므로 비밀값을 인자로 넣지 않는다.

## 로컬 프로젝트 및 작업 공간

[임시 저장소 실습과 예상 결과](docs/releases/v0.2-rc.md)를 먼저 확인한다. 승인된 로컬 저장소에서만 실행한다. 개인 상태 폴더 DEVPLATFORM_HOME은 대상 저장소 밖에 둔다.

| 명령 그룹 | 기능과 주의 사항 |
|---|---|
| project add / list / show | [기준 브랜치와 프로필 등록](docs/development/DP-005.md) |
| task add / list / show / move / approve | 작업 이력과 정확한 계획 지문 확인 |
| git inspect | [변경 목록, 줄 수, 브랜치, 원격 이름, 작업 공간](docs/development/DP-006.md) |
| worktree add / list / remove | [수동 개발, 보관 및 안전한 정리](docs/development/DP-007.md) |

작업 공간 생성은 새 브랜치와 Git 관리 정보를 만든다. 정리는 사용자의 명시적 확인과 취소된 작업에 한정한다. 외부 편집 도중에는 실행하지 않는다. 개발 도구의 자체 명령과 사용자 Git 작업은 언제든 독립적으로 사용할 수 있다.

## 작업 지시서와 인수인계 파일 만들기

게임과 엔진 예제는 가상 작업이다. 먼저 아래 두 명령으로 화면에서 확인한다.

```sh
node src/cli/index.mjs export examples/game.json
node src/cli/index.mjs export examples/game-engine.json
```

`export <입력.json> [markdown|json] [새 출력 파일]`은 검증한 JSON을 다시 사용할 수 있다. 새 파일 이름을 지정하면 기존 파일은 보존한다. 예를 들어 쓰기 가능한 개인 작업 폴더를 출력 위치로 선택한다.

```sh
node src/cli/index.mjs export examples/game.json json ../game-brief.json
node src/cli/index.mjs export ../game-brief.json markdown ../game-brief.md
```

[입력 항목과 재개 절차](docs/development/DP-003.md)를 따라 프로젝트 규칙, 범위, 기준 SHA, 확인 절차와 남은 일을 기록한다. 입력 명령은 실행되지 않는다. 민감정보를 제외하고 공유 전 직접 검토한다. 사용법 오류는 종료 2, 데이터 오류나 쓰기 실패는 1이다.

## 직접 수정하고 확인하기

명령 처리와 출력은 `src/cli/index.mjs`, 진단 절차는 `src/application/doctor.mjs`, Node 지원 기준은 `src/domain/node-version.mjs`에서 수정한다. 실제 버전 조회는 `src/ports/runtime.mjs` 계약에 맞춰 `src/adapters/local-runtime.mjs`에 둔다. `node --test tests/doctor.test.mjs tests/local-runtime.test.mjs tests/cli.test.mjs`로 변경을 확인한 뒤 전체 검증을 반복한다. 계약과 상태 전이는 [DP-002](docs/development/DP-002.md), 수동 내보내기는 [DP-003](docs/development/DP-003.md), 재검증은 [DP-004](docs/development/DP-004.md)를 따른다.

## 문서 읽는 순서
- `REQUIREMENTS.md`: 확정 방향과 상세 요구사항
- `ARCHITECTURE.md`: 모듈, 경계, 기술 선택 및 데이터 모델
- `ROADMAP.md`, `TODO.md`, `CURRENT_STATUS.md`: 범위, 다음 작업, 실제 상태
- `AGENTS.md`: AI 도구별 진입 지침 (공통 규칙은 `docs/standards/DEVELOPMENT.md`)
- `docs/workflows/DEVELOPMENT_FLOW.md`: 사람과 AI 공통 작업 절차
- `docs/workflows/CONCURRENCY.md`: 병렬 작업, 예약, 통합, 복구
- `docs/testing/QUALITY.md`: 검증과 승인 기준
- `docs/development/LOCAL_CLOUD.md`: 실행 및 환경 가이드
- `docs/decisions/DECISIONS.md`: 기술 결정과 변경 근거
- `docs/handover/HANDOVER.md`: AI 교체 및 수동 유지보수

## 운영 원칙
플랫폼과 AI는 선택 사항이다. 프로젝트는 플랫폼 없이 빌드/테스트/실행할 수 있어야 한다. 사용자는 플랫폼, AI 대화, IDE 직접 수정 중 언제든 선택할 수 있다. 최종 병합은 명시적 사용자 승인 후에만 수행한다.
