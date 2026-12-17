import type { Card } from './db'

/** 0: 모름(다시) · 1: 어려움 · 2: 알맞음 · 3: 쉬움 */
export type Grade = 0 | 1 | 2 | 3

const DAY = 24 * 60 * 60 * 1000

export function newCard(wordId: string): Card {
  return { wordId, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: Date.now() }
}

/** SM-2 변형. 틀리면 10분 뒤 다시, 맞히면 간격을 ease만큼 늘림 */
export function review(card: Card, grade: Grade, now = Date.now()): Card {
  const c = { ...card }
  if (grade === 0) {
    c.reps = 0
    c.lapses += 1
    c.interval = 0
    c.ease = Math.max(1.3, c.ease - 0.2)
    c.due = now + 10 * 60 * 1000
    return c
  }

  const q = grade + 2 // SM-2 품질 3~5로 변환
  c.ease = Math.max(1.3, c.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
  if (c.reps === 0) c.interval = grade === 3 ? 4 : 1
  else if (c.reps === 1) c.interval = grade === 3 ? 7 : grade === 1 ? 2 : 3
  else c.interval = Math.round(c.interval * (grade === 1 ? 1.2 : grade === 3 ? c.ease * 1.3 : c.ease))
  c.reps += 1
  c.due = startOfDay(now) + c.interval * DAY
  return c
}

/** 버튼에 표시할 다음 복습 간격 */
export function previewLabel(card: Card, grade: Grade): string {
  const next = review(card, grade)
  if (grade === 0) return '10분'
  return `${next.interval}일`
}

function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(4, 0, 0, 0) // 새벽 4시 기준으로 하루를 나눔
  return d.getTime()
}
