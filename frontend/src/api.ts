import { useAuth } from './stores/auth'

// 优先级：localStorage override > build-time env > dev 相对路径
function resolveBase(): string {
  try {
    const ov = localStorage.getItem('fitcoach.apiBase')
    if (ov) return ov.replace(/\/$/, '')
  } catch { /* ignore */ }
  if (import.meta.env.DEV) return ''
  return (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')
}

const BASE = resolveBase()

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useAuth.getState().token
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> ?? {}),
  }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${BASE}${path}`, { ...init, headers })
  if (!res.ok) {
    let msg: string = res.statusText
    try {
      const body = await res.json()
      const d = body.detail
      if (Array.isArray(d) && d.length > 0) {
        msg = d[0].msg ?? d[0].loc?.join('.') ?? msg
      } else if (typeof d === 'string') {
        msg = d
      }
    } catch { /* ignore */ }
    if (res.status === 401) useAuth.getState().logout()
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

export const api = {
  get: <T>(p: string) => request<T>(p),
  post: <T>(p: string, body: unknown) => request<T>(p, { method: 'POST', body: JSON.stringify(body) }),
}
