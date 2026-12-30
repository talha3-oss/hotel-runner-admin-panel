'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDownTrayIcon, ArrowPathIcon } from '@heroicons/react/24/outline'
import DateRangeFilter from './DateRangeFilter'
import { PaymentButton, RefundButton } from './RefundButton'
import { downloadCsv, exactly } from '../lib/csv'
import { ANY_DATE, DateRange, instantsOf, within } from '../lib/dateRange'
import { BankPayment, RefundRow, fetchBankPayments, fetchRefunds } from '../lib/api'

const when = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—'

/** One line of the list, wherever it was found. */
type Line = RefundRow & { held?: boolean; note?: string }

/** A payment the bank shows and our own list does not have yet: taken in the
 *  last few minutes, or only held. */
const fromBank = (p: BankPayment): Line => ({
  kind: 'payment', id: p.transactionId, bookingRef: null, guest: '', email: null, hotel: null,
  why: p.captured ? (p.reason || 'No booking belongs to this payment.') : 'Card hold with no booking. Nothing was charged.',
  at: p.at, currency: p.currency, paid: p.captured ? p.amount : 0, held: !p.captured,
  note: p.waiting ? 'Taken only minutes ago. The guest may still be finishing their booking.' : undefined,
  payments: [{ reference: p.reference, transactionId: p.transactionId, amount: p.amount }],
  refund: { due: p.amount, most: p.amount, at: null, amount: null, by: null },
})

/** What the bank can be asked to refund: money it really took. */
const forBank = (lines: Line[]) => lines.filter(r => !r.held && r.payments.length > 0)

/** The list as the bank needs it, one line to a refund. The guest's email and
 *  the name of whoever recorded it are ours, and stay out of it. */
function saveForBank(lines: Line[], view: 'due' | 'done') {
  const day = new Date().toLocaleDateString('en-CA')
  downloadCsv(`luxotel-refunds-${view === 'due' ? 'to-refund' : 'marked-refunded'}-${day}.csv`, [
    ['Bank reference', 'Transaction ID', 'Refund amount', 'Currency', 'Amount paid', 'Guest', 'Booking', 'Hotel', view === 'due' ? 'Owed since' : 'Marked as refunded'],
    ...lines.map(r => [
      r.payments.map(p => p.reference).filter(Boolean).join(' + '),
      r.payments.length === 1
        ? exactly(r.payments[0].transactionId)
        : r.payments.map(p => `${p.transactionId} (${p.amount} ${r.currency})`).join(' + '),
      r.refund.at ? r.refund.amount : r.refund.due,
      r.currency, r.paid, r.guest, r.bookingRef, r.hotel, when(r.refund.at || r.at),
    ]),
  ])
}

/** Everyone who is owed money back, in one list, and who gave it to them.
 *
 *  A cancelled booking and a payment that never became one are the same job
 *  here: have the bank refund it, then say so. */
export default function Refunds({ onCount }: { onCount?: (waiting: number) => void }) {
  const [rows, setRows] = useState<RefundRow[] | null>(null)
  const [bank, setBank] = useState<{ rows: BankPayment[]; problem: string } | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const [view, setView] = useState<'due' | 'done'>('due')
  const [range, setRange] = useState<DateRange>(ANY_DATE)

  const latest = useRef(0)
  const loadOurs = useCallback((days: DateRange) => {
    const mine = ++latest.current
    return fetchRefunds(localStorage.getItem('adminToken') || '', instantsOf(days))
      .then(res => { if (!res.success) throw new Error(); if (mine === latest.current) { setRows(res.rows || []); setError('') } })
      .catch(() => { if (mine === latest.current) setError('Could not read the refunds just now.') })
  }, [])
  const loadBank = useCallback(() =>
    fetchBankPayments(localStorage.getItem('adminToken') || '')
      .then(res => setBank({ rows: res.rows || [], problem: res.ok ? '' : res.reason || 'The bank did not answer.' }))
      .catch(() => setBank({ rows: [], problem: 'The bank did not answer.' })), [])
  const load = useCallback(async () => {
    setLoading(true)
    // Our own list is shown the moment it arrives. The bank takes seconds, and
    // may not answer at all.
    await Promise.all([loadOurs(range), loadBank()])
    setLoading(false)
  }, [loadOurs, loadBank, range])
  // New dates are a question for our own list only, not for the bank again.
  useEffect(() => { void loadOurs(range) }, [loadOurs, range])
  useEffect(() => { void loadBank().then(() => setLoading(false)) }, [loadBank])

  const known = new Set((rows || []).flatMap(r => r.payments.flatMap(p => [p.transactionId, p.reference])).filter(Boolean))
  const extra = (bank?.rows || [])
    .filter(p => !p.booking && !p.returned && !p.willBeBooked && !known.has(p.transactionId) && !known.has(p.reference))
    .map(fromBank)
  const all: Line[] = [...extra, ...(rows || [])]
  // One still owed goes by the day it became owed, one given back by that day.
  const owed = all.filter(r => !r.refund.at)
  const due = owed.filter(r => within(r.at, range))
  const done = all.filter(r => r.refund.at && within(r.refund.at, range))
  const shown = view === 'due' ? due : done
  const sendable = forBank(shown)

  // The number on the tab is this list's, whatever dates are chosen, so the two cannot disagree.
  const ready = rows !== null && bank !== null
  useEffect(() => { if (ready) onCount?.(owed.length) }, [ready, owed.length, onCount])

  const finished = (r: { ok: boolean; text: string }) => { setSaid(r); void load() }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([['due', 'To refund', due.length], ['done', 'Refunded', done.length]] as const).map(([key, label, count]) => (
          <button
            key={key}
            onClick={() => { setView(key); setSaid(null) }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
              view === key ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            {label} <span className={view === key ? 'text-white/70' : 'text-gray-400'}>{count}</span>
          </button>
        ))}
        <div className="ml-auto">
          <DateRangeFilter of={view === 'due' ? 'Owed' : 'Refunded'} value={range} onChange={setRange} />
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <button
          onClick={() => saveForBank(sendable, view)}
          disabled={sendable.length === 0}
          title="The refunds on this tab and these dates, as a file for the bank"
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <ArrowDownTrayIcon className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      {view === 'due' && due.length > 0 && (
        <p className="text-sm text-gray-600">
          <strong>1.</strong> Export the list and send it to the bank. <strong>2.</strong> When the bank has refunded a guest, press &ldquo;Mark as refunded&rdquo;.
        </p>
      )}
      {said && (
        <p className={`rounded-lg border px-4 py-2.5 text-sm ${said.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'}`}>{said.text}</p>
      )}
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}
      {bank?.problem && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          The bank could not be checked for new payments: {bank.problem} The list below is from our own records.
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        {shown.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <p className="text-sm font-medium text-gray-700">
              {rows === null ? (error ? 'Not available' : 'Loading…') : range.preset !== 'any' ? 'Nothing on these dates' : view === 'due' ? 'No refunds to make' : 'No refunds recorded yet'}
            </p>
            {rows !== null && view === 'due' && due.length < owed.length && (
              <p className="mt-1 text-sm text-red-700">
                {owed.length} still to refund from other dates.{' '}
                <button onClick={() => setRange(ANY_DATE)} className="font-semibold underline">Show all</button>
              </p>
            )}
            {rows !== null && view === 'due' && owed.length === 0 && (
              <p className="mt-1 text-sm text-gray-400">
                When a paid booking is cancelled and money is owed back, it appears here on its own.
              </p>
            )}
          </div>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="border-b border-gray-100 bg-gray-50">
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Why</th>
                <th className="px-4 py-3">Search at the bank</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">{view === 'due' ? 'To refund' : 'Refunded'}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {shown.map(row => (
                <tr key={`${row.kind}-${row.id}`}>
                  <td className="px-4 py-3">
                    {row.bookingRef
                      ? <Link href={`/dashboard/bookings/${row.bookingRef}`} className="font-medium text-primary-700 hover:underline">{row.bookingRef}</Link>
                      : <span className="font-medium text-gray-900">No booking</span>}
                    <div className="text-xs text-gray-600">{row.guest || row.email || ''}</div>
                    <div className="text-xs text-gray-400">{row.hotel}</div>
                  </td>
                  <td className="max-w-xs px-4 py-3 text-gray-600">
                    {row.why}
                    <div className="text-xs text-gray-400">{when(row.at)}</div>
                    {row.note && <div className="text-xs text-amber-700">{row.note}</div>}
                  </td>
                  <td className="px-4 py-3">
                    {row.payments.length === 0 && <span className="text-xs text-gray-500">Not paid through the bank</span>}
                    {row.payments.map(p => (
                      <div key={p.transactionId} className="font-mono text-xs text-gray-900">
                        {p.reference || p.transactionId}
                        {row.payments.length > 1 && <span className="font-sans text-gray-400"> · {p.amount} {row.currency}</span>}
                      </div>
                    ))}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-gray-600">{row.paid} {row.currency}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-base font-semibold text-gray-900">
                    {row.refund.at ? row.refund.amount : row.held ? '—' : <>{row.refund.due} {row.currency}</>}
                    {row.refund.at && ` ${row.currency}`}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.refund.at ? (
                      <div className="text-xs text-gray-600">
                        {row.refund.by ? <>Refunded by <strong>{row.refund.by}</strong></> : 'Refunded'}
                        <div className="text-gray-400">{when(row.refund.at)}</div>
                      </div>
                    ) : row.kind === 'payment' ? (
                      <PaymentButton
                        act={row.held ? 'release' : 'refunded'} transactionId={row.id}
                        sum={`${row.refund.due} ${row.currency}`} warning={row.note} onDone={finished}
                      />
                    ) : (
                      <RefundButton
                        bookingId={row.id} bookingRef={row.bookingRef || ''} currency={row.currency} refund={row.refund} onDone={finished}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
