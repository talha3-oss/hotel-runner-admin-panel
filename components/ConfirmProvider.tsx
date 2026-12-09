'use client'

import { createContext, useCallback, useContext, useRef, useState, ReactNode } from 'react'
import ConfirmDialog from './ConfirmDialog'

// One "are you sure?" for the whole panel.
//
// Every destructive button used to call the browser's own confirm(). That
// box works, but it is unstyled, it shouts the hostname, it cannot say more
// than one plain paragraph -- and a browser that has been told once to stop
// showing dialogs for this site simply stops showing them, which turns a
// delete button into something that deletes on the first click with no
// question asked at all. Nothing in the panel would show that had happened.
//
// This is the same question asked in the page, through the dialog the
// payment screens were already using. A caller awaits it:
//
//   if (!await confirm({ title: 'Delete this page?' })) return
//
// and gets true only if the person pressed the red button.

export interface ConfirmOptions {
  title: string
  /** The explanation, one paragraph per entry. */
  lines?: ReactNode[]
  /** The one sentence that has to be read, in a tinted strip. */
  warning?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
}

type Ask = (options: ConfirmOptions) => Promise<boolean>

// Outside the provider the question still gets asked, just by the browser.
// Better a plain box than a silent delete.
const ConfirmContext = createContext<Ask>(async (options) =>
  typeof window !== 'undefined' && window.confirm(options.title)
)

export function useConfirm() {
  return useContext(ConfirmContext)
}

export default function ConfirmProvider({ children }: { children: ReactNode }) {
  const [asking, setAsking] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  const ask = useCallback<Ask>((options) => {
    // A second question while one is open answers the first with "no": the
    // promise has to settle or its caller waits for ever.
    resolver.current?.(false)
    setAsking(options)
    return new Promise<boolean>((resolve) => { resolver.current = resolve })
  }, [])

  const settle = useCallback((ok: boolean) => {
    const resolve = resolver.current
    resolver.current = null
    setAsking(null)
    resolve?.(ok)
  }, [])

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <ConfirmDialog
        open={asking !== null}
        title={asking?.title || ''}
        lines={asking?.lines}
        warning={asking?.warning}
        confirmLabel={asking?.confirmLabel || 'Delete'}
        cancelLabel={asking?.cancelLabel}
        tone={asking?.tone || 'danger'}
        onCancel={() => settle(false)}
        onConfirm={() => settle(true)}
      />
    </ConfirmContext.Provider>
  )
}
