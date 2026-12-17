# Claude 작업 규칙

- 사용자와 한국어로 대화한다. 쉬운 말로 설명한다.
- 고친 내용은 PR 없이 `main` 에 바로 올린다 (저장소 주인이 허락함).
  사용자가 "PR로 줘" 라고 하면 그때만 PR 을 만든다.
- 올리기 전에 반드시 테스트를 돌리고, 하나라도 실패하면 올리지 말고 먼저 알린다.
  - 보안 규칙: `cd tests && npm install && npm test`
  - 앱 전체: `cd tests/e2e && npm install && npm test` (페이지 에러 0개여야 함)
- 올린 뒤에는 무엇을 바꿨는지 알리고, GitHub Pages 배포가 끝났는지 확인한다.
- 화면 파일(`index.html`, `script.js`, `js/`, `style.css`, 그림·모델)을 바꾸면 버전 번호를 올린다.
  방법은 `DEVELOPMENT.md` 의 "버전 번호 올리기" 를 따른다.
- `firestore.rules` 를 바꾸면 사이트에 자동으로 반영되지 않는다.
  사용자에게 Firebase 콘솔 → Firestore → 규칙에 붙여넣어 게시하도록 안내하고,
  규칙이 필요한 코드 변경이면 규칙을 먼저 게시한 뒤에 코드를 올린다.
- 실제 Firebase(운영 데이터)에는 직접 접속하거나 요청을 보내지 않는다. 확인은 로컬 에뮬레이터로 한다.
