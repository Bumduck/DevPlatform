---
name: plan-task
description: DevPlatform 작업 한 건의 요구사항과 변경 범위를 정하고 계획 검토를 준비할 때 사용한다.
---

1. AGENTS.md와 docs/standards/DEVELOPMENT.md를 읽고 CURRENT_STATUS.md와 TODO.md에서 작업 ID, 선행 작업, 승인 범위를 확인한다.
2. git status -sb, git rev-parse HEAD, git worktree list로 기준과 기존 변경을 기록한다. docs/workflows/CONCURRENCY.md에 따라 겹치는 경로와 공통 인터페이스를 확인한다.
3. 요구사항 ID, 목표, 제외 항목, 변경 파일, 위험, 테스트와 완료 기준을 계획으로 제시한다. 승인되지 않은 범위는 구현하지 않는다.
