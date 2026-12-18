import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import RichText from '../components/RichText'
import { db, type ExamTag } from '../lib/db'
import { deleteUserQuestion, importQuestions, parsePastedQuestion, saveUserQuestion } from '../lib/quiz'

const LETTERS = ['A', 'B', 'C', 'D']
const EMPTY = { exam: 'toeic' as ExamTag, prompt: '', choices: ['', '', '', ''], answer: -1, explanation: '' }

export default function AddQuestion() {
  const [f, setF] = useState(EMPTY)
  const [paste, setPaste] = useState('')
  const [msg, setMsg] = useState('')
  const mine = useLiveQuery(() => db.questions.where('source').equals('user').reverse().sortBy('id'))

  function applyPaste() {
    const p = parsePastedQuestion(paste)
    const choices = [...(p.choices ?? []), '', '', '', ''].slice(0, 4)
    setF({ ...f, prompt: p.prompt ?? '', choices, answer: p.answer ?? -1, explanation: p.explanation ?? '' })
    setMsg(p.choices?.length ? `✅ 보기 ${p.choices.length}개를 찾았습니다. 확인 후 저장하세요.` : '보기를 찾지 못했습니다. (A) (B) 형식인지 확인하세요.')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const choices = f.choices.map((c) => c.trim()).filter(Boolean)
    if (!f.prompt.trim()) return setMsg('문제를 입력하세요.')
    if (choices.length < 2) return setMsg('보기를 2개 이상 입력하세요.')
    if (f.answer < 0 || !f.choices[f.answer]?.trim()) return setMsg('정답을 선택하세요.')
    await saveUserQuestion({ ...f, choices, answer: choices.indexOf(f.choices[f.answer].trim()) })
    setF({ ...EMPTY, exam: f.exam })
    setPaste('')
    setMsg('✅ 저장했습니다.')
  }

  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setMsg(`✅ ${await importQuestions(await file.text())}개 문제를 가져왔습니다.`)
    } catch (err) {
      setMsg(`⚠️ ${(err as Error).message}`)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link to="/quiz" className="px-1 text-slate-500">
          ‹
        </Link>
        <h1 className="text-2xl font-bold">문제 추가</h1>
      </div>

      <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800 dark:bg-violet-950 dark:text-violet-200">
        🔒 직접 입력한 문제는 이 기기에만 저장되며 어디에도 업로드되지 않습니다. 교재 문제는 개인 학습용으로만 사용하세요.
      </p>

      {msg && (
        <div className="card text-sm" onClick={() => setMsg('')}>
          {msg}
        </div>
      )}

      <section className="card space-y-2">
        <h2 className="font-semibold">붙여넣어 자동 분리</h2>
        <textarea
          className="input font-mono text-sm"
          rows={5}
          placeholder={'The report must be submitted _____ Friday.\n(A) by (B) until (C) within (D) since\n정답: A\n해설: 기한은 by'}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
        <button type="button" className="btn-ghost w-full" disabled={!paste.trim()} onClick={applyPaste}>
          아래 양식에 채우기
        </button>
      </section>

      <form onSubmit={submit} className="card space-y-2">
        <div className="flex gap-2">
          {(['toeic', 'toefl'] as const).map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => setF({ ...f, exam: x })}
              className={f.exam === x ? 'btn-primary flex-1 py-2' : 'btn-ghost flex-1 py-2'}
            >
              {x.toUpperCase()}
            </button>
          ))}
        </div>
        <textarea className="input" rows={3} placeholder="문제 (빈칸은 _____ , 강조는 **단어**)" value={f.prompt} onChange={(e) => setF({ ...f, prompt: e.target.value })} />
        {f.choices.map((c, i) => (
          <label key={i} className="flex items-center gap-2">
            <input type="radio" name="answer" checked={f.answer === i} onChange={() => setF({ ...f, answer: i })} className="size-5 accent-emerald-600" />
            <span className="w-4 font-semibold text-slate-400">{LETTERS[i]}</span>
            <input
              className="input"
              placeholder={i < 2 ? `보기 ${LETTERS[i]} *` : `보기 ${LETTERS[i]}`}
              value={c}
              onChange={(e) => setF({ ...f, choices: f.choices.map((x, j) => (j === i ? e.target.value : x)) })}
            />
          </label>
        ))}
        <p className="text-xs text-slate-500">왼쪽 동그라미로 정답을 선택하세요.</p>
        <textarea className="input" rows={2} placeholder="해설 (선택)" value={f.explanation} onChange={(e) => setF({ ...f, explanation: e.target.value })} />
        <button type="submit" className="btn-primary w-full">
          저장
        </button>
      </form>

      <section className="card space-y-2">
        <h2 className="font-semibold">JSON 파일 가져오기</h2>
        <p className="text-xs text-slate-500">
          형식: <code>[{'{'}"prompt", "choices": [...], "answer": "A", "explanation", "exam": "toeic"{'}'}]</code>
        </p>
        <label className="btn-ghost w-full cursor-pointer">
          파일 선택
          <input type="file" accept=".json,application/json" className="hidden" onChange={importFile} />
        </label>
      </section>

      {mine && mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-500">내 문제 {mine.length}개</h2>
          {mine.map((q) => (
            <div key={q.id} className="card flex items-start gap-2 py-3 text-sm">
              <span className="rounded bg-slate-100 px-1.5 text-xs dark:bg-slate-800">{q.exam.toUpperCase()}</span>
              <span className="line-clamp-2 flex-1">
                <RichText text={q.prompt} />
              </span>
              <button type="button" className="text-slate-400" onClick={() => confirm('이 문제를 삭제할까요?') && deleteUserQuestion(q.id)}>
                삭제
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
