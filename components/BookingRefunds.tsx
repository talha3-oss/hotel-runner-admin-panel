'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import RefundButton from './RefundButton'
import { fetchBookingRefunds, RefundRow } from '../lib/api'

const when = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—'

/** Cancelled bookings whose guest is owed money, and the ones already given
 *  back. Our own records, so it is here even when the bank is not answering. */
export default function BookingRefunds({ onChanged }: { onChanged?: () => void }) {
  const [rows, setRows] = useState<RefundRow[] | null>(null)
  const [error, setError] = useState('')
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const [view, setView] = useState<'due' | 'done'>('due')

  const load = useCallback(async () => {
    try {
      const res = await fetchBookingRefunds(localStorage.getItem('adminToken') || '')
      if (!res.success) throw new Error(res.message)
      setRows(res.rows || [])
      setError('')
    } catch {
      setError('Could not read the refunds just now.')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const due = (rows || []).filter(r => !r.refund.at)
  const done = (rows || []).filter(r => r.refund.at)
  const shown = view === 'due' ? due : done

  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-4">
        <div className="min-w-[16rem] flex-1">
          <p className="text-sm font-semibold text-gray-900">Refunds for cancelled bookings</p>
          <p className="mt-0.5 text-xs text-gray-500">
            Refund the guest in the bank&rsquo;s portal, then mark it here. Nothing is sent to the bank from this screen.
          </p>
        </div>
        {([['due', 'To refund', due.length], ['done', 'Refunded', done.length]] as const).map(([key, label, count]) => (
          <button
            key={key}
            onClick={() => setView(key)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
              view === key ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            {label} <span className={view === key ? 'text-white/70' : 'text-gray-400'}>{count}</span>
          </button>
        ))}
      </div>

      {said && (
        <p className={`px-4 py-2 text-sm ${said.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{said.text}</p>
      )}
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="border-b border-gray-100 bg-gray-50">
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
              <th className="px-4 py-3">Booking</th>
              <th className="px-4 py-3">Cancelled</th>
              <th className="px-4 py-3">Find it at the bank</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Refund</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {shown.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                {rows === null
                  ? (error ? '—' : 'Loading…')
                  : view === 'due' ? 'Nobody is waiting for a refund.' : 'No refunds in the last 90 days.'}
              </td></tr>
            )}
            {shown.map(row => (
              <tr key={row.id}>
                <td className="px-4 py-3">
                  <Link href={`/dashboard/bookings/${row.bookingRef}`} className="font-medium text-primary-700 hover:underline">{row.bookingRef}</Link>
                  <div className="text-xs text-gray-500">{row.guest}</div>
                  <div className="text-xs text-gray-400">{row.hotel}</div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-gray-600">{when(row.cancelledAt)}</td>
                <td className="px-4 py-3">
                  {row.payments.length === 0 && <span className="text-xs text-gray-500">Not paid through the bank</span>}
                  {row.payments.map(p => (
                    <div key={p.transactionId} className="font-mono text-xs text-gray-900">
                      {p.reference || p.transactionId}
                      <span className="font-sans text-gray-400"> · {p.amount} {row.currency}</span>
                    </div>
                  ))}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-gray-600">{row.paid} {row.currency}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900">
                  {row.refund.at ? row.refund.amount : row.refund.due} {row.currency}
                </td>
                <td className="px-4 py-3 text-right">
                  {row.refund.at ? (
                    <div className="text-xs text-gray-600">
                      Refunded{row.refund.by ? <> by <strong>{row.refund.by}</strong></> : ''}
                      <div className="text-gray-400">{when(row.refund.at)}</div>
                    </div>
                  ) : (
                    <RefundButton
                      bookingId={row.id} bookingRef={row.bookingRef} currency={row.currency} refund={row.refund}
                      onDone={(r) => { setSaid(r); void load(); onChanged?.() }}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
