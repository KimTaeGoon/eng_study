import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db, type ExamTag } from '../lib/db'
import {
  buildSet,
  categoryStats,
  getFlagged,
  getQuizSettings,
  resolveQuestions,
  saveQuizSettings,
  toggleFlag,
  type QuizSettings,
  type SetKind,
} from '../lib/quiz'
import type { PlayState } from './QuizPlay'

const COUNTS = [5, 10, 20, 30]
const TIMES = [
  { v: 0, label: '없음' },
  { v: 20, label: '20초' },
  { v: 30, label: '30초' },
  { v: 60, label: '60초' },
]
const TAGS: { value: ExamTag; label: string }[] = [
  { value: 'toeic', label: 'TOEIC' },
  { value: 'toefl', label: 'TOEFL' },
]

export default function Quiz() {
  const navigate = useNavigate()
  const [s, setS] = useState<QuizSettings | null>(null)
  const [msg, setMsg] = useState('')
  const [showFlags, setShowFlags] = useState(false)

  useEffect(() => {
    getQuizSettings().then(setS)
  }, [])

  const counts = useLiveQuery(async () => ({
    part5: await db.questions.where('kind').equals('part5').count(),
    vocab: await db.questions.where('kind').equals('vocab').count(),
    user: await db.questions.where('source').equals('user').count(),
    wrong: await db.wrongs.where('resolved').equals(0).count(),
  }))
  const stats = useLiveQuery(categoryStats)
  const flagged = useLiveQuery(async () => resolveQuestions(await getFlagged()))

  function update(next: QuizSettings) {
    setS(next)
    saveQuizSettings(next)
  }

  async function start(kind: SetKind) {
    if (!s) return
    const items = await buildSet(kind, s)
    if (items.length === 0) {
      setMsg('풀 수 있는 문제가 없습니다.')
      return
    }
    const state: PlayState = { kind, items, timeLimit: s.timeLimit }
    navigate('/quiz/play', { state })
  }

  if (!s) return null

  const weak = (stats ?? [])
    .filter((c) => c.total >= 3)
    .map((c) => ({ ...c, rate: c.correct / c.total }))
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 3)

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">문제 풀기</h1>
      {msg && (
        <div className="card text-sm" onClick={() => setMsg('')}>
          {msg}
        </div>
      )}

      <Link to="/quiz/wrong" className="card flex items-center justify-between">
        <span className="font-semibold">❌ 오답노트</span>
        <span className="text-slate-500">{counts?.wrong ?? 0}문제 ›</span>
      </Link>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-500">시험 유형 문제</h2>
        <SetButton title="TOEIC Part 5" sub={`빈칸 채우기 · ${counts?.part5 ?? 0}문제`} onClick={() => start('toeic-p5')} />
        <SetButton title="TOEFL 문맥 어휘" sub={`같은 뜻 고르기 · ${counts?.vocab ?? 0}문제`} onClick={() => start('toefl-vocab')} />
        <SetButton
          title="내 문제"
          sub={`직접 입력한 문제 · ${counts?.user ?? 0}문제`}
          onClick={() => start('user')}
          disabled={!counts?.user}
        />
        <Link to="/quiz/add" className="btn-ghost w-full">
          + 문제 추가 / 가져오기
        </Link>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-500">단어 퀴즈</h2>
        <div className="grid grid-cols-2 gap-2">
          <SetButton title="단어 → 뜻" sub="뜻 고르기" onClick={() => start('word-meaning')} />
          <SetButton title="뜻 → 단어" sub="단어 고르기" onClick={() => start('meaning-word')} />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">범위</span>
          {TAGS.map((t) => {
            const on = s.wordTags.includes(t.value)
            return (
              <button
                key={t.value}
                type="button"
                className={`rounded-full px-3 py-1 ${on ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
                onClick={() => update({ ...s, wordTags: on ? s.wordTags.filter((x) => x !== t.value) : [...s.wordTags, t.value] })}
              >
                {t.label}
              </button>
            )
          })}
          <span className="text-xs text-slate-400">{s.wordTags.length === 0 && '(전체)'}</span>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">풀이 설정</h2>
        <Segmented label="문제 수" options={COUNTS.map((v) => ({ v, label: `${v}` }))} value={s.count} onChange={(v) => update({ ...s, count: v })} />
        <Segmented label="문제당 시간" options={TIMES} value={s.timeLimit} onChange={(v) => update({ ...s, timeLimit: v })} />
        <p className="text-xs text-slate-500">TOEIC Part 5 실전 목표: 문제당 20초 안팎</p>
      </section>

      {weak.length > 0 && (
        <section className="card space-y-2">
          <h2 className="font-semibold">취약 유형</h2>
          {weak.map((c) => (
            <div key={c.category} className="flex items-center gap-3 text-sm">
              <span className="w-24 shrink-0">{c.category}</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
                <div className="h-full bg-amber-500" style={{ width: `${c.rate * 100}%` }} />
              </div>
              <span className="w-20 text-right text-slate-500 tabular-nums">
                {Math.round(c.rate * 100)}% ({c.correct}/{c.total})
              </span>
            </div>
          ))}
        </section>
      )}

      {flagged && flagged.length > 0 && (
        <section className="card space-y-2 text-sm">
          <button type="button" className="flex w-full justify-between font-semibold" onClick={() => setShowFlags((v) => !v)}>
            <span>🚩 신고한 문제 {flagged.length}개</span>
            <span>{showFlags ? '▲' : '▼'}</span>
          </button>
          {showFlags && (
            <>
              <p className="text-xs text-slate-500">신고한 문제는 출제에서 제외됩니다. 아래 내용을 복사해 개발 대화에 붙여 넣으면 수정할 수 있습니다.</p>
              {flagged.map((q) => (
                <div key={q.id} className="flex items-start gap-2 border-t border-slate-200 pt-2 dark:border-slate-800">
                  <span className="flex-1">
                    <span className="text-slate-400">[{q.id}]</span> {q.prompt}
                  </span>
                  <button type="button" className="text-xs text-slate-500" onClick={() => toggleFlag(q.id)}>
                    해제
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn-ghost w-full"
                onClick={async () => {
                  const text = flagged.map((q) => `${q.id}: ${q.prompt} / ${q.choices.join(' | ')}`).join('\n')
                  try {
                    await navigator.clipboard.writeText(text)
                    setMsg('✅ 신고 목록을 복사했습니다.')
                  } catch {
                    setMsg('복사에 실패했습니다.')
                  }
                }}
              >
                목록 복사
              </button>
            </>
          )}
        </section>
      )}
    </div>
  )
}

function SetButton({ title, sub, onClick, disabled }: { title: string; sub: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="card w-full text-left transition active:scale-[0.99] disabled:opacity-40">
      <div className="font-semibold">{title}</div>
      <div className="text-sm text-slate-500">{sub}</div>
    </button>
  )
}

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { v: number; label: string }[]
  value: number
  onChange: (v: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="shrink-0 text-sm">{label}</span>
      <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            className={`rounded-lg px-3 py-1.5 text-sm ${value === o.v ? 'bg-white font-semibold shadow dark:bg-slate-700' : 'text-slate-500'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
