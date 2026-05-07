import { NavLink } from 'react-router-dom'

const items = [
  { to: '/', label: '课程', icon: '🏠' },
  { to: '/history', label: '历史', icon: '📊' },
  { to: '/profile', label: '我的', icon: '👤' },
]

export default function TabBar() {
  return (
    <nav className="sticky bottom-0 bg-slate-900/95 backdrop-blur border-t border-slate-800 safe-bottom">
      <div className="grid grid-cols-3">
        {items.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-xs ${
                isActive ? 'text-brand-400' : 'text-slate-400'
              }`
            }
          >
            <span className="text-xl">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
