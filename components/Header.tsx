'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  BellIcon,
  UserCircleIcon,
  ChevronDownIcon,
  ArrowRightOnRectangleIcon,
  UserIcon,
  CogIcon
} from '@heroicons/react/24/outline'

interface StoredAdmin {
  fullName?: string
  email?: string
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3402'

// How often the bell asks. The server caches the figure for five minutes
// and the screen itself refreshes it whenever it is opened, so this is
// about how soon somebody notices, not about how hard the bank is asked.
const ALERT_POLL_MS = 2 * 60 * 1000

interface AlertItem {
  id: string
  kind: 'payment' | 'booking'
  severity: 'urgent' | 'warning' | 'info'
  title: string
  detail?: string
  at?: string | null
  href?: string
}

interface Alerts {
  ok: boolean
  /** How many want doing. The badge counts these and not the quiet ones:
   *  a day with forty bookings and no orphaned payment is a quiet day. */
  urgent: number
  total: number
  items: AlertItem[]
  problems?: string[]
}

export default function Header() {
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [admin, setAdmin] = useState<StoredAdmin | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const [alerts, setAlerts] = useState<Alerts | null>(null)
  const [bellOpen, setBellOpen] = useState(false)
  const bellRef = useRef<HTMLDivElement>(null)

  // Asked on arrival and every couple of minutes after. Quietly: a panel
  // left open overnight on a dead connection should not fill the console,
  // and a failure here must never take the header down with it.
  useEffect(() => {
    let live = true

    const ask = async () => {
      const token = localStorage.getItem('adminToken')
      if (!token) { if (live) setAlerts(null); return }
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        // Signed out, or not an admin. Nothing to say, and nothing to
        // complain about either.
        if (res.status === 401 || res.status === 403) { if (live) setAlerts(null); return }
        const data = (await res.json()) as Alerts
        if (live) setAlerts(data)
      } catch {
        if (live) setAlerts({ ok: false, urgent: 0, total: 0, items: [], problems: ['Could not reach the server.'] })
      }
    }

    void ask()
    const timer = setInterval(ask, ALERT_POLL_MS)
    return () => { live = false; clearInterval(timer) }
  }, [])

  const waiting = alerts?.urgent ?? 0
  const bellTitle =
    alerts === null
      ? 'Notifications'
      : waiting > 0
        ? `${waiting} thing${waiting === 1 ? '' : 's'} need${waiting === 1 ? 's' : ''} attention`
        : 'Notifications'

  // Shut on a click outside and on Escape, like the account menu beside it.
  useEffect(() => {
    if (!bellOpen) return
    const away = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setBellOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [bellOpen])

  const openItem = (item: AlertItem) => {
    setBellOpen(false)
    if (item.href) router.push(item.href)
  }

  const DOT: Record<AlertItem['severity'], string> = {
    urgent: 'bg-red-500',
    warning: 'bg-amber-500',
    info: 'bg-gray-300',
  }

  // The header said "Admin User" to everyone, whoever was signed in. On a
  // panel where several people have accounts, a name that is always the same
  // is a name that tells you nothing — including whether you are signed in as
  // yourself.
  useEffect(() => {
    try {
      const raw = localStorage.getItem('adminUser')
      if (raw) setAdmin(JSON.parse(raw))
    } catch {
      /* nothing stored, or not readable */
    }
  }, [])

  useEffect(() => {
    if (!userMenuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setUserMenuOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setUserMenuOpen(false) }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [userMenuOpen])

  const handleLogout = () => {
    // This used to remove 'isAuthenticated', which nothing ever sets. The
    // token and the stored user stayed exactly where they were, so Sign out
    // took you to the login page while leaving you signed in — going back, or
    // simply typing a dashboard address, let you straight back in.
    localStorage.removeItem('adminToken')
    localStorage.removeItem('adminUser')
    localStorage.removeItem('isAuthenticated')
    router.push('/auth/login')
  }

  const go = (href: string) => {
    setUserMenuOpen(false)
    router.push(href)
  }

  const displayName = admin?.fullName || admin?.email || 'Admin'

  return (
    <div className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <h2 className="text-xl font-semibold text-gray-900">Admin Dashboard</h2>
          </div>

          <div className="flex items-center space-x-4">
            {/* Money nobody has dealt with.
                This was a bell that did nothing beside a red dot that was
                always lit, which is worse than no bell: when something
                real did need attention there was no way to tell. It now
                counts the payments the bank has taken that belong to no
                booking and have not been given back -- the same figure as
                the Payments screen's "Needs attention" pill, from the same
                place -- and goes to them when pressed. */}
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => setBellOpen(o => !o)}
                aria-expanded={bellOpen}
                aria-haspopup="menu"
                title={bellTitle}
                aria-label={bellTitle}
                className={`p-2 relative rounded-md hover:bg-gray-100 ${
                  waiting > 0 ? 'text-red-600 hover:text-red-700' : 'text-gray-400 hover:text-gray-500'
                }`}
              >
                <BellIcon className="h-6 w-6" />
                {waiting > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[1.15rem] h-[1.15rem] px-1 flex items-center justify-center rounded-full bg-red-600 text-[11px] font-bold leading-none text-white ring-2 ring-white">
                    {waiting > 9 ? '9+' : waiting}
                  </span>
                )}
                {/* Something could not be asked. Amber, not red, and not a
                    number: an unknown is not the same as a zero. */}
                {waiting === 0 && alerts !== null && !alerts.ok && (
                  <span className="absolute -top-0.5 -right-0.5 block h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white" />
                )}
              </button>

              {bellOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] bg-white rounded-md shadow-lg border border-gray-200 z-50"
                >
                  <div className="flex items-baseline justify-between gap-2 px-4 py-2.5 border-b border-gray-100">
                    <p className="text-sm font-semibold text-gray-800">Notifications</p>
                    {waiting > 0 && (
                      <span className="text-[11px] font-bold uppercase tracking-wide text-red-600">
                        {waiting} need{waiting === 1 ? 's' : ''} attention
                      </span>
                    )}
                  </div>

                  {/* Scrolls rather than grows. Forty bookings on a busy
                      day must not push the rest of the panel off screen. */}
                  <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                    {alerts === null ? (
                      <p className="px-4 py-6 text-sm text-gray-400">Checking…</p>
                    ) : alerts.items.length === 0 ? (
                      <p className="px-4 py-6 text-sm text-gray-500">
                        Nothing to report. No payment is waiting and nothing has come in.
                      </p>
                    ) : (
                      alerts.items.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openItem(item)}
                          className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors flex gap-3"
                        >
                          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[item.severity]}`} />
                          <span className="min-w-0">
                            <span className={`block text-sm font-medium ${
                              item.severity === 'urgent' ? 'text-red-700' : 'text-gray-800'
                            }`}>
                              {item.title}
                            </span>
                            {item.detail && (
                              <span className="block text-xs text-gray-500 mt-0.5 break-words">{item.detail}</span>
                            )}
                          </span>
                        </button>
                      ))
                    )}
                  </div>

                  {/* What could not be checked, said rather than shown as
                      a quiet list with a hole in it. */}
                  {alerts?.problems && alerts.problems.length > 0 && (
                    <p className="px-4 py-2 text-[11px] text-amber-700 bg-amber-50 border-t border-amber-100">
                      Could not check everything: {alerts.problems.join('; ')}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => { setBellOpen(false); router.push('/dashboard/payments?tab=unmatched') }}
                    className="w-full px-4 py-2.5 text-xs font-semibold text-primary-600 hover:bg-gray-50 border-t border-gray-100 text-left"
                  >
                    Open Payments → Unmatched &amp; refunds
                  </button>
                </div>
              )}
            </div>

            {/* User menu */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className="flex items-center space-x-2 text-gray-700 hover:text-gray-900 p-2 rounded-md hover:bg-gray-100"
              >
                <UserCircleIcon className="h-8 w-8" />
                <span className="hidden text-sm font-medium sm:inline">{displayName}</span>
                <ChevronDownIcon className="h-4 w-4" />
              </button>

              {userMenuOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-60 bg-white rounded-md shadow-lg py-1 z-50 border border-gray-200">
                  {admin?.email && (
                    <div className="border-b border-gray-100 px-4 py-2.5">
                      <p className="truncate text-sm font-medium text-gray-900">{admin.fullName || 'Admin'}</p>
                      <p className="truncate text-xs text-gray-400">{admin.email}</p>
                    </div>
                  )}
                  {/* Both of these were href="#" and did nothing at all. */}
                  <button
                    onClick={() => go('/dashboard/settings?tab=profile')}
                    className="flex w-full items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    <UserIcon className="h-4 w-4 mr-2" />
                    Profile
                  </button>
                  <button
                    onClick={() => go('/dashboard/settings?tab=site')}
                    className="flex w-full items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    <CogIcon className="h-4 w-4 mr-2" />
                    Settings
                  </button>
                  <hr className="my-1" />
                  <button
                    onClick={handleLogout}
                    className="flex items-center w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    <ArrowRightOnRectangleIcon className="h-4 w-4 mr-2" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
