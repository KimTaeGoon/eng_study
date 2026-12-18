import bundledMeta from '../data/words-meta.json'
import { db, type Card, type DayLog, type ExamTag, type Word } from './db'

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

/** 앱에 포함된 단어 데이터를 버전이 바뀐 경우에만 DB에 반영 (큰 JSON은 이때만 불러옴) */
export async function syncBundled() {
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

interface Backup {
  app: 'eng-study'
  version: 1
  exportedAt: string
  userWords: Word[]
  cards: Card[]
  logs: DayLog[]
}

export async function exportBackup(): Promise<Blob> {
  const data: Backup = {
    app: 'eng-study',
    version: 1,
    exportedAt: new Date().toISOString(),
    userWords: await db.words.where('source').equals('user').toArray(),
    cards: await db.cards.toArray(),
    logs: await db.logs.toArray(),
  }
  await db.meta.put({ key: 'lastBackup', value: data.exportedAt })
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export async function restoreBackup(text: string) {
  const data = JSON.parse(text) as Backup
  if (data.app !== 'eng-study') throw new Error('이 앱의 백업 파일이 아닙니다.')
  await db.transaction('rw', db.words, db.cards, db.logs, async () => {
    await db.words.bulkPut(data.userWords)
    await db.cards.bulkPut(data.cards)
    await db.logs.bulkPut(data.logs)
  })
  return { words: data.userWords.length, cards: data.cards.length }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
