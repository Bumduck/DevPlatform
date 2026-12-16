---
name: integrate-task
description: DevPlatform 작업의 통합 준비 상태와 최종 승인 조건을 검토할 때 사용한다.
---

1. AGENTS.md, docs/workflows/CONCURRENCY.md와 docs/workflows/DEVELOPMENT_FLOW.md를 확인한다. 통합 담당자, 기준 SHA, 변경 범위, 리뷰 결과를 대조한다.
2. 충돌이나 사용자 변경이 있으면 보존하고 보고한다. 기준 또는 후보가 바뀌면 이전 검증과 승인을 재사용하지 않는다.
3. 후보 SHA의 회귀 검증 결과와 직접 확인 절차를 제시한다. 구현 승인을 병합 권한으로 해석하지 않는다. 명시적 승인 없이 커밋, push, 병합, 작업 공간 정리를 실행하지 않는다.
