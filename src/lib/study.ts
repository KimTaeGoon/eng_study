import { db, today, type Card, type ExamTag, type Word } from './db'
import { newCard, review, type Grade } from './srs'

export interface Settings {
  dailyNew: number
  tags: ExamTag[] // 비어 있으면 전체
}

const DEFAULT_SETTINGS: Settings = { dailyNew: 10, tags: [] }

export async function getSettings(): Promise<Settings> {
  const m = await db.meta.get('settings')
  return { ...DEFAULT_SETTINGS, ...(m?.value as Partial<Settings> | undefined) }
}

export async function saveSettings(s: Settings) {
  await db.meta.put({ key: 'settings', value: s })
}

export interface QueueItem {
  word: Word
  card: Card
  isNew: boolean
}

function matchesTags(w: Word, tags: ExamTag[]) {
  return tags.length === 0 || w.tags.some((t) => tags.includes(t))
}

/** 오늘 학습할 카드: 복습 예정 카드 + 남은 신규 할당량 */
export async function buildQueue(now = Date.now()): Promise<QueueItem[]> {
  const settings = await getSettings()
  const dueCards = await db.cards.where('due').belowOrEqual(now).toArray()
  const dueWords = await db.words.bulkGet(dueCards.map((c) => c.wordId))
  const due: QueueItem[] = []
  dueCards.forEach((card, i) => {
    const word = dueWords[i]
    if (word) due.push({ word, card, isNew: false })
  })

  const log = await db.logs.get(today())
  const remainingNew = Math.max(0, settings.dailyNew - (log?.newWords ?? 0))
  const fresh: QueueItem[] = []
  if (remainingNew > 0) {
    const studied = new Set(await db.cards.toCollection().primaryKeys())
    // 개인 단어(rank 없음)를 먼저, 그다음 빈도 순위 순
    const candidates = (await db.words.filter((w) => !studied.has(w.id) && matchesTags(w, settings.tags)).toArray())
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
      .slice(0, remainingNew)
    for (const word of candidates) fresh.push({ word, card: newCard(word.id), isNew: true })
  }

  return [...shuffle(due), ...fresh]
}

export async function countToday() {
  const items = await buildQueue()
  return {
    due: items.filter((i) => !i.isNew).length,
    fresh: items.filter((i) => i.isNew).length,
  }
}

export async function grade(item: QueueItem, g: Grade): Promise<Card> {
  const next = review(item.card, g)
  const date = today()
  await db.transaction('rw', db.cards, db.logs, async () => {
    await db.cards.put(next)
    const log = (await db.logs.get(date)) ?? { date, reviews: 0, newWords: 0 }
    log.reviews += 1
    if (item.isNew) log.newWords += 1
    await db.logs.put(log)
  })
  return next
}

/** 오늘(또는 어제)까지 연속으로 학습한 날 수 */
export async function streak(): Promise<number> {
  const dates = new Set(
    (await db.logs.toArray()).filter((l) => l.reviews > 0 || (l.quizzes ?? 0) > 0 || (l.practices ?? 0) > 0).map((l) => l.date),
  )
  const d = new Date()
  if (!dates.has(today(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (dates.has(today(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
