'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { fetchMaintenanceState } from '../lib/api'

const CHANGED = 'maintenance-changed'

/** Said by the switch, so the strip does not wait to be asked again. */
export const tellMaintenance = (on: boolean) => window.dispatchEvent(new CustomEvent(CHANGED, { detail: on }))

/** On every screen while the website is closed, so nobody forgets that it is. */
export default function MaintenanceBanner() {
  const [on, setOn] = useState(false)

  useEffect(() => {
    let live = true
    const ask = () => fetchMaintenanceState().then((is) => { if (live) setOn(is) }).catch(() => {})
    const told = (e: Event) => setOn((e as CustomEvent<boolean>).detail)
    void ask()
    const timer = setInterval(ask, 2 * 60_000)
    window.addEventListener(CHANGED, told)
    return () => { live = false; clearInterval(timer); window.removeEventListener(CHANGED, told) }
  }, [])

  if (!on) return null
  return (
    <div role="status" className="bg-red-600 px-4 py-2 text-center text-sm text-white">
      Maintenance mode is on: the website is closed and nobody can book.{' '}
      <Link href="/dashboard/settings?tab=maintenance" className="font-semibold underline">Open settings</Link>
    </div>
  )
}
