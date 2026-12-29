'use client'

import { useState } from 'react'
import { BookingRecord } from '../../../lib/api'
import { RefundButton } from '../../../components/RefundButton'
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
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)

  const zone = booking.hotelTimeZone || 'Asia/Amman'
  const when = (at: string) =>
    new Date(at).toLocaleString('en-GB', {
      timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })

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
            <p>
              {formatMoney(refund.amount ?? refund.due)} refunded{refund.by ? <> by <strong>{refund.by}</strong></> : ''} on {when(refund.at)}.
            </p>
          ) : (
            <>
              <p className="font-semibold">{formatMoney(refund.due)} to refund to the guest</p>
              <p className="mb-2 mt-1 text-[11px]">Refund it in the bank&rsquo;s portal, then mark it here.</p>
              <RefundButton
                bookingId={booking.id} bookingRef={booking.bookingRef} currency="JOD" refund={refund}
                onDone={(r) => { setSaid(r); if (r.ok) onChanged() }}
              />
            </>
          )}
        </div>
      )}
      {said && <p className={`mt-1 text-xs ${said.ok ? 'text-green-700' : 'text-red-700'}`}>{said.text}</p>}
    </>
  )
}
