# DevPlatform

AI 독립형 개인 소프트웨어 개발 플랫폼. 게임과 게임 엔진을 우선 지원하며 다른 유형으로 확장한다. Spiritopia 및 GameEngine과 별도 저장소로 관리한다.

**현재 상태:** v0.1 개발 준비 패키지(bootstrap). 플랫폼 기능은 아직 구현되지 않았으며, 초기 검증 도구만 제공한다.

## 시작하기
1. Node.js 22 이상, Git을 설치한다. Windows PowerShell에서 `npm.ps1`이 차단되면 `npm.cmd`를 사용한다.
2. 새 비공개 Git 저장소에 이 파일들을 등록한다. 기존 게임 저장소에 덮어쓰지 않는다.
3. 저장소 루트에서 `npm.cmd run verify` (Windows) 또는 `npm run verify` (Linux/macOS)를 실행한다. 외부 npm 의존성은 없다.
4. Codex에서 이 저장소를 열고 `START_CODEX.md`의 첫 작업 지시를 전달한다. 첫 구현 대상은 DP-001이다.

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
