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

`src/data/words.json`의 `version`을 올리면 앱 실행 시 기본 단어가 다시 동기화됩니다.

## 구조

```
src/lib/db.ts      Dexie 스키마 (words, cards, logs, meta)
src/lib/srs.ts     SM-2 간격 반복 알고리즘
src/lib/study.ts   오늘의 학습 큐, 채점, 연속 학습일, 설정
src/lib/data.ts    기본 단어 동기화, CSV/JSON 가져오기, 백업/복원
src/pages/         홈 · 학습(플래시카드) · 단어장 · 설정
```
