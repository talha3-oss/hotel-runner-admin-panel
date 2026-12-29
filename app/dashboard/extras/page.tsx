'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { PlusIcon, PencilIcon, TrashIcon, PhotoIcon, ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/24/outline'
import { fetchHotels, updateHotel, fetchAdminRooms, fetchAdminRoomTypes, RoomTypeOption, Hotel, getApiAssetUrl } from '../../../lib/api'
import { CURRENCY, formatMoneyExact } from '../../../lib/currency'
import ImageField from '../../../components/ImageField'
import { useConfirm } from '../../../components/ConfirmProvider'
import Allow from '../../../components/Allow'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'

interface Extra {
  id: string
  name: string
  description: string
  price: number
  priceType: 'per booking' | 'per adult per day'
  image: string
  /** The room codes this add-on is sold with. Empty means every room, which
   *  is what every extra written before 2026-11-10 is -- so none of them had
   *  to be edited when add-ons started belonging to rooms. */
  rooms: string[]
  /** The rate plan codes this add-on is sold on. Empty means every plan --
   *  which is what every extra written before 2026-12-01 is. Breakfast is
   *  the reason it exists: it is worth selling on Room Only and is already
   *  in the price on Bed & Breakfast. */
  plans: string[]
}

/** One line per room code, not per Room row: a room type is sold on several
 *  rate plans and the same KING is the same KING on all of them. */
interface RoomChoice {
  code: string
  name: string
}

type ExtraFormData = {
  name: string
  description: string
  price: string
  priceType: 'per booking' | 'per adult per day'
  image: string
  rooms: string[]
  plans: string[]
}

const EMPTY_FORM: ExtraFormData = {
  name: '',
  description: '',
  price: '',
  priceType: 'per booking',
  image: '',
  rooms: [],
  plans: [],
}

const codesOf = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const value of raw) {
    const code = String(value || '').trim()
    if (code && !out.includes(code)) out.push(code)
  }
  return out
}

const toExtras = (raw: unknown): Extra[] => {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item, i) => {
      if (!item || typeof item !== 'object') return null
      const r = item as Record<string, unknown>
      const name = typeof r.name === 'string' ? r.name.trim() : ''
      if (!name) return null
      return {
        id: typeof r.id === 'string' && r.id ? r.id : `extra-${i + 1}`,
        name,
        description: typeof r.description === 'string' ? r.description : '',
        price: Number.isFinite(Number(r.price)) ? Math.max(0, Number(r.price)) : 0,
        // The wording changed on 2026-11-15 -- a bouquet is not a breakfast
        // and there was nothing about a morning in it. Both spellings are
        // read and only the new one is written, so nothing had to be
        // migrated and the data tidies itself as extras are edited.
        priceType: r.priceType === 'per adult per day' || r.priceType === 'per adult per morning'
          ? 'per adult per day'
          : 'per booking',
        image: typeof r.image === 'string' ? r.image : '',
        rooms: codesOf(r.rooms),
        plans: codesOf(r.plans),
      } as Extra
    })
    .filter((e): e is Extra => e !== null)
}

export default function ExtrasPage() {
  const askConfirm = useConfirm()
  const [hotels, setHotels] = useState<Hotel[]>([])
  const [selectedHotelId, setSelectedHotelId] = useState('')
  const [extras, setExtras] = useState<Extra[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingExtra, setEditingExtra] = useState<Extra | null>(null)
  const [formData, setFormData] = useState<ExtraFormData>(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [allRooms, setAllRooms] = useState<(RoomChoice & { hotelId: string })[]>([])
  // Rate plans are set up once for the whole site, not per hotel, so this is
  // one list however many properties there are.
  const [ratePlans, setRatePlans] = useState<{ code: string; name: string }[]>([])

  const loadHotels = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Admin token not found.'); setLoading(false); return }
    try {
      const result = await fetchHotels(token)
      if (result.success && Array.isArray(result.hotels)) {
        setHotels(result.hotels)
        if (result.hotels.length > 0 && !selectedHotelId) {
          setSelectedHotelId(result.hotels[0].id)
        }
      } else {
        setError(result.message || 'Failed to load hotels.')
      }
    } catch {
      setError('Unable to connect to server.')
    } finally {
      setLoading(false)
    }
  }, [selectedHotelId])

  useEffect(() => { loadHotels() }, [])

  // Every room, so an add-on can say which of them it is sold with. Gathered
  // by code rather than by Room row: the same KING appears once per rate
  // plan, and an add-on belongs to the room, not the plan it is sold on.
  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    let live = true
    fetchAdminRooms(token, { limit: '500' })
      .then((result) => {
        if (!live) return
        const seen = new Set<string>()
        const list: (RoomChoice & { hotelId: string })[] = []
        for (const row of ((result?.rooms || result?.data || []) as
          { name?: string; roomNumber?: string; hotelId?: string }[])) {
          const code = String(row.roomNumber || '').trim()
          const hotelId = String(row.hotelId || '')
          if (!code || !hotelId) continue
          const key = `${hotelId}|${code}`
          if (seen.has(key)) continue
          seen.add(key)
          list.push({ code, name: String(row.name || code), hotelId })
        }
        setAllRooms(list)
      })
      .catch(() => {})
    return () => { live = false }
  }, [])

  // The rate plans an add-on may be tied to. Derived plans are left out:
  // they are a name typed on a room with no Rate Plan row behind it, so they
  // have no code to store and nothing stable to match on later.
  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    let live = true
    fetchAdminRoomTypes(token)
      .then((result) => {
        if (!live || !result?.success) return
        const list: { code: string; name: string }[] = []
        for (const plan of (result.roomTypes || []) as RoomTypeOption[]) {
          const code = String(plan.key || '').trim().toUpperCase()
          if (plan.derived || !code || list.some((p) => p.code === code)) continue
          list.push({ code, name: plan.name })
        }
        setRatePlans(list)
      })
      .catch(() => {})
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (!selectedHotelId) { setExtras([]); return }
    const hotel = hotels.find((h) => h.id === selectedHotelId)
    setExtras(hotel ? toExtras(hotel.bookingExtras) : [])
  }, [selectedHotelId, hotels])

  const saveExtras = async (nextExtras: Extra[]) => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Admin token not found.'); return }
    setSaving(true)
    setError('')
    try {
      const result = await updateHotel(token, selectedHotelId, { bookingExtras: nextExtras })
      if (result.success) {
        setHotels((prev) =>
          prev.map((h) => (h.id === selectedHotelId ? { ...h, bookingExtras: nextExtras } : h))
        )
      } else {
        setError(result.message || 'Failed to save extras.')
      }
    } catch {
      setError('Unable to connect to server.')
    } finally {
      setSaving(false)
    }
  }

  // The order they are shown in is the order they are stored in -- the
  // website reads this list straight through -- so moving one here is the
  // whole of it. No sort key to keep in step, and nothing to migrate.
  //
  // The list is written as soon as it moves rather than behind a Save
  // button: everything else on this page saves on the spot, and a page with
  // two different habits is worse than either.
  const moveExtra = (index: number, delta: number) => {
    const to = index + delta
    if (to < 0 || to >= extras.length) return
    const next = [...extras]
    const [moved] = next.splice(index, 1)
    next.splice(to, 0, moved)
    setExtras(next)
    saveExtras(next).catch(() => {})
  }

  const openAddModal = () => {
    setEditingExtra(null)
    setFormData(EMPTY_FORM)
    setFormError('')
    setShowModal(true)
  }

  const openEditModal = (extra: Extra) => {
    setEditingExtra(extra)
    setFormData({
      name: extra.name,
      description: extra.description,
      price: String(extra.price),
      priceType: extra.priceType,
      image: extra.image,
      rooms: extra.rooms,
      plans: extra.plans,
    })
    setFormError('')
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    setEditingExtra(null)
    setFormData(EMPTY_FORM)
    setFormError('')
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = formData.name.trim()
    if (!name) { setFormError('Name is required.'); return }
    const price = Number(formData.price)
    if (!Number.isFinite(price) || price < 0) { setFormError('Price must be a non-negative number.'); return }

    const extra: Extra = {
      id: editingExtra?.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name,
      description: formData.description.trim(),
      price,
      priceType: formData.priceType,
      image: formData.image.trim(),
      rooms: codesOf(formData.rooms),
      plans: codesOf(formData.plans),
    }

    const nextExtras = editingExtra
      ? extras.map((e) => (e.id === editingExtra.id ? extra : e))
      : [...extras, extra]

    await saveExtras(nextExtras)
    closeModal()
  }

  const handleDelete = async (extra: Extra) => {
    const confirmed = await askConfirm({
      title: 'Delete this extra?',
      lines: [extra.name, 'Guests stop being offered it at booking.'],
      warning: 'This cannot be undone.',
      confirmLabel: 'Delete extra',
    })
    if (!confirmed) return
    await saveExtras(extras.filter((e) => e.id !== extra.id))
  }

  const selectedHotel = hotels.find((h) => h.id === selectedHotelId)
  const hotelRooms = allRooms.filter((r) => r.hotelId === selectedHotelId)

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Extras</h1>
          <p className="mt-1 text-sm text-gray-600">
            Manage optional add-ons shown during booking (e.g. breakfast, parking, spa).
            The order here is the order a guest sees them in.
          </p>
        </div>
        <Allow to="write" module="extras">
          <button
            onClick={openAddModal}
            disabled={!selectedHotelId || saving}
            className="flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2 text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusIcon className="h-5 w-5" />
            Add Extra
          </button>
        </Allow>
      </div>

      {error && (
        <div className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Hotel selector */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-1">Select Hotel</label>
        {loading ? (
          <p className="text-sm text-gray-500">Loading hotels...</p>
        ) : (
          <select
            value={selectedHotelId}
            onChange={(e) => setSelectedHotelId(e.target.value)}
            className="w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {hotels.map((h) => (
              <option key={h.id} value={h.id}>{h.name} — {h.location}</option>
            ))}
          </select>
        )}
      </div>

      {selectedHotel && (
        <div className="overflow-hidden rounded-lg bg-white shadow">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="w-16 px-3 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Order</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Image</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Price</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Rooms</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Rate plans</th>
                <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {extras.map((extra, index) => (
                <tr key={extra.id} className="hover:bg-gray-50">
                  {/* Up and down rather than dragging: it works with a
                      finger, with a keyboard and with a screen reader, and
                      there are rarely more than a handful to move. */}
                  <td className="w-16 px-3 py-4">
                    <div className="flex items-center gap-1">
                      <span className="w-4 text-xs tabular-nums text-gray-400">{index + 1}</span>
                      <div className="flex flex-col">
                        <Allow to="update" module="extras">
                          <button
                            onClick={() => moveExtra(index, -1)}
                            disabled={index === 0 || saving}
                            title="Move up"
                            aria-label={`Move ${extra.name} up`}
                            className="rounded p-0.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-primary-600 disabled:pointer-events-none disabled:opacity-25"
                          >
                            <ChevronUpIcon className="h-4 w-4" strokeWidth={2.5} />
                          </button>
                        </Allow>
                        <Allow to="update" module="extras">
                          <button
                            onClick={() => moveExtra(index, 1)}
                            disabled={index === extras.length - 1 || saving}
                            title="Move down"
                            aria-label={`Move ${extra.name} down`}
                            className="rounded p-0.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-primary-600 disabled:pointer-events-none disabled:opacity-25"
                          >
                            <ChevronDownIcon className="h-4 w-4" strokeWidth={2.5} />
                          </button>
                        </Allow>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {extra.image ? (
                      <img
                        src={getApiAssetUrl(extra.image)}
                        alt={extra.name}
                        className="h-12 w-16 rounded object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-16 items-center justify-center rounded bg-gray-100">
                        <PhotoIcon className="h-6 w-6 text-gray-300" />
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{extra.name}</td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900">{formatMoneyExact(extra.price)}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center whitespace-nowrap rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                      {extra.priceType}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {extra.rooms.length === 0
                      ? <span className="whitespace-nowrap text-gray-400">All rooms</span>
                      : extra.rooms
                          .map((code) => hotelRooms.find((r) => r.code === code)?.name || code)
                          .join(', ')}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {extra.plans.length === 0
                      ? <span className="whitespace-nowrap text-gray-400">All plans</span>
                      : extra.plans
                          .map((code) => ratePlans.find((p) => p.code === code)?.name || code)
                          .join(', ')}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <Allow to="update" module="extras">
                        <button onClick={() => openEditModal(extra)} className="text-blue-600 hover:text-blue-800" title="Edit">
                          <PencilIcon className="h-4 w-4" />
                        </button>
                      </Allow>
                      <Allow to="delete" module="extras">
                        <button onClick={() => handleDelete(extra)} className="text-red-600 hover:text-red-800" title="Delete">
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </Allow>
                    </div>
                  </td>
                </tr>
              ))}
              {extras.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-gray-500">
                    No extras yet for this hotel. Add your first one above.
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
          <div className="relative mx-auto mt-16 w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-medium text-gray-900">
                {editingExtra ? 'Edit Extra' : 'Add Extra'}
              </h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">✕</button>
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
                  placeholder="e.g. Breakfast, Parking, Spa Access"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Short description shown to guests"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Price ({CURRENCY}) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={formData.price}
                    onChange={(e) => setFormData((prev) => ({ ...prev, price: e.target.value }))}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Price Type</label>
                  <select
                    value={formData.priceType}
                    onChange={(e) => setFormData((prev) => ({ ...prev, priceType: e.target.value as ExtraFormData['priceType'] }))}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="per booking">Per booking</option>
                    <option value="per adult per day">Per adult per day</option>
                  </select>
                </div>
              </div>

              {/* Which rooms sell it. Nothing ticked is every room -- said in
                  words under the list, because an empty set of tickboxes
                  otherwise reads as "none", which is the opposite. */}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Rooms</label>
                {hotelRooms.length === 0 ? (
                  <p className="rounded-md border border-dashed border-gray-200 px-3 py-2 text-sm text-gray-500">
                    This hotel has no rooms with a code yet, so this add-on is offered with all of them.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border border-gray-200 px-3 py-2">
                      {hotelRooms.map((room) => (
                        <label key={room.code} className="flex items-center gap-2 text-sm text-gray-700">
                          <input
                            type="checkbox"
                            checked={formData.rooms.includes(room.code)}
                            onChange={() => setFormData((prev) => ({
                              ...prev,
                              rooms: prev.rooms.includes(room.code)
                                ? prev.rooms.filter((c) => c !== room.code)
                                : [...prev.rooms, room.code],
                            }))}
                            className="h-4 w-4 rounded border-gray-300 text-primary-600"
                          />
                          <span className="truncate">{room.name}</span>
                          <span className="text-xs text-gray-400">{room.code}</span>
                        </label>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {formData.rooms.length === 0
                        ? 'None ticked — offered with every room.'
                        : `Offered only with ${formData.rooms.length} of ${hotelRooms.length} rooms.`}
                    </p>
                  </>
                )}
              </div>

              {/* Which rate plans sell it. Breakfast is the case this is for:
                  worth offering on Room Only and already in the price on Bed
                  & Breakfast. Nothing ticked is every plan, said in words for
                  the same reason as the rooms above. */}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Rate plans</label>
                {ratePlans.length === 0 ? (
                  <p className="rounded-md border border-dashed border-gray-200 px-3 py-2 text-sm text-gray-500">
                    No rate plans with a code yet, so this add-on is offered on all of them.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-md border border-gray-200 px-3 py-2">
                      {ratePlans.map((plan) => (
                        <label key={plan.code} className="flex items-center gap-2 text-sm text-gray-700">
                          <input
                            type="checkbox"
                            checked={formData.plans.includes(plan.code)}
                            onChange={() => setFormData((prev) => ({
                              ...prev,
                              plans: prev.plans.includes(plan.code)
                                ? prev.plans.filter((c) => c !== plan.code)
                                : [...prev.plans, plan.code],
                            }))}
                            className="h-4 w-4 rounded border-gray-300 text-primary-600"
                          />
                          <span className="truncate">{plan.name}</span>
                          <span className="text-xs text-gray-400">{plan.code}</span>
                        </label>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {formData.plans.length === 0
                        ? 'None ticked — offered on every rate plan.'
                        : `Offered only on ${formData.plans.length} of ${ratePlans.length} rate plans.`}
                    </p>
                  </>
                )}
              </div>

              <ImageField
                label="Image"
                value={formData.image}
                onChange={(url) => setFormData((prev) => ({ ...prev, image: url }))}
                previewClass="h-16 w-20"
              />

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-md bg-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-300 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-primary-600 px-4 py-2 text-sm text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingExtra ? 'Save Changes' : 'Add Extra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
