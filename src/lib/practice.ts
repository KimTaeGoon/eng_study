import prompts from '../data/prompts.json'
import { db, today, type ExamTag, type Word } from './db'
import { shuffle } from './quiz'

// ---------- 공통 ----------

/** 받아쓰기·말하기·쓰기 1회 완료를 오늘 기록에 반영 */
export async function logPractice() {
  const date = today()
  await db.transaction('rw', db.logs, async () => {
    const log = (await db.logs.get(date)) ?? { date, reviews: 0, newWords: 0 }
    log.practices = (log.practices ?? 0) + 1
    await db.logs.put(log)
  })
}

// ---------- 받아쓰기 ----------

export interface DictationItem {
  wordId: string
  word: string
  sentence: string
  translation?: string
}

/** 단어 예문으로 받아쓰기 문장 구성. 학습한 단어의 예문을 우선 */
export async function buildDictation(count: number, tags: ExamTag[]): Promise<DictationItem[]> {
  const words = (await db.words.toArray()).filter(
    (w): w is Word & { example: string } => !!w.example && (tags.length === 0 || w.tags.some((t) => tags.includes(t))),
  )
  const learned = new Set(await db.cards.toCollection().primaryKeys())
  const ordered = [...shuffle(words.filter((w) => learned.has(w.id))), ...shuffle(words.filter((w) => !learned.has(w.id)))]
  return shuffle(ordered.slice(0, count)).map((w) => ({ wordId: w.id, word: w.word, sentence: w.example, translation: w.exampleKo }))
}

export type Token = { text: string; status: 'ok' | 'missing' | 'extra' }

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

/**
 * 단어 단위 비교 (LCS). 대소문자·문장부호는 무시
 * target: 원문 단어마다 ok / missing,  extra: 사용자가 쓴 단어 중 원문에 없는 것
 */
export function compareDictation(target: string, answer: string) {
  const original = target.split(/\s+/).filter(Boolean)
  const t = original.map((w) => norm(w).join(' '))
  const a = norm(answer)
  const dp = Array.from({ length: t.length + 1 }, () => new Array<number>(a.length + 1).fill(0))
  for (let i = t.length - 1; i >= 0; i--)
    for (let j = a.length - 1; j >= 0; j--) dp[i][j] = t[i] === a[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])

  const targetTokens: Token[] = []
  const extra: string[] = []
  let i = 0
  let j = 0
  while (i < t.length || j < a.length) {
    if (i < t.length && j < a.length && t[i] === a[j]) {
      targetTokens.push({ text: original[i], status: 'ok' })
      i++
      j++
    } else if (j < a.length && (i >= t.length || dp[i][j + 1] >= dp[i + 1][j])) {
      extra.push(a[j++])
    } else {
      targetTokens.push({ text: original[i], status: t[i] ? 'missing' : 'ok' })
      i++
    }
  }
  const scored = targetTokens.filter((_, k) => t[k])
  const ok = scored.filter((x) => x.status === 'ok').length
  return { tokens: targetTokens, extra, score: scored.length ? ok / scored.length : 1 }
}

// ---------- 말하기·쓰기 주제 ----------

export interface PracticePrompt {
  id: string
  kind: 'speaking' | 'writing'
  type: string
  text: string
}

export const PROMPTS = prompts.prompts as PracticePrompt[]

export function randomPrompt(kind: PracticePrompt['kind'], exceptId?: string) {
  const pool = PROMPTS.filter((p) => p.kind === kind && p.id !== exceptId)
  return pool[Math.floor(Math.random() * pool.length)]
}

export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

// ---------- 녹음 ----------

/** 기기가 지원하는 녹음 형식 (안드로이드 Chrome: webm, iOS Safari: mp4) */
export function recorderMimeType() {
  if (typeof MediaRecorder === 'undefined') return undefined
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t))
}

/** 브라우저 음성 인식 (Chrome 계열). 지원하지 않으면 null */
type RecognitionCtor = new () => {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
export function getRecognition(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** 짧은 알림음 (준비 시간 끝 / 답변 시간 끝) */
export function beep(freq = 880, ms = 200) {
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    osc.frequency.value = freq
    osc.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + ms / 1000)
    osc.onended = () => ctx.close()
  } catch {
    // 소리를 낼 수 없는 환경이면 무시
  }
}

// ---------- 목표(D-day) ----------

export interface Goal {
  exam: string
  date: string // YYYY-MM-DD
  target?: string
}

export async function getGoal(): Promise<Goal | undefined> {
  return (await db.meta.get('goal'))?.value as Goal | undefined
}

export async function saveGoal(goal: Goal | null) {
  if (goal) await db.meta.put({ key: 'goal', value: goal })
  else await db.meta.delete('goal')
}

/** 오늘 기준 남은 일수 (시험 당일 0, 지나면 음수) */
export function daysUntil(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const target = new Date(y, m - 1, d).getTime()
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.round((target - start) / 86_400_000)
}
