# AI 연동 가이드 (향후 구현)

수동 모드와 대화형 모드는 초기부터 작업 컨텍스트를 통해 지원한다. 자동 실행은 v0.5 이후 구현. 각 어댑터는 지원 기능, 인증 방식, 취소/재개, 종료코드, 구조화 이벤트, 비용/사용량 확인 가능 여부, 파일 접근 및 sandbox 정책을 검증한다.

Codex 후보: 공식 `codex exec`(단일 비대화 작업), SDK(프로그램 연동), app-server(상태/이벤트/승인) 중 최소 기능에 맞는 방법 선택. 설치 버전과 공식 문서로 계약을 재검증한다. ChatGPT 요금제 로그인과 API 과금/서비스 한도는 동일하다고 가정하지 않는다. 인증 우회/토큰 수집 금지.

Claude, Gemini, 기타 AI는 공식 CLI/API/SDK를 개별 검토. 미지원 기능은 수동 컨텍스트 전달로 대체하며 자동 연동 성공으로 표시하지 않는다.

참고(2026-12-16 확인):
- https://developers.openai.com/blog/codex-as-a-platform
- https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex
- https://developers.openai.com/blog/skills-agents-sdk
