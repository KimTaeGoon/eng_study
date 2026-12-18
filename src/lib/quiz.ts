import { db, today, type ExamTag, type Question, type WrongNote, type Word } from './db'

/** 오답노트에서 연속으로 이만큼 맞히면 자동으로 '완료' 처리 */
export const RESOLVE_STREAK = 2

export type SetKind = 'toeic-p5' | 'toefl-vocab' | 'user' | 'word-meaning' | 'meaning-word' | 'wrong'

export const SET_LABEL: Record<SetKind, string> = {
  'toeic-p5': 'TOEIC Part 5',
  'toefl-vocab': 'TOEFL 문맥 어휘',
  user: '내 문제',
  'word-meaning': '단어 → 뜻 고르기',
  'meaning-word': '뜻 → 단어 고르기',
  wrong: '오답 다시 풀기',
}

export interface QuizSettings {
  count: number
  timeLimit: number // 문제당 초, 0이면 없음
  wordTags: ExamTag[]
}

const DEFAULT_QUIZ_SETTINGS: QuizSettings = { count: 10, timeLimit: 0, wordTags: [] }

export async function getQuizSettings(): Promise<QuizSettings> {
  const m = await db.meta.get('quizSettings')
  return { ...DEFAULT_QUIZ_SETTINGS, ...(m?.value as Partial<QuizSettings> | undefined) }
}

export async function saveQuizSettings(s: QuizSettings) {
  await db.meta.put({ key: 'quizSettings', value: s })
}

// ---------- 문제 세트 구성 ----------

export async function buildSet(kind: SetKind, settings: QuizSettings): Promise<Question[]> {
  const { count } = settings
  if (kind === 'wrong') {
    const notes = await db.wrongs.where('resolved').equals(0).sortBy('updatedAt')
    const qs = await resolveQuestions(notes.map((n) => n.questionId))
    return shuffle(qs).slice(0, count)
  }
  if (kind === 'word-meaning' || kind === 'meaning-word') return buildWordQuiz(kind, settings)

  const flagged = new Set(await getFlagged())
  const pool = (
    kind === 'user'
      ? await db.questions.where('source').equals('user').toArray()
      : await db.questions.where('kind').equals(kind === 'toeic-p5' ? 'part5' : 'vocab').toArray()
  ).filter((q) => !flagged.has(q.id))

  // 아직 안 푼 문제 우선, 그다음 나머지를 무작위로
  const tried = new Set(await db.attempts.orderBy('questionId').uniqueKeys())
  const fresh = shuffle(pool.filter((q) => !tried.has(q.id)))
  const seen = shuffle(pool.filter((q) => tried.has(q.id)))
  return shuffle([...fresh, ...seen].slice(0, count))
}

/** id 목록을 문제로 변환. 단어 퀴즈(wq:)는 즉석에서 다시 생성 */
export async function resolveQuestions(ids: string[]): Promise<Question[]> {
  const stored = await db.questions.bulkGet(ids)
  const words = await wordPool()
  const byId = new Map(words.map((w) => [w.id, w]))
  const out: Question[] = []
  ids.forEach((id, i) => {
    const q = stored[i]
    if (q) return void out.push(q)
    const m = id.match(/^wq:([mw]):(.+)$/)
    const w = m && byId.get(m[2])
    if (w) out.push(makeWordQuestion(w, m[1] === 'm' ? 'word-meaning' : 'meaning-word', words))
  })
  return out
}

// ---------- 단어 퀴즈 ----------

function wordPool() {
  return db.words.toArray()
}

async function buildWordQuiz(kind: 'word-meaning' | 'meaning-word', settings: QuizSettings) {
  const words = await wordPool()
  const inRange = words.filter((w) => settings.wordTags.length === 0 || w.tags.some((t) => settings.wordTags.includes(t)))
  // 카드로 학습한 단어를 우선 출제 (복습 효과), 부족하면 나머지에서
  const learned = new Set(await db.cards.toCollection().primaryKeys())
  const picked = [...shuffle(inRange.filter((w) => learned.has(w.id))), ...shuffle(inRange.filter((w) => !learned.has(w.id)))]
  return shuffle(picked.slice(0, settings.count).map((w) => makeWordQuestion(w, kind, words)))
}

function makeWordQuestion(w: Word, kind: 'word-meaning' | 'meaning-word', all: Word[]): Question {
  const posKey = (x: Word) => x.pos?.split(/[./]/)[0]
  const meaningKey = (x: Word) => x.meaning.split(/[,;(]/)[0].trim()
  const candidates = all.filter((x) => x.id !== w.id && meaningKey(x) !== meaningKey(w) && x.word.toLowerCase() !== w.word.toLowerCase())
  // 같은 품사 오답을 우선해서 너무 쉽지 않게
  const samePos = shuffle(candidates.filter((x) => posKey(x) === posKey(w)))
  const distractors = [...samePos, ...shuffle(candidates)].filter((x, i, arr) => arr.indexOf(x) === i).slice(0, 3)
  const options = shuffle([w, ...distractors])
  const toMeaning = kind === 'word-meaning'
  return {
    id: `wq:${toMeaning ? 'm' : 'w'}:${w.id}`,
    source: w.source,
    exam: w.tags[0] ?? 'common',
    kind: 'custom',
    category: SET_LABEL[kind],
    prompt: toMeaning ? `**${w.word}**${w.pos ? ` (${w.pos})` : ''}` : `**${w.meaning}**`,
    choices: options.map((o) => (toMeaning ? o.meaning : o.word)),
    answer: options.indexOf(w),
    explanation: [`${w.word}${w.pos ? ` (${w.pos})` : ''}: ${w.meaning}`, w.example, w.exampleKo].filter(Boolean).join('\n'),
  }
}

// ---------- 채점 / 오답노트 ----------

export async function recordAnswer(q: Question, chosen: number): Promise<boolean> {
  const correct = chosen === q.answer
  const now = Date.now()
  const date = today()
  await db.transaction('rw', db.attempts, db.wrongs, db.logs, async () => {
    await db.attempts.add({ questionId: q.id, correct, chosen, at: now })

    const note = await db.wrongs.get(q.id)
    if (!correct) {
      await db.wrongs.put({
        questionId: q.id,
        wrongCount: (note?.wrongCount ?? 0) + 1,
        streak: 0,
        memo: note?.memo,
        addedAt: note?.addedAt ?? now,
        updatedAt: now,
        resolved: 0,
      })
    } else if (note && note.resolved === 0) {
      const streak = note.streak + 1
      await db.wrongs.update(q.id, { streak, updatedAt: now, resolved: streak >= RESOLVE_STREAK ? 1 : 0 })
    }

    const log = (await db.logs.get(date)) ?? { date, reviews: 0, newWords: 0 }
    log.quizzes = (log.quizzes ?? 0) + 1
    await db.logs.put(log)
  })
  return correct
}

export async function updateWrong(id: string, patch: Partial<Pick<WrongNote, 'memo' | 'resolved'>>) {
  await db.wrongs.update(id, { ...patch, ...(patch.resolved === 0 ? { streak: 0 } : {}) })
}

export async function deleteWrong(id: string) {
  await db.wrongs.delete(id)
}

// ---------- 통계 ----------

export interface CategoryStat {
  category: string
  total: number
  correct: number
}

/** 기본 문제의 유형별 정답률 (최근 시도 기준이 아니라 누적) */
export async function categoryStats(): Promise<CategoryStat[]> {
  const [attempts, questions] = await Promise.all([db.attempts.toArray(), db.questions.toArray()])
  const cat = new Map(questions.map((q) => [q.id, q.category ?? '기타']))
  const stats = new Map<string, CategoryStat>()
  for (const a of attempts) {
    const c = cat.get(a.questionId)
    if (!c) continue
    const s = stats.get(c) ?? { category: c, total: 0, correct: 0 }
    s.total++
    if (a.correct) s.correct++
    stats.set(c, s)
  }
  return [...stats.values()]
}

// ---------- 문제 신고 (AI 생성 문제 오류 표시) ----------

export async function getFlagged(): Promise<string[]> {
  return ((await db.meta.get('flagged'))?.value as string[] | undefined) ?? []
}

export async function toggleFlag(id: string): Promise<boolean> {
  const list = await getFlagged()
  const on = !list.includes(id)
  await db.meta.put({ key: 'flagged', value: on ? [...list, id] : list.filter((x) => x !== id) })
  return on
}

// ---------- 직접 입력한 문제 ----------

export interface QuestionDraft {
  exam: ExamTag
  prompt: string
  choices: string[]
  answer: number
  explanation?: string
}

export async function saveUserQuestion(d: QuestionDraft, id?: string) {
  const q: Question = {
    id: id ?? `u:q:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    source: 'user',
    exam: d.exam,
    kind: 'custom',
    category: '내 문제',
    prompt: d.prompt.trim(),
    choices: d.choices.map((c) => c.trim()),
    answer: d.answer,
    explanation: d.explanation?.trim() || undefined,
  }
  await db.questions.put(q)
  return q
}

export async function deleteUserQuestion(id: string) {
  await db.transaction('rw', db.questions, db.wrongs, async () => {
    await db.questions.delete(id)
    await db.wrongs.delete(id)
  })
}

/** JSON 배열을 내 문제로 가져옴. answer는 0-3 또는 'A'-'D' */
export async function importQuestions(text: string): Promise<number> {
  const parsed = JSON.parse(text)
  const rows: unknown[] = Array.isArray(parsed) ? parsed : parsed.questions
  let n = 0
  for (const r of rows as Record<string, unknown>[]) {
    const choices = r.choices as string[] | undefined
    const answer = typeof r.answer === 'number' ? r.answer : 'ABCD'.indexOf(String(r.answer ?? '').toUpperCase())
    if (typeof r.prompt !== 'string' || !Array.isArray(choices) || choices.length < 2 || answer < 0 || answer >= choices.length) continue
    await saveUserQuestion({
      exam: r.exam === 'toefl' ? 'toefl' : 'toeic',
      prompt: r.prompt,
      choices,
      answer,
      explanation: typeof r.explanation === 'string' ? r.explanation : undefined,
    })
    n++
  }
  return n
}

/**
 * 교재 등에서 복사한 문제 텍스트를 지문·보기·정답·해설로 분리
 * 보기: (A) / A. / A) / ①  정답: "정답: B", "Answer: (B)"  해설: "해설:" 이후
 */
export function parsePastedQuestion(text: string): Partial<QuestionDraft> {
  let body = text.replace(/\r/g, '').trim()
  let explanation: string | undefined
  let answer: number | undefined

  const exp = body.match(/(?:^|\n)\s*(?:해설|풀이|explanation)\s*[:：]\s*([\s\S]*)$/i)
  if (exp) {
    explanation = exp[1].trim()
    body = body.slice(0, exp.index).trim()
  }
  const ans = body.match(/(?:^|\n)\s*(?:정답|답|answer)\s*[:：]?\s*\(?([A-D①-④])\)?.*$/im)
  if (ans) {
    answer = toIndex(ans[1])
    body = (body.slice(0, ans.index) + body.slice(ans.index! + ans[0].length)).trim()
  }

  const marker = /(?:^|\s)(?:\(([A-D])\)|([A-D])[.)]|([①-④]))\s*/g
  const hits = [...body.matchAll(marker)]
  if (hits.length < 2) return { prompt: body, explanation, answer }
  const choices = hits.map((h, i) => body.slice(h.index! + h[0].length, hits[i + 1]?.index ?? body.length).trim())
  return { prompt: body.slice(0, hits[0].index).trim(), choices, answer, explanation }
}

function toIndex(ch: string) {
  const i = 'ABCD'.indexOf(ch.toUpperCase())
  return i >= 0 ? i : '①②③④'.indexOf(ch)
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
