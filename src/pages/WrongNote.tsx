import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import RichText from '../components/RichText'
import { db, type Question, type WrongNote as Note } from '../lib/db'
import { buildSet, deleteWrong, getQuizSettings, RESOLVE_STREAK, resolveQuestions, updateWrong } from '../lib/quiz'
import type { PlayState } from './QuizPlay'

const LETTERS = ['A', 'B', 'C', 'D']

export default function WrongNote() {
  const navigate = useNavigate()
  const [showResolved, setShowResolved] = useState(false)

  const data = useLiveQuery(async () => {
    const notes = await db.wrongs
      .where('resolved')
      .equals(showResolved ? 1 : 0)
      .reverse()
      .sortBy('updatedAt')
    const qs = await resolveQuestions(notes.map((n) => n.questionId))
    const byId = new Map(qs.map((q) => [q.id, q]))
    return notes.map((n) => ({ note: n, q: byId.get(n.questionId) })).filter((x): x is { note: Note; q: Question } => !!x.q)
  }, [showResolved])

  async function retry() {
    const s = await getQuizSettings()
    const items = await buildSet('wrong', { ...s, count: 1000 })
    if (items.length === 0) return
    const state: PlayState = { kind: 'wrong', items, timeLimit: 0 }
    navigate('/quiz/play', { state })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Link to="/quiz" className="px-1 text-slate-500">
          ‹
        </Link>
        <h1 className="flex-1 text-2xl font-bold">오답노트</h1>
      </div>

      <div className="flex rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800">
        {[false, true].map((r) => (
          <button
            key={String(r)}
            type="button"
            onClick={() => setShowResolved(r)}
            className={`flex-1 rounded-lg py-1.5 ${showResolved === r ? 'bg-white font-semibold shadow dark:bg-slate-700' : 'text-slate-500'}`}
          >
            {r ? '완료' : '복습 중'}
          </button>
        ))}
      </div>

      {!showResolved && (
        <>
          <button type="button" className="btn-primary w-full" disabled={!data?.length} onClick={retry}>
            오답 다시 풀기 ({data?.length ?? 0})
          </button>
          <p className="text-xs text-slate-500">오답노트에서 {RESOLVE_STREAK}번 연속으로 맞히면 자동으로 &lsquo;완료&rsquo;로 이동합니다.</p>
        </>
      )}

      {data?.length === 0 && <p className="py-10 text-center text-slate-500">{showResolved ? '완료한 문제가 없습니다.' : '틀린 문제가 없습니다 🎉'}</p>}

      <ul className="space-y-2">
        {data?.map(({ note, q }) => (
          <NoteItem key={note.questionId} note={note} q={q} />
        ))}
      </ul>
    </div>
  )
}

function NoteItem({ note, q }: { note: Note; q: Question }) {
  const [open, setOpen] = useState(false)
  const [memo, setMemo] = useState(note.memo ?? '')

  return (
    <li className="card space-y-2">
      <button type="button" className="w-full text-left" onClick={() => setOpen((v) => !v)}>
        <div className="mb-1 flex gap-2 text-xs text-slate-500">
          <span>{q.category}</span>
          <span>· 틀린 횟수 {note.wrongCount}</span>
          {note.resolved === 0 && note.streak > 0 && <span>· 연속 정답 {note.streak}</span>}
        </div>
        <div className={open ? '' : 'line-clamp-2'}>
          <RichText text={q.prompt} />
        </div>
      </button>

      {open && (
        <div className="space-y-3 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
          <ol className="space-y-1">
            {q.choices.map((c, i) => (
              <li key={i} className={i === q.answer ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}>
                {LETTERS[i]}. {c} {i === q.answer && '✓'}
              </li>
            ))}
          </ol>
          {q.explanation && (
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
              <RichText text={q.explanation} />
            </div>
          )}
          <textarea
            className="input text-sm"
            rows={2}
            placeholder="메모 (예: 헷갈린 이유, 외울 포인트)"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            onBlur={() => memo !== (note.memo ?? '') && updateWrong(note.questionId, { memo })}
          />
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-2 text-sm" onClick={() => updateWrong(note.questionId, { resolved: note.resolved ? 0 : 1 })}>
              {note.resolved ? '다시 복습하기' : '완료 처리'}
            </button>
            <button
              type="button"
              className="btn-ghost py-2 text-sm text-rose-600"
              onClick={() => confirm('오답노트에서 삭제할까요?') && deleteWrong(note.questionId)}
            >
              삭제
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
