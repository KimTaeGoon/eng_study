# 영어 공부 (TOEIC / TOEFL)

개인 학습용 PWA. 서버 없이 브라우저(IndexedDB)에 데이터를 저장합니다.

## 실행

```bash
npm install
npm run dev      # 같은 Wi-Fi의 폰에서 http://<PC IP>:5173 접속
npm run build    # dist/ 생성 (정적 호스팅에 올리면 오프라인·홈 화면 설치 가능)
```

## 데이터 구조 — 공개 데이터와 개인 자료 분리

| 구분 | 위치 | 저장소 커밋 |
|---|---|---|
| 기본 단어 (공개 목록 + AI 생성 뜻·예문) | `src/data/words.json` | ✅ |
| 내 단어·교재/기출 자료 | 기기 IndexedDB (앱에서 입력·가져오기) | ❌ |
| 가져올 원본 파일 | `private-data/` | ❌ (.gitignore) |
| 백업 파일 | `*.backup.json` | ❌ (.gitignore) |

## 기본 단어 데이터

- 단어 목록: [TOEIC Service List 1.2](https://www.newgeneralservicelist.com/toeic-service-list) (1,250개), [New Academic Word List 1.2](https://www.newgeneralservicelist.com/new-academic-word-list) (957개) — Browne, Culligan & Phillips, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- 한국어 뜻·품사·예문·예문 번역: AI 생성 (`scripts/gen/*.tsv`). 오류가 있을 수 있음
- `src/data/words.json`은 위 목록의 2차 저작물이므로 **CC BY-SA 4.0**으로 배포됩니다.

수정·추가 방법:

```bash
# scripts/gen/*.tsv 편집 (탭 구분: word  pos  meaning  example  exampleKo)
node scripts/build-words.mjs   # → src/data/words.json, words-meta.json 생성 (내용이 바뀌면 version 자동 증가)
```

`version`이 바뀌면 앱 실행 시 기기의 기본 단어가 다시 동기화됩니다. 학습 기록과 내 단어는 유지됩니다.

## 기본 연습 문제

- TOEIC Part 5 스타일 400문제, TOEFL 문맥 어휘 200문제 — **AI가 새로 작성한 문제이며 기출이 아님**
- 원본: `scripts/questions/*.tsv` (탭 구분: `id exam kind category prompt A|B|C|D answer explanation`)
- `node scripts/build-questions.mjs` → `src/data/questions.json` (보기 순서는 id 기반으로 섞임, 형식 검증 포함)
- **id는 바꾸지 말 것** — 사용자 기기의 풀이 기록·오답노트가 id로 연결됨
- 앱에서 🚩 신고된 문제 목록을 복사해 오면 해당 id의 문제를 수정

## 구조

```
src/lib/db.ts      Dexie 스키마 (words, cards, logs, meta)
src/lib/srs.ts     SM-2 간격 반복 알고리즘
src/lib/study.ts   오늘의 학습 큐, 채점, 연속 학습일, 설정
src/lib/data.ts    기본 단어 동기화, CSV/JSON 가져오기, 백업/복원
src/pages/         홈 · 학습(플래시카드) · 단어장 · 설정
```
