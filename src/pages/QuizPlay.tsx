import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import RichText from '../components/RichText'
import type { Question } from '../lib/db'
import { getFlagged, recordAnswer, SET_LABEL, toggleFlag, type SetKind } from '../lib/quiz'
import { speak } from '../lib/tts'

export interface PlayState {
  kind: SetKind
  items: Question[]
  timeLimit: number
}

const LETTERS = ['A', 'B', 'C', 'D']

export default function QuizPlay() {
  const state = useLocation().state as PlayState | null
  const navigate = useNavigate()
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [results, setResults] = useState<boolean[]>([])
  const [flagged, setFlagged] = useState<Set<string>>(new Set())
  const [left, setLeft] = useState(state?.timeLimit ?? 0)
  const [startedAt] = useState(() => Date.now())
  const [minutes, setMinutes] = useState(0)

  const q = state?.items[index]
  const answered = chosen !== null
  const timeLimit = state?.timeLimit ?? 0

  // 렌더 시점의 q로 채점 (타이머 콜백에서도 최신 값을 쓰도록 ref에 보관)
  const chooseRef = useRef<(i: number) => void>(() => {})
  useLayoutEffect(() => {
    chooseRef.current = (i: number) => {
      if (!q || answered) return
      setChosen(i)
      recordAnswer(q, i).then((ok) => setResults((r) => [...r, ok]))
    }
  })

  useEffect(() => {
    getFlagged().then((l) => setFlagged(new Set(l)))
  }, [])

  // 문제당 제한 시간: 문제가 바뀌면 다시 시작, 0이 되면 시간 초과(-1)로 채점
  useEffect(() => {
    if (!timeLimit || answered || !q) return
    const deadline = Date.now() + timeLimit * 1000
    const t = setInterval(() => {
      const s = Math.ceil((deadline - Date.now()) / 1000)
      setLeft(s)
      if (s <= 0) chooseRef.current(-1)
    }, 250)
    return () => clearInterval(t)
  }, [index, answered, q, timeLimit])

  if (!state || state.items.length === 0) return <Navigate to="/quiz" replace />

  const choose = (i: number) => chooseRef.current(i)

  function next() {
    setChosen(null)
    setLeft(timeLimit)
    if (index + 1 >= state!.items.length) setMinutes(Math.max(1, Math.round((Date.now() - startedAt) / 60000)))
    setIndex((i) => i + 1)
  }

  if (!q) {
    const correct = results.filter(Boolean).length
    return (
      <div className="card mt-6 space-y-4 text-center">
        <div className="text-sm text-slate-500">{SET_LABEL[state.kind]}</div>
        <div className="text-5xl font-bold">
          {correct}
          <span className="text-2xl text-slate-400">/{results.length}</span>
        </div>
        <div className="text-slate-500">
          정답률 {Math.round((correct / results.length) * 100)}% · 약 {minutes}분
        </div>
        {correct < results.length && <p className="text-sm">틀린 문제는 오답노트에 저장되었습니다.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Link to="/quiz/wrong" className="btn-ghost">
            오답노트
          </Link>
          <button type="button" className="btn-primary" onClick={() => navigate('/quiz', { replace: true })}>
            완료
          </button>
        </div>
      </div>
    )
  }

  const isWordQuiz = q.id.startsWith('wq:')
  const isFlagged = flagged.has(q.id)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <Link to="/quiz" className="px-1">
          ✕
        </Link>
        <span>
          {SET_LABEL[state.kind]} · {index + 1}/{state.items.length}
        </span>
        <span className={`min-w-10 text-right tabular-nums ${state.timeLimit && left <= 5 && !answered ? 'font-bold text-rose-600' : ''}`}>
          {state.timeLimit ? `${Math.max(0, left)}초` : ''}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
        <div className="h-full bg-blue-600 transition-all" style={{ width: `${(index / state.items.length) * 100}%` }} />
      </div>

      <div className="card space-y-2">
        {q.category && !isWordQuiz && <div className="text-xs text-slate-500">{q.category}</div>}
        <div className={`leading-relaxed ${isWordQuiz ? 'py-4 text-center text-2xl' : 'text-lg'}`}>
          <RichText text={q.prompt} />
        </div>
        {state.kind === 'word-meaning' && (
          <div className="text-center">
            <button type="button" className="text-xl" onClick={() => speak(q.prompt.replace(/\*\*|\s*\(.*\)$/g, ''))} aria-label="발음 듣기">
              🔊
            </button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        {q.choices.map((c, i) => {
          let cls = 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'
          if (answered && i === q.answer) cls = 'bg-emerald-50 ring-emerald-500 dark:bg-emerald-950'
          else if (answered && i === chosen) cls = 'bg-rose-50 ring-rose-500 dark:bg-rose-950'
          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => choose(i)}
              className={`flex w-full items-start gap-3 rounded-xl p-3 text-left ring-1 transition active:scale-[0.99] ${cls}`}
            >
              <span className="font-semibold text-slate-400">{LETTERS[i] ?? i + 1}</span>
              <span className="flex-1">{c}</span>
              {answered && i === q.answer && <span>✅</span>}
              {answered && i === chosen && i !== q.answer && <span>❌</span>}
            </button>
          )
        })}
      </div>

      {answered && (
        <div className="space-y-3">
          <div className={`card text-sm ${chosen === q.answer ? 'border-l-4 border-emerald-500' : 'border-l-4 border-rose-500'}`}>
            <div className="mb-1 font-semibold">
              {chosen === q.answer ? '정답입니다!' : chosen === -1 ? '시간 초과' : `오답 — 정답은 ${LETTERS[q.answer]}`}
            </div>
            {q.explanation && <RichText text={q.explanation} className="text-slate-600 dark:text-slate-300" />}
          </div>
          <div className="flex gap-2">
            {q.source === 'bundled' && !isWordQuiz && (
              <button
                type="button"
                className="btn-ghost px-3 text-sm"
                onClick={async () => {
                  const on = await toggleFlag(q.id)
                  setFlagged((s) => {
                    const n = new Set(s)
                    if (on) n.add(q.id)
                    else n.delete(q.id)
                    return n
                  })
                }}
              >
                {isFlagged ? '🚩 신고됨' : '🚩 문제 오류 신고'}
              </button>
            )}
            <button type="button" className="btn-primary flex-1" onClick={next}>
              {index + 1 < state.items.length ? '다음 문제' : '결과 보기'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
