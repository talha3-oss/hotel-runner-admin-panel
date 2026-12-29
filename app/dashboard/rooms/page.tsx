'use client'

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import {
  MagnifyingGlassIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  EyeIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  Squares2X2Icon,
  ListBulletIcon,
} from '@heroicons/react/24/outline'
import {
  createAdminRoom,
  deleteAdminRoom,
  fetchAdminRooms,
  reorderAdminRooms,
  fetchAdminRoomTypes,
  fetchHotels,
  getApiAssetUrl,
  Hotel,
  Room,
  RoomStatus,
  RoomTypeOption,
  updateAdminRoom,
} from '../../../lib/api'
import { ImageListField } from '../../../components/ImageField'
import SeoFields, { PageSeo, EMPTY_SEO, seoFrom } from '../../../components/SeoFields'
import { SITE_URL } from '../../../lib/siteUrl'
import { useConfirm } from '../../../components/ConfirmProvider'
import Allow from '../../../components/Allow'


type GroupedRoom = {
  key: string
  roomNumber: string
  hotelId: string
  hotelName: string
  name: string
  capacity: number
  bedType: string
  size: string
  status: RoomStatus
  description: string
  amenities: string[]
  images: string[]
  locationName?: string
  countryName?: string
  discount: number
  totalRooms: number | null
  // Status is per rate plan in the database, not per room code. Carrying only
  // the group's made a real divergence invisible: nine of this property's
  // eighteen rate plans sat OCCUPIED and off sale while the card said
  // Available, because the card shows whichever row the query returned first.
  // One room code is one page, so its four SEO fields belong to the group
  // rather than to a rate plan. The server writes them to every row sharing
  // the code, so the first row's copy is the group's.
  seo: PageSeo
  plans: Array<{ id: string; roomType: string; price: number; status: RoomStatus }>
}

type RoomFormData = {
  hotelId: string
  name: string
  roomNumber: string
  selectedRatePlans: string[]
  ratePlanPrices: Record<string, string>
  // What a newly ticked rate plan starts at. This figure only ever applies on
  // nights RateTiger has not priced, so it is a floor rather than a rate — but
  // it is what the site sells at on those nights, and a leftover 10 has been
  // offered to guests before.
  discount: string
  roomType: string
  capacity: string
  totalRooms: string
  bedType: string
  size: string
  price: string
  status: RoomStatus
  description: string
  amenities: string
  seo: PageSeo
}


// A room's address on the website, built the same way the website builds it.
const roomPathSlug = (name: string): string =>
  String(name || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'room'

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400'

// Where a newly ticked rate plan starts. It is only a floor — RateTiger's
// price wins on every night they have published one — but on the nights they
// have not, it is what a guest is charged. Starting at nothing invites a
// placeholder to be typed and left, which is how rooms came to be on sale at
// JOD 10 a night.
const DEFAULT_PLAN_PRICE = 100

const EMPTY_FORM: RoomFormData = {
  hotelId: '',
  name: '',
  roomNumber: '',
  selectedRatePlans: [],
  ratePlanPrices: {},
  discount: '10',
  roomType: '',
  capacity: '',
  totalRooms: '',
  bedType: '',
  size: '',
  price: '',
  status: 'AVAILABLE',
  description: '',
  amenities: '',
  seo: EMPTY_SEO,
}

const statusLabels: Record<RoomStatus, string> = {
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
  MAINTENANCE: 'Maintenance',
  CLEANING: 'Cleaning',
}

// What an admin may choose. OCCUPIED is not offered any more: a room code
// stands for every room of its type -- 25 of them on DBL -- so it is never
// "occupied" as a whole, and whether a given night is sold out is worked out
// per night from the bookings against totalRooms. Offering it invited someone
// to set a state the system maintains itself, which is how twenty-six rate
// plans ended up shut for good.
//
// The value still exists for filtering, so any row left on it can be found.
const statusOptions: RoomStatus[] = ['AVAILABLE', 'MAINTENANCE', 'CLEANING']

const parseCsvInput = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

// The room code travels to RateTiger verbatim as roomTypeCode, and they accept
// no punctuation there. Restricting it here is what keeps the code shown in this
// dashboard and the code they receive identical.
const ROOM_CODE_PATTERN = /^[A-Za-z0-9]+$/

type RatePlanMeta = { code: string; key: string; label: string }

export default function RoomsPage() {
  const askConfirm = useConfirm()
  const [rooms, setRooms] = useState<Room[]>([])
  const [hotels, setHotels] = useState<Hotel[]>([])
  // The hotel's own permalink, for the preview's address. The website falls
  // back to the id where a hotel has no slug, so this does too.
  const hotelSlugOf = (id: string) => {
    const hotel = hotels.find((h) => h.id === id)
    return hotel?.slug || hotel?.id || 'hotel'
  }
  const [allRatePlans, setAllRatePlans] = useState<RatePlanMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [hotelFilter, setHotelFilter] = useState('all')
  const [showRoomForm, setShowRoomForm] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<GroupedRoom | null>(null)
  const [showRoomDetails, setShowRoomDetails] = useState(false)
  const [editingGroup, setEditingGroup] = useState<GroupedRoom | null>(null)
  const [formData, setFormData] = useState<RoomFormData>(EMPTY_FORM)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [existingImages, setExistingImages] = useState<string[]>([])

  // ── How the list is shown, and the order it is in ───────────────────────
  //
  // Cards or rows: the cards are good for picking a room out by its
  // photograph and poor for comparing twenty of them, which is most of what
  // this screen is used for. The choice is remembered per browser.
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  useEffect(() => {
    const saved = localStorage.getItem('roomsViewMode')
    if (saved === 'list' || saved === 'grid') setViewMode(saved)
  }, [])
  const chooseView = (mode: 'grid' | 'list') => {
    setViewMode(mode)
    localStorage.setItem('roomsViewMode', mode)
  }

  // The order shown while the server is catching up, so the arrows feel
  // immediate. Cleared once the reload comes back, and whenever the filters
  // change -- a place in one filtered list means nothing in another.
  const [localOrder, setLocalOrder] = useState<string[] | null>(null)
  const [movingKey, setMovingKey] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) {
      setError('Admin token not found. Please login again.')
      setLoading(false)
      return
    }

    try {
      setError('')
      const [roomsResult, hotelsResult, typesResult] = await Promise.all([
        fetchAdminRooms(token),
        fetchHotels(token),
        fetchAdminRoomTypes(token),
      ])

      if (roomsResult.success) {
        setRooms(roomsResult.rooms || [])
      } else {
        setError(roomsResult.message || 'Failed to load rooms.')
      }

      if (hotelsResult.success) {
        setHotels(hotelsResult.hotels || [])
      } else {
        setError(hotelsResult.message || 'Failed to load hotels.')
      }

      if (typesResult.success) {
        const seen = new Set<string>()
        const allPlans: RatePlanMeta[] = (typesResult.roomTypes as RoomTypeOption[])
          .filter((t) => !t.derived)
          .filter((t) => {
            const nameLower = t.name.trim().toLowerCase()
            if (seen.has(nameLower)) return false
            seen.add(nameLower)
            return true
          })
          .map((t) => ({ code: (t.key || '').toUpperCase(), key: t.name, label: t.name }))
        setAllRatePlans(allPlans)
      }

    } catch {
      setError('Unable to connect to server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      const matchesSearch =
        room.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        room.roomNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (room.hotelName || '').toLowerCase().includes(searchTerm.toLowerCase())
      const matchesStatus = statusFilter === 'all' || room.status.toLowerCase() === statusFilter
      const matchesHotel = hotelFilter === 'all' || room.hotelId === hotelFilter
      return matchesSearch && matchesStatus && matchesHotel
    })
  }, [rooms, searchTerm, statusFilter, hotelFilter])

  // Group flat room rows by physical room (hotelId + roomNumber)
  const groupedFilteredRooms = useMemo(() => {
    const map = new Map<string, GroupedRoom>()
    for (const room of filteredRooms) {
      const key = `${room.hotelId}-${room.roomNumber}`
      if (!map.has(key)) {
        map.set(key, {
          key,
          roomNumber: room.roomNumber,
          hotelId: room.hotelId || '',
          hotelName: room.hotelName || '',
          name: room.name,
          capacity: room.capacity,
          bedType: room.bedType,
          size: room.size,
          status: room.status,
          description: room.description || '',
          amenities: room.amenities,
          images: room.images,
          locationName: room.locationName,
          countryName: room.countryName,
          discount: room.discount ?? 0,
          totalRooms: room.totalRooms ?? null,
          seo: seoFrom(room),
          plans: [],
        })
      }
      map.get(key)!.plans.push({
        id: room.id, roomType: room.roomType, price: room.price, status: room.status,
      })
    }
    return Array.from(map.values())
  }, [filteredRooms])

  // A place in the list only means anything within one hotel: rooms from two
  // properties are never shown beside each other on the website, so putting
  // them in order against each other would be ordering nothing. The server
  // refuses a mixed list for the same reason.
  const canReorder = hotelFilter !== 'all'

  useEffect(() => { setLocalOrder(null) }, [hotelFilter, statusFilter, searchTerm])

  const displayedGroups = useMemo(() => {
    if (!localOrder) return groupedFilteredRooms
    const byKey = new Map(groupedFilteredRooms.map((g) => [g.key, g]))
    const placed = localOrder.map((k) => byKey.get(k)).filter(Boolean) as GroupedRoom[]
    const seen = new Set(localOrder)
    return [...placed, ...groupedFilteredRooms.filter((g) => !seen.has(g.key))]
  }, [groupedFilteredRooms, localOrder])

  const moveRoom = async (key: string, by: -1 | 1) => {
    const list = [...displayedGroups]
    const from = list.findIndex((g) => g.key === key)
    const to = from + by
    if (from < 0 || to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to], list[from]]
    setLocalOrder(list.map((g) => g.key))

    const token = localStorage.getItem('adminToken')
    if (!token) return
    setMovingKey(key)
    setError('')
    try {
      // One id per room code -- whichever rate-plan row this card was built
      // from. The server writes the place to all of that code's rows.
      const ids = list.map((g) => g.plans[0]?.id).filter(Boolean) as string[]
      const result = await reorderAdminRooms(token, ids)
      if (!result.success) {
        setError(result.message || 'Could not save the new order.')
        setLocalOrder(null)
        return
      }
      await loadData()
      setLocalOrder(null)
    } catch {
      setError('Connection error while saving the order.')
      setLocalOrder(null)
    } finally {
      setMovingKey(null)
    }
  }

  const openAddModal = () => {
    setEditingGroup(null)
    setFormData({
      ...EMPTY_FORM,
      hotelId: hotels[0]?.id || '',
    })
    setFormError('')
    setExistingImages([])
    setShowRoomForm(true)
  }

  const openEditModal = (group: GroupedRoom) => {
    setEditingGroup(group)
    setFormError('')
    const planPrices: Record<string, string> = {}
    const selectedPlans: string[] = []
    for (const plan of group.plans) {
      planPrices[plan.roomType] = String(plan.price)
      selectedPlans.push(plan.roomType)
    }
    setFormData({
      hotelId: group.hotelId,
      name: group.name,
      roomNumber: group.roomNumber,
      selectedRatePlans: selectedPlans,
      ratePlanPrices: planPrices,
      discount: String(group.discount ?? 10),
      roomType: group.plans[0]?.roomType || '',
      capacity: String(group.capacity),
      totalRooms: group.totalRooms == null ? '' : String(group.totalRooms),
      bedType: group.bedType,
      size: group.size,
      price: String(group.plans[0]?.price || ''),
      status: group.status,
      description: group.description,
      amenities: group.amenities.join(', '),
      seo: group.seo,
    })
    setExistingImages(group.images || [])
    setShowRoomForm(true)
  }

  const closeRoomForm = () => {
    setShowRoomForm(false)
    setEditingGroup(null)
    setFormData(EMPTY_FORM)
    setFormError('')
    setExistingImages([])
  }

  const handleViewGroup = (group: GroupedRoom) => {
    setSelectedGroup(group)
    setShowRoomDetails(true)
  }

  const handleDeleteGroup = async (group: GroupedRoom) => {
    const token = localStorage.getItem('adminToken')
    if (!token) {
      setError('Admin token not found. Please login again.')
      return
    }

    const planCount = group.plans.length
    const confirmed = await askConfirm({
      title: `Delete room ${group.roomNumber}?`,
      lines: [`All ${planCount} of its rate plan${planCount === 1 ? '' : 's'} go with it.`],
      warning: 'This cannot be undone.',
      confirmLabel: 'Delete room',
    })
    if (!confirmed) return

    try {
      const errors: string[] = []
      for (const plan of group.plans) {
        const result = await deleteAdminRoom(token, plan.id)
        if (!result.success) errors.push(`${plan.roomType}: ${result.message || 'Failed'}`)
      }
      if (errors.length > 0) {
        setError(errors.join('\n'))
      } else {
        await loadData()
      }
    } catch {
      setError('Unable to connect to server.')
    }
  }

  const handleFormSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    const token = localStorage.getItem('adminToken')
    if (!token) {
      setFormError('Admin token not found. Please login again.')
      return
    }

    // ── EDIT MODE ───────────────────────────────────────────────────────────
    if (editingGroup) {
      if (formData.selectedRatePlans.length === 0) {
        setFormError('Select at least one rate plan.')
        return
      }

      const roomCode = formData.roomNumber.trim()
      if (!ROOM_CODE_PATTERN.test(roomCode)) {
        setFormError(
          'Room code may use letters and numbers only — no spaces, hyphens or symbols. ' +
          'RateTiger receives this code exactly as typed.'
        )
        return
      }

      for (const plan of formData.selectedRatePlans) {
        const planPrice = formData.ratePlanPrices[plan]
        if (!planPrice || isNaN(Number(planPrice)) || Number(planPrice) < 0) {
          setFormError(`Enter a valid price for "${plan}".`)
          return
        }
      }

      setFormLoading(true)
      setFormError('')

      try {
        // Already on the server: ImageListField puts a picture there the
        // moment it is picked, so these are paths, not files.
        let images: string[] = [...existingImages]
        if (images.length === 0) images = [DEFAULT_IMAGE]

        const commonFields = {
          hotelId: formData.hotelId,
          name: formData.name.trim(),
          capacity: Number(formData.capacity),
          totalRooms: Number(formData.totalRooms),
          bedType: formData.bedType.trim(),
          size: formData.size.trim(),
          status: formData.status,
          description: formData.description.trim(),
          amenities: parseCsvInput(formData.amenities),
          images,
          // Sent with every rate plan row of this code. The server syncs them
          // across the code's rows as well; this only means the answer is
          // already right on the row that was edited.
          ...formData.seo,
        }

        const errors: string[] = []
        const existingByType = new Map(editingGroup.plans.map((p) => [p.roomType, p.id]))
        const newSelectedSet = new Set(formData.selectedRatePlans)

        // Update plans that still exist in the new selection
        for (const plan of editingGroup.plans) {
          if (newSelectedSet.has(plan.roomType)) {
            const result = await updateAdminRoom(token, plan.id, {
              ...commonFields,
              roomType: plan.roomType,
              price: Number(formData.ratePlanPrices[plan.roomType]),
              roomNumber: formData.roomNumber.trim(),
              discount: Number(formData.discount) || 0,
            })
            if (!result.success) errors.push(`${plan.roomType}: ${result.message || 'Failed to update'}`)
          }
        }

        // Delete plans that were unchecked
        for (const plan of editingGroup.plans) {
          if (!newSelectedSet.has(plan.roomType)) {
            const result = await deleteAdminRoom(token, plan.id)
            if (!result.success) errors.push(`Delete ${plan.roomType}: ${result.message || 'Failed'}`)
          }
        }

        // Create newly checked plans that didn't exist before
        for (const planType of formData.selectedRatePlans) {
          if (!existingByType.has(planType)) {
            const result = await createAdminRoom(token, {
              ...commonFields,
              roomType: planType,
              price: Number(formData.ratePlanPrices[planType]),
              roomCount: 1,
              roomNumbers: [formData.roomNumber.trim()],
              discount: Number(formData.discount) || 0,
            })
            if (!result.success) errors.push(`${planType}: ${result.message || 'Failed to create'}`)
          }
        }

        if (errors.length > 0) {
          setFormError(errors.join('\n'))
        } else {
          closeRoomForm()
          await loadData()
        }
      } catch {
        setFormError('Unable to connect to server.')
      } finally {
        setFormLoading(false)
      }
      return
    }

    // ── ADD MODE ─────────────────────────────────────────────────────────────
    if (formData.selectedRatePlans.length === 0) {
      setFormError('Select at least one rate plan.')
      return
    }

    for (const plan of formData.selectedRatePlans) {
      const planPrice = formData.ratePlanPrices[plan]
      if (!planPrice || isNaN(Number(planPrice)) || Number(planPrice) < 0) {
        setFormError(`Enter a valid price for "${plan}".`)
        return
      }
    }

    const roomCode = formData.roomNumber.trim()
    if (!ROOM_CODE_PATTERN.test(roomCode)) {
      setFormError(
        'Room code may use letters and numbers only — no spaces, hyphens or symbols. ' +
        'RateTiger receives this code exactly as typed.'
      )
      return
    }

    // One room type, one code. The API still takes a list, from when a room
    // entry meant a physical room rather than a sellable type.
    const roomCount = 1
    const roomNumbers = [roomCode]

    setFormLoading(true)
    setFormError('')

    try {
      const images: string[] = [...existingImages]
      if (images.length === 0) images.push(DEFAULT_IMAGE)

      const errors: string[] = []
      for (const plan of formData.selectedRatePlans) {
        const result = await createAdminRoom(token, {
          hotelId: formData.hotelId,
          name: formData.name.trim(),
          roomType: plan,
          capacity: Number(formData.capacity),
          totalRooms: Number(formData.totalRooms),
          bedType: formData.bedType.trim(),
          size: formData.size.trim(),
          price: Number(formData.ratePlanPrices[plan]),
          status: formData.status,
          description: formData.description.trim(),
          amenities: parseCsvInput(formData.amenities),
          images,
          roomCount,
          roomNumbers,
          discount: Number(formData.discount) || 0,
          ...formData.seo,
        })
        if (!result.success) {
          errors.push(`${plan}: ${result.message || 'Failed'}`)
        }
      }

      if (errors.length > 0) {
        setFormError(errors.join('\n'))
      } else {
        closeRoomForm()
        await loadData()
      }
    } catch {
      setFormError('Unable to connect to server.')
    } finally {
      setFormLoading(false)
    }
  }

  const statusBadgeClass = (status: RoomStatus) => {
    if (status === 'AVAILABLE') return 'bg-green-100 text-green-800'
    if (status === 'OCCUPIED') return 'bg-red-100 text-red-800'
    if (status === 'MAINTENANCE') return 'bg-yellow-100 text-yellow-800'
    return 'bg-blue-100 text-blue-800'
  }

  return (
    <div>
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Rooms Management</h1>
            <p className="mt-1 text-sm text-gray-600">Manage hotel rooms, types, and availability</p>
          </div>
          <Allow to="write" module="rooms">
            <button
              onClick={openAddModal}
              className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-md flex items-center"
            >
              <PlusIcon className="h-5 w-5 mr-2" />
              Add Room
            </button>
          </Allow>
        </div>
      </div>

      <div className="bg-white p-4 rounded-lg shadow mb-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <div className="relative">
              <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search rooms..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-4">
            <select
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="available">Available</option>
              <option value="occupied">Occupied</option>
              <option value="maintenance">Maintenance</option>
              <option value="cleaning">Cleaning</option>
            </select>
            <select
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={hotelFilter}
              onChange={(e) => setHotelFilter(e.target.value)}
            >
              <option value="all">All Hotels</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name}
                </option>
              ))}
            </select>

            {/* Cards or rows. Cards are good for picking a room out by its
                photograph; rows are good for reading twenty of them, which
                is most of what this screen is for. */}
            <div className="flex overflow-hidden rounded-md border border-gray-300">
              <button
                type="button"
                title="Cards"
                aria-pressed={viewMode === 'grid'}
                onClick={() => chooseView('grid')}
                className={`px-3 py-2 ${viewMode === 'grid' ? 'bg-primary-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}
              >
                <Squares2X2Icon className="h-5 w-5" />
              </button>
              <button
                type="button"
                title="List"
                aria-pressed={viewMode === 'list'}
                onClick={() => chooseView('list')}
                className={`border-l border-gray-300 px-3 py-2 ${viewMode === 'list' ? 'bg-primary-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}
              >
                <ListBulletIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Said rather than left to be discovered: the arrows are missing on
            "All Hotels" and nothing on the screen would otherwise explain
            why. */}
        <p className="mt-3 text-xs text-gray-400">
          {canReorder
            ? 'The arrows on each room set the order guests see them in on the website.'
            : 'Choose a hotel above to put its rooms in the order guests should see them.'}
        </p>
      </div>

      {error && (
        <div className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 whitespace-pre-line">{error}</div>
      )}

      {loading && <div className="rounded-md bg-white p-6 text-sm text-gray-600 shadow">Loading rooms...</div>}

      {!loading && (
        <div className={viewMode === 'list' ? 'flex flex-col gap-3' : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'}>
          {displayedGroups.map((group, index) => (
            <div
              key={group.key}
              className={`bg-white rounded-lg shadow-md overflow-hidden ${
                viewMode === 'list' ? 'flex flex-col sm:flex-row' : ''
              } ${movingKey === group.key ? 'opacity-60' : ''}`}
            >
              <div className={`relative ${viewMode === 'list' ? 'sm:w-56 sm:shrink-0' : ''}`}>
                <img
                  src={group.images[0] ? getApiAssetUrl(group.images[0]) : DEFAULT_IMAGE}
                  alt={group.name}
                  className={viewMode === 'list' ? 'h-40 w-full object-cover sm:h-full' : 'w-full h-48 object-cover'}
                />
                <div className="absolute top-2 right-2">
                  {/* One badge for a room code that holds several rate plans,
                      each with its own status. Showing the first plan's was
                      how nine shut plans passed for Available; where they
                      disagree it now says so and the plan badges below carry
                      the detail. */}
                  {group.plans.every((plan) => plan.status === group.plans[0]?.status) ? (
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${statusBadgeClass(group.status)}`}>
                      {statusLabels[group.status]}
                    </span>
                  ) : (
                    <span
                      title="Rate plans under this room do not share a status"
                      className="px-2 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800"
                    >
                      Mixed
                    </span>
                  )}
                </div>
              </div>

              <div className={`p-4 ${viewMode === 'list' ? 'flex-1 min-w-0' : ''}`}>
                <div className="flex justify-between items-start mb-1">
                  <h3 className="text-lg font-semibold text-gray-900">{group.name}</h3>
                  <span className="text-sm font-medium text-gray-500">#{group.roomNumber}</span>
                </div>

                <p className="text-sm text-gray-600 mb-3">Hotel: {group.hotelName || '-'}</p>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 mb-3">
                  <span><span className="font-medium">Capacity:</span> {group.capacity} guests</span>
                  <span>
                    <span className="font-medium">Total Rooms:</span>{' '}
                    {group.totalRooms == null
                      ? <span className="text-amber-600">not set</span>
                      : group.totalRooms}
                  </span>
                  <span><span className="font-medium">Bed:</span> {group.bedType}</span>
                  <span><span className="font-medium">Size:</span> {group.size}</span>
                </div>

                {/* Rate plan badges */}
                <div className="mb-3">
                  <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">Rate Plans</p>
                  <div className="flex flex-wrap gap-1">
                    {group.plans.map((plan) => {
                      const meta = allRatePlans.find((m) => m.key === plan.roomType)
                      const luxotelRate = Math.round(plan.price * (1 - (group.discount ?? 0) / 100))
                      // A plan not on AVAILABLE is not being sold, whatever the
                      // badge at the top of the card says.
                      const offSale = plan.status !== 'AVAILABLE'
                      return (
                        <span
                          key={plan.roomType}
                          title={offSale ? `Not on sale — ${statusLabels[plan.status]}` : undefined}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 border text-xs rounded-full ${
                            offSale
                              ? 'bg-red-50 border-red-200'
                              : 'bg-orange-50 border-orange-200'
                          }`}
                        >
                          <span className={offSale ? 'font-bold text-red-800' : 'font-bold text-orange-800'}>
                            {meta?.code ?? plan.roomType}
                          </span>
                          <span className="text-gray-400 line-through">JOD {plan.price}</span>
                          <span className={offSale ? 'text-red-600 font-bold' : 'text-orange-600 font-bold'}>
                            JOD {luxotelRate}
                          </span>
                          {offSale && (
                            <span className="text-[10px] font-semibold uppercase text-red-700">
                              {statusLabels[plan.status]}
                            </span>
                          )}
                        </span>
                      )
                    })}
                  </div>
                  {group.plans.some((plan) => plan.status !== 'AVAILABLE') && (
                    <p className="mt-1 text-[11px] text-red-700">
                      {group.plans.filter((plan) => plan.status !== 'AVAILABLE').length} of{' '}
                      {group.plans.length} rate plans are not on sale.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-1 mb-3">
                  {group.amenities.slice(0, 3).map((amenity, index) => (
                    <span key={index} className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">
                      {amenity}
                    </span>
                  ))}
                  {group.amenities.length > 3 && (
                    <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">+{group.amenities.length - 3} more</span>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  {/* Where this room sits on the website. Only with a hotel
                      chosen -- see the note above the list. */}
                  {canReorder && (
                    <div className="mr-1 flex overflow-hidden rounded-md border border-gray-300">
                      <Allow to="update" module="rooms">
                        <button
                          type="button"
                          title="Move up"
                          disabled={index === 0 || movingKey !== null}
                          onClick={() => moveRoom(group.key, -1)}
                          className="px-1.5 py-1 text-gray-500 hover:bg-gray-50 disabled:opacity-25"
                        >
                          <ArrowUpIcon className="h-4 w-4" />
                        </button>
                      </Allow>
                      <Allow to="update" module="rooms">
                        <button
                          type="button"
                          title="Move down"
                          disabled={index === displayedGroups.length - 1 || movingKey !== null}
                          onClick={() => moveRoom(group.key, 1)}
                          className="border-l border-gray-300 px-1.5 py-1 text-gray-500 hover:bg-gray-50 disabled:opacity-25"
                        >
                          <ArrowDownIcon className="h-4 w-4" />
                        </button>
                      </Allow>
                    </div>
                  )}
                  <button onClick={() => handleViewGroup(group)} className="text-primary-600 hover:text-primary-800">
                    <EyeIcon className="h-5 w-5" />
                  </button>
                  <Allow to="update" module="rooms">
                    <button onClick={() => openEditModal(group)} className="text-blue-600 hover:text-blue-800">
                      <PencilIcon className="h-5 w-5" />
                    </button>
                  </Allow>
                  <Allow to="delete" module="rooms">
                    <button onClick={() => handleDeleteGroup(group)} className="text-red-600 hover:text-red-800">
                      <TrashIcon className="h-5 w-5" />
                    </button>
                  </Allow>
                </div>
              </div>
            </div>
          ))}
          {displayedGroups.length === 0 && (
            <div className="col-span-full rounded-md bg-white p-6 text-sm text-gray-600 shadow">No rooms found with current filters.</div>
          )}
        </div>
      )}

      {showRoomForm && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-10 mx-auto p-5 border w-11/12 md:w-3/4 lg:w-2/3 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-gray-900">{editingGroup ? 'Edit Room' : 'Add New Room'}</h3>
                <button onClick={closeRoomForm} className="text-gray-400 hover:text-gray-600">
                  x
                </button>
              </div>

              {formError && (
                <div className="mb-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 whitespace-pre-line">{formError}</div>
              )}

              <form className="space-y-4" onSubmit={handleFormSubmit}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Hotel</label>
                    <select
                      required
                      value={formData.hotelId}
                      onChange={(e) => setFormData((prev) => ({ ...prev, hotelId: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="">Select Hotel</option>
                      {hotels.map((hotel) => (
                        <option key={hotel.id} value={hotel.id}>
                          {hotel.name} ({hotel.location}, {hotel.country})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Room Name</label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="Enter room name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Room Code</label>
                    <input
                      type="text"
                      required
                      value={formData.roomNumber}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, roomNumber: e.target.value.toUpperCase() }))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="e.g. KNG01"
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      Letters and numbers only, stored in capitals. RateTiger receives this as
                      the room type code, exactly as shown here.
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Capacity</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={formData.capacity}
                      onChange={(e) => setFormData((prev) => ({ ...prev, capacity: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="Number of guests"
                    />
                    <p className="mt-1 text-xs text-gray-500">How many guests fit in one room.</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Total Rooms</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={formData.totalRooms}
                      onChange={(e) => setFormData((prev) => ({ ...prev, totalRooms: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="e.g. 25"
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      How many rooms of this code the property has. Applies to every rate plan on
                      this room code. This is the property&apos;s total, not how many are free on a
                      given date.
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Bed Type</label>
                    <input
                      type="text"
                      required
                      value={formData.bedType}
                      onChange={(e) => setFormData((prev) => ({ ...prev, bedType: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="e.g., 1 King Bed"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Size</label>
                    <input
                      type="text"
                      required
                      value={formData.size}
                      onChange={(e) => setFormData((prev) => ({ ...prev, size: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="e.g., 25 sqm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                    <select
                      value={formData.status === 'OCCUPIED' ? 'AVAILABLE' : formData.status}
                      onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value as RoomStatus }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>
                          {statusLabels[status]}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      A switch you control, for taking this room off sale yourself. It is not how
                      the site knows a night is sold out — that is counted per night from the
                      bookings against Total Rooms, and shown in Rates &amp; Availability.
                      Applies to every rate plan on this room code.
                    </p>
                  </div>
                </div>

                {/* Pricing Section */}
                <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h4 className="text-sm font-semibold text-orange-800">Rate Plans & Pricing</h4>
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-gray-600 font-medium">Discount %</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={formData.discount}
                        onChange={(e) => setFormData((prev) => ({ ...prev, discount: e.target.value }))}
                        className="w-16 px-2 py-1 text-sm border border-orange-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 font-bold text-orange-700"
                      />
                      <span className="text-xs text-gray-500">% discount for Luxotel rate</span>
                    </div>
                  </div>

                  {/* Once RateTiger publishes prices, the rates below stop being
                      the price on most nights. Saying so here is the difference
                      between a setting that looks broken and one that is
                      understood. */}
                  <div className="mb-4 rounded-md bg-white/70 border border-orange-200 px-3 py-2 text-xs text-gray-600 leading-relaxed">
                    <span className="font-semibold text-orange-800">RateTiger owns the price.</span>{' '}
                    The rates below apply only on nights RateTiger has not priced. On every other
                    night their rate is what the site sells at — see{' '}
                    <a href="/dashboard/rates" className="underline font-medium text-orange-800">
                      Rates &amp; Availability
                    </a>{' '}
                    for what they have published. The <span className="font-semibold">discount</span>{' '}
                    above is entirely yours: it is applied on top of whichever price applies, and is
                    never sent to RateTiger.
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="bg-orange-100 text-xs">
                          <th className="px-2 py-2 w-8" />
                          <th className="px-2 py-2 text-center font-bold text-orange-800 w-14">Code</th>
                          <th className="px-2 py-2 text-left font-semibold text-gray-700">Rate Plan</th>
                          <th className="px-2 py-2 text-center font-semibold text-orange-700 w-36">Public Rate (JOD)</th>
                          <th className="px-2 py-2 text-center font-semibold text-gray-600 w-32">Luxotel Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allRatePlans.map((plan) => {
                          const isSelected = formData.selectedRatePlans.includes(plan.key)
                          const luxPrice = formData.ratePlanPrices[plan.key] || ''
                          const discountFactor = 1 - Number(formData.discount || 10) / 100
                          const luxotelRate =
                            luxPrice && Number(luxPrice) > 0
                              ? String(Math.round(Number(luxPrice) * discountFactor))
                              : null
                          return (
                            <tr key={plan.key} className={isSelected ? 'bg-orange-50' : 'hover:bg-gray-50'}>
                              <td className="px-2 py-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setFormData((prev) => ({
                                        ...prev,
                                        selectedRatePlans: [...prev.selectedRatePlans, plan.key],
                                        ratePlanPrices: {
                                          ...prev.ratePlanPrices,
                                          [plan.key]: String(DEFAULT_PLAN_PRICE),
                                        },
                                      }))
                                    } else {
                                      setFormData((prev) => ({
                                        ...prev,
                                        selectedRatePlans: prev.selectedRatePlans.filter((p) => p !== plan.key),
                                      }))
                                    }
                                  }}
                                  className="w-4 h-4 accent-orange-600 cursor-pointer"
                                />
                              </td>
                              <td className="px-2 py-2 text-center font-mono font-bold text-orange-700 text-xs tracking-wider">
                                {plan.code}
                              </td>
                              <td className="px-2 py-2 text-gray-800">{plan.label}</td>
                              <td className="px-2 py-2">
                                {isSelected ? (
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    required
                                    value={luxPrice}
                                    onChange={(e) =>
                                      setFormData((prev) => ({
                                        ...prev,
                                        ratePlanPrices: { ...prev.ratePlanPrices, [plan.key]: e.target.value },
                                      }))
                                    }
                                    className="w-full px-2 py-1 text-sm border border-orange-300 rounded-md bg-white font-bold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-400"
                                    placeholder={String(DEFAULT_PLAN_PRICE)}
                                  />
                                ) : (
                                  <span className="text-gray-300 text-xs pl-2">—</span>
                                )}
                              </td>
                              <td className="px-2 py-2 text-center text-sm text-gray-600">
                                {isSelected && luxotelRate ? `JOD ${luxotelRate}` : <span className="text-gray-300 text-xs">—</span>}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                    {editingGroup ? (
                      <p className="mt-2 text-xs text-gray-400">
                        Check plans to add them, uncheck to remove them. Existing plans will be updated with new prices.
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-gray-400">
                        Check all rate plans for this room. Each checked plan creates a separate entry in the database.
                      </p>
                    )}
                  </div>
                </div>

                {editingGroup && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                    Changing the room code changes it on RateTiger&apos;s side too. If this room is
                    already mapped there, tell them before you save.
                  </p>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                    placeholder="Room description"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Amenities</label>
                  <input
                    type="text"
                    value={formData.amenities}
                    onChange={(e) => setFormData((prev) => ({ ...prev, amenities: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                    placeholder="Enter amenities separated by commas"
                  />
                </div>

                <div>
                  <ImageListField
                    label="Room Images"
                    hint="Upload new ones or take any already in the library; hover a photo to remove it."
                    value={existingImages}
                    onChange={setExistingImages}
                  />
                </div>

                {/* The room's page in Google. Last, under the pictures,
                    because it is about the page rather than the room. */}
                <div className="border-t border-gray-200 pt-4">
                  <SeoFields
                    value={formData.seo}
                    onChange={(patch) => setFormData((prev) => ({ ...prev, seo: { ...prev.seo, ...patch } }))}
                    url={`${SITE_URL}/hotels/${hotelSlugOf(formData.hotelId)}/rooms/${roomPathSlug(formData.name)}`}
                    fallbackTitle={formData.name || 'Room'}
                    fallbackDescription={formData.description}
                  />
                </div>

                <div className="flex justify-end space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={closeRoomForm}
                    className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                    disabled={formLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed"
                    disabled={formLoading}
                  >
                    {formLoading ? 'Saving...' : editingGroup ? 'Update Room' : 'Add Room'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showRoomDetails && selectedGroup && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-3/4 lg:w-1/2 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-gray-900">Room Details — {selectedGroup.name}</h3>
                <button onClick={() => setShowRoomDetails(false)} className="text-gray-400 hover:text-gray-600">
                  x
                </button>
              </div>

              <div className="space-y-4">
                <img
                  src={selectedGroup.images[0] ? getApiAssetUrl(selectedGroup.images[0]) : DEFAULT_IMAGE}
                  alt={selectedGroup.name}
                  className="w-full h-64 object-cover rounded-lg"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-medium text-gray-900 mb-2">Basic Information</h4>
                    <div className="space-y-1 text-sm">
                      <p><span className="font-medium">Room Number:</span> {selectedGroup.roomNumber}</p>
                      <p><span className="font-medium">Hotel:</span> {selectedGroup.hotelName || '-'}</p>
                      <p>
                        <span className="font-medium">Location:</span>{' '}
                        {selectedGroup.locationName || '-'}, {selectedGroup.countryName || '-'}
                      </p>
                      <p><span className="font-medium">Capacity:</span> {selectedGroup.capacity} guests</p>
                      <p>
                        <span className="font-medium">Total Rooms:</span>{' '}
                        {selectedGroup.totalRooms == null
                          ? <span className="text-amber-600">not set</span>
                          : selectedGroup.totalRooms}
                      </p>
                      <p><span className="font-medium">Bed Type:</span> {selectedGroup.bedType}</p>
                      <p><span className="font-medium">Size:</span> {selectedGroup.size}</p>
                      <p><span className="font-medium">Status:</span> {statusLabels[selectedGroup.status]}</p>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-medium text-gray-900 mb-2">Rate Plans</h4>
                    <div className="space-y-1">
                      {selectedGroup.plans.map((plan) => {
                        const meta = allRatePlans.find((m) => m.key === plan.roomType)
                        const luxotelRate = Math.round(plan.price * (1 - (selectedGroup.discount ?? 0) / 100))
                        return (
                          <div key={plan.roomType} className={`flex items-center justify-between rounded-md px-3 py-2 text-sm ${
                            plan.status === 'AVAILABLE' ? 'bg-orange-50' : 'bg-red-50'
                          }`}>
                            <span className="font-medium text-gray-700">
                              <span className="font-mono text-xs font-bold text-orange-700 mr-2">{meta?.code ?? plan.roomType}</span>
                              {meta?.label ?? plan.roomType}
                              {plan.status !== 'AVAILABLE' && (
                                <span className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase bg-red-100 text-red-800">
                                  {statusLabels[plan.status]} — not on sale
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-xs text-gray-400 line-through">Public: JOD {plan.price}</span>
                              <span className="font-bold text-orange-700">Luxotel: JOD {luxotelRate}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <h4 className="font-medium text-gray-900 mt-4 mb-2">Amenities</h4>
                    <div className="flex flex-wrap gap-2">
                      {selectedGroup.amenities.map((amenity, index) => (
                        <span key={index} className="px-2 py-1 bg-primary-100 text-primary-800 text-xs rounded-full">
                          {amenity}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Description</h4>
                  <p className="text-sm text-gray-600">{selectedGroup.description || 'No description.'}</p>
                </div>
              </div>

              <div className="mt-6 flex justify-end space-x-3">
                <button
                  onClick={() => setShowRoomDetails(false)}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                >
                  Close
                </button>
                <Allow to="update" module="rooms">
                  <button
                    onClick={() => {
                      setShowRoomDetails(false)
                      openEditModal(selectedGroup)
                    }}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                  >
                    Edit Room
                  </button>
                </Allow>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
