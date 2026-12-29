'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowPathIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import DateRangeFilter from './DateRangeFilter'
import { PaymentButton } from './RefundButton'
import { DateRange, instantsOf, rangeFor, within } from '../lib/dateRange'
import { BankPayment, fetchBankPayments } from '../lib/api'

const when = (value: string | null) =>
  value ? new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

/** Everything the bank has on record for the days chosen, and the booking it belongs to.
 *
 *  For looking a payment up when a guest asks about it. The work -- money that
 *  has to go back -- is on the Refunds tab, not here. */
export default function BankTransactions({ onRefunds }: { onRefunds: () => void }) {
  const [rows, setRows] = useState<BankPayment[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [range, setRange] = useState<DateRange>(() => rangeFor('week'))
  const [query, setQuery] = useState('')
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)

  // The bank takes seconds, long enough to have picked other dates since.
  const latest = useRef(0)
  const load = useCallback(async (days: DateRange) => {
    const mine = ++latest.current
    setLoading(true)
    try {
      const res = await fetchBankPayments(localStorage.getItem('adminToken') || '', instantsOf(days))
      if (mine !== latest.current) return
      setRows((res.rows || []).filter(r => within(r.at, days)))
      setMore(res.more === true)
      setError(res.ok ? '' : res.reason || 'The bank did not answer.')
    } catch {
      if (mine === latest.current) setError('Could not reach the server.')
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [])
  useEffect(() => { setRows([]); void load(range) }, [load, range])

  const finished = (r: { ok: boolean; text: string }) => { setSaid(r); void load(range) }

  // Whatever somebody has in their hand: our reference, the bank's id, the
  // booking off the guest's email, or the guest.
  const needle = query.trim().toLowerCase()
  const shown = [...rows]
    .sort((a, b) => (Date.parse(b.at || '') || 0) - (Date.parse(a.at || '') || 0))
    .filter(r => !needle || [r.reference, r.transactionId, r.booking?.ref, r.booking?.guest, r.booking?.email, r.willBeBooked?.ref, r.willBeBooked?.guest]
      .some(v => String(v || '').toLowerCase().includes(needle)))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Reference, transaction, booking, guest…"
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <DateRangeFilter of="Taken" any={false} value={range} onChange={setRange} />
        <button
          onClick={() => void load(range)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {said && (
        <p className={`rounded-lg border px-4 py-2.5 text-sm ${said.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'}`}>{said.text}</p>
      )}
      {more && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Only the newest transactions of these dates are shown. Choose fewer days to see the rest.
        </p>
      )}
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="border-b border-gray-100 bg-gray-50">
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Bank reference</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Booking</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {shown.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-gray-400">
                {loading ? 'Asking the bank…' : needle ? `Nothing matching “${query.trim()}”.` : 'The bank shows no transactions on these dates.'}
              </td></tr>
            )}
            {shown.map(row => (
              <tr key={row.transactionId}>
                <td className="whitespace-nowrap px-4 py-3 text-gray-600">{when(row.at)}</td>
                <td className="px-4 py-3">
                  <div className="font-mono text-xs text-gray-900">{row.reference || '—'}</div>
                  <div className="font-mono text-[11px] text-gray-400">{row.transactionId}</div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${row.captured ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>
                    {row.captured ? 'Charged' : 'Card hold'}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900">{row.amount} {row.currency}</td>
                <td className="px-4 py-3">
                  {row.booking ? (
                    <>
                      <Link href={`/dashboard/bookings/${row.booking.ref}`} className="font-medium text-primary-700 hover:underline">{row.booking.ref}</Link>
                      <div className="text-xs text-gray-500">{row.booking.guest}</div>
                    </>
                  ) : row.returned ? (
                    <span className="text-xs text-gray-600">
                      No booking. {row.captured ? 'Refunded' : 'Released'}{row.returnedBy ? <> by <strong>{row.returnedBy}</strong></> : ''}
                    </span>
                  ) : row.willBeBooked ? (
                    <>
                      <div className="text-xs text-gray-600">
                        Being written: <strong>{row.willBeBooked.ref}</strong>{row.willBeBooked.guest ? ` · ${row.willBeBooked.guest}` : ''}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        <PaymentButton act="booking" transactionId={row.transactionId} sum={`${row.amount} ${row.currency}`} onDone={finished} />
                        <PaymentButton
                          act={row.captured ? 'refunded' : 'release'} quiet transactionId={row.transactionId} sum={`${row.amount} ${row.currency}`}
                          warning={`Booking ${row.willBeBooked.ref} will then not be made. Only do this if the guest does not want the stay.`}
                          onDone={finished}
                        />
                      </div>
                    </>
                  ) : (
                    <button onClick={onRefunds} className="text-xs font-semibold text-red-700 hover:underline">No booking. See Refunds</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400">A card hold and its charge are two separate lines at the bank, so one booking can appear twice.</p>
    </div>
  )
}
