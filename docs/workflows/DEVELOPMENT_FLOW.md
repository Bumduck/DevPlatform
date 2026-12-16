# 공통 개발 흐름

등록 → 계획(범위/파일/의존성/검증) → 사용자 계획 승인(해시) → 예약 → 격리 작업 → 개별 검증 → 독립 리뷰 → 통합 후보 → 전체 검증 → 사용자 실제 실행 → 최종 승인(SHA) → 병합 → 문서/이력 갱신.

| 상태 | 허용 전이/조건 |
|---|---|
| DRAFT | PLANNED: 계획 작성 |
| PLANNED | APPROVED: 사용자가 계획 승인; DRAFT: 변경 |
| APPROVED | RESERVED: 의존성과 예약 확인; BLOCKED: 충돌 |
| RESERVED | RUNNING: 작업 공간 생성 및 base 확인 |
| RUNNING | PAUSED/BLOCKED/REVIEW: 체크포인트 또는 개별 검증 완료 |
| PAUSED/BLOCKED | PLANNED 또는 APPROVED: 원인 해결 및 재검증 |
| REVIEW | INTEGRATING: 리뷰 통과; RUNNING: 수정 필요 |
| INTEGRATING | AWAITING_APPROVAL: 후보 SHA와 통합 검증 기록 |
| AWAITING_APPROVAL | MERGED: 사용자 최종 승인 및 정확한 후보 반영; REVIEW: 후보/정책 변경 |
| MERGED | DONE: 결과/인수인계/상태 문서 반영 |
| 비종료 상태 | CANCELLED: 안전한 중지, 미커밋 변경 보존 및 예약 정리 절차 |

계획 승인과 병합 승인은 서로 다른 권한이다. 결과가 달라지면 승인을 재요청한다. 실패 상태는 작업 기록에 남기고 관련 작업만 막는다. 재개 시 실제 Git 상태와 기록을 대조한다.

## 실행 방식
- 수동: 사용자가 worktree에서 IDE로 개발하고 diff/검증을 제출.
- 대화형: 작업 컨텍스트(요구사항, base SHA, 허용 범위, 검증 명령)를 AI에 전달. 결과를 가져와 동일 검증 수행.
- 자동: 검증된 어댑터가 제한된 작업 공간에서 수행. 초기에는 제공하지 않음.
- 플랫폼 외부: 변경 사항을 수동 등록하거나 감지 후 기존 작업을 재계획. 외부 변경을 막거나 지우지 않음.

## 작업 결과 양식
작업 ID / 목표 / 변경 파일 / 동작 설명 / 검증 명령과 결과(실패 및 skip 포함) / 리뷰 / 위험 / 수동 확인 / SHA / 다음 단계. 작업별 파일 또는 이벤트로 기록. 공통 상태 문서 동시 수정 금지.
