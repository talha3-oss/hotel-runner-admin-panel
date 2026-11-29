'use client'

import { ReactNode, useEffect, useRef, useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'

// Asking before something irreversible happens, in the page rather than
// in the browser's own box.
//
// `confirm()` and `prompt()` were doing this job and doing it badly. They
// are unstyled, they shout the hostname at the person, they cannot show a
// figure beside the thing it refers to, and on a money screen they look
// like something has gone wrong rather than like a question. Every one of
// them here guards a payment.
//
// Two shapes, because the two questions on the Payments screens are:
//
//   plain    "do this?" with a sentence or two of what it means
//   amount   the same, with one number to confirm or type over
//
// It is deliberately small. It takes what to say, what the buttons read,
// and what to do on yes -- nothing about who is calling it.

interface Props {
  open: boolean
  title: string
  /** The explanation. Lines, so a caller does not have to bring markup. */
  lines?: ReactNode[]
  /** Shown in a tinted strip above the buttons -- the one sentence that
   *  must be read, usually what cannot be undone. */
  warning?: ReactNode
  /** Present for the amount shape. */
  amount?: {
    label: string
    initial: string
    /** Nothing may be typed above this -- the bank would refuse it. */
    max?: number
    suffix?: string
    /** Why the number is capped, under the field. */
    hint?: ReactNode
  }
  confirmLabel: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  busy?: boolean
  onCancel: () => void
  onConfirm: (value: string) => void
}

export default function ConfirmDialog({
  open, title, lines = [], warning, amount,
  confirmLabel, cancelLabel = 'Cancel', tone = 'primary', busy = false,
  onCancel, onConfirm,
}: Props) {
  const [value, setValue] = useState(amount?.initial ?? '')
  const field = useRef<HTMLInputElement>(null)

  // Reopening for a different row must not show the last row's figure.
  useEffect(() => {
    if (open) setValue(amount?.initial ?? '')
  }, [open, amount?.initial])

  // Escape closes it and the field takes focus, which is the one thing
  // the browser's own box did better than a div.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    const t = setTimeout(() => field.current?.select(), 30)
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t) }
  }, [open, onCancel])

  if (!open) return null

  const typed = Number(value)
  const numberOk = !amount
    || (Number.isFinite(typed) && typed >= 0 && (amount.max == null || typed <= amount.max + 0.0005))

  const go = () => { if (numberOk && !busy) onConfirm(value) }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={e => { if (e.target === e.currentTarget && !busy) onCancel() }}
    >
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            tone === 'danger' ? 'bg-red-50' : 'bg-primary-50'
          }`}>
            <ExclamationTriangleIcon className={`h-5 w-5 ${tone === 'danger' ? 'text-red-600' : 'text-primary-600'}`} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-gray-900">{title}</h2>
            {lines.map((line, i) => (
              <p key={i} className="mt-1 text-sm text-gray-500">{line}</p>
            ))}
          </div>
        </div>

        {amount && (
          <label className="mt-4 block">
            <span className="text-xs font-medium text-gray-700">{amount.label}</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                ref={field}
                type="number" step="0.001" min="0" max={amount.max}
                value={value}
                onChange={e => setValue(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') go() }}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${
                  numberOk ? 'border-gray-300 focus:ring-primary-500' : 'border-red-400 focus:ring-red-400'
                }`}
              />
              {amount.suffix && <span className="text-sm font-medium text-gray-500">{amount.suffix}</span>}
            </div>
            {!numberOk
              ? <span className="text-[11px] text-red-600">
                  {amount.max == null ? 'That is not an amount.' : `At most ${amount.max} ${amount.suffix || ''}.`}
                </span>
              : amount.hint && <span className="text-[11px] text-gray-400">{amount.hint}</span>}
          </label>
        )}

        {warning && (
          <div className={`mt-4 rounded-lg px-3 py-2 text-sm ${
            tone === 'danger'
              ? 'bg-red-50 text-red-800 border border-red-200'
              : 'bg-amber-50 text-amber-800 border border-amber-200'
          }`}>
            {warning}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onCancel}
            disabled={busy}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            onClick={go}
            disabled={!numberOk || busy}
            className={`rounded-md px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
              tone === 'danger' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'
            }`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
