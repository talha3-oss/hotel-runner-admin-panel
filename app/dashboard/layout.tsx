'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Sidebar from '../../components/Sidebar'
import Header from '../../components/Header'
import MaintenanceBanner from '../../components/MaintenanceBanner'
import ConfirmProvider from '../../components/ConfirmProvider'
import { rememberAdminUser } from '../../components/Allow'
import { getAdminMe } from '../../lib/api'
import { Action, Person, allows } from '../../lib/permissions'

/** What each page takes to open. The first that matches is the one that counts,
 *  so a page inside another comes before it. */
const PAGES: { path: RegExp; modules: string[]; action?: Action }[] = [
  { path: /^\/dashboard\/bookings\/new$/, modules: ['bookings'], action: 'write' },
  { path: /^\/dashboard\/bookings(\/drafts)?$/, modules: ['bookings'] },
  // One booking is where Payments sends people too.
  { path: /^\/dashboard\/bookings\//, modules: ['bookings', 'payments'] },
  ...Object.entries({
    hotels: 'hotels', locations: 'locations', pages: 'pages', gallery: 'gallery', homepage: 'homepage',
    navigation: 'homepage', rooms: 'rooms', 'rate-plans': 'ratePlans', rates: 'ari', extras: 'extras',
    coupons: 'coupons', faqs: 'faqs', blog: 'blog', marketing: 'marketing', customers: 'customers',
    payments: 'payments', invoices: 'invoices', cookies: 'cookies', settings: 'settings',
  }).map(([page, module]) => ({ path: new RegExp(`^/dashboard/${page}(/|$)`), modules: [module] })),
]

function mayOpen(person: Person, pathname: string): boolean {
  if (person?.isSuperAdmin) return true
  if (/^\/dashboard\/team(\/|$)/.test(pathname)) return false
  const page = PAGES.find((p) => p.path.test(pathname))
  return !page || page.modules.some((module) => allows(person, module, page.action || 'read'))
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    if (!token) {
      router.push('/auth/login')
      return
    }
    getAdminMe(token).then((result) => {
      if (!result.success) {
        localStorage.removeItem('adminToken')
        localStorage.removeItem('adminUser')
        router.push('/auth/login')
        return
      }

      rememberAdminUser(result.user)
      if (!mayOpen(result.user, pathname)) router.push('/dashboard')
    }).catch(() => {
      router.push('/auth/login')
    })
  }, [router, pathname])

  // Mounted here, outside everything else, so the "are you sure?" box is
  // above whatever modal asked the question and is never clipped by the
  // scrolling area.
  return (
    <ConfirmProvider>
    <div className="h-screen flex overflow-hidden bg-gray-100">
      <Sidebar />

      <div className="flex flex-col w-0 flex-1 overflow-hidden md:ml-64">
        <MaintenanceBanner />
        <Header />

        <main className="flex-1 relative overflow-y-auto focus:outline-none">
          <div className="py-6">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
    </ConfirmProvider>
  )
}
