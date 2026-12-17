# 드림트리 개발 안내

정릉제일교회 유치아동부 3D 교실 웹앱이에요. 빌드 과정 없이 저장소 파일을 그대로 웹에 올려서 써요.

## 파일 구성

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면 뼈대 |
| `style.css` | 화면 꾸미기 |
| `script.js` | 화면 동작 (로그인, 교실, 옷장, 상점, 퀴즈, 친구, 선생님 화면 등) |
| `js/three.js` | 3D 라이브러리(three.js) 불러오기 |
| `js/firebase.js` | Firebase 연결, 설정값, 데이터베이스 경로 |
| `js/state.js` | 여러 파일이 함께 쓰는 상태 (로그인 정보, 학생 목록 등). `state.students` 처럼 씀 |
| `js/data.js` | 욕설 필터, 옷·아이템 목록과 가격 |
| `js/avatar3d.js` | 3D 아바타, 착용 파츠, 날개·GM·칭호 이펙트, 계절 테마 |
| `js/word.js` | 오늘의 말씀 |
| `js/students.js` | 학생 문서 저장, 접속 상태 보내기 |
| `js/extras.js` | 로그인 화면 캐릭터, 배경음악, D-day |
| `firestore.rules` | Firebase 보안 규칙 (Firebase 콘솔 → Firestore → 규칙에 붙여넣어 게시) |

## 고친 뒤 올리기 전에

### 1. 버전 번호 올리기
브라우저가 예전 파일을 쓰지 않도록 모든 `?v=225` 를 다음 번호로 바꿔요.
`index.html`, `script.js`, `js/` 안의 파일 모두에서 **한꺼번에** 바꿔야 해요.
번호가 섞이면 같은 파일을 두 번 불러와서 상태(`state`)가 둘로 나뉘어요.

```bash
sed -i 's/v=225/v=226/g' index.html script.js js/*.js
```

화면 구석의 `v225` 표시(`index.html` 의 `buildTag`, `js/avatar3d.js`, `js/three.js`)도 같이 바꿔 주세요.

### 2. 테스트 돌리기 (Java 와 Node.js 필요)

```bash
cd tests && npm install && npm test
```

보안 규칙 테스트예요. 학생이 코인을 늘리거나 남의 아이디를 보는 등의 공격이 막히는지 확인해요.

```bash
cd tests/e2e && npm install && npm test
```

앱 전체 테스트예요. 실제 Firebase 대신 내 컴퓨터의 가짜 Firebase(에뮬레이터)에 붙여서, 브라우저로 선생님 로그인 → 학생 추가 → 비밀번호 초기화 → 학생 로그인 → 모든 탭을 돌아봐요.
결과 화면은 `tests/e2e/out/` 에 저장돼요. Playwright Chromium 이 설치돼 있어야 해요.

## 3D 모델을 새로 넣었을 때

새 `.glb` 파일을 넣은 뒤 아래를 실행하면 그림을 WebP(최대 1024px)로 줄여요. 이미 줄인 파일은 건너뛰어요.

```bash
cd tools && npm install && npm run optimize-models
```

`male.glb` / `female.glb` 는 `avatar_mask.json` 이 몸의 삼각형 번호를 쓰기 때문에 모양 데이터를 바꾸는 압축(meshopt, draco)을 쓰면 안 돼요. 이 도구는 그림만 바꿔요.
