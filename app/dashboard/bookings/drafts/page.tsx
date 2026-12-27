'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  MagnifyingGlassIcon,
  ArrowPathIcon,
  ClockIcon,
  XCircleIcon,
  CreditCardIcon,
  EnvelopeIcon,
} from '@heroicons/react/24/outline'
import { fetchBookingDrafts, BookingDraftRow, BookingDraftList } from '../../../../lib/api'

/** Drafts: stays that reached the card form and were not paid for.
 *
 *  Deliberately not part of Bookings, and deliberately read-only.
 *
 *  A draft is not a booking: nothing is held, the property is expecting
 *  nobody, and no email has gone out -- all of that waits on the money.
 *  Mixing them into the Bookings list was the thing the client asked to
 *  avoid, because it leaves a desk sorting real arrivals out of stays
 *  somebody abandoned halfway through a card form.
 *
 *  The one row here that ever needs a decision is one with money behind
 *  it, and that decision -- write the booking, or give the money back --
 *  lives on Payments, where the bank's own record sits beside it. It is
 *  not offered twice: only one of the two screens can see whether the
 *  money is real, and the other is where a refund gets sent for a booking
 *  that was about to be written.
 */

/** How far back the list looks.
 *
 *  A day by default, which is the owner's call (2026-12-07) and the right
 *  one: a row older than the sweep's two-day window cannot turn into a
 *  booking or a refund any more, so it is a dead row, and the screen was
 *  filling with them. Two days is the whole window money can still arrive
 *  in, and `all` is here because a row somebody has gone looking for
 *  should be findable. Rows are deleted by themselves after `keepDays`,
 *  so `all` never grows far past that.
 */
const WINDOWS: { key: '24' | '48' | 'all'; label: string }[] = [
  { key: '24', label: 'Last 24 hours' },
  { key: '48', label: 'Last 48 hours' },
  { key: 'all', label: 'All' },
]

const STATE_LABEL: Record<string, string> = {
  live: 'Still paying',
  expired: 'Not paid',
}

const STATE_STYLE: Record<string, string> = {
  live: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  expired: 'bg-gray-100 text-gray-600 ring-gray-500/20',
}

const when = (value: string | null) => {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

const stayDates = (from: string, to: string) => {
  const one = (v: string) => {
    const d = new Date(`${v}T00:00:00Z`)
    return Number.isNaN(d.getTime())
      ? v
      : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })
  }
  return `${one(from)} → ${one(to)}`
}

/** How long the guest's own button has left. Only meaningful while live. */
const minutesLeft = (expiresAt: string) => {
  const ms = new Date(expiresAt).getTime() - Date.now()
  if (Number.isNaN(ms) || ms <= 0) return 0
  return Math.ceil(ms / 60000)
}

export default function BookingDraftsPage() {
  const [data, setData] = useState<BookingDraftList | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [within, setWithin] = useState<'24' | '48' | 'all'>('24')

  const load = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Please sign in again.'); setLoading(false); return }

    setLoading(true)
    setError('')
    try {
      // Drafts only, always. The screen is one list and nothing else --
      // a booking that was paid for belongs in Bookings, where it is, and
      // showing it here too only raises the question of which of the two
      // is the real one.
      const res = await fetchBookingDrafts(token, {
        state: 'open',
        within,
        ...(query ? { q: query } : {}),
        page: String(page),
        limit: '25',
      })
      if (!res?.success) { setError('Could not load unfinished bookings.'); return }
      setData(res)
    } catch {
      setError('Could not reach the server.')
    } finally {
      setLoading(false)
    }
  }, [query, page, within])

  useEffect(() => { void load() }, [load])

  const rows: BookingDraftRow[] = data?.drafts || []
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Drafts</h1>
          <p className="mt-1 max-w-3xl text-sm text-gray-500">
            Stays somebody opened the card form for and has not paid for. A draft is
            not a booking: no room is held, the property is expecting nobody, and no
            email has gone out. Nothing here needs doing — it is shown so you can see
            what is happening on the checkout page. A draft that gets paid for leaves
            this list and appears in Bookings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <ArrowPathIcon className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Why a row is still here long after its half hour. This is the
          question the screen will be asked, so it answers it up front. */}
      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <p>
          A guest&apos;s <strong>Pay</strong> button lasts {data?.minutes ?? 30} minutes. The row
          itself is kept for {data?.keepDays ?? 3} days and then deleted by itself.
        </p>
        <p className="mt-1 text-blue-800">
          That difference is on purpose: a payment can appear at the bank long after
          the button has gone, and this row is the only thing that says which stay it
          was for. Delete it sooner and that money becomes impossible to account for.
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 p-4">
          {/* The window. Counts come from the same request, already
              filtered the same way, so a tab says what pressing it
              gives you rather than a number from somewhere else. */}
          <div className="inline-flex rounded-md border border-gray-300 p-0.5">
            {WINDOWS.map((w) => {
              const n = data?.windows
                ? w.key === '24' ? data.windows.h24
                  : w.key === '48' ? data.windows.h48
                    : data.windows.all
                : null
              const on = within === w.key
              return (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => { setWithin(w.key); setPage(1) }}
                  className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                    on
                      ? 'bg-primary-600 text-white'
                      : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {w.label}
                  {n !== null && (
                    <span className={on ? 'ml-1.5 text-primary-100' : 'ml-1.5 text-gray-400'}>
                      {n}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* A search is answered from every row there is, whatever is
              selected -- being told a reference does not exist because it
              is twenty-six hours old would be a bug wearing a filter's
              clothes. So say so when that happens. */}
          {data?.searchedEverything && (
            <p className="text-sm text-gray-500">
              Searched every draft, not just the window.
            </p>
          )}

          <form
            className="ml-auto flex items-center gap-2"
            onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1) }}
          >
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Reference, email, hotel…"
                className="w-64 rounded-md border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-primary-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
            >
              Search
            </button>
          </form>
        </div>

        {error && <p className="px-4 py-6 text-sm text-red-600">{error}</p>}
        {!error && loading && <p className="px-4 py-10 text-center text-sm text-gray-500">Loading…</p>}
        {!error && !loading && rows.length === 0 && (
          <div className="px-4 py-10 text-center text-sm text-gray-500">
            {within === 'all' || !data?.windows?.all ? (
              <p>No drafts. Every stay that reached the card form was paid for.</p>
            ) : (
              <>
                <p>
                  No drafts in the {within === '24' ? 'last 24 hours' : 'last 48 hours'}.
                </p>
                <button
                  type="button"
                  onClick={() => { setWithin('all'); setPage(1) }}
                  className="mt-2 font-medium text-primary-600 hover:text-primary-700"
                >
                  Show all {data.windows.all}
                </button>
              </>
            )}
          </div>
        )}

        {!error && !loading && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Stay</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">Reminder</th>
                  <th className="px-4 py-3">Card attempts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => {
                  const left = row.state === 'live' ? minutesLeft(row.expiresAt) : 0
                  return (
                    <tr key={row.bookingRef} className="align-top hover:bg-gray-50">
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-xs font-semibold text-gray-900">
                        {row.bookingRef}
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-medium text-gray-900">{row.guest || '—'}</div>
                        <div className="text-xs text-gray-500">{row.email}</div>
                        {!row.hasAccount && (
                          <div className="mt-0.5 text-xs text-gray-400">no account yet</div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-gray-900">{row.hotelName || '—'}</div>
                        <div className="text-xs text-gray-500">
                          {stayDates(row.checkIn, row.checkOut)} · {row.nights} night
                          {row.nights === 1 ? '' : 's'} · {row.adults} adult
                          {row.adults === 1 ? '' : 's'}
                          {row.children > 0 ? `, ${row.children} child` : ''}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <div className="font-medium text-gray-900">
                          {row.currency} {Number(row.amount || 0).toFixed(2)}
                        </div>
                        <div className="text-xs text-gray-500">
                          {row.mode === 'now' ? 'pay now' : row.mode === 'hold' ? 'card hold' : 'hold at hotel'}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                        {when(row.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${STATE_STYLE[row.state]}`}
                        >
                          {row.state === 'live' && <ClockIcon className="h-3.5 w-3.5" />}
                          {row.state === 'expired' && <XCircleIcon className="h-3.5 w-3.5" />}
                          {STATE_LABEL[row.state]}
                        </span>
                        {row.state === 'live' && (
                          <div className="mt-1 text-xs text-gray-500">{left} min left</div>
                        )}
                        {row.state === 'expired' && (
                          <div className="mt-1 text-xs text-gray-400">nothing charged</div>
                        )}
                      </td>
                      {/* Whether the "you did not finish booking" email has
                          gone to this guest. The owner asked for it
                          (2026-12-07) after a day's worth of reminders went
                          out at once and there was no way to tell from here
                          which rows they were.

                          "Not yet" rather than "never", because a blank
                          means one of three things and this screen cannot
                          tell them apart: the email is switched off in
                          Settings, the delay has not passed, or the row
                          predates the feature. Each draft gets one
                          reminder, ever. */}
                      <td className="whitespace-nowrap px-4 py-4">
                        {row.remindedAt ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                            <EnvelopeIcon className="h-3.5 w-3.5" />
                            Sent
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">not yet</span>
                        )}
                        {row.remindedAt && (
                          <div className="mt-1 text-xs text-gray-500">{when(row.remindedAt)}</div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-gray-900">{row.references.length}</div>
                        {row.references.length > 0 && (
                          <Link
                            href={`/dashboard/payments?search=${encodeURIComponent(row.references[row.references.length - 1])}`}
                            className="mt-1 inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"
                          >
                            <CreditCardIcon className="h-3.5 w-3.5" />
                            Check the bank
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {!error && !loading && pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3 text-sm">
            <span className="text-gray-500">
              Page {data?.page} of {pages} · {data?.total} in all
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={(data?.page || 1) <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-gray-300 px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={(data?.page || 1) >= pages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-md border border-gray-300 px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
