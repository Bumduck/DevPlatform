# 현재 상태

- [DP-001](docs/development/DP-001-result.md)은 main의 `bb03af920c72f66ebaf6b2d7c3731fd25cd60b18`에서 완료됐다.
- [G02](docs/development/G02.md)는 `feature/g02-v0.1`의 **0.1.0-rc.1 검증 후보**다. DP-002 도메인 계약, DP-003 수동 내보내기, DP-004 독립성 및 후보 검증은 REVIEW 상태다. [검증 기록](docs/development/DP-004.md)과 [릴리스 노트](docs/releases/v0.1-rc.md)를 참고한다.
- Windows 사용자 검증과 최종 승인 대기 중이다. G02를 main에 병합하거나 태그 또는 정식 릴리스를 발행하지 않았다.
- CLI는 AI 없이 help, version, doctor, export를 지원한다. 예약과 실행은 데이터 계약만 제공한다. 스킬 자동 선택, 실제 AI 호출, 실제 게임 및 엔진의 동작은 검증하지 않았다.
- 다음 로드맵 항목 DP-005는 미착수다. 실제 저장, Git 작업 공간 관리, 예약과 병렬 처리, 자동 통합과 UI는 제공하지 않는다.
