import { useEffect, useRef, useState, type ReactNode } from 'react'
import { HashRouter, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import type { LoginHit } from '@shared/types'
import { cx } from './components/ui'
import { api } from './lib/api'
import AccountDetailPage from './pages/AccountDetail'
import AccountsPage from './pages/Accounts'
import DashboardPage from './pages/Dashboard'
import FirmsPage from './pages/Firms'
import PayoutsPage from './pages/Payouts'
import SettingsPage from './pages/Settings'

const ICONS: Record<string, ReactNode> = {
  dashboard: <path d="M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z" />,
  accounts: <path d="M4 6h16v2H4V6Zm0 5h16v2H4v-2Zm0 5h10v2H4v-2Z" />,
  payouts: (
    <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15.9V19h-2v-1.1c-1.7-.3-3-1.4-3.1-3h2c.1.9.8 1.5 2.1 1.5 1.4 0 1.8-.7 1.8-1.2 0-.6-.3-1.2-2-1.6-1.9-.5-3.2-1.2-3.2-2.8 0-1.3 1.1-2.2 2.4-2.5V7h2v1.3c1.4.3 2.4 1.3 2.5 2.7h-2c-.1-.8-.6-1.4-1.8-1.4-1.1 0-1.7.5-1.7 1.2 0 .6.5 1 2 1.4s3.2 1 3.2 3c0 1.4-1 2.4-2.2 2.7Z" />
  ),
  firms: <path d="M12 3 2 8v2h20V8L12 3ZM4 12v6H3v2h18v-2h-1v-6h-2v6h-3v-6h-2v6h-2v-6H9v6H6v-6H4Z" />,
  settings: (
    <path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.6h4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5-2.3-1.6ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" />
  )
}

function NavItem({ to, icon, children }: { to: string; icon: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cx(
          'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors',
          isActive ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
        )
      }
    >
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="currentColor" aria-hidden>
        {ICONS[icon]}
      </svg>
      {children}
    </NavLink>
  )
}

/** Finds an account from any login it has ever had, in any phase or funded cycle. Ctrl+K focuses it. */
function LoginSearch() {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<LoginHit[]>([])
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!q.trim()) return setHits([])
    const t = setTimeout(() => void api.searchLogin(q).then(setHits), 120)
    return () => clearTimeout(t)
  }, [q])

  const go = (hit: LoginHit): void => {
    navigate(`/accounts/${hit.accountId}?stage=${hit.stageId}`)
    setOpen(false)
    setQ('')
    input.current?.blur()
  }

  return (
    <div className="relative">
      <input
        ref={input}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && hits[0]) go(hits[0])
          if (e.key === 'Escape') input.current?.blur()
        }}
        placeholder="Find login…  Ctrl+K"
        className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-900 px-2.5 font-mono text-xs text-zinc-100 placeholder:font-sans placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
      />
      {open && q.trim() && (
        <div className="absolute top-9 left-0 z-40 w-80 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 shadow-xl shadow-black/50">
          {hits.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-zinc-500">No account has used a login matching “{q}”.</div>
          ) : (
            hits.map((h) => (
              <button
                key={h.stageId}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(h)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-zinc-800"
              >
                <span className="min-w-0">
                  <span className="block font-mono text-sm text-zinc-100">{h.login}</span>
                  <span className="block truncate text-xs text-zinc-500">
                    {h.firmName} · {h.accountLabel}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-zinc-400">{h.stageLabel}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <div className="flex h-full">
        <aside className="flex w-56 shrink-0 flex-col gap-4 border-r border-zinc-800/80 bg-zinc-950 px-3 py-4">
          <div className="flex items-center gap-2 px-1.5">
            <svg viewBox="0 0 256 256" className="size-7 shrink-0" aria-hidden>
              <defs>
                <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#0ea5e9" />
                  <stop offset="1" stopColor="#10b981" />
                </linearGradient>
              </defs>
              <rect width="256" height="256" rx="56" fill="url(#logo-bg)" />
              <path d="M50 196H94V156H134V116H174V50" fill="none" stroke="#fff" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M174 50L212 64L174 78Z" fill="#fff" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
            </svg>
            <span className="text-sm font-semibold text-zinc-100">Prop Tracker</span>
          </div>
          <LoginSearch />
          <nav className="flex flex-col gap-0.5">
            <NavItem to="/" icon="dashboard">
              Dashboard
            </NavItem>
            <NavItem to="/accounts" icon="accounts">
              Accounts
            </NavItem>
            <NavItem to="/payouts" icon="payouts">
              Payouts
            </NavItem>
            <NavItem to="/firms" icon="firms">
              Prop firms
            </NavItem>
          </nav>
          <div className="mt-auto">
            <NavItem to="/settings" icon="settings">
              Settings & backup
            </NavItem>
          </div>
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1400px] px-7 py-6">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/accounts/:id" element={<AccountDetailPage />} />
              <Route path="/payouts" element={<PayoutsPage />} />
              <Route path="/firms" element={<FirmsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </div>
        </main>
      </div>
    </HashRouter>
  )
}
