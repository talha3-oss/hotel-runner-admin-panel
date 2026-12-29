'use client'

import { ReactNode, useState } from 'react'
import Allow from './Allow'
import ConfirmDialog from './ConfirmDialog'
import { BookingRefund, PaymentAct, actOnPayment, recordBookingRefund } from '../lib/api'

type Result = { ok: boolean; text: string }
type Done = (result: Result) => void

/** A button that asks first, does its one thing, and says how it went. */
function AskButton({ label, quiet = false, title, lines, warning, amount, yes, run, onDone }: {
  label: string
  quiet?: boolean
  title: string
  lines: ReactNode[]
  warning?: string
  amount?: { label: string; initial: string; max: number; suffix: string; hint: string }
  yes: string
  run: (value: string) => Promise<{ ok: boolean; message?: string }>
  onDone: Done
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  const go = async (value: string) => {
    setBusy(true)
    try {
      const res = await run(value)
      onDone({ ok: res.ok === true, text: res.message || (res.ok ? 'Done.' : 'That did not work.') })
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
        className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
          quiet ? 'border border-gray-300 text-gray-700 hover:bg-gray-50' : 'bg-primary-600 text-white hover:bg-primary-700'
        }`}
      >
        {busy ? 'Working…' : label}
      </button>
      {/* The button sits in right-aligned table cells; the question should not. */}
      <div className="whitespace-normal text-left">
        <ConfirmDialog
          open={asking}
          title={title}
          lines={lines}
          amount={amount}
          warning={warning}
          confirmLabel={yes}
          cancelLabel="Not yet"
          busy={busy}
          onCancel={() => setAsking(false)}
          onConfirm={(value) => { void go(value) }}
        />
      </div>
    </>
  )
}

const token = () => localStorage.getItem('adminToken') || ''
const AT_THE_BANK = 'Refund the guest in the bank’s portal first. This only records it, under your name.'

/** "I have refunded this at the bank", for a cancelled booking.
 *
 *  Nothing is sent to the bank by pressing it. The name is read by the server
 *  from whoever is signed in, never typed here. */
export function RefundButton({ bookingId, bookingRef, currency, refund, onDone }: {
  bookingId: string
  bookingRef: string
  currency: string
  refund: BookingRefund
  onDone: Done
}) {
  return (
    <Allow to="update" module={['payments', 'bookings']}>
      <AskButton
        label="Mark as refunded"
        title={`Has ${bookingRef} been refunded?`}
        lines={[AT_THE_BANK]}
        amount={{
          label: 'Amount refunded',
          initial: String(refund.due),
          max: refund.most,
          suffix: currency,
          hint: `The cancellation policy gives back ${refund.due} ${currency}.`,
        }}
        yes="Yes, it is refunded"
        run={(value) => recordBookingRefund(token(), bookingId, Number(value))}
        onDone={onDone}
      />
    </Allow>
  )
}

const PAYMENT: Record<PaymentAct, { label: string; title: (sum: string) => string; line: string; yes: string }> = {
  refunded: {
    label: 'Mark as refunded',
    title: sum => `Has ${sum} been refunded?`,
    line: AT_THE_BANK,
    yes: 'Yes, it is refunded',
  },
  release: {
    label: 'Release hold',
    title: sum => `Release the hold of ${sum}?`,
    line: 'Nothing was charged. The bank is told to let go of the hold, which cannot be undone.',
    yes: 'Release it',
  },
  booking: {
    label: 'Write booking now',
    title: () => 'Write this booking now?',
    line: 'The guest paid and their browser never came back. This writes their booking and emails them. It happens on its own within a few minutes in any case.',
    yes: 'Write the booking',
  },
}

/** What can be done about a payment that has no booking. */
export function PaymentButton({ act, transactionId, sum, warning, quiet, onDone }: {
  act: PaymentAct
  transactionId: string
  sum: string
  warning?: string
  quiet?: boolean
  onDone: Done
}) {
  const { label, title, line, yes } = PAYMENT[act]
  return (
    <Allow to="update" module="payments">
      <AskButton
        label={label} quiet={quiet} title={title(sum)} lines={[line]} warning={warning} yes={yes}
        run={() => actOnPayment(token(), transactionId, act)}
        onDone={onDone}
      />
    </Allow>
  )
}
