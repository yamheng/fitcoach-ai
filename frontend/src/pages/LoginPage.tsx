import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../stores/auth'
import type { User } from '../types'

interface AuthResp { access_token: string; user: User }

export default function LoginPage() {
  const nav = useNavigate()
  const setAuth = useAuth(s => s.setAuth)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setU] = useState('')
  const [password, setP] = useState('')
  const [displayName, setD] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode === 'register' && !/^[A-Za-z0-9_-]+$/.test(username)) {
      setError('用户名只能包含英文、数字、下划线、连字符')
      return
    }
    setLoading(true)
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
      const body = mode === 'login'
        ? { username: username.trim(), password }
        : { username: username.trim(), password, display_name: (displayName || username).trim() }
      const r = await api.post<AuthResp>(path, body)
      setAuth(r.access_token, r.user)
      nav('/', { replace: true })
    } catch (err: any) {
      setError(err.message ?? '请求失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center px-6 py-8 bg-gradient-to-br from-slate-900 via-slate-900 to-brand-900">
      <div className="mb-10 text-center">
        <div className="text-6xl mb-2">🏋️</div>
        <h1 className="text-3xl font-bold text-white">FitCoach AI</h1>
        <p className="text-slate-400 mt-1 text-sm">实时 AI 健身教练 · 在家也能练对姿势</p>
      </div>

      <form onSubmit={submit} className="card space-y-4">
        <div className="flex gap-2 mb-2">
          <button type="button" onClick={() => setMode('login')}
            className={`flex-1 py-2 rounded-lg text-sm ${mode === 'login' ? 'bg-brand-500 text-white' : 'bg-slate-700 text-slate-300'}`}>
            登录
          </button>
          <button type="button" onClick={() => setMode('register')}
            className={`flex-1 py-2 rounded-lg text-sm ${mode === 'register' ? 'bg-brand-500 text-white' : 'bg-slate-700 text-slate-300'}`}>
            注册
          </button>
        </div>

        {mode === 'register' && (
          <div>
            <label className="label">昵称</label>
            <input className="input" value={displayName} onChange={e => setD(e.target.value)} placeholder="怎么称呼你？" />
          </div>
        )}
        <div>
          <label className="label">用户名</label>
          <input className="input" value={username} onChange={e => setU(e.target.value)} required minLength={3} placeholder="至少 3 位" autoComplete="username" />
        </div>
        <div>
          <label className="label">密码</label>
          <input className="input" type="password" value={password} onChange={e => setP(e.target.value)} required minLength={6} placeholder="至少 6 位" autoComplete="current-password" />
        </div>

        {error && <div className="text-red-400 text-sm">{error}</div>}

        <button className="btn-primary w-full" disabled={loading}>
          {loading ? '请稍候…' : mode === 'login' ? '开始训练' : '创建账号'}
        </button>
      </form>

      <p className="text-center text-xs text-slate-500 mt-6">
        💡 提示：首次使用请点击「注册」创建账号。所有训练数据会自动保存。
      </p>
    </div>
  )
}
