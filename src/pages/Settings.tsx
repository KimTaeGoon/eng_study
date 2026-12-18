import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ChangeEvent } from 'react'
import { downloadBlob, exportBackup, importWords, restoreBackup } from '../lib/data'
import { db, today, type ExamTag } from '../lib/db'
import { getSettings, saveSettings, type Settings as S } from '../lib/study'
import { getGoal, saveGoal, type Goal } from '../lib/practice'

const TAGS: { value: ExamTag; label: string }[] = [
  { value: 'toeic', label: 'TOEIC' },
  { value: 'toefl', label: 'TOEFL' },
  { value: 'common', label: '공통' },
]

export default function Settings() {
  const [s, setS] = useState<S | null>(null)
  const [msg, setMsg] = useState('')
  const [paste, setPaste] = useState('')
  const lastBackup = useLiveQuery(() => db.meta.get('lastBackup'))

  useEffect(() => {
    getSettings().then(setS)
  }, [])

  function update(next: S) {
    setS(next)
    saveSettings(next)
  }

  async function run(fn: () => Promise<string>) {
    try {
      setMsg(await fn())
    } catch (e) {
      setMsg(`⚠️ ${(e as Error).message}`)
    }
  }

  const readFile = (handler: (text: string) => Promise<string>) => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) run(async () => handler(await file.text()))
  }

  if (!s) return null

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">설정</h1>

      {msg && (
        <div className="card text-sm" onClick={() => setMsg('')}>
          {msg}
        </div>
      )}

      <GoalSection />

      <section className="card space-y-3">
        <h2 className="font-semibold">학습</h2>
        <label className="flex items-center justify-between gap-3">
          <span>하루 새 단어 수</span>
          <input
            type="number"
            min={0}
            max={200}
            className="input w-24 text-right"
            value={s.dailyNew}
            onChange={(e) => update({ ...s, dailyNew: Math.max(0, Number(e.target.value) || 0) })}
          />
        </label>
        <div>
          <div className="mb-2">새 단어 범위 (선택 안 하면 전체)</div>
          <div className="flex gap-2">
            {TAGS.map((t) => {
              const on = s.tags.includes(t.value)
              return (
                <button
                  key={t.value}
                  type="button"
                  className={on ? 'btn-primary py-2' : 'btn-ghost py-2'}
                  onClick={() => update({ ...s, tags: on ? s.tags.filter((x) => x !== t.value) : [...s.tags, t.value] })}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">백업 / 복원</h2>
        <p className="text-sm text-slate-500">
          학습 기록과 내 단어는 이 기기에만 저장됩니다. 브라우저 데이터 삭제에 대비해 주기적으로 백업하세요.
          {lastBackup && <> 마지막 백업: {new Date(lastBackup.value as string).toLocaleString()}</>}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              run(async () => {
                downloadBlob(await exportBackup(), `eng-${today()}.backup.json`)
                return '✅ 백업 파일을 저장했습니다.'
              })
            }
          >
            백업하기
          </button>
          <label className="btn-ghost cursor-pointer">
            복원하기
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={readFile(async (text) => {
                const r = await restoreBackup(text)
                return `✅ 복원 완료: 내 단어 ${r.words}개, 학습 카드 ${r.cards}개, 내 문제 ${r.questions}개`
              })}
            />
          </label>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">단어 가져오기</h2>
        <p className="text-sm text-slate-500">
          CSV(<code>word,meaning,pos,example,tags</code>) 또는 JSON 배열. 가져온 단어는 &lsquo;내 단어&rsquo;로 이 기기에만 저장됩니다.
        </p>
        <label className="btn-ghost w-full cursor-pointer">
          파일 선택
          <input
            type="file"
            accept=".csv,.json,.txt,text/csv,application/json"
            className="hidden"
            onChange={readFile(async (text) => `✅ ${await importWords(text)}개 단어를 가져왔습니다.`)}
          />
        </label>
        <textarea
          className="input font-mono text-sm"
          rows={4}
          placeholder={'또는 붙여넣기\nnegotiate,협상하다,v.,We negotiated a new contract.,toeic'}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
        <button
          type="button"
          className="btn-primary w-full"
          disabled={!paste.trim()}
          onClick={() =>
            run(async () => {
              const n = await importWords(paste)
              setPaste('')
              return `✅ ${n}개 단어를 가져왔습니다.`
            })
          }
        >
          붙여넣은 내용 가져오기
        </button>
      </section>

      <section className="card space-y-1 text-xs text-slate-500">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">출처</h2>
        <p>
          기본 단어 목록: TOEIC Service List 1.2, New Academic Word List 1.2 — Browne, C., Culligan, B. &amp; Phillips, J. (
          <a className="underline" href="https://www.newgeneralservicelist.com" target="_blank" rel="noreferrer">
            newgeneralservicelist.com
          </a>
          ),{' '}
          <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
            CC BY-SA 4.0
          </a>
        </p>
        <p>한국어 뜻·예문은 AI가 생성한 것으로 오류가 있을 수 있습니다. 단어 데이터는 같은 라이선스(CC BY-SA 4.0)로 배포됩니다.</p>
      </section>
    </div>
  )
}

const EXAMS = ['TOEIC', 'TOEFL', 'TOEIC Speaking', 'IELTS', '기타']

function GoalSection() {
  const [goal, setGoal] = useState<Goal>({ exam: 'TOEIC', date: '', target: '' })
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getGoal().then((g) => {
      if (g) {
        setGoal(g)
        setSaved(true)
      }
    })
  }, [])

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">🎯 시험 목표 (D-day)</h2>
      <div className="flex gap-2">
        <select className="input" value={goal.exam} onChange={(e) => setGoal({ ...goal, exam: e.target.value })}>
          {EXAMS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input type="date" className="input" value={goal.date} onChange={(e) => setGoal({ ...goal, date: e.target.value })} />
      </div>
      <input className="input" placeholder="목표 점수 (예: 850, 100)" value={goal.target ?? ''} onChange={(e) => setGoal({ ...goal, target: e.target.value })} />
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-primary flex-1 py-2"
          disabled={!goal.date}
          onClick={async () => {
            await saveGoal(goal)
            setSaved(true)
          }}
        >
          {saved ? '목표 수정' : '목표 저장'}
        </button>
        {saved && (
          <button
            type="button"
            className="btn-ghost py-2"
            onClick={async () => {
              await saveGoal(null)
              setGoal({ exam: 'TOEIC', date: '', target: '' })
              setSaved(false)
            }}
          >
            삭제
          </button>
        )}
      </div>
    </section>
  )
}
