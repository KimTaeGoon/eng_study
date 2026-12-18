import { NavLink, Route, Routes } from 'react-router-dom'
import AddQuestion from './pages/AddQuestion'
import Home from './pages/Home'
import Quiz from './pages/Quiz'
import QuizPlay from './pages/QuizPlay'
import Settings from './pages/Settings'
import Study from './pages/Study'
import Words from './pages/Words'
import WrongNote from './pages/WrongNote'

const tabs = [
  { to: '/', label: '홈', icon: '🏠', end: true },
  { to: '/study', label: '단어 카드', icon: '🃏', end: true },
  { to: '/quiz', label: '문제', icon: '✍️', end: false },
  { to: '/words', label: '단어장', icon: '📚', end: true },
  { to: '/settings', label: '설정', icon: '⚙️', end: true },
]

export default function App() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <main className="flex-1 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-24">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/study" element={<Study />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/quiz/play" element={<QuizPlay />} />
          <Route path="/quiz/wrong" element={<WrongNote />} />
          <Route path="/quiz/add" element={<AddQuestion />} />
          <Route path="/words" element={<Words />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `flex flex-col items-center py-2 text-xs ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'}`
              }
            >
              <span className="text-xl">{t.icon}</span>
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
