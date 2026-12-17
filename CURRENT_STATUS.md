# 현재 상태

- **v0.1.0 · DP-001~004 완료**. [DP-001](docs/development/DP-001-result.md)은 [PR #1](https://github.com/Bumduck/DevPlatform/pull/1), G02는 [PR #2](https://github.com/Bumduck/DevPlatform/pull/2)에서 이력을 확인할 수 있다.
- [도메인과 승인 검사](docs/development/DP-002.md), [작업 지시서와 인수인계](docs/development/DP-003.md), [독립성 및 사용자 검증](docs/development/DP-004.md)을 마쳤다. [릴리스 노트](docs/releases/v0.1.0.md)에서 설치와 사용법을 확인한다.
- 사용자가 Windows에서 검증한 버전은 0.1.0-rc.1이다. 이후에는 문서와 패키지 버전만 변경했다. 실제 게임·엔진 실행, AI 서비스 연동 및 스킬 자동 선택은 미검증이다.
- **G03 · v0.2.0 · DP-005~007 완료**. [프로젝트·작업 저장](docs/development/DP-005.md), [Git 조회와 줄바꿈](docs/development/DP-006.md), [작업 공간 보호](docs/development/DP-007.md)를 제공한다. [릴리스 노트](docs/releases/v0.2.0.md)와 [인수인계 및 복구](docs/handover/HANDOVER.md)를 참고한다.
- 사용자가 Windows에서 `a9c3791bf704f1a2fff693781bec919a772b48c4`의 전체 95개와 줄바꿈 10개, 수동 확인을 마치고 병합과 정식 릴리스를 승인했다. 이후 변경 범위는 문서와 패키지 버전이다. [통합 검증 기록](docs/development/G03.md)에 이전 실패와 재검증을 구분했다.
- Windows에서 정식 태그를 별도 실행한 결과, 실제 게임·엔진 및 IDE 연동, 대규모 성능은 미검증이다. Git 작업과 상태 파일 교체 사이의 장애는 수동으로 복구한다.
- DP-001~007 완료. G04(DP-008~010)는 사용자 승인 대기, 미착수다.
