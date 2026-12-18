import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import BackHeader from '../components/BackHeader'
import { Chip, Row } from '../components/Chip'
import { db, type Writing as WritingRecord } from '../lib/db'
import { countWords, logPractice, PROMPTS, randomPrompt, type PracticePrompt } from '../lib/practice'

const MINUTES = [0, 7, 10, 20, 30]

interface Draft {
  promptId: string
  text: string
  minutes: number
  startedAt: number
}

const fmt = (sec: number) => `${sec < 0 ? '-' : ''}${Math.floor(Math.abs(sec) / 60)}:${String(Math.abs(sec) % 60).padStart(2, '0')}`

export default function Writing() {
  const [prompt, setPrompt] = useState<PracticePrompt>(() => randomPrompt('writing'))
  const [type, setType] = useState('')
  const [minutes, setMinutes] = useState(10)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [now, setNow] = useState(0)
  const [msg, setMsg] = useState('')
  const saved = useLiveQuery(() => db.writings.orderBy('createdAt').reverse().toArray())

  // 작성 중이던 답안 복원
  useEffect(() => {
    db.meta.get('writingDraft').then((m) => {
      const d = m?.value as Draft | undefined
      const p = d && PROMPTS.find((x) => x.id === d.promptId)
      if (d && p) {
        setPrompt(p)
        setDraft(d)
      }
    })
  }, [])

  useEffect(() => {
    if (!draft) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [draft?.startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  function persist(d: Draft | null) {
    setDraft(d)
    if (d) db.meta.put({ key: 'writingDraft', value: d })
    else db.meta.delete('writingDraft')
  }

  function nextPrompt() {
    const pool = PROMPTS.filter((p) => p.kind === 'writing' && p.id !== prompt.id && (!type || p.type === type))
    setPrompt(pool[Math.floor(Math.random() * pool.length)] ?? randomPrompt('writing', prompt.id))
  }

  async function submit() {
    if (!draft) return
    await db.writings.add({
      promptId: prompt.id,
      prompt: prompt.text,
      text: draft.text,
      wordCount: countWords(draft.text),
      minutes: Math.max(1, Math.round((Date.now() - draft.startedAt) / 60000)),
      createdAt: Date.now(),
    })
    await logPractice()
    persist(null)
    setMsg('✅ 답안을 저장했습니다.')
  }

  const types = [...new Set(PROMPTS.filter((p) => p.kind === 'writing').map((p) => p.type))]
  const elapsed = draft && now ? Math.max(0, Math.floor((now - draft.startedAt) / 1000)) : 0
  const remaining = draft?.minutes ? draft.minutes * 60 - elapsed : null
  const words = draft ? countWords(draft.text) : 0

  return (
    <div className="space-y-4">
      <BackHeader
        to="/practice"
        title="쓰기"
        right={
          draft && (
            <span className={`text-lg font-bold tabular-nums ${remaining !== null && remaining < 60 ? 'text-rose-600' : ''}`}>
              {remaining !== null ? fmt(remaining) : fmt(elapsed)}
            </span>
          )
        }
      />

      {msg && (
        <div className="card text-sm" onClick={() => setMsg('')}>
          {msg}
        </div>
      )}

      {!draft && (
        <div className="flex flex-wrap gap-2">
          <Chip on={!type} onClick={() => setType('')}>
            전체
          </Chip>
          {types.map((t) => (
            <Chip key={t} on={type === t} onClick={() => setType(t)}>
              {t}
            </Chip>
          ))}
        </div>
      )}

      <div className="card space-y-2">
        <div className="flex justify-between text-xs text-slate-500">
          <span>{prompt.type}</span>
          {!draft && (
            <button type="button" onClick={nextPrompt}>
              🔄 다른 주제
            </button>
          )}
        </div>
        <p className="leading-relaxed">{prompt.text}</p>
      </div>

      {!draft ? (
        <>
          <section className="card">
            <Row label="제한 시간 (분)">
              {MINUTES.map((m) => (
                <Chip key={m} on={minutes === m} onClick={() => setMinutes(m)}>
                  {m === 0 ? '없음' : m}
                </Chip>
              ))}
            </Row>
            <p className="mt-2 text-xs text-slate-500">시험 버전에 따라 과제별 시간이 다르니 응시할 시험의 공식 안내에 맞춰 선택하세요.</p>
          </section>
          <button type="button" className="btn-primary w-full" onClick={() => persist({ promptId: prompt.id, text: '', minutes, startedAt: Date.now() })}>
            ✍️ 시작
          </button>
        </>
      ) : (
        <>
          {remaining !== null && remaining <= 0 && <p className="text-sm text-rose-600">제한 시간이 지났습니다. 계속 작성할 수 있지만 실전에서는 여기서 끝납니다.</p>}
          <textarea
            className="input min-h-64 text-base leading-relaxed"
            placeholder="여기에 영어로 작성하세요"
            value={draft.text}
            onChange={(e) => persist({ ...draft, text: e.target.value })}
            autoCapitalize="sentences"
            spellCheck={false}
          />
          <div className="flex justify-between text-sm text-slate-500">
            <span>{words}단어</span>
            <span>작성 중인 답안은 자동 저장됩니다</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost" onClick={() => confirm('작성 중인 답안을 버릴까요?') && persist(null)}>
              취소
            </button>
            <button type="button" className="btn-primary" disabled={words === 0} onClick={submit}>
              제출·저장
            </button>
          </div>
        </>
      )}

      {!draft && saved && saved.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-500">저장한 답안 {saved.length}개</h2>
          {saved.map((w) => (
            <SavedItem key={w.id} w={w} />
          ))}
        </section>
      )}
    </div>
  )
}

function SavedItem({ w }: { w: WritingRecord }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="card space-y-2 text-sm">
      <button type="button" className="w-full text-left" onClick={() => setOpen((v) => !v)}>
        <div className="flex justify-between text-xs text-slate-500">
          <span>{new Date(w.createdAt).toLocaleString()}</span>
          <span>
            {w.wordCount}단어 · {w.minutes}분
          </span>
        </div>
        <p className={open ? '' : 'line-clamp-1'}>{w.prompt}</p>
      </button>
      {open && (
        <>
          <p className="rounded-lg bg-slate-50 p-3 whitespace-pre-wrap dark:bg-slate-800/50">{w.text}</p>
          <div className="flex gap-3 text-xs">
            <button
              type="button"
              className="text-blue-600"
              onClick={() => navigator.clipboard?.writeText(`[Prompt]\n${w.prompt}\n\n[My answer]\n${w.text}`)}
            >
              복사 (첨삭 요청용)
            </button>
            <button type="button" className="text-slate-400" onClick={() => confirm('답안을 삭제할까요?') && w.id && db.writings.delete(w.id)}>
              삭제
            </button>
          </div>
        </>
      )}
    </div>
  )
}
