import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'

const ITEMS = [
  { to: '/practice/dictation', icon: '🎧', title: '받아쓰기', sub: '예문을 듣고 받아 적기 · 속도·억양 선택' },
  { to: '/practice/audio', icon: '🔁', title: '내 음원 구간 반복', sub: '교재 MP3 등 · 속도 조절, A-B 반복' },
  { to: '/practice/speaking', icon: '🎙️', title: '말하기', sub: '준비·답변 타이머 · 녹음 · 자막' },
  { to: '/practice/writing', icon: '📝', title: '쓰기', sub: '시간 제한 · 단어 수 · 답안 저장' },
]

export default function Practice() {
  const recCount = useLiveQuery(() => db.recordings.count())
  const writeCount = useLiveQuery(() => db.writings.count())

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">연습</h1>
      <div className="space-y-2">
        {ITEMS.map((it) => (
          <Link key={it.to} to={it.to} className="card flex items-center gap-4">
            <span className="text-3xl">{it.icon}</span>
            <span className="flex-1">
              <span className="block font-semibold">{it.title}</span>
              <span className="block text-sm text-slate-500">{it.sub}</span>
            </span>
            <span className="text-slate-400">›</span>
          </Link>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        녹음 {recCount ?? 0}개 · 쓰기 답안 {writeCount ?? 0}개 — 모두 이 기기에만 저장됩니다. 녹음 파일은 용량이 커서 백업 파일에는 포함되지 않습니다.
      </p>
    </div>
  )
}
