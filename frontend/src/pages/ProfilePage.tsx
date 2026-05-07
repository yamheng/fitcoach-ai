import { useAuth } from '../stores/auth'
import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Stats } from '../types'
import { ACHIEVEMENT_META } from '../lib/labels'

export default function ProfilePage() {
  const { user, logout } = useAuth()
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    api.get<Stats>('/api/workouts/stats').then(setStats).catch(() => {})
  }, [])

  return (
    <div className="px-4 pt-6 pb-4 space-y-4 safe-top">
      <header className="flex items-center gap-3">
        <div className="w-16 h-16 rounded-full bg-brand-500 flex items-center justify-center text-white text-2xl font-bold">
          {user?.display_name?.[0] ?? 'U'}
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">{user?.display_name}</h1>
          <p className="text-sm text-slate-400">@{user?.username}</p>
        </div>
      </header>

      <section className="card">
        <h2 className="text-sm text-slate-300 mb-3">基本信息</h2>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <Info label="身高" value={`${user?.height_cm ?? '-'} cm`} />
          <Info label="体重" value={`${user?.weight_kg ?? '-'} kg`} />
          <Info label="加入日期" value={user?.created_at ? new Date(user.created_at).toLocaleDateString('zh-CN') : '-'} />
          <Info label="连续打卡" value={`${stats?.streak_days ?? 0} 天`} />
        </div>
      </section>

      <section>
        <h2 className="text-sm text-slate-300 mb-2">成就徽章</h2>
        <div className="grid grid-cols-3 gap-3">
          {Object.entries(ACHIEVEMENT_META).map(([code, meta]) => {
            const unlocked = stats?.achievements.some(a => a.code === code) ?? false
            return (
              <div key={code} className={`card p-3 text-center ${unlocked ? '' : 'opacity-40'}`}>
                <div className="text-3xl mb-1">{meta.icon}</div>
                <div className="text-sm font-medium text-white">{meta.title}</div>
                <div className="text-xs text-slate-400 mt-0.5">{meta.desc}</div>
              </div>
            )
          })}
        </div>
      </section>

      <button onClick={logout} className="btn-secondary w-full mt-4">退出登录</button>

      <p className="text-center text-xs text-slate-500 mt-2">
        FitCoach AI · v1.0 · 基于 MediaPipe + LSTM
      </p>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-slate-400">{label}</div>
      <div className="text-base text-white mt-0.5">{value}</div>
    </div>
  )
}
