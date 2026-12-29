'use client'

import { ReactNode, useCallback, useMemo, useSyncExternalStore } from 'react'
import { Action, Person, allows } from '../lib/permissions'

const CHANGED = 'admin-user-changed'
const read = () => localStorage.getItem('adminUser')
const listen = (tell: () => void) => {
  window.addEventListener(CHANGED, tell)
  window.addEventListener('storage', tell)
  return () => {
    window.removeEventListener(CHANGED, tell)
    window.removeEventListener('storage', tell)
  }
}

/** Keeps who is signed in, and tells every button on the page about it. */
export function rememberAdminUser(user: unknown) {
  localStorage.setItem('adminUser', JSON.stringify(user))
  window.dispatchEvent(new Event(CHANGED))
}

/** Who is signed in, or null until that is known. */
export function useAdminUser() {
  const raw = useSyncExternalStore(listen, read, () => null)
  return useMemo(() => {
    try {
      return raw ? (JSON.parse(raw) as Person & { id?: string }) : null
    } catch {
      return null
    }
  }, [raw])
}

/** Asks whether the person signed in may do something, in any one of the
 *  modules given. */
export function useCan() {
  const user = useAdminUser()
  return useCallback(
    (modules: string | string[], action: Action) => [modules].flat().some((module) => allows(user, module, action)),
    [user]
  )
}

/** Shows what is inside it only to somebody who may do this. */
export default function Allow({ to, module, children }: { to: Action; module: string | string[]; children: ReactNode }) {
  const can = useCan()
  return can(module, to) ? <>{children}</> : null
}
