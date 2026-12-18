import questionsMeta from '../data/questions-meta.json'
import bundledMeta from '../data/words-meta.json'
import { db, type Attempt, type Card, type DayLog, type ExamTag, type Question, type Word, type Writing, type WrongNote } from './db'

type RawWord = {
  word: string
  meaning: string
  pos?: string
  example?: string
  exampleKo?: string
  tags?: string[]
  rank?: number
}

const VALID_TAGS: ExamTag[] = ['toeic', 'toefl', 'common']

function normalize(raw: RawWord, source: Word['source']): Word {
  const tags = (raw.tags ?? [])
    .map((t) => t.toLowerCase())
    .filter((t): t is ExamTag => VALID_TAGS.includes(t as ExamTag))
  return {
    id: `${source === 'bundled' ? 'b' : 'u'}:${raw.word.trim().toLowerCase()}`,
    word: raw.word.trim(),
    meaning: raw.meaning.trim(),
    pos: raw.pos?.trim() || undefined,
    example: raw.example?.trim() || undefined,
    exampleKo: raw.exampleKo?.trim() || undefined,
    tags: tags.length ? tags : ['common'],
    source,
    rank: raw.rank,
  }
}

/** 앱에 포함된 단어·문제 데이터를 버전이 바뀐 경우에만 DB에 반영 (큰 JSON은 이때만 불러옴) */
export async function syncBundled() {
  await Promise.all([syncWords(), syncQuestions()])
}

async function syncQuestions() {
  const current = await db.meta.get('questionsVersion')
  if (current?.value === questionsMeta.version) return
  const { default: bundled } = await import('../data/questions.json')
  const questions = (bundled.questions as Omit<Question, 'source'>[]).map((q) => ({ ...q, source: 'bundled' as const }))
  await db.transaction('rw', db.questions, db.meta, async () => {
    // 오답노트·시도 기록은 id로 연결되어 있으므로 빠진 문제만 지우고 기록은 남겨 둠
    await db.questions.where('source').equals('bundled').delete()
    await db.questions.bulkPut(questions)
    await db.meta.put({ key: 'questionsVersion', value: bundled.version })
  })
}

async function syncWords() {
  const current = await db.meta.get('bundledVersion')
  if (current?.value === bundledMeta.version) return
  const { default: bundled } = await import('../data/words.json')
  const words = (bundled.words as RawWord[]).map((w) => normalize(w, 'bundled'))
  const ids = new Set(words.map((w) => w.id))
  await db.transaction('rw', db.words, db.cards, db.meta, async () => {
    const stale = await db.words
      .where('source')
      .equals('bundled')
      .filter((w) => !ids.has(w.id))
      .primaryKeys()
    await db.words.bulkDelete(stale)
    await db.cards.bulkDelete(stale) // 목록에서 빠진 단어의 학습 기록도 정리
    await db.words.bulkPut(words)
    await db.meta.put({ key: 'bundledVersion', value: bundled.version })
  })
}

export async function addUserWord(raw: RawWord) {
  const w = normalize(raw, 'user')
  await db.words.put(w)
  return w
}

/** JSON 배열(또는 { words: [...] }) 또는 CSV(word,meaning,pos,example,tags)를 개인 단어로 가져옴 */
export async function importWords(text: string): Promise<number> {
  const trimmed = text.trim()
  let rows: RawWord[]
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed)
    rows = Array.isArray(parsed) ? parsed : parsed.words
  } else {
    rows = parseCsv(trimmed).map(([word = '', meaning = '', pos, example, tags]) => ({
      word,
      meaning,
      pos,
      example,
      tags: tags ? tags.split(/[|;\s]+/) : undefined,
    }))
    if (rows[0]?.word.toLowerCase() === 'word') rows.shift() // 헤더 행
  }
  const words = rows.filter((r) => r?.word && r?.meaning).map((r) => normalize(r, 'user'))
  await db.words.bulkPut(words)
  return words.length
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell)
  rows.push(row)
  return rows.filter((r) => r.some((c) => c.trim()))
}

// ---------- 백업 / 복원 ----------

/** 백업에 포함할 설정 키 (기본 데이터 버전 등은 제외) */
const BACKUP_META_KEYS = ['settings', 'quizSettings', 'flagged', 'goal', 'listenSettings', 'speakSettings']

interface Backup {
  app: 'eng-study'
  version: 1 | 2
  exportedAt: string
  userWords: Word[]
  cards: Card[]
  logs: DayLog[]
  // version 2~
  userQuestions?: Question[]
  attempts?: Attempt[]
  wrongs?: WrongNote[]
  writings?: Writing[]
  meta?: { key: string; value: unknown }[]
}

export async function exportBackup(): Promise<Blob> {
  const data: Backup = {
    app: 'eng-study',
    version: 2,
    exportedAt: new Date().toISOString(),
    userWords: await db.words.where('source').equals('user').toArray(),
    cards: await db.cards.toArray(),
    logs: await db.logs.toArray(),
    userQuestions: await db.questions.where('source').equals('user').toArray(),
    attempts: await db.attempts.toArray(),
    wrongs: await db.wrongs.toArray(),
    writings: await db.writings.toArray(),
    meta: (await db.meta.bulkGet(BACKUP_META_KEYS)).filter((m) => m !== undefined),
  }
  await db.meta.put({ key: 'lastBackup', value: data.exportedAt })
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export async function restoreBackup(text: string) {
  const data = JSON.parse(text) as Backup
  if (data.app !== 'eng-study') throw new Error('이 앱의 백업 파일이 아닙니다.')
  await db.transaction('rw', [db.words, db.cards, db.logs, db.questions, db.attempts, db.wrongs, db.writings, db.meta], async () => {
    await db.words.bulkPut(data.userWords)
    await db.cards.bulkPut(data.cards)
    await db.logs.bulkPut(data.logs)
    await db.questions.bulkPut(data.userQuestions ?? [])
    // 시도 기록은 자동 증가 id라 (문제, 시각)이 같은 기록은 건너뛰고 id 없이 추가
    const key = (a: Attempt) => `${a.questionId}|${a.at}`
    const existing = new Set((await db.attempts.toArray()).map(key))
    await db.attempts.bulkAdd(
      (data.attempts ?? []).filter((a) => !existing.has(key(a))).map(({ id: _id, ...a }) => a),
    )
    await db.wrongs.bulkPut(data.wrongs ?? [])
    const seen = new Set((await db.writings.toArray()).map((w) => w.createdAt))
    await db.writings.bulkAdd((data.writings ?? []).filter((w) => !seen.has(w.createdAt)).map(({ id: _id, ...w }) => w))
    await db.meta.bulkPut((data.meta ?? []).filter((m) => BACKUP_META_KEYS.includes(m.key)))
  })
  return { words: data.userWords.length, cards: data.cards.length, questions: data.userQuestions?.length ?? 0 }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
