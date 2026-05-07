import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Stats, WorkoutRecord } from '../types'
import { Line } from 'react-chartjs-2'
import {
  CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale,
  LineElement, PointElement, Tooltip,
} from 'chart.js'
import { exerciseName } from '../lib/labels'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler)

export default function HistoryPage() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([])

  useEffect(() => {
    api.get<Stats>('/api/workouts/stats').then(setStats).catch(() => {})
    api.get<WorkoutRecord[]>('/api/workouts?limit=30').then(setWorkouts).catch(() => {})
  }, [])

  const ordered = [...workouts].reverse()
  const chartData = {
    labels: ordered.map(w => new Date(w.started_at).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })),
    datasets: [{
      label: '平均分',
      data: ordered.map(w => Math.round(w.avg_score)),
      borderColor: '#06b6d4',
      backgroundColor: 'rgba(6, 182, 212, 0.2)',
      tension: 0.3,
      fill: true,
      pointRadius: 4,
      pointBackgroundColor: '#06b6d4',
    }],
  }

  return (
    <div className="px-4 pt-6 pb-4 space-y-4 safe-top">
      <h1 className="text-2xl font-bold text-white">训练历史</h1>

      {stats && (
        <div className="card grid grid-cols-4 gap-3 text-center">
          <Stat label="训练次数" value={stats.total_workouts} />
          <Stat label="总次数" value={stats.total_reps} />
          <Stat label="分钟" value={stats.total_minutes} />
          <Stat label="千卡" value={Math.round(stats.total_calories)} />
        </div>
      )}

      {workouts.length > 0 && (
        <div className="card">
          <h2 className="text-sm text-slate-300 mb-2">动作得分趋势</h2>
          <div className="h-48">
            <Line data={chartData} options={{
              responsive: true,
              maintainAspectRatio: false,
              scales: {
                y: { min: 0, max: 100, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
              },
              plugins: { legend: { display: false } },
            }} />
          </div>
        </div>
      )}

      <section className="space-y-2">
        <h2 className="text-sm text-slate-300">最近记录</h2>
        {workouts.length === 0 && (
          <div className="card text-center text-slate-400">
            还没有训练记录，<Link to="/" className="text-brand-400">去训练一组吧</Link>
          </div>
        )}
        {workouts.map(w => (
          <div key={w.id} className="card flex items-center gap-3">
            <div className="text-3xl">{exerciseEmoji(w.exercise)}</div>
            <div className="flex-1">
              <div className="flex justify-between">
                <span className="text-white font-medium">{exerciseName(w.exercise)}</span>
                <span className="text-brand-400 font-bold">{Math.round(w.avg_score)} 分</span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {new Date(w.started_at).toLocaleString('zh-CN')} · {w.reps} 次 · {w.duration_sec}s · {w.calories.toFixed(1)} kcal
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-xl font-bold text-brand-400">{value}</div>
      <div className="text-xs text-slate-400">{label}</div>
    </div>
  )
}

function exerciseEmoji(id: string) {
  const map: Record<string, string> = {
    squat: '🏋️', pushup: '💪', lunge: '🚶', plank: '🧘', jumping_jack: '🤸',
  }
  return map[id] ?? '🏃'
}
