---
name: implement-task
description: 승인된 DevPlatform 작업 하나를 구현하고 변경 범위를 점검할 때 사용한다.
---

1. AGENTS.md와 승인된 계획을 대조하고 docs/workflows/DEVELOPMENT_FLOW.md에서 현재 단계를 확인한다.
2. 작업 브랜치와 기존 변경을 확인한다. 다른 작업과 파일이나 API가 겹치면 쓰기를 멈추고 docs/workflows/CONCURRENCY.md를 따른다.
3. ARCHITECTURE.md의 경계에 맞춰 코드와 테스트를 함께 작성한다. 승인 범위가 달라지면 다시 계획한다.
4. git diff와 미추적 파일을 검토하고 docs/testing/QUALITY.md에 따라 검증 결과와 남은 위험을 기록한다.
