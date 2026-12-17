# 현재 상태

- **v0.1.0 · DP-001~004 완료**. [DP-001](docs/development/DP-001-result.md)은 [PR #1](https://github.com/Bumduck/DevPlatform/pull/1), G02는 [PR #2](https://github.com/Bumduck/DevPlatform/pull/2)에서 이력을 확인할 수 있다.
- [도메인과 승인 검사](docs/development/DP-002.md), [작업 지시서와 인수인계](docs/development/DP-003.md), [독립성 및 사용자 검증](docs/development/DP-004.md)을 마쳤다. [릴리스 노트](docs/releases/v0.1.0.md)에서 설치와 사용법을 확인한다.
- 사용자가 Windows에서 검증한 버전은 0.1.0-rc.1이다. 이후에는 문서와 패키지 버전만 변경했다. 실제 게임·엔진 실행, AI 서비스 연동 및 스킬 자동 선택은 미검증이다.
- **G03 · 0.2.0-rc.1 · REVIEW**. feature/g03-v0.2의 [프로젝트·작업](docs/development/DP-005.md), [읽기 전용 Git](docs/development/DP-006.md), [수동 Worktree](docs/development/DP-007.md)를 구현했다. [후보 실행 절차](docs/releases/v0.2-rc.md)와 [통합 기록](docs/development/G03.md)을 참고한다.
- Windows에서 9865d3a의 기존 85개 테스트 통과와 임시 작업 공간 실습을 확인했다. 첫 조회의 CRLF 오감지를 보완한 [새 후보](docs/releases/v0.2-rc.md)는 95개 테스트의 Windows 재검증과 최종 승인을 기다린다. main 병합, 태그, 정식 릴리스 및 DP-008 이후 작업은 진행하지 않았다.
