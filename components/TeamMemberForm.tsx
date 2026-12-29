'use client'

import { FormEvent, Fragment, ReactNode, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { TeamMember, TeamMemberPayload, createTeamMember, updateTeamMember } from '../lib/api'
import { ACTIONS, MODULES, MODULE_GROUPS, heldBy, withAction } from '../lib/permissions'

const INPUT =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50 disabled:text-gray-400'
const BOX = 'h-4 w-4 cursor-pointer rounded border-gray-300 text-primary-600 accent-primary-600'
const EVERYTHING = MODULES.flatMap(({ key, actions }) => actions.map((action) => `${key}:${action}`))
const READ_ONLY = MODULES.map(({ key }) => `${key}:read`)

function Field({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">
        {label} {note && <span className="font-normal text-gray-400">({note})</span>}
      </span>
      {children}
    </label>
  )
}

/** A checkbox for several others: ticked for all of them, a dash for some. */
function TickAll({ of, held, label, onChange }: { of: string[]; held: string[]; label: string; onChange: (on: boolean) => void }) {
  const box = useRef<HTMLInputElement>(null)
  const ticked = of.filter((p) => held.includes(p)).length
  useEffect(() => {
    if (box.current) box.current.indeterminate = ticked > 0 && ticked < of.length
  }, [ticked, of.length])
  return (
    <input ref={box} type="checkbox" className={BOX} aria-label={label} title={label} checked={ticked === of.length} onChange={(e) => onChange(e.target.checked)} />
  )
}

/** Every module against the four things that can be done in it. */
function PermissionTable({ held, onChange }: { held: string[]; onChange: (held: string[]) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50">
            <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Module</th>
            {ACTIONS.map(({ key, label, hint }) => {
              const having = MODULES.filter((m) => m.actions.includes(key))
              return (
                <th key={key} className="w-24 px-2 py-3 text-center">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</span>
                  <span className="mb-1.5 block text-[11px] font-normal text-gray-400">{hint}</span>
                  <TickAll
                    of={having.map((m) => `${m.key}:${key}`)} held={held} label={`${label} in every module`}
                    onChange={(on) => onChange(having.reduce((list, m) => withAction(list, m, key, on), held))}
                  />
                </th>
              )
            })}
            <th className="w-20 px-2 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500">All</th>
          </tr>
        </thead>
        <tbody>
          {MODULE_GROUPS.map((group) => (
            <Fragment key={group.label}>
              <tr>
                <td colSpan={ACTIONS.length + 2} className="px-5 pb-1.5 pt-5 text-xs font-semibold text-primary-700">{group.label}</td>
              </tr>
              {group.modules.map((module) => {
                const own = module.actions.map((action) => `${module.key}:${action}`)
                return (
                  <tr key={module.key} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-5 py-2.5">
                      <span className="font-medium text-gray-900">{module.label}</span>
                      {module.note && <span className="block text-xs text-gray-400">{module.note}</span>}
                    </td>
                    {ACTIONS.map(({ key, label }) => (
                      <td key={key} className="px-2 py-2.5 text-center">
                        {module.actions.includes(key) ? (
                          <input
                            type="checkbox" className={BOX} aria-label={`${module.label}: ${label}`}
                            checked={held.includes(`${module.key}:${key}`)}
                            onChange={(e) => onChange(withAction(held, module, key, e.target.checked))}
                          />
                        ) : (
                          <span className="text-gray-300" title={`There is nothing to ${label.toLowerCase()} here`}>–</span>
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-center">
                      <TickAll
                        of={own} held={held} label={`Everything in ${module.label}`}
                        onChange={(on) => onChange([...held.filter((p) => !own.includes(p)), ...(on ? own : [])])}
                      />
                    </td>
                  </tr>
                )
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The page for adding somebody to the team, and for changing them: `member`
 *  is who is being changed, or nobody for a new one. */
export default function TeamMemberForm({ member }: { member?: TeamMember }) {
  const router = useRouter()
  const [fullName, setFullName] = useState(member?.fullName || '')
  const [roleLabel, setRoleLabel] = useState(member?.roleLabel || '')
  const [email, setEmail] = useState(member?.email || '')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState(member?.status || 'ACTIVE')
  const [held, setHeld] = useState<string[]>(() => (member ? heldBy(member) : []))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fixed = !!member?.isSuperAdmin

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setSaving(true)
    setError('')
    try {
      const data: TeamMemberPayload = { fullName: fullName.trim(), roleLabel: roleLabel.trim(), permissions: held, status }
      if (password) data.password = password
      const result = member
        ? await updateTeamMember(token, member.id, data)
        : await createTeamMember(token, { ...data, email: email.trim() })
      if (result.success) {
        router.push('/dashboard/team')
        return
      }
      setError(result.message || 'This could not be saved.')
    } catch {
      setError('Could not reach the server.')
    }
    setSaving(false)
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div>
        <Link href="/dashboard/team" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeftIcon className="h-4 w-4" /> Team Members
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">{member ? member.fullName || member.email : 'New Team Member'}</h1>
      </div>

      <section className="rounded-xl bg-white p-5 shadow">
        <h2 className="mb-4 text-base font-semibold text-gray-900">Login</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input required className={INPUT} placeholder="e.g. Sarah Ahmed" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="Role label" note="optional">
            <input className={INPUT} placeholder="e.g. Front desk" value={roleLabel} onChange={(e) => setRoleLabel(e.target.value)} />
          </Field>
          <Field label="Email">
            <input required type="email" autoComplete="off" disabled={!!member} className={INPUT} placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password" note={member ? 'leave blank to keep the same' : undefined}>
            <input required={!member} type="password" autoComplete="new-password" className={INPUT} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Status">
            <select disabled={fixed} className={INPUT} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive: cannot use the panel</option>
            </select>
          </Field>
        </div>
      </section>

      <section className="rounded-xl bg-white shadow">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Permissions</h2>
            <p className="mt-0.5 text-sm text-gray-500">
              {fixed ? 'A super admin may do everything. This cannot be changed here.' : 'Everybody on the team sees the Dashboard. The rest is what you tick.'}
            </p>
          </div>
          {!fixed && (
            <div className="flex gap-2">
              {([['Everything', EVERYTHING], ['Read only', READ_ONLY], ['Clear', []]] as [string, string[]][]).map(([label, list]) => (
                <button key={label} type="button" onClick={() => setHeld(list)} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {!fixed && <PermissionTable held={held} onChange={setHeld} />}
      </section>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-gray-200 bg-gray-100 py-4">
        <button type="submit" disabled={saving} className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
          {saving ? 'Saving…' : member ? 'Save changes' : 'Create team member'}
        </button>
        <Link href="/dashboard/team" className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">Cancel</Link>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </form>
  )
}
