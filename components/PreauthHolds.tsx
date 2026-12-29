'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowPathIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import DateRangeFilter from './DateRangeFilter'
import { fetchCardHolds, HoldRow } from '../lib/api'
import { ANY_DATE, DateRange, instantsOf } from '../lib/dateRange'

// The Pay at Hotel desk, with its buttons. Shown only while a booking of that
// kind still has a hold open: the rate is not sold at the moment.
const DeskHolds = dynamic(() => import('./CardHolds'), { ssr: false })

type View = 'live' | 'charged' | 'released' | 'attention' | 'all'

/** What each state is called, and which list it is in. */
const STATE: Record<HoldRow['state'], { label: string; colour: string; view: View }> = {
  held: { label: 'On hold', colour: 'bg-blue-100 text-blue-800', view: 'live' },
  releasing: { label: 'Releasing', colour: 'bg-amber-100 text-amber-800', view: 'live' },
  charged: { label: 'Charged', colour: 'bg-green-100 text-green-800', view: 'charged' },
  cancelled: { label: 'Charged, then cancelled', colour: 'bg-gray-200 text-gray-800', view: 'charged' },
  released: { label: 'Released', colour: 'bg-gray-100 text-gray-700', view: 'released' },
  refused: { label: 'Not charged', colour: 'bg-red-100 text-red-800', view: 'released' },
}

const VIEWS: { key: View; label: string; about: string; none: string }[] = [
  { key: 'live', label: 'On hold', about: 'The bank is holding the money. It is charged by itself on the date shown.', none: 'No cards are on hold.' },
  { key: 'charged', label: 'Charged', about: 'The date came and the money was taken.', none: 'No held card has been charged.' },
  { key: 'released', label: 'Released', about: 'The hold ended and nothing was taken from the card, usually because the guest cancelled in time.', none: 'No hold has been released.' },
  { key: 'attention', label: 'Needs attention', about: 'Something went wrong with these. The reason is in red. Contact the guest or check the bank.', none: 'Nothing is wrong. A card that cannot be charged appears here and on the bell.' },
  { key: 'all', label: 'All', about: 'Every hold, open and finished.', none: 'No holds yet.' },
]

/** Flexible bookings whose card the bank is holding. Nothing to press: each
 *  one is charged or released by the server. */
export default function PreauthHolds() {
  const [rows, setRows] = useState<HoldRow[] | null>(null)
  const [deskHolds, setDeskHolds] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('live')
  const [query, setQuery] = useState('')
  const [range, setRange] = useState<DateRange>(ANY_DATE)

  const latest = useRef(0)
  const load = useCallback(async () => {
    const mine = ++latest.current
    setLoading(true)
    try {
      const res = await fetchCardHolds(localStorage.getItem('adminToken') || '', instantsOf(range))
      if (mine !== latest.current) return
      if (!res.success) throw new Error(res.message)
      setRows(res.rows || [])
      setDeskHolds(res.deskHolds || 0)
      setError('')
    } catch {
      if (mine === latest.current) setError('Could not read the holds just now.')
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [range])
  useEffect(() => { void load() }, [load])

  const all = rows || []
  const needle = query.trim().toLowerCase()
  const inView = (r: HoldRow, v: View) => v === 'all' || (v === 'attention' ? Boolean(r.attention) : STATE[r.state].view === v)
  const { about, none } = VIEWS.find(v => v.key === view)!
  const shown = all.filter(r => inView(r, view) && (!needle
    || [r.bookingRef, r.guest, r.hotel, r.reference, r.transactionId].some(v => String(v || '').toLowerCase().includes(needle))))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {VIEWS.map(({ key, label }) => {
          const count = all.filter(r => inView(r, key)).length
          const alarm = key === 'attention' && count > 0
          return (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
                view === key
                  ? alarm ? 'border-red-600 bg-red-600 text-white' : 'border-primary-600 bg-primary-600 text-white'
                  : alarm ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {label} <span className={view === key ? 'text-white/70' : alarm ? 'text-red-500' : 'text-gray-400'}>{count}</span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Booking, guest, hotel, transaction…"
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <DateRangeFilter of="Held" value={range} onChange={setRange} />
        <button
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <p className="text-sm text-gray-600">{about}</p>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="border-b border-gray-100 bg-gray-50">
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
              <th className="px-4 py-3">Booking</th>
              <th className="px-4 py-3">Held since</th>
              <th className="px-4 py-3">Arrives</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Charge date</th>
              <th className="px-4 py-3">If cancelled now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {shown.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                {rows === null
                  ? (loading ? 'Reading the holds…' : '—')
                  : needle ? `Nothing matching “${query.trim()}”.` : range.preset !== 'any' ? 'Nothing on these dates.' : none}
              </td></tr>
            )}
            {shown.map(row => {
              const { label, colour } = STATE[row.state]
              // The hotel's own clock, which is the one the charge goes by.
              const at = (value: string | null) => value
                ? new Date(value).toLocaleString('en-GB', { timeZone: row.timeZone, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : '—'
              return (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/bookings/${row.bookingRef}`} className="font-medium text-primary-700 hover:underline">{row.bookingRef}</Link>
                    <div className="text-xs text-gray-500">{row.guest}</div>
                    <div className="text-xs text-gray-400">{row.hotel}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                    {row.heldAt ? new Date(row.heldAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                    {new Date(`${row.checkIn.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900">{row.held} {row.currency}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${colour}`}>{label}</span>
                    <div className="mt-0.5 text-xs text-gray-500">
                      {row.state === 'held' && 'Nothing charged yet'}
                      {row.state === 'releasing' && 'Cancelled — the bank is being asked'}
                      {row.state === 'released' && 'Nothing was taken'}
                      {row.state === 'refused' && 'Moved to a payment link'}
                      {row.state === 'charged' && `${row.taken} ${row.currency} taken`}
                      {row.state === 'cancelled' && `${row.taken} ${row.currency} was taken`}
                    </div>
                    {row.refund && (
                      <div className={`text-xs ${row.refund.at ? 'text-emerald-700' : 'text-red-700'}`}>
                        {row.refund.at
                          ? `${row.refund.amount} ${row.currency} refunded${row.refund.by ? ` by ${row.refund.by}` : ''}`
                          : `${row.refund.due} ${row.currency} to refund`}
                      </div>
                    )}
                    {row.attention && <div className="max-w-xs text-xs font-medium text-red-600">{row.attention}</div>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                    {row.chargeAt ? at(row.chargeAt) : row.state === 'charged' || row.state === 'cancelled' ? at(row.endedAt) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                    {row.ifCancelled
                      ? row.ifCancelled.kept > 0
                        ? `${row.ifCancelled.kept} ${row.currency} kept, ${row.ifCancelled.released} ${row.currency} released`
                        : 'All of it is released'
                      : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {deskHolds > 0 && (
        <div className="space-y-4 pt-4">
          <h2 className="text-lg font-semibold text-gray-900">Pay at Hotel holds</h2>
          <DeskHolds />
        </div>
      )}
    </div>
  )
}
