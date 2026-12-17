# 작업 백로그

이 표는 로드맵 백로그의 간략 상태이며 실행 도메인 상태 머신은 `docs/workflows/DEVELOPMENT_FLOW.md`에 정의한다. 상태는 TODO / PLANNED / IN_PROGRESS / BLOCKED / REVIEW / DONE. DONE은 검증 증거와 사용자 승인 정책을 충족해야 한다. 실제 상태 원본은 통합 담당자가 관리한다.

| ID | 버전 | 작업 | 선행 | 상태 |
|---|---|---|---|---|
| DP-001 | 0.1 | 코어 구조, CLI, 검증 명령, 수동 실행 기반 | - | DONE |
| DP-002 | 0.1 | 도메인 계약 및 상태 전이, JSON 스키마/테스트 | DP-001 | DONE |
| DP-003 | 0.1 | 수동 작업 컨텍스트 내보내기, 프로필/인수인계 | DP-002 | DONE |
| DP-004 | 0.1 | AI 없는 개발 검증 및 v0.1 승인 | DP-003 | DONE |
| DP-005 | 0.2 | 로컬 프로젝트 등록 및 작업 저장 | DP-004 | DONE |
| DP-006 | 0.2 | Git 읽기 어댑터와 경계 검증 | DP-005 | DONE |
| DP-007 | 0.2 | worktree 생성/정리, 사용자 변경 보호 | DP-006 | DONE |
| DP-008 | 0.3 | 원자적 작업 예약/겹침 및 범위 확장 통제 | DP-007 | TODO |
| DP-009 | 0.3 | 의존성 DAG와 병렬 스케줄링 | DP-008 | TODO |
| DP-010 | 0.3 | 외부 변경 탐지, 재개, 장애 복구 | DP-008 | TODO |
| DP-011 | 0.4 | 테스트 실행/증거 및 독립 리뷰 | DP-009, DP-010 | TODO |
| DP-012 | 0.4 | 통합 브랜치, 승인 SHA 검증, 복구 | DP-011 | TODO |
| DP-013 | 0.4 | 임시 저장소 통합 시나리오 및 실제 프로젝트 적용 계획 | DP-012 | TODO |
| DP-014 | 0.5 | AI 어댑터 계약/수동 어댑터 정식화 | DP-013 | TODO |
| DP-015 | 0.5 | Codex 공식 인터페이스 검증/연동 | DP-014 | TODO |
| DP-016 | 0.6 | 다른 AI 제품 연결 및 교차 검증 | DP-015 | TODO |
| DP-017 | 0.7 | 다중 프로젝트 운영 및 한도 | DP-016 | TODO |
| DP-018 | 0.8 | 웹 관리 UI 및 권한/승인 | DP-017 | TODO |
| DP-019 | 0.9 | NAS/Cloud/백업/복구 | DP-018 | TODO |
| DP-020 | 1.0 | 독립성/호환성/안정화 릴리스 | DP-019 | TODO |

DP-001 완료. [PR #1](https://github.com/Bumduck/DevPlatform/pull/1) 및 [작업 결과](docs/development/DP-001-result.md) 참고. G02의 DP-002~004 완료. [v0.1.0 릴리스 노트](docs/releases/v0.1.0.md)와 [검증 기록](docs/development/DP-004.md) 참고. [G03](docs/development/G03.md) DP-005~007은 Windows 검증과 최종 승인을 마쳤다. [v0.2.0 릴리스 노트](docs/releases/v0.2.0.md) 참고. DP-008 이후 미착수다.
