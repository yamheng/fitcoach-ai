import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../stores/auth'
import type { Exercise, Stats } from '../types'

export default function HomePage() {
  const user = useAuth(s => s.user)
  const [exercises, setEx] = useState<Exercise[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    api.get<Exercise[]>('/api/exercises').then(setEx).catch(e => setErr(String(e)))
    api.get<Stats>('/api/workouts/stats').then(setStats).catch(() => {})
  }, [])

  return (
    <div className="px-4 pt-6 pb-4 space-y-6 safe-top">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-slate-400 text-sm">你好，{user?.display_name ?? '同学'} 👋</p>
          <h1 className="text-2xl font-bold text-white">今天想练什么？</h1>
        </div>
        <Link to="/profile" className="w-11 h-11 rounded-full bg-brand-500 flex items-center justify-center text-white font-bold text-lg">
          {user?.display_name?.[0] ?? 'U'}
        </Link>
      </header>

      {stats && (
        <div className="card grid grid-cols-4 gap-3 text-center">
          <Stat label="训练次数" value={stats.total_workouts} />
          <Stat label="总次数" value={stats.total_reps} />
          <Stat label="分钟" value={stats.total_minutes} />
          <Stat label="连续天数" value={stats.streak_days} />
        </div>
      )}

      {err && <div className="card text-red-400 text-sm">加载失败：{err}</div>}

      <section>
        <h2 className="text-lg font-semibold text-white mb-3">课程库</h2>
        <div className="grid grid-cols-1 gap-3">
          {exercises.map(ex => (
            <Link key={ex.id} to={`/workout/${ex.id}`}
              className="card flex items-center gap-4 hover:bg-slate-800 active:scale-[0.98] transition-transform">
              <div className="text-5xl">{ex.emoji}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-white">{ex.name}</h3>
                  <span className="badge">难度 {'★'.repeat(ex.difficulty)}</span>
                </div>
                <p className="text-sm text-slate-400 mt-0.5 line-clamp-1">{ex.description}</p>
                <p className="text-xs text-slate-500 mt-1">
                  目标 {ex.target_reps}{ex.is_hold ? '秒' : '次'} · {ex.primary_muscles.join(' · ')}
                </p>
              </div>
              <div className="text-brand-400 text-xl">›</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-2xl font-bold text-brand-400">{value}</div>
      <div className="text-xs text-slate-400 mt-0.5">{label}</div>
    </div>
  )
}
