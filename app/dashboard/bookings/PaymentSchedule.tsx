'use client'

import { useState } from 'react'
import { BookingRecord, settleRefund } from '../../../lib/api'
import { formatMoney } from '../../../lib/currency'

/** When this customer pays, and what went wrong if anything did.
 *
 *  Everything here is worked out by the server and only written out on this
 *  page: the day a held card is charged, the day a payment link goes and the
 *  day it has to be paid by. All on the property's own clock, because that is
 *  the clock the guest was given. */
export default function PaymentSchedule({ booking, onChanged }: {
  booking: BookingRecord
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)

  const zone = booking.hotelTimeZone || 'Asia/Amman'
  const when = (at: string) =>
    new Date(at).toLocaleString('en-GB', {
      timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })

  const settle = async (action: 'retry' | 'done') => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    if (action === 'done' && !window.confirm('Mark this refund as returned?\n\nNothing is sent to the bank. Only do this once the guest has their money.')) return
    setBusy(true)
    try {
      const res = await settleRefund(token, booking.id, action)
      setSaid({ ok: res.success, text: res.message || (res.success ? 'Done.' : 'That did not work.') })
      if (res.success) onChanged()
    } catch {
      setSaid({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setBusy(false)
    }
  }

  const { card, chase } = booking
  const owing = Number(booking.amountDue) > 0 && booking.status !== 'CANCELLED'
  const refund = card?.refund

  return (
    <>
      {card?.chargeAt && (
        <div className="mt-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
          <p className="font-semibold">
            This customer will be charged {formatMoney(card.chargeAmount)} on {when(card.chargeAt)}
          </p>
          <p className="mt-1 text-[11px] text-blue-800">
            Hotel time. The bank is holding the amount on their card and it is charged automatically
            &mdash; there is nothing to press. Cancelled before then, the hold is released.
          </p>
          {card.problem && (
            <p className="mt-1 text-[11px] text-red-700">Last attempt: {card.problem} It is tried again on its own.</p>
          )}
        </div>
      )}

      {!card?.chargeAt && card?.problem && owing && (
        <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
          The card could not be charged: {card.problem} The booking is unpaid and is released at its cut-off.
        </p>
      )}

      {owing && chase && (
        <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {!chase.on ? (
            <p>No payment link goes to this guest: it is switched off under Settings &rarr; Payments.</p>
          ) : chase.noAccount ? (
            <p>This guest has no account, so they cannot pay online. No link is sent and nothing is cancelled &mdash; please ring them.</p>
          ) : chase.tooLate ? (
            <p>The cut-off for these dates has already passed, so no link is sent and nothing is cancelled &mdash; please collect this one yourself.</p>
          ) : chase.payBy && !chase.emailAt ? (
            <p>
              {new Date(chase.payBy) < new Date()
                ? <>The time to pay ran out on <strong>{when(chase.payBy)}</strong>. Their payment page is closed.</>
                : <>Payment link sent. The guest has until <strong>{when(chase.payBy)}</strong> to pay.</>}
            </p>
          ) : chase.sent ? (
            <p>A payment link was sent. There is no deadline on it any more, so this one is yours to follow up.</p>
          ) : chase.emailAt && chase.payBy ? (
            <p>
              Payment link goes on <strong>{when(chase.emailAt)}</strong>, payable until{' '}
              <strong>{when(chase.payBy)}</strong>. Not paid by then, the unpaid rooms go back on sale.
            </p>
          ) : null}
          {chase.remindedAt ? (
            <p className="mt-1">Reminder sent on <strong>{when(chase.remindedAt)}</strong>.</p>
          ) : chase.remindAt ? (
            <p className="mt-1">If still unpaid, a reminder goes on <strong>{when(chase.remindAt)}</strong>.</p>
          ) : null}
          <p className="mt-1 text-[11px] text-amber-700">Hotel time.</p>
        </div>
      )}

      {refund && (
        <div className={`mt-2 rounded-md px-3 py-2 text-xs ${refund.at ? 'bg-emerald-50 text-emerald-800' : 'border border-red-200 bg-red-50 text-red-800'}`}>
          {refund.at ? (
            <p>{formatMoney(refund.due)} returned to the guest on {when(refund.at)}.</p>
          ) : (
            <>
              <p className="font-semibold">{formatMoney(refund.due)} still to be returned to the guest</p>
              {refund.problem && <p className="mt-1 text-[11px]">{refund.problem}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button" disabled={busy} onClick={() => void settle('retry')}
                  className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {busy ? 'Working…' : 'Send refund again'}
                </button>
                <button
                  type="button" disabled={busy} onClick={() => void settle('done')}
                  className="rounded-md border border-red-300 px-3 py-1.5 text-xs text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  Already returned
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {said && <p className={`mt-1 text-xs ${said.ok ? 'text-green-700' : 'text-red-700'}`}>{said.text}</p>}
    </>
  )
}
