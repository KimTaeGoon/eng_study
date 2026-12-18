import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { addUserWord } from '../lib/data'
import { db, type ExamTag, type Source } from '../lib/db'
import { speak } from '../lib/tts'

const TAG_LABEL: Record<ExamTag, string> = { toeic: 'TOEIC', toefl: 'TOEFL', common: '공통' }
const PAGE = 50

export default function Words() {
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<ExamTag | ''>('')
  const [source, setSource] = useState<Source | ''>('')
  const [limit, setLimit] = useState(PAGE)
  const [adding, setAdding] = useState(false)

  const words = useLiveQuery(async () => {
    const needle = q.trim().toLowerCase()
    const all = await db.words.orderBy('word').toArray()
    return all.filter(
      (w) =>
        (!tag || w.tags.includes(tag)) &&
        (!source || w.source === source) &&
        (!needle || w.word.toLowerCase().includes(needle) || w.meaning.includes(needle)),
    )
  }, [q, tag, source])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Link to="/study" className="px-1 text-2xl text-slate-500" aria-label="단어 카드로">
          ‹
        </Link>
        <h1 className="flex-1 text-2xl font-bold">단어장</h1>
        <button type="button" className="btn-primary py-2" onClick={() => setAdding((v) => !v)}>
          {adding ? '닫기' : '+ 추가'}
        </button>
      </div>

      {adding && <AddForm onDone={() => setAdding(false)} />}

      <input className="input" placeholder="단어 또는 뜻 검색" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex gap-2">
        <select className="input" value={tag} onChange={(e) => setTag(e.target.value as ExamTag | '')}>
          <option value="">전체 시험</option>
          {Object.entries(TAG_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select className="input" value={source} onChange={(e) => setSource(e.target.value as Source | '')}>
          <option value="">전체 출처</option>
          <option value="bundled">기본 단어</option>
          <option value="user">내 단어</option>
        </select>
      </div>

      <p className="text-sm text-slate-500">{words?.length ?? 0}개</p>

      <ul className="space-y-2">
        {words?.slice(0, limit).map((w) => (
          <li key={w.id} className="card flex items-start gap-3 py-3">
            <button type="button" className="text-lg" onClick={() => speak(w.word)} aria-label="발음 듣기">
              🔊
            </button>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {w.word} <span className="text-sm font-normal text-slate-500">{w.pos}</span>
              </div>
              <div className="text-sm">{w.meaning}</div>
              <div className="mt-1 flex gap-1">
                {w.tags.map((t) => (
                  <span key={t} className="rounded bg-slate-100 px-1.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {TAG_LABEL[t]}
                  </span>
                ))}
                {w.source === 'user' && (
                  <span className="rounded bg-violet-100 px-1.5 text-xs text-violet-700 dark:bg-violet-950 dark:text-violet-300">내 단어</span>
                )}
              </div>
            </div>
            {w.source === 'user' && (
              <button
                type="button"
                className="text-sm text-slate-400"
                onClick={async () => {
                  if (!confirm(`'${w.word}'를 삭제할까요?`)) return
                  await db.transaction('rw', db.words, db.cards, async () => {
                    await db.words.delete(w.id)
                    await db.cards.delete(w.id)
                  })
                }}
              >
                삭제
              </button>
            )}
          </li>
        ))}
      </ul>
      {words && words.length > limit && (
        <button type="button" className="btn-ghost w-full" onClick={() => setLimit((n) => n + PAGE)}>
          더 보기
        </button>
      )}
    </div>
  )
}

function AddForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ word: '', meaning: '', pos: '', example: '', tag: 'toeic' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.word.trim() || !f.meaning.trim()) return
    await addUserWord({ ...f, tags: [f.tag] })
    onDone()
  }

  return (
    <form onSubmit={submit} className="card space-y-2">
      <input className="input" placeholder="단어 *" value={f.word} onChange={set('word')} autoCapitalize="none" />
      <input className="input" placeholder="뜻 *" value={f.meaning} onChange={set('meaning')} />
      <div className="flex gap-2">
        <input className="input" placeholder="품사 (예: n.)" value={f.pos} onChange={set('pos')} />
        <select className="input" value={f.tag} onChange={set('tag')}>
          {Object.entries(TAG_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <textarea className="input" rows={2} placeholder="예문" value={f.example} onChange={set('example')} />
      <button type="submit" className="btn-primary w-full">
        저장
      </button>
    </form>
  )
}
