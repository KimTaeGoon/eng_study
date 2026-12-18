import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { previewLabel, type Grade } from '../lib/srs'
import { buildQueue, grade, type QueueItem } from '../lib/study'
import { speak } from '../lib/tts'

const GRADES: { g: Grade; label: string; cls: string }[] = [
  { g: 0, label: '모름', cls: 'bg-rose-600' },
  { g: 1, label: '어려움', cls: 'bg-amber-500' },
  { g: 2, label: '알맞음', cls: 'bg-emerald-600' },
  { g: 3, label: '쉬움', cls: 'bg-blue-600' },
]

export default function Study() {
  const [queue, setQueue] = useState<QueueItem[] | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [done, setDone] = useState(0)

  useEffect(() => {
    buildQueue().then(setQueue)
  }, [])

  const item = queue?.[0]

  useEffect(() => {
    if (item) speak(item.word.word)
  }, [item])

  async function answer(g: Grade) {
    if (!item || !queue) return
    const next = await grade(item, g)
    const rest = queue.slice(1)
    // 모름 → 이번 세션 끝에 다시 출제
    setQueue(g === 0 ? [...rest, { ...item, card: next, isNew: false }] : rest)
    setRevealed(false)
    setDone((n) => n + 1)
  }

  if (!queue) return null

  if (!item) {
    return (
      <div className="card mt-10 space-y-4 text-center">
        <div className="text-5xl">🎉</div>
        <p className="font-semibold">{done > 0 ? `${done}장 학습 완료!` : '오늘 학습할 카드가 없습니다.'}</p>
        <div className="grid grid-cols-2 gap-2">
          <Link to="/words" className="btn-ghost">
            📚 단어장
          </Link>
          <Link to="/" className="btn-ghost">
            홈으로
          </Link>
        </div>
      </div>
    )
  }

  const { word } = item
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col gap-4">
      <div className="flex justify-between text-sm text-slate-500">
        <span>{item.isNew ? '🆕 새 단어' : '🔁 복습'}</span>
        <span>남은 카드 {queue.length}</span>
        <Link to="/words">📚 단어장</Link>
      </div>

      <button
        type="button"
        onClick={() => setRevealed(true)}
        className="card flex flex-1 flex-col items-center justify-center gap-3 text-center"
      >
        <div className="text-4xl font-bold break-all">{word.word}</div>
        {word.pos && <div className="text-slate-500">{word.pos}</div>}
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation()
            speak(word.word)
          }}
          className="rounded-full bg-slate-100 px-3 py-1 text-xl dark:bg-slate-800"
        >
          🔊
        </span>

        {revealed ? (
          <div className="mt-4 w-full space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="text-xl font-semibold">{word.meaning}</div>
            {word.example && (
              <div
                className="space-y-1 text-left"
                onClick={(e) => {
                  e.stopPropagation()
                  speak(word.example!)
                }}
              >
                <p className="italic">🔊 {word.example}</p>
                {word.exampleKo && <p className="text-sm text-slate-500">{word.exampleKo}</p>}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-6 text-sm text-slate-400">탭해서 뜻 보기</div>
        )}
      </button>

      {revealed ? (
        <div className="grid grid-cols-4 gap-2">
          {GRADES.map(({ g, label, cls }) => (
            <button key={g} type="button" onClick={() => answer(g)} className={`btn flex-col px-1 py-2 text-white ${cls}`}>
              <span>{label}</span>
              <span className="text-xs font-normal opacity-80">{previewLabel(item.card, g)}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => setRevealed(true)} className="btn-primary">
          뜻 보기
        </button>
      )}
    </div>
  )
}
