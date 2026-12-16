# 개발 환경 및 운영

## Windows
Node.js 22 이상, Git. PowerShell에서 `node --version`, `git --version`, `npm.cmd run verify`. VS Code/Codex에서 DevPlatform 루트만 연다. npm.ps1 정책을 바꿀 필요 없이 npm.cmd 사용 가능. 환경 변수/토큰을 문서에 복사하지 않는다.

## Linux/macOS / Codex Cloud
`node --version`, `git --version`, `npm run verify`. 현재 bootstrap은 외부 의존성 없음. Cloud는 새 DevPlatform 저장소 권한/환경을 직접 연결하고 필요한 경우 사용 가능한 Node 버전을 확인한다. 현재 설치 스크립트로 자동 다운로드하거나 임의 버전을 강제하지 않는다. 실제 프로젝트의 Cloud 권한은 별도 승인.

## NAS (향후)
초기에는 로컬 CLI 사용. 원격 대시보드/실행기는 인증, TLS, 네트워크 제한, 실행 격리, 로그 보안, 저장/백업 복구가 검증된 이후 도입한다. 개인 PC의 프로젝트 경로는 NAS에서 자동 접근할 수 없으므로 환경별 경로와 실행기를 명시한다.

## GitHub
별도 비공개 저장소 DevPlatform 권장. 빈 저장소에 bootstrap을 최초 커밋. 이후 작업 브랜치 및 PR. 기존 Spiritopia/GameEngine 저장소는 변경하지 않는다. 자동 CI 및 자동 병합은 기본 미사용.
