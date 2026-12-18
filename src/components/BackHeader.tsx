import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export default function BackHeader({ to, title, right }: { to: string; title: string; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Link to={to} className="px-1 text-2xl text-slate-500" aria-label="뒤로">
        ‹
      </Link>
      <h1 className="flex-1 text-2xl font-bold">{title}</h1>
      {right}
    </div>
  )
}
