import { NavLink } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import clsx from 'clsx'

const links = [
  { to: '/', label: 'Дашборд', icon: '⬛' },
  { to: '/devices', label: 'Устройства', icon: '📡' },
  { to: '/automations', label: 'Автоматизации', icon: '⚡' },
  { to: '/telemetry', label: 'Телеметрия', icon: '📈' },
  { to: '/alerts', label: 'Алерты', icon: '🔔' },
]

export function Sidebar() {
  const { user, logout } = useAuth()

  return (
    <aside className="flex w-56 flex-col bg-gray-900 border-r border-gray-800">
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-gray-800">
        <span className="text-2xl">🏠</span>
        <span className="font-bold text-lg text-white">Умный дом</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1 px-2 py-4">
        {links.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              )
            }
          >
            <span>{icon}</span>
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User */}
      <div className="border-t border-gray-800 px-4 py-4">
        <p className="truncate text-xs text-gray-500">{user?.email}</p>
        <button
          onClick={logout}
          className="mt-1 text-xs text-gray-400 hover:text-white transition-colors"
        >
          Выйти
        </button>
      </div>
    </aside>
  )
}
