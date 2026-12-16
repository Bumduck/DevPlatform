# 개발 환경 및 운영

## Windows
Node.js 22 이상, Git. PowerShell에서 `node --version`, `git --version`, `npm.cmd run verify`. VS Code/Codex에서 DevPlatform 루트만 연다. npm.ps1 정책을 바꿀 필요 없이 npm.cmd 사용 가능. 환경 변수/토큰을 문서에 복사하지 않는다.

## Linux/macOS / Codex Cloud
`node --version`, `git --version`, `npm run verify`. DP-001은 외부 패키지와 서버가 필요 없다. 저장소 루트에서 `npm run dev -- doctor`로 환경을 확인한다. 오프라인 전체 검증은 `npm --offline run verify`로 실행한다. Node.js는 package.json의 22 이상 조건을 유지하고 패치 버전은 고정하지 않는다. 검증할 때 실제 버전을 기록한다. 실제 프로젝트의 Cloud 권한은 별도 승인.

## NAS (향후)
초기에는 로컬 CLI 사용. 원격 대시보드/실행기는 인증, TLS, 네트워크 제한, 실행 격리, 로그 보안, 저장/백업 복구가 검증된 이후 도입한다. 개인 PC의 프로젝트 경로는 NAS에서 자동 접근할 수 없으므로 환경별 경로와 실행기를 명시한다.

## GitHub
DevPlatform 전용 저장소의 작업 브랜치를 사용한다. PR과 병합은 승인 절차를 따른다. 기존 Spiritopia/GameEngine 저장소는 변경하지 않는다. 자동 CI 및 자동 병합은 기본 미사용.

## G02 Windows 검증

[재현 절차](../releases/v0.1-rc.md)와 [검증 결과](DP-004.md)를 참고한다. 정식 버전은 [v0.1.0](../releases/v0.1.0.md)이다. G02는 네 명령과 두 프로필을 검증한다. 아래 DP-001 수치와 버전은 이전 구현 커밋에만 적용된다.

## DP-001 Windows 실기 검증 절차

사용자가 Windows PowerShell에서 Node.js 26.15.0, npm 11.21.3, Git 2.46.0.windows.1로 CLI와 전체 테스트를 확인했다. [사용자 검증 기록](DP-001-result.md)을 참고한다. 재검증 시 숨김 디렉터리까지 포함한 Git 작업 사본을 사용하고 HEAD와 작업 상태를 함께 기록한다.

DevPlatform 루트에서 실행한다. 가능하면 한글과 공백이 있는 신뢰하는 경로를 사용한다. Git for Windows의 git.exe를 PATH에서 찾을 수 있어야 한다. npm.cmd를 사용하므로 PowerShell 실행 정책을 바꿀 필요가 없다.

```powershell
node --version
npm.cmd --version
git --version
git rev-parse HEAD
git status --short -uall
Get-ChildItem -Force .agents/skills -Recurse -File -Filter SKILL.md | Select-Object Name, DirectoryName

npm.cmd --offline run dev -- help
if ($LASTEXITCODE -ne 0) { throw 'help failed' }
npm.cmd --offline run dev -- version
if ($LASTEXITCODE -ne 0) { throw 'version failed' }
npm.cmd --offline run dev -- doctor
if ($LASTEXITCODE -ne 0) { throw 'doctor failed' }
npm.cmd --offline run verify
if ($LASTEXITCODE -ne 0) { throw 'verify failed' }
git diff --check
if ($LASTEXITCODE -ne 0) { throw 'diff check failed' }
git status --short -uall
```

1. Node.js 22 이상, SKILL.md 6개, 도움말의 세 명령, 패키지 버전 0.0.0을 확인한다.
2. doctor 출력이 실행한 Node.js와 Git 버전에 맞는지 확인한다. Git의 .windows.1 같은 접미사는 표시하지 않는다.
3. 필수 파일 26개, 요구사항 30개, 테스트 17개 통과와 실패·건너뜀 0개를 확인한다. 전후 Git 상태가 같아야 한다.
4. 선택적으로 `node src/cli/index.mjs unknown`을 실행하고 바로 다음 줄에서 `$LASTEXITCODE`가 2인지 확인한다. Git 누락 검사는 자동 테스트가 자식 프로세스에서만 PATH를 변경해 수행한다.
5. Windows 버전, 도구 버전, 기준 SHA, 미커밋 여부, 종료 코드와 테스트 요약을 기록한다. 실패 시 경로와 민감정보를 제외한 오류 내용을 남긴다.

## 오프라인 실행 범위

Node.js와 npm, Git이 이미 설치된 작업 사본에서는 외부 패키지 설치, 로그인, AI 설정이나 인터넷 연결 없이 네 명령과 `npm --offline run verify`를 실행할 수 있다. npm의 offline 옵션만으로 모든 프로세스의 통신이 차단되지는 않는다. Linux 추가 검증에서는 자식 프로세스까지 IPv4와 IPv6 소켓 생성을 차단했다.

CLI 자체는 스킬 문서를 읽지 않는다. 전체 부트스트랩 검사는 배포 문서인 AGENTS.md, START_CODEX.md, 스킬 6개도 요구한다. 도구 다운로드, 원격 Git 작업, 외부 AI 서비스 연동은 오프라인 검증 범위에 포함되지 않는다.

## G03 로컬 검증

[0.2.0-rc.1 절차](../releases/v0.2-rc.md)를 새 사본에서 실행한다. 개인 데이터 폴더와 Git Worktree는 클라우드와 로컬 간에 복사해 재사용하지 않는다. 절대 경로와 Git 관리 정보가 환경마다 다르다. 각 환경에서 독립된 임시 프로젝트와 DEVPLATFORM_HOME으로 검사한다.
