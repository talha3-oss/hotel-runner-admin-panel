'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  HomeIcon,
  BuildingOfficeIcon,
  UserGroupIcon,
  CalendarDaysIcon,
  CreditCardIcon,
  CogIcon,
  MapPinIcon,
  DocumentTextIcon,
  Squares2X2Icon,
  Bars3Icon,
  XMarkIcon,
  TagIcon,
  SparklesIcon,
  ShieldCheckIcon,
  TicketIcon,
  QuestionMarkCircleIcon,
  TableCellsIcon,
  NewspaperIcon,
  IdentificationIcon,
  DocumentDuplicateIcon,
  PhotoIcon,
  MegaphoneIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline'

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: HomeIcon, moduleKey: 'dashboard' },
  { name: 'Hotels', href: '/dashboard/hotels', icon: BuildingOfficeIcon, moduleKey: 'hotels' },
  { name: 'Countries & Locations', href: '/dashboard/locations', icon: MapPinIcon, moduleKey: 'locations' },
  { name: 'Homepage Content', href: '/dashboard/homepage', icon: Squares2X2Icon, moduleKey: 'homepage' },
  { name: 'Pages', href: '/dashboard/pages', icon: DocumentDuplicateIcon, moduleKey: 'pages' },
  { name: 'Gallery', href: '/dashboard/gallery', icon: PhotoIcon, moduleKey: 'gallery' },
  { name: 'Rooms', href: '/dashboard/rooms', icon: HomeIcon, moduleKey: 'rooms' },
  { name: 'Rate Plans', href: '/dashboard/rate-plans', icon: TagIcon, moduleKey: 'ratePlans' },
  { name: 'Rates & Availability', href: '/dashboard/rates', icon: TableCellsIcon, moduleKey: 'ari' },
  { name: 'Extras', href: '/dashboard/extras', icon: SparklesIcon, moduleKey: 'extras' },
  {
    name: 'Bookings',
    href: '/dashboard/bookings',
    icon: CalendarDaysIcon,
    moduleKey: 'bookings',
    // Unfinished bookings sit under Bookings rather than beside it, and on
    // their own page rather than in the list. They are not bookings --
    // nothing is held and nobody is expected -- so a desk working through
    // arrivals should never have to read past them.
    children: [
      { name: 'All bookings', href: '/dashboard/bookings' },
      { name: 'Unfinished', href: '/dashboard/bookings/drafts' },
    ],
  },
  { name: 'Coupons', href: '/dashboard/coupons', icon: TicketIcon, moduleKey: 'coupons' },
  { name: 'FAQs', href: '/dashboard/faqs', icon: QuestionMarkCircleIcon, moduleKey: 'faqs' },
  { name: 'Blog', href: '/dashboard/blog', icon: NewspaperIcon, moduleKey: 'blog' },
  { name: 'Marketing', href: '/dashboard/marketing', icon: MegaphoneIcon, moduleKey: 'marketing' },
  { name: 'Customers', href: '/dashboard/customers', icon: UserGroupIcon, moduleKey: 'customers' },
  { name: 'Payments', href: '/dashboard/payments', icon: CreditCardIcon, moduleKey: 'payments' },
  { name: 'Invoices', href: '/dashboard/invoices', icon: DocumentTextIcon, moduleKey: 'invoices' },
  { name: 'Cookie Consents', href: '/dashboard/cookies', icon: ShieldCheckIcon, moduleKey: 'cookies' },
  { name: 'Settings', href: '/dashboard/settings', icon: CogIcon, moduleKey: 'settings' },
  { name: 'Team Members', href: '/dashboard/team', icon: IdentificationIcon, moduleKey: 'team' },
]

type NavChild = { name: string; href: string }

/** One row of the sidebar, with its children underneath when it has any.
 *
 *  Shared by the mobile and desktop lists so the two cannot drift; `size`
 *  is the only thing that differed between them.
 */
function NavRow({
  item,
  pathname,
  size,
  onNavigate,
}: {
  item: { name: string; href: string; icon: React.ComponentType<{ className?: string }>; children?: NavChild[] }
  pathname: string
  size: 'base' | 'sm'
  onNavigate?: () => void
}) {
  const children = item.children || []
  // Open when you are already somewhere inside it, so arriving at a child
  // by a link -- or reloading on one -- does not hide where you are.
  const inside = pathname === item.href || pathname.startsWith(`${item.href}/`)
  const [open, setOpen] = useState(inside)
  useEffect(() => { if (inside) setOpen(true) }, [inside])

  const text = size === 'base' ? 'text-base' : 'text-sm'
  const gap = size === 'base' ? 'mr-4' : 'mr-3'
  const icon = size === 'base' ? 'h-6 w-6' : 'h-6 w-6'

  if (children.length === 0) {
    const isActive = pathname === item.href
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        className={`group flex items-center px-2 py-2 ${text} font-medium rounded-md ${
          isActive ? 'bg-primary-100 text-primary-900' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
        }`}
      >
        <item.icon className={`${gap} flex-shrink-0 ${icon} ${isActive ? 'text-primary-500' : 'text-gray-400 group-hover:text-gray-500'}`} />
        {item.name}
      </Link>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`group flex w-full items-center px-2 py-2 ${text} font-medium rounded-md ${
          inside ? 'text-primary-900' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
        }`}
      >
        <item.icon className={`${gap} flex-shrink-0 ${icon} ${inside ? 'text-primary-500' : 'text-gray-400 group-hover:text-gray-500'}`} />
        <span className="flex-1 text-left">{item.name}</span>
        <ChevronDownIcon className={`h-4 w-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-1 space-y-1 pl-11">
          {children.map((child) => {
            const isActive = pathname === child.href
            return (
              <Link
                key={child.href}
                href={child.href}
                onClick={onNavigate}
                className={`block rounded-md px-2 py-1.5 ${text} ${
                  isActive
                    ? 'bg-primary-100 font-medium text-primary-900'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
              >
                {child.name}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

type StoredAdminUser = {
  isSuperAdmin?: boolean
  permissions?: string[]
}

export default function Sidebar() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [adminUser, setAdminUser] = useState<StoredAdminUser | null>(null)
  const pathname = usePathname()

  useEffect(() => {
    try {
      const raw = localStorage.getItem('adminUser')
      setAdminUser(raw ? JSON.parse(raw) : null)
    } catch {
      setAdminUser(null)
    }
  }, [pathname])

  const visibleNav = navigation.filter((item) => {
    if (item.moduleKey === 'dashboard') return true
    if (item.moduleKey === 'team') return !!adminUser?.isSuperAdmin
    return !!adminUser?.isSuperAdmin || (adminUser?.permissions || []).includes(item.moduleKey)
  })

  return (
    <>
      {/* Mobile sidebar */}
      <div className={`fixed inset-0 flex z-40 md:hidden ${sidebarOpen ? '' : 'pointer-events-none'}`}>
        <div className={`fixed inset-0 bg-gray-600 bg-opacity-75 transition-opacity ease-linear duration-300 ${sidebarOpen ? 'opacity-100' : 'opacity-0'}`} onClick={() => setSidebarOpen(false)} />

        <div className={`relative flex-1 flex flex-col max-w-xs w-full bg-white transform transition ease-in-out duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="absolute top-0 right-0 -mr-12 pt-2">
            <button
              type="button"
              className="ml-1 flex items-center justify-center h-10 w-10 rounded-full focus:outline-none focus:ring-2 focus:ring-inset focus:ring-white"
              onClick={() => setSidebarOpen(false)}
            >
              <XMarkIcon className="h-6 w-6 text-white" />
            </button>
          </div>

          <div className="flex-1 h-0 pt-5 pb-4 overflow-y-auto">
            <div className="flex-shrink-0 flex items-center px-4">
              <h1 className="text-2xl font-bold text-primary-600">LUXOTEL</h1>
            </div>
            <nav className="mt-5 px-2 space-y-1">
              {visibleNav.map((item) => (
                <NavRow
                  key={item.name}
                  item={item}
                  pathname={pathname}
                  size="base"
                  onNavigate={() => setSidebarOpen(false)}
                />
              ))}
            </nav>
          </div>
        </div>
      </div>

      {/* Desktop sidebar */}
      <div className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0">
        <div className="flex-1 flex flex-col min-h-0 border-r border-gray-200 bg-white">
          <div className="flex-1 flex flex-col pt-5 pb-4 overflow-y-auto">
            <div className="flex items-center flex-shrink-0 px-4">
              <h1 className="text-2xl font-bold text-primary-600">LUXOTEL</h1>
            </div>
            <nav className="mt-5 flex-1 px-2 bg-white space-y-1">
              {visibleNav.map((item) => (
                <NavRow key={item.name} item={item} pathname={pathname} size="sm" />
              ))}
            </nav>
          </div>
        </div>
      </div>

      {/* Mobile menu button */}
      <div className="md:hidden">
        <button
          type="button"
          className="bg-white p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500"
          onClick={() => setSidebarOpen(true)}
        >
          <Bars3Icon className="h-6 w-6" />
        </button>
      </div>
    </>
  )
}
