import { NavLink, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Settings from './pages/Settings'
import Study from './pages/Study'
import Words from './pages/Words'

const tabs = [
  { to: '/', label: '홈', icon: '🏠' },
  { to: '/study', label: '학습', icon: '🃏' },
  { to: '/words', label: '단어장', icon: '📚' },
  { to: '/settings', label: '설정', icon: '⚙️' },
]

export default function App() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <main className="flex-1 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-24">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/study" element={<Study />} />
          <Route path="/words" element={<Words />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end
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
