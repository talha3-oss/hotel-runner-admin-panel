'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowPathIcon, ExclamationTriangleIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import ConfirmDialog from './ConfirmDialog'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3402'

// Money the bank has taken, and what became of it.
//
// This exists because the sweep is silent. It looks every half hour for
// money the bank is holding that no booking belongs to, and writes a line
// to a log file nobody reads. That is the wrong shape for money: when a
// guest rings up asking where their payment went, somebody needs a page,
// not a server log.
//
// The sweep no longer gives anything back by itself (2026-11-26). It
// finds the payment; a person presses Return. So this page is not a
// report any more, it is the place the work is done.
//
// Every row is a real payment at the bank, and most of them have a
// booking and want no attention at all -- which is why the page opens on
// the ones that do. The filter is the first thing, before the table: four
// payments where three are fine and one is not is a list somebody has to
// read; four hundred is a list nobody does.

interface Row {
  transactionId: string
  reference: string | null
  at: string | null
  amount: number
  currency: string
  captured: boolean
  authorized: boolean
  booking: { ref: string; guest: string; email: string; status: string } | null
  returned: boolean
  returnedAt: string | null
  attempts: number
  lastError: string | null
  lastTriedAt: string | null
  /** The guest's unfinished booking, when this payment has one behind it.
   *
   *  Since 2026-12-07 the server writes the whole stay down the moment
   *  the card form opens, so a payment with no booking is usually not
   *  money nobody can account for: it is a guest whose browser closed
   *  after the card went through. A row carrying this is about to become
   *  a booking on its own -- the rescue pass runs every five minutes --
   *  and giving the money back instead would be the wrong outcome for
   *  everybody. The Return button still works, and still does the right
   *  thing: the server writes the booking rather than refunding. */
  willBeBooked: { ref: string; guest: string; hotel: string; checkIn: string } | null
  /** Still inside the half hour a guest might be finishing their booking
   *  in. Nothing is given back under somebody who is still buying. */
  waiting: boolean
}

/** Which rows the table is showing. 'attention' is the one that matters:
 *  money the bank has and nobody is owed. It is also the default, because
 *  opening a screen called "Unmatched & refunds" on a list of perfectly
 *  ordinary payments is how the one that is not gets missed. */
type View = 'attention' | 'returned' | 'booked' | 'all'

interface Report {
  ok: boolean
  reason?: string
  rows?: Row[]
  orphans?: number
  held?: number
  currency?: string
}

function when(value: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

/** "4 minutes", "2 hours" — how long ago, in the words somebody deciding
 *  whether to hand money back actually wants. A clock time makes them do
 *  the subtraction themselves. */
function minutesAgo(value: string | null) {
  if (!value) return 'some time'
  const ms = Date.now() - new Date(value).getTime()
  if (!Number.isFinite(ms) || ms < 0) return 'some time'
  const mins = Math.max(1, Math.round(ms / 60000))
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`
  const hours = Math.round(mins / 60)
  return `${hours} hour${hours === 1 ? '' : 's'}`
}

export default function UnmatchedPayments() {
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [hours, setHours] = useState(48)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  /** The payment whose return is being agreed. In the page rather than a
   *  browser box: this is the screen where money goes back to a guest,
   *  and an unstyled alert reads like a fault rather than a question. */
  // Which row is being asked about, and which of the two things is being
  // asked. A payment with an unfinished booking behind it can go either
  // way -- write the stay, or send the money back over the top of it --
  // and they are different questions with different warnings.
  const [returning, setReturning] = useState<{ row: Row; force: boolean } | null>(null)
  const [view, setView] = useState<View>('attention')
  const [query, setQuery] = useState('')

  const load = useCallback(async (window: number) => {
    setLoading(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/unmatched?hours=${window}`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json())
      setReport(res)
    } catch {
      setReport({ ok: false, reason: 'Could not reach the server.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load(hours) }, [load, hours])

  /** Give one payment back now. The sweep would get to it on its own;
   *  this is for when somebody is standing there. */
  const giveBack = async (row: Row, force: boolean) => {
    setReturning(null)
    setBusy(row.transactionId); setMsg(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/return`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        // force: send the money back even though a booking could be
        // written from it. The desk has spoken to the guest; it knows
        // something the rescue pass does not.
        body: JSON.stringify({ transactionId: row.transactionId, force }),
      }).then(r => r.json())
      setMsg({ ok: res.ok === true, text: res.message || (res.ok ? 'Returned.' : 'The bank refused the return.') })
      await load(hours)
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setBusy(null)
    }
  }

  const sweepNow = async () => {
    setBusy('sweep'); setMsg(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/sweep`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json())
      setMsg(
        res.ran === false
          ? { ok: false, text: `Not checked — ${res.reason}.` }
          : res.orphans === 0
            ? { ok: true, text: 'Checked. Every payment has a booking against it.' }
            : { ok: res.failed === 0, text: `${res.orphans} with no booking, ${res.returned} returned, ${res.failed} still held.` }
      )
      await load(hours)
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setBusy(null)
    }
  }

  const all = report?.rows || []
  // Money that is genuinely stuck. A payment with an unfinished booking
  // behind it is not: the rescue pass writes it up within minutes, and
  // counting it here would put a red banner on the screen every time a
  // guest closed their tab.
  const stuck = all.filter(r => !r.booking && !r.returned && !r.waiting && !r.willBeBooked)

  // Which bucket each row is in. One row is in exactly one of them, so
  // the counts on the chips add up to the whole list and a payment can
  // never hide between two filters.
  const bucketOf = (r: Row): Exclude<View, 'all'> =>
    r.booking || r.willBeBooked ? 'booked' : r.returned ? 'returned' : 'attention'

  const counts = {
    attention: all.filter(r => bucketOf(r) === 'attention').length,
    returned: all.filter(r => bucketOf(r) === 'returned').length,
    booked: all.filter(r => bucketOf(r) === 'booked').length,
    all: all.length,
  }

  // Everything a person might have in their hand when they come looking:
  // the reference off our own screen, the transaction id off the bank's,
  // the booking reference off the guest's email, or the guest themselves.
  const needle = query.trim().toLowerCase()
  const matches = (r: Row) =>
    !needle
    || [r.reference, r.transactionId, r.booking?.ref, r.booking?.guest, r.booking?.email]
      .some(v => String(v || '').toLowerCase().includes(needle))

  const rows = all.filter(r => (view === 'all' || bucketOf(r) === view) && matches(r))

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[16rem]">
          <p className="text-sm font-semibold text-gray-900">Money the bank has taken</p>
          <p className="text-xs text-gray-500 mt-0.5">
            Read straight from the bank, not from our own records — so a payment nobody here knows
            about still shows — and one payment can appear twice, because a hold and the charge that
            closes it are two rows at the bank, each with its own transaction number. The figure
            under each says which. Anything with no booking against it is found on its own, but nothing
            is given back until somebody presses Return.
          </p>
        </div>
        <select
          value={hours}
          onChange={e => setHours(Number(e.target.value))}
          className="text-sm px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value={24}>Last 24 hours</option>
          <option value={48}>Last 48 hours</option>
          <option value={168}>Last 7 days</option>
          <option value={720}>Last 30 days</option>
        </select>
        <button
          onClick={() => load(hours)}
          disabled={loading}
          className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <button
          onClick={sweepNow}
          disabled={busy !== null}
          className="px-4 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
        >
          {busy === 'sweep' ? 'Checking…' : 'Return all unmatched'}
        </button>
      </div>

      {msg && (
        <div className={`rounded-lg px-4 py-2.5 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {msg.text}
        </div>
      )}

      {report && !report.ok && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{report.reason}</div>
      )}

      {stuck.length > 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 flex gap-2">
          <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0" />
          <span>
            <strong>{stuck.length} payment{stuck.length === 1 ? '' : 's'} with no booking</strong> —{' '}
            {stuck.reduce((s, r) => s + (Number(r.amount) || 0), 0).toFixed(3)} {stuck[0].currency} is
            held by the bank and has not been given back. The reason is on each row.
          </span>
        </div>
      )}

      {/* Filter first, then search, then the table. Most of what the bank
          took is ordinary and the one payment that is not has to be one
          click away, not eight rows down. */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 flex flex-wrap items-center gap-2">
        {([
          ['attention', 'Needs attention'],
          ['returned', 'Returned'],
          ['booked', 'Has a booking'],
          ['all', 'All'],
        ] as [View, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setView(key)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors ${
              view === key
                ? 'bg-primary-600 text-white border-primary-600'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            {label}
            <span className={`ml-1.5 ${view === key ? 'text-white/70' : 'text-gray-400'}`}>
              {counts[key]}
            </span>
          </button>
        ))}

        <div className="relative flex-1 min-w-[14rem] ml-auto">
          <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Reference, transaction, booking, guest…"
            className="w-full text-sm pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr className="text-left text-xs font-semibold text-gray-600 uppercase tracking-wide">
                <th className="px-4 py-3">Taken</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Transaction</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Returned</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">Asking the bank…</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                  {all.length === 0
                    ? 'No payments in this window.'
                    : needle
                      ? `Nothing matching “${query.trim()}” in this view.`
                      : view === 'attention'
                        ? 'Nothing needs attention — every payment has a booking or has been returned.'
                        : 'Nothing in this view.'}
                </td></tr>
              )}
              {!loading && rows.map(row => {
                const orphan = !row.booking && !row.returned
                return (
                  <tr key={row.transactionId} className={orphan && !row.waiting ? 'bg-amber-50/40' : ''}>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{when(row.at)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-900">{row.reference || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">{row.transactionId}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-semibold text-gray-900">
                      {row.amount} {row.currency}
                      <div className="text-[11px] font-normal text-gray-400">
                        {row.captured ? 'taken' : 'held'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {row.booking ? (
                        <>
                          <div className="font-medium text-gray-900">{row.booking.ref}</div>
                          <div className="text-xs text-gray-500">{row.booking.guest}</div>
                        </>
                      ) : row.willBeBooked ? (
                        <>
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            Being written
                          </span>
                          <div className="font-medium text-gray-900 mt-1">{row.willBeBooked.ref}</div>
                          <div className="text-xs text-gray-500">
                            {row.willBeBooked.guest || '—'} · {row.willBeBooked.hotel}
                          </div>
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            The guest paid and their browser never came back. This becomes a booking
                            on its own — nothing to do.
                          </div>
                        </>
                      ) : row.waiting ? (
                        <>
                          <span className="text-xs text-gray-500">Still being booked</span>
                          {/* Why there is no booking against it *yet*, and
                              for how much longer. Without this the row
                              reads as a payment nobody can do anything
                              about, which is what it looked like on
                              2026-12-03 when one needed returning. */}
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            Taken {minutesAgo(row.at)} ago — a guest may still be finishing
                          </div>
                        </>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                          None
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {row.returned ? (
                        <>
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            Yes
                          </span>
                          <div className="text-xs text-gray-400 mt-0.5">{when(row.returnedAt)}</div>
                        </>
                      ) : row.booking ? (
                        <span className="text-xs text-gray-400">Not needed</span>
                      ) : (
                        <>
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                            No
                          </span>
                          {/* The bank's own words. Most of what goes wrong
                              here is on their side and only they can fix
                              it, so it has to be readable. */}
                          {row.lastError && (
                            <div className="text-xs text-red-600 mt-1 max-w-xs">
                              {row.lastError}
                              <span className="text-gray-400">
                                {' '}({row.attempts} {row.attempts === 1 ? 'try' : 'tries'}, last {when(row.lastTriedAt)})
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {/* Offered on every payment with no booking, inside
                          the waiting half hour as well as after it.
                          Hiding it there was wrong: somebody watching a
                          booking fail in front of them knows more than the
                          clock does, and the press is guarded where it
                          matters -- the server refuses outright if a
                          booking turns out to exist. During the wait it is
                          quieter, and the dialog says so. */}
                      {/* Two presses where there is a booking waiting, and
                          the quieter one is the refund. The pass writes
                          that booking on its own within minutes, so
                          pressing anything here is only for somebody in a
                          hurry -- except the second button, which is the
                          one case the machine cannot know about: the
                          guest has rung to say they did not mean to pay.
                          Leaving that out was wrong; it took a decision
                          away from the only person holding the facts. */}
                      {orphan && row.willBeBooked && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setReturning({ row, force: false })}
                            disabled={busy !== null}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                          >
                            {busy === row.transactionId ? 'Working…' : 'Write booking'}
                          </button>
                          <button
                            onClick={() => setReturning({ row, force: true })}
                            disabled={busy !== null}
                            className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
                          >
                            Refund instead
                          </button>
                        </div>
                      )}
                      {orphan && !row.willBeBooked && (
                        <button
                          onClick={() => setReturning({ row, force: false })}
                          disabled={busy !== null}
                          className={
                            row.waiting
                              ? 'px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 whitespace-nowrap'
                              : 'px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 whitespace-nowrap'
                          }
                        >
                          {busy === row.transactionId ? 'Returning…' : 'Return now'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Giving one payment back. The transaction and the reference are
          shown because they are the only way to tell two payments of the
          same amount apart, and this cannot be taken back. */}
      <ConfirmDialog
        open={returning !== null}
        tone={returning && returning.row.willBeBooked && !returning.force ? 'primary' : 'danger'}
        title={
          returning?.row.willBeBooked && !returning.force
            ? `Write booking ${returning.row.willBeBooked.ref} now?`
            : `Return ${returning?.row.amount ?? ''} ${returning?.row.currency ?? ''} to the guest?`
        }
        lines={returning ? [
          <>Transaction <span className="font-mono text-xs">{returning.row.transactionId}</span></>,
          <>Reference <span className="font-mono text-xs">{returning.row.reference || '—'}</span></>,
        ] : []}
        warning={
          returning?.row.willBeBooked && !returning.force
            ? 'The guest paid and their browser never came back. This writes their booking and emails them, and sends nothing back. It happens on its own within a few minutes in any case — this is only to do it now.'
            : returning?.row.willBeBooked
              ? `There is a booking waiting behind this payment (${returning.row.willBeBooked.ref}) and the guest paid for it. Only refund if you have spoken to them and they do not want the stay: the money goes back, the unfinished booking is closed, and neither can be undone from here.`
              : returning?.row.waiting
                ? `This payment is only ${minutesAgo(returning.row.at)} old and the booking behind it may still be being written — returning it now would take the money back from a guest who is buying. Only do this if you know the booking failed. It cannot be undone.`
                : 'This sends the money back at the bank and cannot be undone.'
        }
        confirmLabel={returning?.row.willBeBooked && !returning.force ? 'Write the booking' : 'Return it'}
        cancelLabel="Leave it"
        busy={busy !== null}
        onCancel={() => setReturning(null)}
        onConfirm={() => { if (returning) void giveBack(returning.row, returning.force) }}
      />
    </div>
  )
}
