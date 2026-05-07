import { useLocation, useNavigate } from 'react-router-dom'
import { exerciseName, ACHIEVEMENT_META } from '../lib/labels'
import type { RepDetail } from '../types'

interface ReportState {
  exerciseId: string
  reps: number
  duration: number
  avgScore: number
  calories: number
  details: RepDetail[]
  unlocked?: string[]
}

export default function ReportPage() {
  const loc = useLocation()
  const nav = useNavigate()
  const s = loc.state as ReportState | null
  if (!s) {
    return (
      <div className="p-6 text-center text-slate-400">
        <p>没有报告数据</p>
        <button onClick={() => nav('/')} className="btn-secondary mt-4">返回首页</button>
      </div>
    )
  }

  const issueCount: Record<string, number> = {}
  s.details.forEach(d => d.issues.forEach(i => { issueCount[i] = (issueCount[i] ?? 0) + 1 }))
  const topIssues = Object.entries(issueCount).sort((a, b) => b[1] - a[1]).slice(0, 3)

  const grade = s.avgScore >= 90 ? 'S' : s.avgScore >= 80 ? 'A' : s.avgScore >= 70 ? 'B' : s.avgScore >= 60 ? 'C' : 'D'
  const gradeColor = { S: '#fbbf24', A: '#34d399', B: '#06b6d4', C: '#a78bfa', D: '#f87171' }[grade]

  return (
    <div className="px-4 pt-6 pb-4 space-y-4 safe-top">
      <header className="text-center">
        <div className="text-7xl font-black" style={{ color: gradeColor }}>{grade}</div>
        <h1 className="text-2xl font-bold text-white mt-1">{exerciseName(s.exerciseId)} · 完成！</h1>
        <p className="text-slate-400 text-sm mt-1">平均分 {Math.round(s.avgScore)} / 100</p>
      </header>

      <div className="card grid grid-cols-3 gap-3 text-center">
        <Stat label="完成次数" value={s.reps.toString()} />
        <Stat label="用时" value={`${s.duration}s`} />
        <Stat label="消耗" value={`${s.calories.toFixed(1)} kcal`} />
      </div>

      {topIssues.length > 0 && (
        <div className="card">
          <h2 className="text-sm text-slate-300 mb-2">本次高频问题</h2>
          <div className="space-y-2">
            {topIssues.map(([issue, count]) => (
              <div key={issue} className="flex justify-between items-center py-2 border-b border-slate-700 last:border-0">
                <span className="text-slate-100">{issue}</span>
                <span className="badge">{count} 次</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.details.length > 0 && (
        <div className="card">
          <h2 className="text-sm text-slate-300 mb-2">每次得分</h2>
          <div className="flex flex-wrap gap-1.5">
            {s.details.map(d => (
              <div key={d.rep}
                className="w-10 h-10 rounded flex items-center justify-center text-xs font-bold"
                style={{ background: scoreColor(d.score), color: '#0f172a' }}
                title={d.issues.join('、') || '很棒'}>
                {Math.round(d.score)}
              </div>
            ))}
          </div>
        </div>
      )}

      {s.unlocked && s.unlocked.length > 0 && (
        <div className="card bg-gradient-to-r from-amber-500/20 to-brand-500/20 border-amber-400/40">
          <h2 className="text-sm text-amber-200 mb-2">🎉 解锁新徽章</h2>
          <div className="flex flex-wrap gap-3">
            {s.unlocked.map(code => {
              const meta = ACHIEVEMENT_META[code]
              return meta ? (
                <div key={code} className="flex items-center gap-2">
                  <span className="text-2xl">{meta.icon}</span>
                  <div>
                    <div className="text-white font-medium text-sm">{meta.title}</div>
                    <div className="text-xs text-amber-100/80">{meta.desc}</div>
                  </div>
                </div>
              ) : null
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => nav(`/workout/${s.exerciseId}`, { replace: true })} className="btn-primary">再来一组</button>
        <button onClick={() => nav('/', { replace: true })} className="btn-secondary">返回首页</button>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xl font-bold text-brand-400">{value}</div>
      <div className="text-xs text-slate-400 mt-0.5">{label}</div>
    </div>
  )
}

function scoreColor(s: number) {
  if (s >= 90) return '#34d399'
  if (s >= 75) return '#06b6d4'
  if (s >= 60) return '#a78bfa'
  return '#f87171'
}
