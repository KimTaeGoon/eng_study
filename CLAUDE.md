# 프로젝트 규칙

개인 TOEIC/TOEFL 학습용 PWA (Vite + React + TS + Dexie). GitHub Pages에 **공개 저장소**로 배포됨.

## 🔒 개인 정보 · 저작권 자료는 절대 Git에 올리지 않는다

저장소와 배포된 사이트는 누구나 볼 수 있다. 아래는 커밋·빌드 결과물에 포함되면 안 된다.

- 사용자의 학습 기록, 내 단어, 백업 파일(`*.backup.json`)
- 교재·기출 문제 등 저작권 자료 → `private-data/` 또는 기기 IndexedDB에만
- API 키, DB 접속 정보, 토큰 → `.env.local`에만 (`.env.example`에는 키 이름만)
- 개인 식별 정보(이메일, 이름, 전화번호 등)를 코드·시드 데이터·테스트 픽스처에 하드코딩 금지

DB/백엔드를 추가할 때:
- 비밀 키는 `VITE_` 접두사 환경 변수에 넣지 않는다 (빌드 결과물에 그대로 노출됨). 브라우저에서는 공개용 키(anon key 등)만 쓰고 접근 제어는 서버 측 규칙(RLS 등)으로 한다.
- 새로 생기는 로컬 DB 파일, 덤프, 마이그레이션 시드에 실데이터가 들어가는 경로는 먼저 `.gitignore`에 추가한다.
- 커밋 전 `git status`/`git diff --cached`로 스테이징 내용을 확인한다. `.githooks/pre-commit`이 금지 파일·비밀 패턴을 검사하며, `--no-verify`로 우회하지 않는다.

## 데이터 구분

- `src/data/*.json` (커밋됨): 공개 단어 목록 + AI 생성 뜻·예문, AI가 새로 작성한 연습 문제만. `source: 'bundled'`. 기출·교재 문제를 여기에 넣지 않는다.
- IndexedDB `source: 'user'`: 사용자 입력/가져온 자료(내 단어, 내 문제), 풀이 기록, 오답노트, 쓰기 답안, 말하기 녹음. 백업 파일로만 기기 밖으로 나감(녹음은 백업에서도 제외). 녹음·음원 파일을 서버나 외부 API로 보내는 기능을 추가하지 않는다.
- 기본 문제 id(`scripts/questions/*.tsv`)는 변경 금지 — 기기의 풀이 기록·오답노트가 id로 연결됨.

## 명령

- `npm run dev` / `npm run build` / `npm run lint`
- 클론 후 훅 활성화: `git config core.hooksPath .githooks`
