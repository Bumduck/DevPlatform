---
name: verify-task
description: DevPlatform의 로컬 검증을 실행하고 재현 가능한 증거를 남길 때 사용한다.
---

1. AGENTS.md와 docs/testing/QUALITY.md를 확인한다. OS, 도구 버전, HEAD와 작업 트리 상태를 기록한다.
2. README.md의 npm run verify와 작업별 검증을 실행한다. 대상 프로젝트가 필요한 테스트는 임시 저장소에서 수행한다.
3. 각 명령의 종료 코드와 비밀정보를 제외한 로그, 통과·실패·건너뜀·미실행 수를 구분한다. 실패 시 원인을 조사하고 수정 후 같은 기준으로 재검증한다.
