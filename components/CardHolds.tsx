'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowPathIcon, MagnifyingGlassIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import ConfirmDialog from './ConfirmDialog'
import Allow, { useCan } from './Allow'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3402'

// Money the bank is holding for a guest who has not arrived yet.
//
// A Pay at Hotel booking leaves an authorization on the card for the first
// night. Nothing has been charged by it -- it only sits on the guest's
// available balance -- and nothing closes it except this screen or the
// night audit.
//
// Three things can be done with one, and all three are here because the
// desk is the only place that knows which:
//
//   Take payment  the guest is standing there and says "put the held
//                 amount on the card, I will pay the rest in cash". The
//                 hold is captured towards their bill, the cash is
//                 recorded beside it, and the booking is marked paid once
//                 the two cover the total.
//   Release       the guest paid by some other means entirely, or the
//                 booking is off and the terms charge nothing. The whole
//                 hold goes back.
//   Charge        the booking is cancelled and the terms say something is
//                 kept. Whatever is not taken is released in the same
//                 breath, so a half-night fee does not leave the other
//                 half on the card until it expires.
//
// One limit runs under all of it: **a card can never be charged more than
// the hold.** The hold is the first night; a guest whose bill is four
// nights cannot settle the whole of it against this authorization, and
// the rest has to come in by some other means. The form says so rather
// than letting a clerk try and be refused by the bank.
//
// The figure beside each row is the cancellation terms worked out by the
// server for this minute -- the same calculation the night audit uses --
// so what a person sees and what the machine would do cannot drift apart.
// It can be typed over, and never upward past the hold.

interface Quote {
  tier: string
  percent: number
  base: number
  charge: number
  release: number
  why: string
  deadlines: { free: string | null; mid: string | null; noShow: string | null }
}

interface Hold {
  /** A cuid. `Booking.id` is a String, and typing it as a number here is
   *  what sent every button's request to a route that parsed it back to
   *  NaN. */
  id: string
  bookingRef: string
  /** What the stay comes to. The hold is only the first night of it. */
  total: number | null
  paymentStatus: string | null
  guest: string
  email: string
  hotel: string | null
  status: string
  checkIn: string
  checkOut: string
  paymentRef: string | null
  paymentMerchantRef: string | null
  paymentAuthAmount: number | null
  paymentCurrency: string | null
  paymentAuthorizedAt: string | null
  checkedInAt: string | null
  quote: Quote
  /** How many days Capital Bank honours one of our authorizations. 27. */
  holdDays: number
  holdExpiresAt: string | null
  holdExpired: boolean
  /** The hold lapses before the night audit could ever charge it. True of
   *  any Pay at Hotel booking made more than `holdDays` before arrival,
   *  which on this site is most of them in high season. */
  holdDiesFirst: boolean
  /** Already closed. The money is no longer on the card and no button on
   *  this row can do anything, so it is kept out of the working list --
   *  but kept, because somebody has to be able to check what they just
   *  did without opening the payment log. */
  settled: boolean
  settledAs: 'charged' | 'released' | null
  paymentAmount: number | null
  paymentCapturedAt: string | null
}

function when(value: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

/** Whole days between the hold dying and the guest arriving.
 *
 *  The gap is the whole point: the bank's 27 days run from the moment the
 *  card was authorized, not backwards from the stay, so a booking taken
 *  far enough ahead has no hold left by the time anybody could use it.
 *  "Lapses before arrival" said that it happens; this says by how much,
 *  which is the difference between a note and a problem. */
const gapDays = (expires: string | null, checkIn: string) => {
  if (!expires || !checkIn) return null
  const d = Math.floor((Date.parse(`${checkIn}T00:00:00`) - Date.parse(expires)) / 86400000)
  return Number.isFinite(d) && d > 0 ? d : null
}

const day = (value: string | null) =>
  !value ? '—' : new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

/** What the terms say about this one, in two words, with a colour that
 *  matches how much it costs. */
const TIER = {
  free: ['Free to cancel', 'bg-green-100 text-green-800'],
  partial: ['Part charge', 'bg-amber-100 text-amber-800'],
  late: ['Full first night', 'bg-red-100 text-red-800'],
  noshow: ['No-show', 'bg-red-100 text-red-800'],
} as const

export default function CardHolds() {
  const can = useCan()
  const [rows, setRows] = useState<Hold[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [query, setQuery] = useState('')
  const [auditing, setAuditing] = useState(false)
  const [view, setView] = useState<'live' | 'settled' | 'all'>('live')
  /** The row whose payment is being taken at the desk, if any. Its own
   *  form rather than a chain of prompt boxes: this is the thing the desk
   *  does every day, and it needs the bill, the hold and what is left
   *  over all visible at once. */
  const [desk, setDesk] = useState<Hold | null>(null)
  const [deskCard, setDeskCard] = useState('')
  const [deskCash, setDeskCash] = useState('')
  /** Which door the form was opened by. 'card' lets the clerk split the
   *  bill between the card and their hand; 'hand' is the guest paying the
   *  lot in cash, where the card is locked at nothing and the hold simply
   *  goes back. Same call underneath -- only what can be typed differs. */
  const [deskMode, setDeskMode] = useState<'card' | 'hand'>('card')
  /** The row whose cancellation fee is being agreed, and whether the
   *  night audit has been asked for. Both were browser boxes; on a screen
   *  about money an unstyled alert reads like a fault, not a question. */
  const [charging, setCharging] = useState<Hold | null>(null)
  const [auditAsk, setAuditAsk] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      // Both lists in one call, split below. Two calls would mean the
      // counts on the chips could disagree with the rows under them.
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/holds?view=all`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json())
      if (res.success) { setRows(res.rows || []); setError('') }
      else setError(res.message || 'Could not read the holds.')
    } catch {
      setError('Could not reach the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  /** Send it. Nothing here asks anything -- whichever dialog opened this
   *  has already put the figures in front of a person and been agreed. */
  const settle = async (row: Hold, action: 'charge' | 'release' | 'collect', cash = 0, amount: number | null = null) => {
    setBusy(row.id); setMsg(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/holds/${row.id}/settle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, amount, cash }),
      }).then(r => r.json())
      setMsg({ ok: res.ok === true, text: res.message || (res.ok ? 'Done.' : 'The bank refused it.') })
      await load()
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setBusy(null)
    }
  }

  /** Open the desk form for a row, with the usual answer already filled
   *  in: the whole hold on the card, the rest of the bill in cash. That
   *  is what a guest asking for this almost always means, and a clerk who
   *  agrees presses one button. */
  const openDesk = (row: Hold, mode: 'card' | 'hand' = 'card') => {
    const bill = Number(row.total) || 0
    // Nothing can go on a card the bank has let go, and nothing goes on
    // one the guest is not using. Both open with the card at zero and only
    // the by-hand figure to fill in.
    const locked = row.settled || mode === 'hand'
    const held = locked ? 0 : (Number(row.paymentAuthAmount) || 0)
    const already = row.settled ? Number(row.paymentAmount) || 0 : 0
    const card = bill > 0 ? Math.min(held, bill) : held
    setDesk(row)
    setDeskMode(mode)
    setDeskCard(String(card))
    setDeskCash(String(Math.max(0, Math.round((bill - card - already) * 1000) / 1000)))
    setMsg(null)
  }

  const closeDesk = () => { setDesk(null); setDeskCard(''); setDeskCash('') }

  /** The night audit, by hand. It runs on its own every quarter of an
   *  hour; this is for when somebody wants to see it happen. */
  const runAudit = async () => {
    setAuditAsk(false)
    setAuditing(true); setMsg(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/night-audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      }).then(r => r.json())
      setMsg(
        res.ran === false
          ? { ok: false, text: `Not run — ${res.reason}.` }
          : res.due === 0
            ? { ok: true, text: 'Nothing due. Every arrival is either checked in or still inside its hour.' }
            : { ok: res.failed === 0, text: `${res.due} no-show(s): ${res.charged} charged, ${res.cancelled} cancelled, ${res.failed} problem(s).` }
      )
      await load()
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setAuditing(false)
    }
  }

  const needle = query.trim().toLowerCase()
  const live = rows.filter(r => !r.settled)
  const closed = rows.filter(r => r.settled)
  const inView = view === 'live' ? live : view === 'settled' ? closed : rows
  const shown = inView.filter(r =>
    !needle
    || [r.bookingRef, r.guest, r.email, r.paymentRef, r.paymentMerchantRef, r.hotel]
      .some(v => String(v || '').toLowerCase().includes(needle))
  )

  // Only live holds, for both of these. A lapsed authorization on a
  // booking that was dealt with last week is not a warning, and money
  // nobody is holding any more should not be counted as held.
  const dying = live.filter(r => r.holdExpired || r.holdDiesFirst)
  const held = live.reduce((s, r) => s + (Number(r.paymentAuthAmount) || 0), 0)
  const currency = rows[0]?.paymentCurrency || ''

  const CHIPS = [
    ['live', 'On hold now', live.length],
    ['settled', 'Settled', closed.length],
    ['all', 'All', rows.length],
  ] as const

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[16rem]">
          <p className="text-sm font-semibold text-gray-900">Holds on guests&rsquo; cards</p>
          <p className="text-xs text-gray-500 mt-0.5">
            Every Pay at Hotel booking that has not arrived yet. <strong>Nothing has been charged.</strong>{' '}
            The first night is reserved on the guest&rsquo;s card — it comes off what they can spend, but
            no money has moved — and it sits there until the desk closes it. They arrive and pay the
            whole bill in cash (press <em>Pay &amp; Release</em> — the hold goes straight back and the
            stay is marked paid); they want the held amount on the card and the rest in cash
            (press <em>Take payment</em>); they cancel (press <em>Charge</em> for what the terms say, and
            the rest is released with it — type <strong>0</strong> and nothing is taken at all); or they
            never arrive and the night audit closes it.
            A card can never be charged above the hold. Once a hold is closed it
            leaves this list — the money is off the card and the buttons would do nothing — and moves
            to <em>Settled</em>, where you can check what was done.
            {live.length > 0 && <> <strong>{held.toFixed(3)} {currency}</strong> held across {live.length} booking{live.length === 1 ? '' : 's'}.</>}
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <Allow to="update" module="payments">
          <button
            onClick={() => setAuditAsk(true)}
            disabled={auditing || busy !== null}
            className="px-4 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
          >
            {auditing ? 'Running…' : 'Run night audit'}
          </button>
        </Allow>
        <p className="w-full text-xs text-gray-400">
          The night audit runs on its own every fifteen minutes and closes the guests who never came:
          each one past its hour in the <strong>No-show at</strong> column is cancelled and charged for
          the first night. The button only makes it happen a moment sooner — it never touches a booking
          whose hour has not passed, and never touches a prepaid one.
        </p>
      </div>

      {msg && (
        <div className={`rounded-lg px-4 py-2.5 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {msg.text}
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {dying.length > 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 flex gap-2">
          <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0" />
          <span>
            <strong>{dying.length} hold{dying.length === 1 ? '' : 's'} will lapse before the guest arrives.</strong>{' '}
            Capital Bank honours an authorization for {rows[0]?.holdDays ?? 27} days, and these bookings were
            made further ahead than that. Nothing can be charged against them after they lapse — not a
            cancellation fee and not a no-show. Take payment another way, or ask the guest for a card again
            closer to the date.
          </span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          {CHIPS.map(([key, label, count]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full border ${
                view === key
                  ? 'bg-primary-600 text-white border-primary-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
              }`}
            >
              {label} <span className={view === key ? 'opacity-80' : 'text-gray-400'}>{count}</span>
            </button>
          ))}
        </div>
        <div className="relative">
          <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Booking, guest, hotel, transaction…"
            className="w-full text-sm pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr className="text-left text-xs font-semibold text-gray-600 uppercase tracking-wide">
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Arrives</th>
                <th className="px-4 py-3 text-right">Bill</th>
                <th className="px-4 py-3 text-right">Held</th>
                <th className="px-4 py-3">If cancelled now</th>
                <th className="px-4 py-3">No-show at</th>
                {/* One header for two meanings. A live row's date is
                    when the bank stops honouring the authorization; a
                    settled one's is when it was closed. The header used
                    to say "Hold lasts until" over both, which read as a
                    hold still running on a booking that had none. The
                    line under each figure says which it is. */}
                <th className="px-4 py-3">Hold</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading && (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-400">Reading the holds…</td></tr>
              )}
              {!loading && shown.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-400">
                  {needle
                    ? `Nothing matching “${query.trim()}”.`
                    : view === 'settled'
                      ? 'No holds have been settled in the last ninety days.'
                      : view === 'live'
                        ? 'No cards are being held just now.'
                        : 'Nothing here.'}
                </td></tr>
              )}
              {!loading && shown.map(row => {
                const [label, colour] = TIER[row.quote.tier as keyof typeof TIER] || ['—', 'bg-gray-100 text-gray-700']
                const currency = row.paymentCurrency || ''
                return (
                  <tr key={row.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">{row.bookingRef}</div>
                      <div className="text-xs text-gray-500">{row.guest}</div>
                      {row.hotel && <div className="text-xs text-gray-400">{row.hotel}</div>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                      {day(row.checkIn)}
                      {row.checkedInAt && (
                        <div className="text-[11px] text-green-700">Checked in {when(row.checkedInAt)}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-gray-600">
                      {row.total == null ? '—' : `${row.total} ${currency}`}
                      <div className="text-[11px] text-gray-400">due at the desk</div>
                    </td>
                    <td className={`px-4 py-3 text-right whitespace-nowrap font-semibold ${row.settled ? 'text-gray-400' : 'text-gray-900'}`}>
                      {row.paymentAuthAmount} {currency}
                      <div className="text-[11px] font-normal text-gray-400">
                        {row.settled ? 'was held' : 'held, not charged'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {row.settled ? (
                        <>
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                            row.settledAs === 'charged' ? 'bg-gray-200 text-gray-800' : 'bg-green-100 text-green-800'
                          }`}>
                            {row.settledAs === 'charged' ? 'Charged' : 'Released'}
                          </span>
                          <div className="text-xs text-gray-500 mt-0.5">
                            {row.settledAs === 'charged'
                              ? `${row.paymentAmount} ${currency} taken`
                              : 'Nothing taken — the card is free'}
                          </div>
                          <div className={`text-[11px] mt-0.5 ${row.paymentStatus === 'PAID' ? 'text-green-700' : 'text-amber-700'}`}>
                            {row.paymentStatus === 'PAID' ? 'Bill paid' : 'Bill still unpaid'}
                          </div>
                        </>
                      ) : (
                        <>
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${colour}`}>
                            {label}
                          </span>
                          <div className="text-xs text-gray-500 mt-0.5">
                            {row.quote.charge > 0
                              ? `${row.quote.charge} ${currency} kept, ${row.quote.release} ${currency} back`
                              : 'Nothing kept'}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">
                      {row.settled ? '—' : when(row.quote.deadlines.noShow)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                      {row.settled ? (
                        <span className="text-gray-500">
                          {when(row.paymentCapturedAt)}
                          <div className="text-[11px] text-gray-400">settled — nothing on the card</div>
                        </span>
                      ) : (
                        <>
                          <span className={row.holdExpired || row.holdDiesFirst ? 'text-amber-700 font-medium' : 'text-gray-500'}>
                            {when(row.holdExpiresAt)}
                          </span>
                          {!row.holdExpired && !row.holdDiesFirst && (
                            <div className="text-[11px] text-gray-400">lasts until</div>
                          )}
                          {row.holdExpired && <div className="text-[11px] text-amber-700">Already lapsed</div>}
                          {!row.holdExpired && row.holdDiesFirst && (
                            <div className="text-[11px] text-amber-700">
                              Lapses before arrival
                              {(() => {
                                const d = gapDays(row.holdExpiresAt, row.checkIn)
                                return d ? ` — ${d} day${d === 1 ? '' : 's'} short` : ''
                              })()}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {/* No buttons on a settled row. There is nothing on
                          the card for them to act on, and the bank would
                          refuse all three. */}
                      {!can('payments', 'update') ? null : row.settled ? (
                        row.paymentStatus === 'PAID' ? (
                          <span className="text-xs text-gray-400">Nothing left to do</span>
                        ) : (
                          // The hold is closed but the bill is not settled --
                          // a guest who paid by hand after Release was
                          // pressed. The payment still has to be written
                          // down, and nothing else on this screen can do it.
                          <button
                            onClick={() => openDesk(row)}
                            disabled={busy !== null}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Record payment
                          </button>
                        )
                      ) : (
                      <div className="inline-flex gap-2">
                        <button
                          onClick={() => openDesk(row)}
                          disabled={busy !== null}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Take payment
                        </button>
                        {/* The common arrival: the guest settles the whole
                            bill in cash, so nothing goes on the card and
                            the hold goes straight back. One press, and the
                            stay comes out paid -- it used to be a Release
                            here and a second trip to Settled afterwards. */}
                        <button
                          onClick={() => openDesk(row, 'hand')}
                          disabled={busy !== null}
                          className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-white border border-emerald-600 rounded-lg hover:bg-emerald-50 disabled:opacity-50"
                        >
                          {busy === row.id ? '…' : 'Pay & Release'}
                        </button>
                        <button
                          onClick={() => setCharging(row)}
                          disabled={busy !== null}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                        >
                          Charge
                        </button>
                      </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Taking payment at the desk.
          Its own form rather than a run of prompt boxes, because the clerk
          has to see three numbers at once to answer the guest: the bill,
          what the card can take, and what is left to find elsewhere. The
          last of those moves as they type, so a wrong total is visible
          before it is sent rather than after. */}
      {desk && (() => {
        const holdGone = desk.settled
        const byHand = !holdGone && deskMode === 'hand'
        // What the bank is actually holding, which is what goes back.
        const theHold = holdGone ? 0 : (Number(desk.paymentAuthAmount) || 0)
        // What may go on the card. Nothing, where the hold is closed or
        // the guest is paying by hand.
        const held = holdGone || byHand ? 0 : theHold
        const already = holdGone ? Number(desk.paymentAmount) || 0 : 0
        const bill = Number(desk.total) || 0
        const cur = desk.paymentCurrency || ''
        const card = Number(deskCard)
        const cash = Number(deskCash)
        const cardOk = Number.isFinite(card) && card >= 0 && card <= held + 0.0005
        const cashOk = Number.isFinite(cash) && cash >= 0
        const takenNow = (cardOk ? card : 0) + (cashOk ? cash : 0)
        const left = Math.max(0, Math.round((bill - already - takenNow) * 1000) / 1000)
        const over = Math.round((already + takenNow - bill) * 1000) / 1000
        // More than the stay comes to. Short is allowed -- a guest can pay
        // half now and the rest on the way out -- but over is a typo, and
        // taking a guest's money for a bill that does not exist is not
        // something to let through on a green panel saying "paid".
        const tooMuch = bill > 0 && over > 0.0005

        return (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={closeDesk}>
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 space-y-4" onClick={e => e.stopPropagation()}>
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  {holdGone ? 'Record payment' : byHand ? 'Pay & Release' : 'Take payment'} — {desk.bookingRef}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">{desk.guest}{desk.hotel ? ` · ${desk.hotel}` : ''}</p>
              </div>

              <div className="rounded-lg bg-gray-50 border border-gray-100 px-3 py-2 text-sm space-y-1">
                <div className="flex justify-between"><span className="text-gray-600">Bill for the stay</span><span className="font-semibold text-gray-900">{bill} {cur}</span></div>
                {holdGone ? (
                  <>
                    {already > 0 && (
                      <div className="flex justify-between"><span className="text-gray-600">Already charged</span><span className="font-semibold text-gray-900">{already} {cur}</span></div>
                    )}
                    <p className="text-[11px] text-gray-400 pt-1">
                      The hold on this card is already closed, so nothing more can go on it. Record
                      what the guest handed over — the booking is marked paid once the bill is covered.
                    </p>
                  </>
                ) : byHand ? (
                  <>
                    <div className="flex justify-between"><span className="text-gray-600">Held on the card</span><span className="font-semibold text-gray-900">{theHold} {cur}</span></div>
                    <p className="text-[11px] text-gray-400 pt-1">
                      Nothing goes on the card. The whole {theHold} {cur} hold is released back to the
                      guest the moment you confirm, and the booking is marked paid once the bill is
                      covered. Use <em>Take payment</em> instead if part of it is going on the card.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between"><span className="text-gray-600">Held on the card</span><span className="font-semibold text-gray-900">{held} {cur}</span></div>
                    <p className="text-[11px] text-gray-400 pt-1">
                      The hold is the first night. The card cannot be charged above it — anything more has
                      to come in by cash or another card at the desk.
                    </p>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-gray-700">On the card</span>
                  <input
                    type="number" step="0.001" min="0" max={held}
                    value={deskCard}
                    disabled={holdGone || byHand}
                    onChange={e => setDeskCard(e.target.value)}
                    className={`mt-1 w-full text-sm px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 disabled:bg-gray-100 disabled:text-gray-400 ${cardOk ? 'border-gray-300 focus:ring-primary-500' : 'border-red-400 focus:ring-red-400'}`}
                  />
                  {holdGone
                    ? <span className="text-[11px] text-gray-400">The hold is closed.</span>
                    : byHand
                      ? <span className="text-[11px] text-gray-400">Paying by hand.</span>
                      : !cardOk && <span className="text-[11px] text-red-600">At most {held} {cur}.</span>}
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-gray-700">Cash or other</span>
                  <input
                    type="number" step="0.001" min="0"
                    value={deskCash}
                    onChange={e => setDeskCash(e.target.value)}
                    className={`mt-1 w-full text-sm px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${cashOk && !tooMuch ? 'border-gray-300 focus:ring-primary-500' : 'border-red-400 focus:ring-red-400'}`}
                  />
                  <span className={`text-[11px] ${tooMuch ? 'text-red-600' : 'text-gray-400'}`}>
                    {tooMuch ? 'More than the bill.' : 'Taken by hand. Never sent to the bank.'}
                  </span>
                </label>
              </div>

              <div className={`rounded-lg px-3 py-2 text-sm ${
                tooMuch
                  ? 'bg-red-50 text-red-800 border border-red-200'
                  : left > 0
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}>
                {tooMuch
                  ? <>
                      That is <strong>{over} {cur} more than the bill</strong> of {bill} {cur}.
                      Bring it down to {Math.max(0, Math.round((bill - already) * 1000) / 1000)} {cur} or less
                      before this can be sent.
                    </>
                  : left > 0
                    ? <>{left} {cur} would still be unpaid. The booking stays <strong>pending</strong> until it is settled.</>
                    : <>The bill is covered. The booking will be marked <strong>paid</strong>.</>}
                {byHand && theHold > 0 && (
                  <div className="mt-1 text-[11px]">
                    The hold of {theHold} {cur} is released back to the guest at the same moment.
                  </div>
                )}
                {!holdGone && !byHand && card < held && (
                  <div className="mt-1 text-[11px]">
                    The {Math.round((held - card) * 1000) / 1000} {cur} not charged is released back to the guest at the same moment.
                  </div>
                )}
              </div>

              <p className="text-[11px] text-gray-400">
                {card > 0
                  ? 'A card charge cannot be undone from here — it comes back only as a refund.'
                  : holdGone
                    ? 'Nothing goes on the card; this only records what was taken by hand.'
                    : 'Nothing goes on the card. A released hold cannot be re-taken.'}
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button onClick={closeDesk} className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
                {/* This form is the asking. A second box on top of it
                    would be one dialog confirming another, so the
                    irreversible part is said here and the button names
                    the figure it is about to send. */}
                <button
                  disabled={!cardOk || !cashOk || tooMuch || busy !== null}
                  onClick={() => {
                    const row = desk
                    closeDesk()
                    void settle(row, 'collect', cash, card)
                  }}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  {card > 0
                    ? `Take ${card} ${cur} on the card`
                    : byHand
                      ? `Take ${Number.isFinite(cash) ? cash : 0} ${cur} and release the hold`
                      : `Record ${Number.isFinite(cash) ? cash : 0} ${cur} taken by hand`}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* The cancellation fee. One figure, already worked out by the
          server for this minute, and the clerk may type it down but
          never up past what the bank is holding. */}
      <ConfirmDialog
        open={charging !== null}
        tone="danger"
        title={`Charge the hold on ${charging?.bookingRef ?? ''}?`}
        lines={charging ? [
          `${charging.guest}${charging.hotel ? ` · ${charging.hotel}` : ''}`,
          <>
            The bank is holding <strong>{charging.paymentAuthAmount} {charging.paymentCurrency}</strong>.
            {' '}The cancellation terms say <strong>{charging.quote.charge} {charging.paymentCurrency}</strong>
            {' '}({charging.quote.percent}% of the first night).
          </>,
        ] : []}
        amount={charging ? {
          label: 'Charge',
          initial: String(charging.quote.charge),
          max: Number(charging.paymentAuthAmount) || 0,
          suffix: charging.paymentCurrency || '',
          hint: 'Anything not charged is released back to the guest at the same time.',
        } : undefined}
        warning="This is money taken for a stay that did not happen. The booking is not marked paid, and a charge comes back only as a refund."
        confirmLabel="Charge it"
        cancelLabel="Leave the hold alone"
        busy={busy !== null}
        onCancel={() => setCharging(null)}
        onConfirm={(value) => {
          const row = charging
          setCharging(null)
          if (row) void settle(row, 'charge', 0, Number(value))
        }}
      />

      {/* The night audit by hand. It runs on its own anyway, so this is
          only ever "a moment sooner" -- but it cancels bookings, so it
          is asked for rather than assumed. */}
      <ConfirmDialog
        open={auditAsk}
        tone="danger"
        title="Run the night audit now?"
        lines={[
          'Every Pay at Hotel booking past its audit hour whose guest has not checked in is cancelled and charged for the first night.',
          'It never touches a booking whose hour has not passed, and never touches a prepaid one.',
        ]}
        warning="Guests are emailed that their booking is cancelled."
        confirmLabel="Run it now"
        cancelLabel="Not now"
        busy={auditing}
        onCancel={() => setAuditAsk(false)}
        onConfirm={() => { void runAudit() }}
      />
    </div>
  )
}
