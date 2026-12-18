import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db, today } from '../lib/db'
import { countToday, streak } from '../lib/study'

const BACKUP_REMIND_DAYS = 7

export default function Home() {
  const counts = useLiveQuery(countToday)
  const days = useLiveQuery(streak)
  const log = useLiveQuery(() => db.logs.get(today()))
  const learned = useLiveQuery(() => db.cards.count())
  const total = useLiveQuery(() => db.words.count())
  const lastBackup = useLiveQuery(() => db.meta.get('lastBackup'))
  const wrongCount = useLiveQuery(() => db.wrongs.where('resolved').equals(0).count())
  const attempted = useLiveQuery(() => db.attempts.count())

  const backupAge = lastBackup
    ? Math.floor((Date.now() - new Date(lastBackup.value as string).getTime()) / 86_400_000)
    : null
  const hasData = (learned ?? 0) > 0 || (attempted ?? 0) > 0
  const needBackup = hasData && (backupAge === null || backupAge >= BACKUP_REMIND_DAYS)
  const todo = (counts?.due ?? 0) + (counts?.fresh ?? 0)

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">오늘의 학습</h1>

      <div className="card space-y-4">
        <div className="grid grid-cols-2 gap-3 text-center">
          <Stat label="복습 예정" value={counts?.due} />
          <Stat label="새 단어" value={counts?.fresh} />
        </div>
        <Link to="/study" className={`btn-primary w-full ${todo === 0 ? 'pointer-events-none opacity-40' : ''}`}>
          {todo === 0 ? '오늘 학습 완료 🎉' : `학습 시작 (${todo})`}
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="card">
          <Stat label="연속 학습" value={days} suffix="일" />
        </div>
        <div className="card">
          <Stat label="오늘 카드·문제" value={(log?.reviews ?? 0) + (log?.quizzes ?? 0)} />
        </div>
        <div className="card">
          <Stat label="학습한 단어" value={learned} suffix={total ? `/${total}` : ''} small />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/quiz" className="card text-center">
          <div className="text-2xl">✍️</div>
          <div className="font-semibold">문제 풀기</div>
        </Link>
        <Link to="/quiz/wrong" className="card text-center">
          <div className="text-2xl font-bold">{wrongCount ?? 0}</div>
          <div className="font-semibold">오답노트</div>
        </Link>
      </div>

      {needBackup && (
        <Link to="/settings" className="card block border-l-4 border-amber-500 text-sm">
          💾 {backupAge === null ? '아직 백업한 적이 없습니다.' : `마지막 백업이 ${backupAge}일 전입니다.`} 학습 기록을 백업해 두세요.
        </Link>
      )}
    </div>
  )
}

function Stat({ label, value, suffix = '', small }: { label: string; value?: number; suffix?: string; small?: boolean }) {
  return (
    <div>
      <div className={`font-bold ${small ? 'text-xl' : 'text-3xl'}`}>
        {value ?? '–'}
        <span className="text-sm font-normal text-slate-500">{suffix}</span>
      </div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  )
}
