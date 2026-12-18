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
}

export interface Meta {
  key: string
  value: unknown
}

export const db = new Dexie('eng-study') as Dexie & {
  words: EntityTable<Word, 'id'>
  cards: EntityTable<Card, 'wordId'>
  logs: EntityTable<DayLog, 'date'>
  meta: EntityTable<Meta, 'key'>
}

db.version(1).stores({
  words: 'id, word, source, *tags',
  cards: 'wordId, due',
  logs: 'date',
  meta: 'key',
})

export function today(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
