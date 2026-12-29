'use client'

import { useState } from 'react'
import ConfirmDialog from './ConfirmDialog'
import { BookingRefund, recordBookingRefund } from '../lib/api'

/** "I have refunded this at the bank."
 *
 *  Nothing is sent to the bank by pressing it. The refund is made in the
 *  bank's own portal, and this writes down how much and by whom -- the name is
 *  read by the server from whoever is signed in, never typed here. */
export default function RefundButton({ bookingId, bookingRef, currency, refund, onDone }: {
  bookingId: string
  bookingRef: string
  currency: string
  refund: BookingRefund
  onDone: (result: { ok: boolean; text: string }) => void
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  const record = async (value: string) => {
    setBusy(true)
    try {
      const res = await recordBookingRefund(localStorage.getItem('adminToken') || '', bookingId, Number(value))
      onDone({ ok: res.ok === true, text: res.message || (res.ok ? 'Recorded.' : 'That did not work.') })
    } catch {
      onDone({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        disabled={busy}
        className="whitespace-nowrap rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
      >
        Mark as refunded
      </button>
      {/* The button sits in right-aligned table cells; the question should not. */}
      <div className="whitespace-normal text-left">
      <ConfirmDialog
        open={asking}
        title={`Has ${bookingRef} been refunded?`}
        lines={['Refund the guest in the bank’s portal first. This only records it, under your name.']}
        amount={{
          label: 'Amount refunded',
          initial: String(refund.due),
          max: refund.most,
          suffix: currency,
          hint: `The cancellation policy gives back ${refund.due} ${currency}.`,
        }}
        warning="Nothing is sent to the bank from here."
        confirmLabel="Yes, it is refunded"
        cancelLabel="Not yet"
        busy={busy}
        onCancel={() => setAsking(false)}
        onConfirm={(value) => { void record(value) }}
      />
      </div>
    </>
  )
}
