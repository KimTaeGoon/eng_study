import Dexie, { type EntityTable } from 'dexie'

/**
 * source
 * - bundled: 앱에 포함된 공개/AI 생성 데이터 (src/data/*.json, 저장소에 커밋됨)
 * - user:    사용자가 직접 입력하거나 가져온 개인 자료 (기기에만 저장, 커밋 금지)
 */
export type Source = 'bundled' | 'user'
export type ExamTag = 'toeic' | 'toefl' | 'common'

export interface Word {
  id: string
  word: string
  meaning: string
  pos?: string
  example?: string
  exampleKo?: string
  tags: ExamTag[]
  source: Source
  /** 단어 목록 내 빈도 순위 (작을수록 먼저 학습). 개인 단어는 없음 */
  rank?: number
}

/** SRS(SM-2) 상태. 한 번도 학습하지 않은 단어는 레코드가 없음 */
export interface Card {
  wordId: string
  ease: number
  interval: number // days
  reps: number
  lapses: number
  due: number // epoch ms
}

/** 날짜별 학습 기록 (date: YYYY-MM-DD, 로컬 시간 기준) */
export interface DayLog {
  date: string
  reviews: number
  newWords: number
  quizzes?: number
  /** 받아쓰기·말하기·쓰기 연습 횟수 */
  practices?: number
}

export interface Meta {
  key: string
  value: unknown
}

/**
 * 4지선다 문제
 * - part5: TOEIC Part 5 빈칸 채우기 / vocab: TOEFL 문맥 속 어휘 / custom: 사용자 입력
 * - 단어 퀴즈 문제는 단어 데이터로 즉석 생성하며 DB에 저장하지 않음 (id: "wq:...")
 */
export type QuestionKind = 'part5' | 'vocab' | 'custom'

export interface Question {
  id: string
  source: Source
  exam: ExamTag
  kind: QuestionKind
  category?: string
  prompt: string
  choices: string[]
  answer: number // choices 인덱스
  explanation?: string
}

export interface Attempt {
  id?: number
  questionId: string
  correct: boolean
  chosen: number // -1: 시간 초과
  at: number
}

/** 오답노트. resolved: 0 진행 중 / 1 완료 (IndexedDB는 boolean 인덱스 불가) */
export interface WrongNote {
  questionId: string
  wrongCount: number
  streak: number // 오답노트에서 연속으로 맞힌 횟수
  memo?: string
  addedAt: number
  updatedAt: number
  resolved: 0 | 1
}

/** 말하기 연습 녹음 (기기에만 저장, 용량 때문에 백업 파일에는 포함하지 않음) */
export interface Recording {
  id?: number
  promptId?: string
  prompt: string
  blob: Blob
  mimeType: string
  durationSec: number
  transcript?: string
  createdAt: number
}

/** 쓰기 연습 답안 */
export interface Writing {
  id?: number
  promptId?: string
  prompt: string
  text: string
  wordCount: number
  minutes: number
  createdAt: number
}

export const db = new Dexie('eng-study') as Dexie & {
  recordings: EntityTable<Recording, 'id'>
  writings: EntityTable<Writing, 'id'>
  words: EntityTable<Word, 'id'>
  cards: EntityTable<Card, 'wordId'>
  logs: EntityTable<DayLog, 'date'>
  meta: EntityTable<Meta, 'key'>
  questions: EntityTable<Question, 'id'>
  attempts: EntityTable<Attempt, 'id'>
  wrongs: EntityTable<WrongNote, 'questionId'>
}

db.version(1).stores({
  words: 'id, word, source, *tags',
  cards: 'wordId, due',
  logs: 'date',
  meta: 'key',
})

db.version(2).stores({
  questions: 'id, source, exam, kind',
  attempts: '++id, questionId, at',
  wrongs: 'questionId, resolved, updatedAt',
})

db.version(3).stores({
  recordings: '++id, createdAt',
  writings: '++id, createdAt',
})

export function today(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
