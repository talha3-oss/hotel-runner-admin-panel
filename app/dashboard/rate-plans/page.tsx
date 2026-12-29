'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { PlusIcon, PencilIcon, TrashIcon, ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/24/outline'
import {
  fetchAdminRoomTypes,
  createAdminRoomType,
  updateAdminRoomType,
  deleteAdminRoomType,
  reorderAdminRoomTypes,
  RoomTypeOption,
  PlanLine,
} from '../../../lib/api'
import { PLAN_ICONS, planLineIcon } from '../../../lib/planIcons'
import { useConfirm } from '../../../components/ConfirmProvider'
import Allow, { useCan } from '../../../components/Allow'


type FormData = {
  name: string
  code: string
  description: string
  // The two lists the booking site shows under the plan's info icon.
  includes: PlanLine[]
  stayIncludes: PlanLine[]
  cancellationText: string
  // Pay Now or Flexible, asked here as well as in the table: a plan written
  // without being asked is a plan whose payment nobody chose, and the one it
  // would fall to -- Pay Now -- is only right half the time.
  prepaid: boolean
}
const EMPTY_FORM: FormData = {
  name: '', code: '', description: '', includes: [], stayIncludes: [], cancellationText: '',
  // A new plan asks for the money. The other way round, a plan nobody thought
  // about would give the room away.
  prepaid: true,
}

// One list of lines, each with the icon that will sit beside it on the site.
// The icon is optional: left on "Pick from the words", the site reads the
// line -- "Secure parking" gets the car -- which is right often enough that
// most lines never need touching.
function IncludesEditor({
  title,
  hint,
  lines,
  onChange,
}: {
  title: string
  hint: string
  lines: PlanLine[]
  onChange: (next: PlanLine[]) => void
}) {
  const setLine = (i: number, patch: Partial<PlanLine>) =>
    onChange(lines.map((line, n) => (n === i ? { ...line, ...patch } : line)))

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700">{title}</label>
      <p className="mt-0.5 mb-2 text-xs text-gray-400">{hint}</p>

      <div className="space-y-2">
        {lines.map((line, i) => {
          const Icon = planLineIcon(line)
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50">
                <Icon className="h-5 w-5 text-primary-600" />
              </span>
              <select
                value={line.icon || ''}
                onChange={(e) => setLine(i, { icon: e.target.value })}
                className="h-9 w-44 flex-shrink-0 rounded-md border border-gray-300 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="">Pick from the words</option>
                {PLAN_ICONS.map((icon) => (
                  <option key={icon.name} value={icon.name}>{icon.label}</option>
                ))}
              </select>
              <input
                type="text"
                value={line.text}
                onChange={(e) => setLine(i, { text: e.target.value })}
                placeholder="e.g. Choice of Full English or Vitality Breakfast"
                className="h-9 flex-1 rounded-md border border-gray-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              <button
                type="button"
                onClick={() => onChange(lines.filter((_, n) => n !== i))}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600"
                title="Remove this line"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => onChange([...lines, { icon: '', text: '' }])}
        className="mt-2 flex items-center gap-1 text-sm text-primary-600 hover:text-primary-800"
      >
        <PlusIcon className="h-4 w-4" />
        Add a line
      </button>
    </div>
  )
}

export default function RatePlansPage() {
  const can = useCan()
  const askConfirm = useConfirm()
  const [plans, setPlans] = useState<RoomTypeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingPlan, setEditingPlan] = useState<RoomTypeOption | null>(null)
  const [formData, setFormData] = useState<FormData>(EMPTY_FORM)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  // Reordering, with the same control the Extras screen uses. Chevrons rather
  // than dragging: they work with a finger, with a keyboard and with a screen
  // reader, and a drag library is a dependency and a bundle to carry for
  // something two buttons do.
  const [orderSaving, setOrderSaving] = useState(false)
  const [orderMsg, setOrderMsg] = useState('')

  const loadPlans = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Admin token not found.'); setLoading(false); return }

    try {
      setError('')
      const result = await fetchAdminRoomTypes(token)
      if (result.success) {
        setPlans((result.roomTypes || []).filter((p: RoomTypeOption) => !p.derived))
      } else {
        setError(result.message || 'Failed to load rate plans.')
      }
    } catch {
      setError('Unable to connect to server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadPlans() }, [loadPlans])

  /** Moves one plan up or down and saves the whole list.
   *
   *  The new order is shown straight away and only rolled back if the save
   *  fails: waiting for a round trip before the row moves makes two clicks in
   *  a row feel broken, and this is a screen where somebody reorders six
   *  things at once. */
  // On sale, or withdrawn.
  //
  // Off takes the plan off the booking page and refuses it everywhere
  // behind that: the payment session, a new booking, a change to an old
  // one. Bookings already taken on it are untouched -- this is about what
  // may be sold from now on.
  //
  // The row is moved first and put back if the server says no, so the
  // switch answers the press rather than the round trip.
  // Pay Now or Flexible. Written the same way the on/off switch is: the row
  // moves first and goes back if the server refuses, so the control answers
  // the press rather than the round trip.
  const [payingId, setPayingId] = useState<string | null>(null)
  const setPlanPayment = async (plan: RoomTypeOption, prepaid: boolean) => {
    if (plan.derived || payingId) return
    const before = plans
    setPlans(plans.map((p) => (p.id === plan.id ? { ...p, prepaid } : p)))
    setPayingId(plan.id)
    setError('')

    const token = localStorage.getItem('adminToken')
    if (!token) { setPlans(before); setPayingId(null); setError('Admin token not found.'); return }

    try {
      const r = await updateAdminRoomType(token, plan.id, { prepaid })
      if (r.success) {
        if (r.roomType) {
          const saved = r.roomType
          setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, ...saved } : p)))
        }
        setOrderMsg(prepaid
          ? `"${plan.name}" is paid for when the booking is made.`
          : `"${plan.name}" is booked now and settled later. A booking with these rooms and Pay Now rooms in it is charged for the Pay Now rooms only.`)
      } else {
        setPlans(before)
        setError(r.message || 'Could not change that.')
      }
    } catch {
      setPlans(before)
      setError('Could not reach the server.')
    } finally {
      setPayingId(null)
    }
  }

  const [togglingId, setTogglingId] = useState<string | null>(null)
  const togglePlan = async (plan: RoomTypeOption) => {
    if (plan.derived || togglingId) return
    const next = plan.active === false
    const before = plans
    setPlans(plans.map((p) => (p.id === plan.id ? { ...p, active: next } : p)))
    setTogglingId(plan.id)
    setError('')

    const token = localStorage.getItem('adminToken')
    if (!token) { setPlans(before); setTogglingId(null); setError('Admin token not found.'); return }

    try {
      const r = await updateAdminRoomType(token, plan.id, { active: next })
      if (r.success) {
        // Show the row the server actually saved, not the one we guessed at.
        // The guess was right every time until it was not, and a stale code
        // in this table is the hardest kind of wrong to notice.
        if (r.roomType) {
          const saved = r.roomType
          setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, ...saved } : p)))
        }
        setOrderMsg(next
          ? `"${plan.name}" is on sale again.`
          : `"${plan.name}" is off. Guests cannot see it or book it.`)
      } else {
        setPlans(before)
        setError(r.message || 'Could not change that.')
      }
    } catch {
      setPlans(before)
      setError('Could not reach the server.')
    } finally {
      setTogglingId(null)
    }
  }

  const movePlan = async (index: number, direction: -1 | 1) => {
    const to = index + direction
    if (to < 0 || to >= plans.length || orderSaving) return

    const before = plans
    const next = [...plans]
    ;[next[index], next[to]] = [next[to], next[index]]
    setPlans(next)
    setOrderMsg('')
    setOrderSaving(true)

    const token = localStorage.getItem('adminToken')
    if (!token) { setPlans(before); setOrderSaving(false); setError('Admin token not found.'); return }

    try {
      // Derived plans have no row behind them, so there is nothing to save
      // for one -- the server ignores them, and they sort last regardless.
      const r = await reorderAdminRoomTypes(token, next.filter(p => !p.derived).map(p => p.id))
      if (r.success) {
        setOrderMsg('Order saved. The booking page lists them this way.')
      } else {
        setPlans(before)
        setError(r.message || 'Could not save the order.')
      }
    } catch {
      setPlans(before)
      setError('Unable to connect to server.')
    } finally {
      setOrderSaving(false)
    }
  }

  const openAddModal = () => {
    setEditingPlan(null)
    setFormData(EMPTY_FORM)
    setFormError('')
    setShowModal(true)
  }

  const openEditModal = (plan: RoomTypeOption) => {
    setEditingPlan(plan)
    setFormData({
      name: plan.name,
      code: (plan.key || '').toUpperCase(),
      description: plan.description || '',
      includes: plan.includes || [],
      stayIncludes: plan.stayIncludes || [],
      cancellationText: plan.cancellationText || '',
      prepaid: plan.prepaid !== false,
    })
    setFormError('')
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    setEditingPlan(null)
    setFormData(EMPTY_FORM)
    setFormError('')
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) { setFormError('Admin token not found.'); return }

    const name = formData.name.trim()
    if (!name) { setFormError('Name is required.'); return }

    const codeRaw = formData.code.trim()
    const code = codeRaw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
    if (!code) { setFormError('Code is required.'); return }

    setFormLoading(true)
    setFormError('')

    try {
      // Empty lines are the admin's half-typed ones; they go no further.
      const cleanLines = (lines: PlanLine[]) =>
        lines
          .map((line) => ({ icon: (line.icon || '').trim(), text: line.text.trim() }))
          .filter((line) => line.text.length > 0)

      const payload = {
        name,
        key: code,
        description: formData.description.trim() || undefined,
        includes: cleanLines(formData.includes),
        stayIncludes: cleanLines(formData.stayIncludes),
        cancellationText: formData.cancellationText.trim(),
        prepaid: formData.prepaid,
      }
      const result = editingPlan
        ? await updateAdminRoomType(token, editingPlan.id, payload)
        : await createAdminRoomType(token, payload)

      if (result.success) {
        closeModal()
        await loadPlans()
      } else {
        setFormError(result.message || 'Something went wrong.')
      }
    } catch {
      setFormError('Unable to connect to server.')
    } finally {
      setFormLoading(false)
    }
  }

  const handleDelete = async (plan: RoomTypeOption) => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Admin token not found.'); return }

    const confirmed = await askConfirm({
      title: 'Delete this rate plan?',
      lines: [plan.name, 'Rooms sold on it stop offering it.'],
      warning: 'This cannot be undone.',
      confirmLabel: 'Delete rate plan',
    })
    if (!confirmed) return

    try {
      const result = await deleteAdminRoomType(token, plan.id)
      if (result.success) {
        await loadPlans()
      } else {
        setError(result.message || 'Failed to delete rate plan.')
      }
    } catch {
      setError('Unable to connect to server.')
    }
  }

  const isBuiltin = (plan: RoomTypeOption) => Boolean(plan.derived)

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900">Rate Plans</h1>
          <p className="mt-1 text-sm text-gray-600">
            Manage rate plan types used across all hotel rooms. The arrows set the order guests read
            them in on the booking page. The switch takes a plan off sale: guests stop seeing it and
            cannot book it, and bookings already taken on it are untouched.
          </p>
        </div>
        <Allow to="write" module="ratePlans">
          <button
            onClick={openAddModal}
            className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-primary-600 px-4 py-2 text-white hover:bg-primary-700"
          >
            <PlusIcon className="h-5 w-5 shrink-0" />
            Add Rate Plan
          </button>
        </Allow>
      </div>

      {error && (
        <div className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {orderMsg && (
        <div className="mb-6 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {orderMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-md bg-white p-6 text-sm text-gray-600 shadow">Loading rate plans...</div>
      ) : (
        <div className="overflow-hidden rounded-lg bg-white shadow">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="w-16 px-3 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Order
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Key / Code
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Description
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Payment
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  On sale
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {plans.map((plan, index) => {
                const builtin = isBuiltin(plan)
                return (
                  <tr
                    key={plan.id}
                    className={`hover:bg-gray-50 ${plan.active === false ? 'bg-gray-50/70 text-gray-400' : ''}`}
                  >
                    {/* The same control the Extras screen uses: the position,
                        then the two chevrons stacked. Two tables that reorder
                        the same way should look and behave the same way. */}
                    <td className="w-16 px-3 py-4">
                      <div className="flex items-center gap-1">
                        <span className="w-4 text-xs tabular-nums text-gray-400">{index + 1}</span>
                        <div className="flex flex-col">
                          <Allow to="update" module="ratePlans">
                            <button
                              onClick={() => movePlan(index, -1)}
                              disabled={index === 0 || orderSaving}
                              title="Move up"
                              aria-label={`Move ${plan.name} up`}
                              className="rounded p-0.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-primary-600 disabled:pointer-events-none disabled:opacity-25"
                            >
                              <ChevronUpIcon className="h-4 w-4" strokeWidth={2.5} />
                            </button>
                          </Allow>
                          <Allow to="update" module="ratePlans">
                            <button
                              onClick={() => movePlan(index, 1)}
                              disabled={index === plans.length - 1 || orderSaving}
                              title="Move down"
                              aria-label={`Move ${plan.name} down`}
                              className="rounded p-0.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-primary-600 disabled:pointer-events-none disabled:opacity-25"
                            >
                              <ChevronDownIcon className="h-4 w-4" strokeWidth={2.5} />
                            </button>
                          </Allow>
                        </div>
                      </div>
                    </td>
                    <td className={`px-6 py-4 text-sm font-medium ${plan.active === false ? 'text-gray-400' : 'text-gray-900'}`}>
                      {plan.name}
                      {plan.active === false && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                          Off
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                        {plan.key ? plan.key.toUpperCase() : '—'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate">
                      {plan.description || <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-6 py-4">
                      {builtin ? (
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                          Built-in
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
                          Custom
                        </span>
                      )}
                    </td>
                    {/* Pay Now or Flexible. This is the fact the whole
                        payment step is built on: a Pay Now plan is charged
                        when the booking is made, a Flexible one is not, and
                        a booking holding both is charged for the Pay Now
                        rooms only. Until 2026-12-23 the website worked it
                        out by looking for the word "flexible" in the name. */}
                    <td className="px-6 py-4">
                      <select
                        value={plan.prepaid === false ? 'later' : 'now'}
                        onChange={(e) => setPlanPayment(plan, e.target.value === 'now')}
                        disabled={plan.derived || payingId === plan.id}
                        title={plan.derived
                          ? 'This plan is only a name typed on a room, so there is nothing to set'
                          : plan.prepaid === false
                            ? 'Flexible: the guest books now and the stay is settled later'
                            : 'Pay Now: the card is charged when the booking is made'}
                        className="rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <option value="now">Pay Now</option>
                        <option value="later">Flexible</option>
                      </select>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={plan.active !== false}
                        aria-label={`${plan.active === false ? 'Put' : 'Take'} ${plan.name} ${plan.active === false ? 'on' : 'off'} sale`}
                        onClick={() => togglePlan(plan)}
                        disabled={!can('ratePlans', 'update') || plan.derived || togglingId === plan.id}
                        title={plan.derived
                          ? 'This plan is only a name typed on a room, so there is nothing to switch'
                          : plan.active === false
                            ? 'Off. Guests cannot see or book this plan'
                            : 'On sale'}
                        className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          plan.active === false ? 'bg-gray-300' : 'bg-primary-600'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            plan.active === false ? 'translate-x-0' : 'translate-x-5'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <Allow to="update" module="ratePlans">
                          <button
                            onClick={() => openEditModal(plan)}
                            className="text-blue-600 hover:text-blue-800"
                            title="Edit"
                          >
                            <PencilIcon className="h-4 w-4" />
                          </button>
                        </Allow>
                        <Allow to="delete" module="ratePlans">
                          <button
                            onClick={() => handleDelete(plan)}
                            disabled={builtin}
                            className={builtin ? 'cursor-not-allowed text-gray-300' : 'text-red-600 hover:text-red-800'}
                            title={builtin ? 'Built-in plans cannot be deleted' : 'Delete'}
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </Allow>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {plans.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-gray-500">
                    No rate plans found. Add your first one above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-600 bg-opacity-50">
          <div className="relative mx-auto my-10 w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-medium text-gray-900">
                {editingPlan ? 'Edit Rate Plan' : 'Add Rate Plan'}
              </h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                ✕
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="e.g. Pay Now - All Inclusive"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.code}
                  onChange={(e) => setFormData((prev) => ({ ...prev, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 uppercase"
                  placeholder="e.g. PNRO"
                />
                <p className="mt-1 text-xs text-gray-400">Short uppercase code shown in the rooms table (e.g. PNRO, FXBB). Max 10 characters.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.prepaid ? 'now' : 'later'}
                  onChange={(e) => setFormData((prev) => ({ ...prev, prepaid: e.target.value === 'now' }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="now">Pay Now &mdash; charged when the booking is made</option>
                  <option value="later">Flexible &mdash; booked now, settled later</option>
                </select>
                <p className="mt-1 text-xs text-gray-400">
                  The plan&apos;s name has nothing to do with this: a plan called &ldquo;Flexible&rdquo;
                  is only flexible if it is set so here. A booking holding rooms on both kinds is
                  charged for the Pay Now rooms, and the rest is left owing on the booking.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Optional description for this rate plan"
                />
                <p className="mt-1 text-xs text-gray-400">
                  The paragraph at the top of the plan&apos;s popup on the booking site.
                </p>
              </div>

              <IncludesEditor
                title="This option includes"
                hint="What this plan gives a guest that another plan does not — breakfast, parking, a late check-out."
                lines={formData.includes}
                onChange={(includes) => setFormData((prev) => ({ ...prev, includes }))}
              />

              <IncludesEditor
                title="Every stay includes"
                hint="What every guest gets whichever plan they pick — WiFi, for instance. Shown as a second list underneath."
                lines={formData.stayIncludes}
                onChange={(stayIncludes) => setFormData((prev) => ({ ...prev, stayIncludes }))}
              />

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Cancellation &amp; Payment</label>
                <textarea
                  rows={2}
                  value={formData.cancellationText}
                  onChange={(e) => setFormData((prev) => ({ ...prev, cancellationText: e.target.value }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="e.g. This rate is Non Cancellable."
                />
                <p className="mt-1 text-xs text-gray-400">
                  Shown on the booking site exactly as written. End the sentence without a full stop
                  &mdash; &ldquo;You can cancel free of charge until&rdquo; &mdash; and the site
                  finishes it with the date that guest has to cancel by, worked out from their
                  arrival and the free window under Settings &rarr; Cancellation Charges. Finish the
                  sentence yourself and nothing is added.
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Leave it empty and the site writes the whole line itself, from how the plan is paid
                  for and that same deadline.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={formLoading}
                  className="rounded-md bg-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-300 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="rounded-md bg-primary-600 px-4 py-2 text-sm text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {formLoading ? 'Saving...' : editingPlan ? 'Save Changes' : 'Add Rate Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
