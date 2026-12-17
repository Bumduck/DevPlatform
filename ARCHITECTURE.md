# 아키텍처 v0.1 설계 기준선

## 구조와 책임
```text
CLI / 향후 Web UI
       ↓
Application (use cases, 상태 전이, 정책, 승인)
       ↓
Domain (Project, Task, Scope, Dependency, Evidence, Approval)
       ↓ ports
Git / StateStore / CommandRunner / AIAdapter / EventLog / Clock
       ↑ implementations (local, manual, 향후 Codex 등)
```
코어는 Git/프로세스/파일시스템/AI 구체 구현을 직접 호출하지 않는다. 실행 경계는 ports/adapters를 통해 테스트 대역으로 교체 가능해야 한다. 프로젝트는 독립 저장소이며 플랫폼 소스/상태가 게임 실행의 의존성이 되지 않는다.

## 기술 기준 (초기 결정, 변경 가능)
- Windows 및 Linux에서 사용할 Node.js >=22, ESM JavaScript + JSDoc; 초기 npm 외부 의존성 없음. TypeScript 전환은 실제 필요 시 ADR과 사용자 승인. DP-001은 package.json의 최소 버전과 doctor의 지원 기준을 22로 맞추고 패치 버전은 고정하지 않는다. 실행 버전은 검증 기록에 남긴다.
- Git CLI를 인자 배열로 호출(셸 문자열 조합 금지). 시간 제한, 종료코드, 로그/출력 크기 제한. 작업 경로 및 실행 파일 검증. Git 버전/기능 탐지.
- v0.2.0 로컬 상태는 단일 작성자 CLI와 스키마 버전 1의 JSON을 사용한다. 동시성 안전이 입증되기 전 다중 프로세스 쓰기 금지. 원자적 파일 교체, 저널/복구, OS별 검증. 트랜잭션 저장소 필요 시 ADR로 결정(특정 DB 강제 없음).
- 웹 UI, 네트워크 서비스, 서버 DB는 초기 범위 밖. 추후 코어를 재사용하는 별도 UI/서비스로 구현.

## 데이터 모델과 v0.1.0 구현 범위

표는 설계 개요다. 필수 필드와 타입은 아래 버전 1 스키마를 따른다. v0.1.0에서 실행 기록과 예약은 데이터로만 표현한다. 저장과 작업 공간 관리, 스케줄링 및 AI 실행은 후속 범위다.

| 객체 | 핵심 속성 |
|---|---|
| Project | id, name, canonicalRepoPath, profile, baseRef, schemaVersion, policy |
| Task | id, projectId, title, requirements, status, dependencies[], scope[], baseSha, branch, worktree, executionMode, adapterId, revision, attempt, candidateHash |
| Scope | path, kind |
| Dependency | taskId, dependsOn |
| Candidate | baseSha, sha, evidence |
| Handover | completed, remaining, blockers, next, checks, evidence |
| Reservation | taskId, projectId, normalizedPaths[], acquiredAt, owner, token, generation |
| Execution | runId, taskId, adapterId, startedAt, endedAt, result, checkpoint, logRef |
| Evidence | taskId, testedSha, command, exitCode, duration, environment, logRef, outcome |
| Approval | taskId, kind(plan/integration), subjectHash, approvedAt, actor, revokedAt |
| Event | eventId, timestamp, projectId, taskId, type, dataSchemaVersion, payload |

상태 저장은 명시적 서비스 API를 통과하고 직접 파일 수정은 복구/관리 절차로만 한다. 스키마 버전을 저장하며 알 수 없는 버전은 읽기/쓰기 중단. 승인 대상은 계획 해시 또는 검증된 최종 후보 SHA와 정책/검증 증거에 묶는다.

## AI 어댑터 계약 (개념)
`capabilities()`, `prepare(context)`, `start(request)`, `status(runId)`, `cancel(runId)`, `resume(checkpoint, context)` 및 이벤트 스트림(선택). 지원 불가 기능은 명시적으로 반환한다. 내부 AI 세션은 공급자 전용이며 공통 Task/문서/commit을 통해 이관한다. 수동 어댑터부터 구현하며 실제 Codex는 추후 검증한다. 자동 실행은 별도 인증, 사용자 설정, 범위 및 승인 필요.

## 프로젝트 프로필
`templates/game/PROFILE.md`, `templates/game-engine/PROFILE.md`를 기본으로 하고 프로젝트의 기존 빌드/테스트 명령, 위험 경로, 수동 확인 목록을 구성한다. 플랫폼이 언어/엔진을 강제하지 않는다.

## 보안 경계
기본은 로컬 신뢰 사용자. AI 실행은 최소권한 sandbox, 네트워크 제한, 비밀정보 제외 및 별도 승인. 파일 경로는 저장소 경계/실경로/symlink/Windows 대소문자 충돌을 확인한다. 명령은 신뢰된 설정으로만 등록하고 승인 없이 외부 전송, 배포, 병합 금지. 로그에서 비밀정보를 삭제하고 접근 제한. 비신뢰 프로젝트를 자동 실행하지 않는다.

## G02 · v0.1.0 도메인 경계

[도메인 v1](schemas/domain-v1.schema.json)의 $defs를 `src/domain/contracts.mjs`가 직접 사용한다. 런타임은 이 파일에서 채택한 JSON Schema 2020-12 키워드와 도메인 불변식을 검사한다. 임의의 스키마를 실행하지 않는다. [계약과 전이 사용법](docs/development/DP-002.md)에 입력, 오류와 호환성 정책을 정리했다.

`src/domain/workflow.mjs`는 신뢰할 수 있는 현재 상태와 호출자가 확인한 사실로 새 상태를 계산한다. 계획과 통합 후보에 별도 SHA-256 지문을 사용한다. 예약 가능 여부, 작업 공간 준비, 독립 리뷰와 실제 Git SHA 확인은 호출자 책임이다. 이 계층은 승인자를 인증하거나 저장소, 프로세스, AI, 상태 저장소에 접근하지 않는다.

## 수동 컨텍스트 전달

`src/cli/export.mjs`는 명시한 UTF-8 파일 하나를 읽고 `src/application/context.mjs`의 buildContext를 호출한다. 버전 1의 Project와 Task에서 로컬 경로 두 필드를 제거하고 Handover 및 `templates/profiles.json` 점검 항목을 묶는다. 계약 검증과 프로젝트 ID 대조가 끝난 결과만 JSON 또는 Markdown으로 표시한다. 사용자 명령을 해석하거나 실행하지 않는다. 승인과 예약 원문은 이 형식에 포함하지 않는다.

## G03 · v0.2.0 로컬 경계

- src/cli/local.mjs가 로컬 어댑터를 주입한다. application/registry.mjs와 workspaces.mjs는 상태 저장과 Git 작업을 계약별로 요청한다. 도메인 스키마와 승인 지문은 v1을 유지한다.
- adapters/state-store.mjs는 DEVPLATFORM_HOME/state.json의 단일 작성자다. [저장 형식과 복구](docs/development/DP-005.md) 참조. 각 작업의 worktree는 계획 경로, workspace는 실제 연결 시 생성하는 owner, digest 및 archived 기록이다. 소유 표식과 바이트 지문은 인증이나 변경에 대한 암호학적 서명이 아니다.
- adapters/paths.mjs, git-process.mjs, repository.mjs는 경로, 실행, [조회](docs/development/DP-006.md)를 나눈다. 검색은 로컬 Git과 등록 경로에 한정한다. Git에는 표준 경로와 절대 실행 파일을 사용한다.
- adapters/worktree.mjs만 [작업 공간을 생성하고 연결을 해제](docs/development/DP-007.md)한다. 수동 공간은 승인된 작업의 보조 정보다. 자동 예약과 실행 상태를 만들지 않는다. JSON 잠금 안에서 Git을 실행하지만 두 저장소를 원자적으로 변경하지는 못한다. 실패 시 불일치로 남기고 복구 사본과 상태를 사람이 대조한다.

Git 조회와 작업 공간 생성은 검증한 core.autocrlf와 core.eol만 시스템·사용자 설정에서 가져온다. 저장소 설정과 파일별 속성을 따르고 diff.autoRefreshIndex를 꺼서 조회 중 인덱스 갱신을 막는다. 정리할 때는 줄바꿈 정규화와 별개로 파일 바이트를 대조한다. [설정 범위 및 예외](docs/development/DP-006.md)를 참조한다.
