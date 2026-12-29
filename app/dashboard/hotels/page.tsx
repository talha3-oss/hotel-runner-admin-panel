'use client'

import { ChangeEvent, FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import TimezonePicker, { clockNow } from '../../../components/TimezonePicker'
import ImageField, { ImageListField } from '../../../components/ImageField'
import {
  MagnifyingGlassIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  EyeIcon,
  BuildingOfficeIcon,
  MapPinIcon,
  StarIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import {
  Umbrella,
  Flower2,
  Mountain,
  Waves,
  Dumbbell,
  UtensilsCrossed,
  Wifi,
  ParkingCircle,
  PawPrint,
  Wine,
  Car,
  Coffee,
  Sparkles,
  Anchor,
  TreePine,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import {
  createHotel,
  deleteHotel,
  fetchHotels,
  fetchLocations,
  getApiAssetUrl,
  Hotel,
  HotelStatus,
  LocationOption,
  updateHotel,
} from '../../../lib/api'
import { SITE_URL } from '../../../lib/siteUrl'
import SeoFields, { PageSeo, EMPTY_SEO, seoFrom } from '../../../components/SeoFields'
import { useConfirm } from '../../../components/ConfirmProvider'
import Allow from '../../../components/Allow'

// TipTap is ~100 KB and only one field in a modal needs it, so it is fetched
// when that field is on screen rather than on the way to this page.
const RichTextEditor = dynamic(() => import('../../../components/RichTextEditor'), {
  ssr: false,
  loading: () => (
    <div className="rounded-lg border border-gray-300 bg-gray-50 px-3 py-6 text-center text-sm text-gray-400">
      Loading editor…
    </div>
  ),
})

type NearbyPlace = { name: string; distance: string }

type Experience = { icon: string; label: string }

// Shown on the hotel page where the star rating used to be. The value is
// what is saved to the hotel and must match the map the site renders with
// (Front-end-luxotel/app/hotels/[slug]/page.tsx) -- adding an icon here only
// is a dropdown option nobody's page can draw.
const EXPERIENCE_ICONS: { value: string; label: string; Icon: LucideIcon }[] = [
  { value: 'Umbrella', label: 'Beach', Icon: Umbrella },
  { value: 'Flower2', label: 'Spa', Icon: Flower2 },
  { value: 'Mountain', label: 'Desert', Icon: Mountain },
  { value: 'Waves', label: 'Pool / Sea', Icon: Waves },
  { value: 'Sun', label: 'Sunny', Icon: Sun },
  { value: 'Dumbbell', label: 'Gym', Icon: Dumbbell },
  { value: 'UtensilsCrossed', label: 'Dining', Icon: UtensilsCrossed },
  { value: 'Wine', label: 'Bar', Icon: Wine },
  { value: 'Coffee', label: 'Cafe', Icon: Coffee },
  { value: 'Wifi', label: 'Free Wifi', Icon: Wifi },
  { value: 'ParkingCircle', label: 'Parking', Icon: ParkingCircle },
  { value: 'Car', label: 'Valet', Icon: Car },
  { value: 'PawPrint', label: 'Pet Friendly', Icon: PawPrint },
  { value: 'Anchor', label: 'Diving / Marina', Icon: Anchor },
  { value: 'TreePine', label: 'Nature', Icon: TreePine },
  { value: 'Sparkles', label: 'Wellness', Icon: Sparkles },
]

type HotelForm = {
  id: string
  propertyId: string
  rateTigerHotelCode: string
  rateTigerReservationCode: string
  name: string
  slug: string
  locationId: string
  address: string
  mapUrl: string
  phone: string
  email: string
  status: HotelStatus
  rating: string
  amenities: string[]
  experiences: Experience[]
  image: string
  heroImage: string
  galleryImages: string
  shortDescription: string
  description: string
  nearbyPlaces: NearbyPlace[]
  bookingDefaultArrivalDate: string
  bookingDefaultNights: string
  bookingDefaultAdults: string
  saleText: string
  aboutTitle: string
  roomsTitle: string
  roomsDescription: string
  diningTitle: string
  diningSubtitle: string
  diningDescription: string
  diningImage: string
  diningButtonLabel: string
  diningButtonLink: string
  diningButtonEnabled: boolean
  businessTitle: string
  businessSubtitle: string
  businessDescription: string
  businessImage: string
  businessButtonLabel: string
  businessButtonLink: string
  businessButtonEnabled: boolean
  accessibilityText: string
  accessibilityImage: string
  bookDirectTitle: string
  bookDirectSubtitle: string
  childrenAllowed: boolean
  childrenPrice: string
  adultMinAge: string
  allowOlderChildren: boolean
  maxAdultsPerRoom: string
  maxUnderSixPerRoom: string
  maxOlderChildrenPerRoom: string
  maxPersonsPerRoom: string
  olderChildTakesAdultPlace: boolean
  olderChildNeedsAdultPlace: boolean
  onlyRoomsThatFit: boolean
  seo: PageSeo
  limitRoomsPerBooking: boolean
  maxRoomsPerBooking: string
  bulkBookingMessage: string
  checkInTime: string
  checkOutTime: string
  timezone: string
  reviewUrl: string
  emailInstructionOn: boolean
  emailInstruction: string
  textSizes: Record<TextSizeKey, TextSizeRow>
}

/** The parts of a hotel page whose text sizes an admin can set, with the size
 *  each one is written at. The written size is the placeholder, so an empty box
 *  says what it will look like rather than nothing at all -- and an empty box
 *  really does leave that part exactly as it is.
 *
 *  The keys are the ones the hotel page reads
 *  (Front-end-luxotel/lib/sectionStyle.ts, HOTEL_TEXT_PARTS); a key invented
 *  here would simply be ignored there. */
const TEXT_SIZE_PARTS = [
  { key: 'hero', label: 'Hero', hint: 'The hotel name over the big picture, and the sale line above it', heading: 72, body: 14 },
  { key: 'about', label: 'About section', hint: 'The About title and the description under it', heading: 48, body: 20 },
  { key: 'details', label: 'Hotel Details card', hint: 'The sentence at the top of the card, and the details under it', heading: 36, body: 16 },
  { key: 'rooms', label: 'Rooms section', hint: 'The rooms title and its introduction', heading: 60, body: 18 },
  { key: 'bookDirect', label: 'Book Direct band', hint: 'The title and the line under it', heading: 60, body: 18 },
  { key: 'dining', label: 'Dining section', hint: 'The title, the bold subtitle and the description', heading: 60, body: 18 },
  { key: 'business', label: 'Business & Events section', hint: 'The title, the bold subtitle and the description', heading: 60, body: 18 },
  { key: 'accessibility', label: 'Accessibility line', hint: 'The statement at the bottom of the page', heading: 30, body: 30 },
] as const

type TextSizeKey = (typeof TEXT_SIZE_PARTS)[number]['key']

/** Held as strings, because empty is a real answer here: it means "leave this
 *  part the size it was written at". */
type TextSizeRow = { headingSize: string; headingWeight: string; bodySize: string }

const EMPTY_TEXT_SIZES = Object.fromEntries(
  TEXT_SIZE_PARTS.map((part) => [part.key, { headingSize: '', headingWeight: '', bodySize: '' }]),
) as Record<TextSizeKey, TextSizeRow>

const readTextSizes = (raw: unknown): Record<TextSizeKey, TextSizeRow> => {
  const box = asRecord(raw) || {}
  const numText = (value: unknown) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? String(Math.round(Number(value))) : '')
  return Object.fromEntries(
    TEXT_SIZE_PARTS.map((part) => {
      const row = asRecord(box[part.key]) || {}
      return [part.key, {
        headingSize: numText(row.headingSize),
        headingWeight: numText(row.headingWeight),
        bodySize: numText(row.bodySize),
      }]
    }),
  ) as Record<TextSizeKey, TextSizeRow>
}

/** Only the boxes somebody filled in are sent. A part with all three empty is
 *  left out of the saved object entirely. */
const textSizesPayload = (rows: Record<TextSizeKey, TextSizeRow>) => {
  const out: Record<string, Record<string, number>> = {}
  for (const part of TEXT_SIZE_PARTS) {
    const row = rows[part.key]
    const one: Record<string, number> = {}
    const take = (key: 'headingSize' | 'headingWeight' | 'bodySize', lo: number, hi: number) => {
      const n = Number(row?.[key])
      if (row?.[key] !== '' && Number.isFinite(n)) one[key] = Math.min(hi, Math.max(lo, Math.round(n)))
    }
    take('headingSize', 16, 120)
    take('headingWeight', 100, 900)
    take('bodySize', 12, 40)
    if (Object.keys(one).length) out[part.key] = one
  }
  return Object.keys(out).length ? out : null
}

/** Mirrors the backend's rule so the preview under the field is the address
 *  that will actually be saved, not a guess at it. */
function slugPreview(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

const EMPTY_HOTEL: HotelForm = {
  id: '',
  propertyId: '',
  rateTigerHotelCode: '',
  rateTigerReservationCode: '',
  name: '',
  slug: '',
  locationId: '',
  address: '',
  mapUrl: '',
  phone: '',
  email: '',
  status: 'ACTIVE',
  rating: '',
  amenities: [],
  experiences: [],
  image: '',
  heroImage: '',
  galleryImages: '',
  shortDescription: '',
  description: '',
  nearbyPlaces: [],
  bookingDefaultArrivalDate: '',
  bookingDefaultNights: '1',
  bookingDefaultAdults: '2',
  saleText: '',
  aboutTitle: '',
  roomsTitle: '',
  roomsDescription: '',
  diningTitle: '',
  diningSubtitle: '',
  diningDescription: '',
  diningImage: '',
  diningButtonLabel: '',
  diningButtonLink: '',
  diningButtonEnabled: true,
  businessTitle: '',
  businessSubtitle: '',
  businessDescription: '',
  businessImage: '',
  businessButtonLabel: '',
  businessButtonLink: '',
  businessButtonEnabled: true,
  accessibilityText: '',
  accessibilityImage: '',
  bookDirectTitle: '',
  bookDirectSubtitle: '',
  childrenAllowed: true,
  childrenPrice: '0',
  adultMinAge: '13',
  allowOlderChildren: true,
  maxAdultsPerRoom: '2',
  maxUnderSixPerRoom: '2',
  maxOlderChildrenPerRoom: '2',
  maxPersonsPerRoom: '3',
  olderChildTakesAdultPlace: true,
  olderChildNeedsAdultPlace: false,
  onlyRoomsThatFit: false,
  seo: EMPTY_SEO,
  limitRoomsPerBooking: false,
  maxRoomsPerBooking: '5',
  bulkBookingMessage: '',
  checkInTime: '15:00',
  checkOutTime: '12:00',
  timezone: 'Asia/Amman',
  reviewUrl: '',
  emailInstructionOn: false,
  emailInstruction: '',
  textSizes: EMPTY_TEXT_SIZES,
}

const parseCsv = (value: string) =>
  value.split(',').map((item) => item.trim()).filter(Boolean)

const toTitleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).toLowerCase()

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

const getHotelImage = (hotel: Hotel) => getApiAssetUrl(hotel.image || hotel.heroImage || hotel.galleryImages[0])

const parseBookingDefaults = (raw: unknown) => {
  const rec = asRecord(raw)
  return {
    arrivalDate: typeof rec?.arrivalDate === 'string' ? rec.arrivalDate : '',
    nights: rec?.nights != null ? String(rec.nights) : '1',
    adults: rec?.adults != null ? String(rec.adults) : '2',
  }
}

const parseNearbyPlaces = (raw: unknown): NearbyPlace[] => {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const r = item as Record<string, unknown>
      const name = typeof r.name === 'string' ? r.name.trim() : ''
      const distance = typeof r.distance === 'string' ? r.distance.trim() : ''
      if (!name) return null
      return { name, distance }
    })
    .filter((p): p is NearbyPlace => p !== null)
}

const parseExperiences = (raw: unknown): Experience[] => {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const r = item as Record<string, unknown>
      const icon = typeof r.icon === 'string' ? r.icon.trim() : ''
      const label = typeof r.label === 'string' ? r.label.trim() : ''
      if (!icon || !label) return null
      return { icon, label }
    })
    .filter((e): e is Experience => e !== null)
}

/** Every room layout the occupancy settings allow, and what each one costs.
 *
 *  The client set these rules out as a table of nine room layouts rather than
 *  as four numbers, and checking four numbers against that table by hand is
 *  how a setting gets changed to something nobody meant. This reads the boxes
 *  as they stand and lists what a guest may book, so the person changing them
 *  can see the answer instead of deriving it. */
function RoomOccupancyPreview({
  maxAdults, maxUnderSix, maxOlder, maxPersons, freePlace, needsPlace, adultMinAge,
}: {
  maxAdults: number
  maxUnderSix: number
  maxOlder: number
  maxPersons: number
  freePlace: boolean
  needsPlace: boolean
  adultMinAge: number
}) {
  const rows: { people: string; charged: number }[] = []
  // At least one adult in a room, or nobody is staying in it.
  for (let adults = 1; adults <= maxAdults; adults += 1) {
    for (let under6 = 0; under6 <= maxUnderSix; under6 += 1) {
      // Where an older child needs a place no adult is using, the room runs
      // out of them before it runs out of the count above: four adults in a
      // room that holds four leave nowhere for a child of 6-12 to sleep.
      const olderHere = needsPlace ? Math.min(maxOlder, Math.max(0, maxAdults - adults)) : maxOlder
      for (let older = 0; older <= olderHere; older += 1) {
        if (adults + under6 + older > maxPersons) continue
        const parts = [`${adults} adult${adults === 1 ? '' : 's'}`]
        if (under6) parts.push(`${under6} under 6`)
        if (older) parts.push(`${older} aged 6–${adultMinAge - 1}`)
        rows.push({
          people: parts.join(' + '),
          // The same arithmetic the server does: an older child takes a place
          // no adult is using, and pays once the adults have filled the room.
          charged: freePlace ? Math.max(0, older - (maxAdults - adults)) : older,
        })
      }
    }
  }

  return (
    <div className="rounded-md border border-gray-200 bg-gray-50 p-4">
      <p className="text-sm font-semibold text-gray-700">What a guest may book, as set above</p>
      <p className="mt-0.5 text-xs text-gray-400">
        {rows.length} layout{rows.length === 1 ? '' : 's'}. Anything else means a second room.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-1 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.people} className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-gray-700">{row.people}</span>
            <span className={row.charged > 0 ? 'whitespace-nowrap text-gray-700' : 'whitespace-nowrap text-green-600'}>
              {row.charged === 0
                ? 'room only'
                : `room + ${row.charged} child${row.charged === 1 ? '' : 'ren'}`}
            </span>
          </div>
        ))}
      </div>
      {rows.length === 0 && (
        <p className="mt-2 text-xs text-amber-600">
          These numbers allow nothing at all — check the ceiling against the counts above it.
        </p>
      )}
    </div>
  )
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="col-span-2 border-t border-gray-200 pt-5 mt-2">
      <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">{children}</h4>
    </div>
  )
}

export default function HotelsPage() {
  const askConfirm = useConfirm()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [hotels, setHotels] = useState<Hotel[]>([])
  const [locations, setLocations] = useState<LocationOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selectedHotel, setSelectedHotel] = useState<Hotel | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  const [showHotelModal, setShowHotelModal] = useState(false)
  const [hotelForm, setHotelForm] = useState<HotelForm>(EMPTY_HOTEL)
  const [newAmenity, setNewAmenity] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const loadData = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) {
      setError('Admin token not found. Please login again.')
      setLoading(false)
      return
    }
    try {
      setError('')
      const [hotelsResult, locationsResult] = await Promise.all([
        fetchHotels(token, searchTerm),
        fetchLocations(token),
      ])
      if (!hotelsResult.success) throw new Error(hotelsResult.message || 'Failed to load hotels.')
      if (!locationsResult.success) throw new Error(locationsResult.message || 'Failed to load locations.')
      setHotels(hotelsResult.hotels || [])
      setLocations(locationsResult.locations || [])
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to server.')
    } finally {
      setLoading(false)
    }
  }, [searchTerm])

  useEffect(() => { loadData() }, [loadData])

  const existingGalleryImages = useMemo(
    () => parseCsv(hotelForm.galleryImages).filter(Boolean),
    [hotelForm.galleryImages]
  )

  const filteredHotels = useMemo(() => {
    return hotels.filter((hotel) => {
      const matchesSearch =
        hotel.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        hotel.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
        hotel.country.toLowerCase().includes(searchTerm.toLowerCase())
      const matchesStatus = statusFilter === 'all' || hotel.status.toLowerCase() === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [hotels, searchTerm, statusFilter])

  const totalRooms = useMemo(() => hotels.reduce((sum, h) => sum + h.rooms, 0), [hotels])
  const averageRating = useMemo(() => {
    const rated = hotels.filter((h) => typeof h.rating === 'number')
    if (!rated.length) return '0.0'
    return (rated.reduce((sum, h) => sum + (h.rating || 0), 0) / rated.length).toFixed(1)
  }, [hotels])

  const resetImageState = () => {
  }

  const openAddHotel = () => {
    setHotelForm({ ...EMPTY_HOTEL, locationId: locations[0]?.id || '' })
    setNewAmenity('')
    setFormError('')
    resetImageState()
    setShowHotelModal(true)
  }

  const openEditHotel = (hotel: Hotel) => {
    const detailContent = asRecord(hotel.detailContent)
    const defaults = parseBookingDefaults(hotel.bookingDefaults)
    setHotelForm({
      id: hotel.id,
      propertyId: hotel.propertyId || '',
      rateTigerHotelCode: hotel.rateTigerHotelCode || '',
      rateTigerReservationCode: hotel.rateTigerReservationCode || '',
      name: hotel.name,
      slug: hotel.slug || '',
      locationId: hotel.locationId,
      address: hotel.address || '',
      mapUrl: hotel.mapUrl || '',
      phone: hotel.phone || '',
      email: hotel.email || '',
      status: hotel.status,
      rating: hotel.rating != null ? String(hotel.rating) : '',
      amenities: hotel.amenities || [],
      experiences: parseExperiences(hotel.experiences),
      image: hotel.image || '',
      heroImage: hotel.heroImage || '',
      galleryImages: hotel.galleryImages.join(', '),
      shortDescription: hotel.shortDescription || '',
      description: hotel.description || '',
      nearbyPlaces: parseNearbyPlaces(hotel.nearbyPlaces),
      bookingDefaultArrivalDate: defaults.arrivalDate,
      bookingDefaultNights: defaults.nights,
      bookingDefaultAdults: defaults.adults,
      saleText: typeof detailContent?.saleText === 'string' ? detailContent.saleText : '',
      aboutTitle: typeof detailContent?.aboutTitle === 'string' ? detailContent.aboutTitle : '',
      roomsTitle: typeof detailContent?.roomsTitle === 'string' ? detailContent.roomsTitle : '',
      roomsDescription: typeof detailContent?.roomsDescription === 'string' ? detailContent.roomsDescription : '',
      diningTitle: typeof detailContent?.diningTitle === 'string' ? detailContent.diningTitle : '',
      diningSubtitle: typeof detailContent?.diningSubtitle === 'string' ? detailContent.diningSubtitle : '',
      diningDescription: typeof detailContent?.diningDescription === 'string' ? detailContent.diningDescription : '',
      diningImage: typeof detailContent?.diningImage === 'string' ? detailContent.diningImage : '',
      diningButtonLabel: typeof detailContent?.diningButtonLabel === 'string' ? detailContent.diningButtonLabel : '',
      diningButtonLink: typeof detailContent?.diningButtonLink === 'string' ? detailContent.diningButtonLink : '',
      // Absent means a hotel saved before this existed, which had the button.
      diningButtonEnabled: detailContent?.diningButtonEnabled !== false,
      businessTitle: typeof detailContent?.businessTitle === 'string' ? detailContent.businessTitle : '',
      businessSubtitle: typeof detailContent?.businessSubtitle === 'string' ? detailContent.businessSubtitle : '',
      businessDescription: typeof detailContent?.businessDescription === 'string' ? detailContent.businessDescription : '',
      businessImage: typeof detailContent?.businessImage === 'string' ? detailContent.businessImage : '',
      businessButtonLabel: typeof detailContent?.businessButtonLabel === 'string' ? detailContent.businessButtonLabel : '',
      businessButtonLink: typeof detailContent?.businessButtonLink === 'string' ? detailContent.businessButtonLink : '',
      businessButtonEnabled: detailContent?.businessButtonEnabled !== false,
      accessibilityText: typeof detailContent?.accessibilityText === 'string' ? detailContent.accessibilityText : '',
      accessibilityImage: typeof detailContent?.accessibilityImage === 'string' ? detailContent.accessibilityImage : '',
      bookDirectTitle: typeof detailContent?.bookDirectTitle === 'string' ? detailContent.bookDirectTitle : '',
      bookDirectSubtitle: typeof detailContent?.bookDirectSubtitle === 'string' ? detailContent.bookDirectSubtitle : '',
      textSizes: readTextSizes(detailContent?.textSizes),
      childrenAllowed: hotel.childrenAllowed !== false,
      childrenPrice: String(hotel.childrenPrice ?? 0),
      adultMinAge: String(hotel.adultMinAge ?? 13),
      allowOlderChildren: hotel.allowOlderChildren !== false,
      maxAdultsPerRoom: String(hotel.maxAdultsPerRoom ?? 2),
      maxUnderSixPerRoom: String(hotel.maxUnderSixPerRoom ?? 2),
      maxOlderChildrenPerRoom: String(hotel.maxOlderChildrenPerRoom ?? 2),
      maxPersonsPerRoom: String(hotel.maxPersonsPerRoom ?? 3),
      olderChildTakesAdultPlace: hotel.olderChildTakesAdultPlace !== false,
      olderChildNeedsAdultPlace: hotel.olderChildNeedsAdultPlace === true,
      onlyRoomsThatFit: hotel.onlyRoomsThatFit === true,
      seo: seoFrom(hotel),
      // Null is the switch off. The number box keeps 5 behind it so turning
      // the switch on offers something sensible rather than an empty field.
      limitRoomsPerBooking: Number(hotel.maxRoomsPerBooking) >= 1,
      maxRoomsPerBooking: String(hotel.maxRoomsPerBooking ?? 5),
      bulkBookingMessage: hotel.bulkBookingMessage ?? '',
      checkInTime: hotel.checkInTime || '15:00',
      checkOutTime: hotel.checkOutTime || '12:00',
      timezone: hotel.timezone || 'Asia/Amman',
      reviewUrl: hotel.reviewUrl ?? '',
      emailInstructionOn: hotel.emailInstructionOn === true,
      emailInstruction: hotel.emailInstruction ?? '',
    })
    setNewAmenity('')
    setFormError('')
    setShowHotelModal(true)
  }

  const addAmenity = () => {
    const val = newAmenity.trim()
    if (!val || hotelForm.amenities.includes(val)) { setNewAmenity(''); return }
    setHotelForm((prev) => ({ ...prev, amenities: [...prev.amenities, val] }))
    setNewAmenity('')
  }

  const removeAmenity = (amenity: string) => {
    setHotelForm((prev) => ({ ...prev, amenities: prev.amenities.filter((a) => a !== amenity) }))
  }

  const addNearbyPlace = () => {
    setHotelForm((prev) => ({ ...prev, nearbyPlaces: [...prev.nearbyPlaces, { name: '', distance: '' }] }))
  }

  const updateNearbyPlace = (index: number, field: keyof NearbyPlace, value: string) => {
    setHotelForm((prev) => {
      const updated = [...prev.nearbyPlaces]
      updated[index] = { ...updated[index], [field]: value }
      return { ...prev, nearbyPlaces: updated }
    })
  }

  const removeNearbyPlace = (index: number) => {
    setHotelForm((prev) => ({ ...prev, nearbyPlaces: prev.nearbyPlaces.filter((_, i) => i !== index) }))
  }

  const addExperience = () => {
    setHotelForm((prev) => ({
      ...prev,
      experiences: [...prev.experiences, { icon: EXPERIENCE_ICONS[0].value, label: '' }],
    }))
  }

  const updateExperience = (index: number, field: keyof Experience, value: string) => {
    setHotelForm((prev) => {
      const updated = [...prev.experiences]
      updated[index] = { ...updated[index], [field]: value }
      return { ...prev, experiences: updated }
    })
  }

  const removeExperience = (index: number) => {
    setHotelForm((prev) => ({ ...prev, experiences: prev.experiences.filter((_, i) => i !== index) }))
  }

  const submitHotel = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return

    setSaving(true)
    setFormError('')
    try {
      // Every picture is already on the server: ImageField uploads it, or the
      // library hands back a path, at the moment it is picked. Save only has
      // paths to pass on.
      const primaryImagePath = hotelForm.image.trim()
      const heroImagePath = hotelForm.heroImage.trim()
      const galleryImagePaths = parseCsv(hotelForm.galleryImages)
      const diningImagePath = hotelForm.diningImage.trim()
      const businessImagePath = hotelForm.businessImage.trim()
      const accessibilityImagePath = hotelForm.accessibilityImage.trim()

      const nearbyPlaces = hotelForm.nearbyPlaces.filter((p) => p.name.trim())
      const experiences = hotelForm.experiences.filter((e) => e.label.trim())

      const bookingDefaults = (() => {
        const d = hotelForm.bookingDefaultArrivalDate.trim()
        const n = hotelForm.bookingDefaultNights.trim()
        const a = hotelForm.bookingDefaultAdults.trim()
        if (!d && !n && !a) return undefined
        return { arrivalDate: d || undefined, nights: n ? Number(n) : undefined, adults: a ? Number(a) : undefined }
      })()

      const payload = {
        name: hotelForm.name.trim(),
        slug: hotelForm.slug.trim(),
        rateTigerHotelCode: hotelForm.rateTigerHotelCode.trim(),
        rateTigerReservationCode: hotelForm.rateTigerReservationCode.trim(),
        locationId: hotelForm.locationId,
        address: hotelForm.address.trim(),
        mapUrl: hotelForm.mapUrl.trim(),
        phone: hotelForm.phone.trim(),
        email: hotelForm.email.trim(),
        status: hotelForm.status,
        rating: hotelForm.rating ? Number(hotelForm.rating) : undefined,
        experiences,
        amenities: hotelForm.amenities,
        image: primaryImagePath,
        heroImage: heroImagePath,
        galleryImages: galleryImagePaths,
        shortDescription: hotelForm.shortDescription.trim(),
        description: hotelForm.description.trim(),
        nearbyPlaces,
        bookingDefaults,
        detailContent: {
          saleText: hotelForm.saleText.trim() || null,
          aboutTitle: hotelForm.aboutTitle.trim() || null,
          roomsTitle: hotelForm.roomsTitle.trim() || null,
          roomsDescription: hotelForm.roomsDescription.trim() || null,
          diningTitle: hotelForm.diningTitle.trim() || null,
          diningSubtitle: hotelForm.diningSubtitle.trim() || null,
          diningDescription: hotelForm.diningDescription.trim() || null,
          diningImage: diningImagePath || null,
          diningButtonLabel: hotelForm.diningButtonLabel.trim() || null,
          diningButtonLink: hotelForm.diningButtonLink.trim() || null,
          diningButtonEnabled: hotelForm.diningButtonEnabled,
          businessTitle: hotelForm.businessTitle.trim() || null,
          businessSubtitle: hotelForm.businessSubtitle.trim() || null,
          businessDescription: hotelForm.businessDescription.trim() || null,
          businessImage: businessImagePath || null,
          businessButtonLabel: hotelForm.businessButtonLabel.trim() || null,
          businessButtonLink: hotelForm.businessButtonLink.trim() || null,
          businessButtonEnabled: hotelForm.businessButtonEnabled,
          accessibilityText: hotelForm.accessibilityText.trim() || null,
          accessibilityImage: accessibilityImagePath || null,
          bookDirectTitle: hotelForm.bookDirectTitle.trim() || null,
          bookDirectSubtitle: hotelForm.bookDirectSubtitle.trim() || null,
          textSizes: textSizesPayload(hotelForm.textSizes),
        },
        childrenAllowed: hotelForm.childrenAllowed,
        childrenPrice: Number(hotelForm.childrenPrice) || 0,
        adultMinAge: Number(hotelForm.adultMinAge) || 13,
        allowOlderChildren: hotelForm.allowOlderChildren,
        maxAdultsPerRoom: Number(hotelForm.maxAdultsPerRoom) || 2,
        // Zero is a real answer here -- a property may take no children of an
        // age at all -- so an empty box falls back to 0, not to 1.
        maxUnderSixPerRoom: Math.max(0, Number(hotelForm.maxUnderSixPerRoom) || 0),
        maxOlderChildrenPerRoom: Math.max(0, Number(hotelForm.maxOlderChildrenPerRoom) || 0),
        maxPersonsPerRoom: Number(hotelForm.maxPersonsPerRoom) || 3,
        olderChildTakesAdultPlace: hotelForm.olderChildTakesAdultPlace,
        olderChildNeedsAdultPlace: hotelForm.olderChildNeedsAdultPlace,
        onlyRoomsThatFit: hotelForm.onlyRoomsThatFit,
        ...hotelForm.seo,
        // null, not 0 or "": the backend reads null as "no ceiling", and the
        // number typed while the switch was off must not quietly take effect.
        maxRoomsPerBooking: hotelForm.limitRoomsPerBooking
          ? Math.max(1, Number(hotelForm.maxRoomsPerBooking) || 1)
          : null,
        bulkBookingMessage: hotelForm.bulkBookingMessage.trim() || null,
        checkInTime: hotelForm.checkInTime,
        checkOutTime: hotelForm.checkOutTime,
        timezone: hotelForm.timezone,
        // Null, not "": the thank-you email leaves its button out entirely
        // when there is no page to send anybody to.
        reviewUrl: hotelForm.reviewUrl.trim() || null,
        // Kept even when the switch is off: turning it off should not throw
        // away what was written, so it can be turned back on.
        emailInstructionOn: hotelForm.emailInstructionOn,
        emailInstruction: hotelForm.emailInstruction.trim() || null,
      }

      const result = hotelForm.id
        ? await updateHotel(token, hotelForm.id, payload)
        : await createHotel(token, payload)

      if (!result.success) { setFormError(result.message || 'Failed to save hotel.'); return }

      setShowHotelModal(false)
      resetImageState()
      await loadData()
    } catch {
      setFormError('Unable to connect to server.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteHotel = async (id: string) => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    const ok = await askConfirm({
      title: 'Delete this hotel?',
      lines: ['Its rooms, rates and pages go with it.'],
      warning: 'This cannot be undone.',
      confirmLabel: 'Delete hotel',
    })
    if (!ok) return
    const result = await deleteHotel(token, id)
    if (!result.success) { setError(result.message || 'Failed to delete hotel.'); return }
    await loadData()
  }

  const field = (key: keyof HotelForm) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setHotelForm((prev) => ({ ...prev, [key]: e.target.value }))

  if (loading) return <div className="p-6 text-sm text-gray-600">Loading hotels...</div>

  return (
    <div>
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Hotels Management</h1>
            <p className="mt-1 text-sm text-gray-600">Manage hotel content used across the public website and booking flow</p>
          </div>
          <Allow to="write" module="hotels">
            <button onClick={openAddHotel} className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-md flex items-center">
              <PlusIcon className="h-5 w-5 mr-2" />
              Add Hotel
            </button>
          </Allow>
        </div>
      </div>

      {error && <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <BuildingOfficeIcon className="h-8 w-8 text-primary-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Hotels</p>
              <p className="text-2xl font-bold text-gray-900">{hotels.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center">
              <span className="text-blue-600 font-bold text-sm">R</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Rooms</p>
              <p className="text-2xl font-bold text-gray-900">{totalRooms}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <div className="h-8 w-8 bg-green-100 rounded-full flex items-center justify-center">
              <span className="text-green-600 font-bold text-sm">✓</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Active Hotels</p>
              <p className="text-2xl font-bold text-gray-900">{hotels.filter((h) => h.status === 'ACTIVE').length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <StarIcon className="h-8 w-8 text-yellow-500" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Avg Rating</p>
              <p className="text-2xl font-bold text-gray-900">{averageRating}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white p-4 rounded-lg shadow mb-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <div className="relative">
              <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search hotels by name, city, or country..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <select className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredHotels.map((hotel) => (
          <div key={hotel.id} className="bg-white rounded-lg shadow-md overflow-hidden">
            <div className="relative">
              <img src={getHotelImage(hotel) || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800'} alt={hotel.name} className="w-full h-48 object-cover" />
              <div className="absolute top-2 right-2">
                <span className={`px-2 py-1 text-xs font-semibold rounded-full ${hotel.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : hotel.status === 'MAINTENANCE' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>
                  {toTitleCase(hotel.status)}
                </span>
              </div>
            </div>
            <div className="p-6">
              <div className="flex justify-between items-start mb-2 gap-4">
                <h3 className="text-lg font-semibold text-gray-900">{hotel.name}</h3>
                <div className="flex items-center shrink-0">
                  <StarIcon className="h-4 w-4 text-yellow-400 fill-current" />
                  <span className="ml-1 text-sm text-gray-600">{hotel.rating ?? 'N/A'}</span>
                </div>
              </div>
              <div className="flex items-center text-sm text-gray-600 mb-2">
                <MapPinIcon className="h-4 w-4 mr-1" />
                {hotel.location}, {hotel.country}
              </div>
              <p className="text-sm text-gray-600 mb-3 line-clamp-2">{hotel.shortDescription || hotel.description || 'No description added yet.'}</p>
              <div className="space-y-1 text-sm text-gray-600 mb-3">
                <p><span className="font-medium">Rooms:</span> {hotel.rooms}</p>
                <p><span className="font-medium">Phone:</span> {hotel.phone || 'Not set'}</p>
                <p><span className="font-medium">Email:</span> {hotel.email || 'Not set'}</p>
              </div>
              <div className="flex flex-wrap gap-1 mb-4">
                {hotel.amenities.slice(0, 3).map((amenity) => (
                  <span key={amenity} className="px-2 py-1 bg-primary-100 text-primary-800 text-xs rounded">{amenity}</span>
                ))}
                {hotel.amenities.length > 3 && <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">+{hotel.amenities.length - 3} more</span>}
              </div>
              <div className="flex space-x-2">
                <button onClick={() => { setSelectedHotel(hotel); setShowDetails(true) }} className="text-primary-600 hover:text-primary-800">
                  <EyeIcon className="h-5 w-5" />
                </button>
                <Allow to="update" module="hotels">
                  <button onClick={() => openEditHotel(hotel)} className="text-blue-600 hover:text-blue-800">
                    <PencilIcon className="h-5 w-5" />
                  </button>
                </Allow>
                <Allow to="delete" module="hotels">
                  <button onClick={() => handleDeleteHotel(hotel.id)} className="text-red-600 hover:text-red-800">
                    <TrashIcon className="h-5 w-5" />
                  </button>
                </Allow>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Details Modal */}
      {showDetails && selectedHotel && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-3/4 lg:w-2/3 shadow-lg rounded-md bg-white">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium text-gray-900">Hotel Details — {selectedHotel.name}</h3>
              <button onClick={() => setShowDetails(false)} className="text-gray-400 hover:text-gray-600">×</button>
            </div>
            <div className="space-y-4">
              <img src={getHotelImage(selectedHotel) || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200'} alt={selectedHotel.name} className="w-full h-64 object-cover rounded-lg" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <p><span className="font-medium">Name:</span> {selectedHotel.name}</p>
                  <p><span className="font-medium">Location:</span> {selectedHotel.location}, {selectedHotel.country}</p>
                  <p><span className="font-medium">Address:</span> {selectedHotel.address || 'Not set'}</p>
                  <p><span className="font-medium">Phone:</span> {selectedHotel.phone || 'Not set'}</p>
                  <p><span className="font-medium">Email:</span> {selectedHotel.email || 'Not set'}</p>
                  <p><span className="font-medium">Rating:</span> {selectedHotel.rating ?? 'Not set'}</p>
                  <p><span className="font-medium">Status:</span> {toTitleCase(selectedHotel.status)}</p>
                  <p><span className="font-medium">Children Allowed:</span> {selectedHotel.childrenAllowed ? 'Yes' : 'No'}</p>
                </div>
                <div className="space-y-1">
                  <p><span className="font-medium">Short Description:</span> {selectedHotel.shortDescription || 'Not set'}</p>
                  <p><span className="font-medium">Nearby Places:</span> {Array.isArray(selectedHotel.nearbyPlaces) && selectedHotel.nearbyPlaces.length ? `${selectedHotel.nearbyPlaces.length} place(s)` : 'Not set'}</p>
                  <p><span className="font-medium">Booking Extras:</span> {Array.isArray(selectedHotel.bookingExtras) && selectedHotel.bookingExtras.length ? `${selectedHotel.bookingExtras.length} extra(s)` : 'Not set'}</p>
                  <p><span className="font-medium">Detail Content:</span> {selectedHotel.detailContent ? 'Configured' : 'Not set'}</p>
                </div>
              </div>
              <div>
                <h4 className="font-medium text-gray-900 mb-2">Amenities</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedHotel.amenities.map((amenity) => (
                    <span key={amenity} className="px-2 py-1 bg-primary-100 text-primary-800 text-xs rounded-full">{amenity}</span>
                  ))}
                  {!selectedHotel.amenities.length && <span className="text-sm text-gray-400">None</span>}
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button onClick={() => setShowDetails(false)} className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400">Close</button>
              <Allow to="update" module="hotels">
                <button onClick={() => { setShowDetails(false); openEditHotel(selectedHotel) }} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700">Edit Hotel</button>
              </Allow>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showHotelModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-6 mx-auto p-6 border w-11/12 md:w-4/5 lg:w-3/4 xl:w-2/3 shadow-lg rounded-md bg-white mb-10">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-semibold text-gray-900">{hotelForm.id ? 'Edit Hotel' : 'Add New Hotel'}</h3>
              <button onClick={() => setShowHotelModal(false)} className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <form className="space-y-0" onSubmit={submitHotel}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                {/* ── Basic Info ── */}
                <SectionHeading>Basic Information</SectionHeading>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Hotel Name <span className="text-red-500">*</span></label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. Grand Luxotel Amsterdam" required value={hotelForm.name} onChange={field('name')} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Property ID</label>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={hotelForm.propertyId}
                      placeholder="Will be generated automatically"
                      className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm bg-gray-50 text-gray-500 cursor-not-allowed font-mono tracking-wider placeholder:font-sans placeholder:tracking-normal placeholder:text-gray-400"
                    />
                    <span title="Auto-generated, cannot be changed">
                      <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-400">Auto-generated identifier — read only</p>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Permalink</label>
                  <div className="flex items-center gap-1">
                    <span className="text-sm text-gray-400 font-mono whitespace-nowrap">/hotels/</span>
                    <input
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-mono focus:ring-2 focus:ring-primary-500 focus:outline-none placeholder:font-sans placeholder:text-gray-400"
                      placeholder={slugPreview(hotelForm.name) || 'built from the hotel name'}
                      value={hotelForm.slug}
                      onChange={field('slug')}
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-400">
                    The hotel&apos;s address on the site.{' '}
                    {(slugPreview(hotelForm.slug) || slugPreview(hotelForm.name)) ? (
                      <>This page will be at{' '}
                        <span className="font-mono text-gray-600">
                          {SITE_URL}/hotels/{slugPreview(hotelForm.slug) || slugPreview(hotelForm.name)}
                        </span>.{' '}
                      </>
                    ) : null}
                    Leave it empty to build one from the hotel name. Changing it breaks any link
                    already shared.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">RateTiger Hotel Code</label>
                  <input
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-mono tracking-wider focus:ring-2 focus:ring-primary-500 focus:outline-none placeholder:font-sans placeholder:tracking-normal"
                    placeholder="e.g. 241588"
                    value={hotelForm.rateTigerHotelCode}
                    onChange={field('rateTigerHotelCode')}
                  />
                  <p className="mt-1 text-xs text-gray-400">
                    The hotelCode RateTiger sends for this property. Leave empty if this hotel is not on RateTiger.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">RateTiger Reservation Code</label>
                  <input
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-mono tracking-wider focus:ring-2 focus:ring-primary-500 focus:outline-none placeholder:font-sans placeholder:tracking-normal"
                    placeholder="e.g. 57962"
                    value={hotelForm.rateTigerReservationCode}
                    onChange={field('rateTigerReservationCode')}
                  />
                  <p className="mt-1 text-xs text-gray-400">
                    The property code RateTiger expects on a reservation. It is often different from
                    the hotel code above — ask them for it. Leave empty to reuse the hotel code.
                    It must belong to this property alone: two hotels sharing one code send their
                    bookings to the same place, and the save is refused.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Location <span className="text-red-500">*</span></label>
                  <select className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" required value={hotelForm.locationId} onChange={field('locationId')}>
                    <option value="">Select location</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>{l.name}, {l.country.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" value={hotelForm.status} onChange={field('status')}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="MAINTENANCE">Maintenance</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Star Rating</label>
                  <input type="number" min="1" max="5" step="0.1" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. 4.5" value={hotelForm.rating} onChange={field('rating')} />
                  <p className="text-xs text-gray-400 mt-1">No longer shown on the hotel page -- use Experiences below for that spot.</p>
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Experiences</label>
                  <p className="text-xs text-gray-400 mb-3">Icon + text shown on the hotel page where the star rating used to be. Leave empty to show nothing there.</p>
                  <div className="space-y-2">
                    {hotelForm.experiences.map((exp, index) => (
                      <div key={index} className="flex gap-2 items-center">
                        <select
                          className="w-44 px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                          value={exp.icon}
                          onChange={(e) => updateExperience(index, 'icon', e.target.value)}
                        >
                          {EXPERIENCE_ICONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                        {(() => {
                          const Icon = EXPERIENCE_ICONS.find((opt) => opt.value === exp.icon)?.Icon || Sparkles
                          return (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary-300 text-primary-600">
                              <Icon className="h-4 w-4" />
                            </span>
                          )
                        })()}
                        <input
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                          placeholder="Text shown under the icon (e.g. Beach)"
                          value={exp.label}
                          onChange={(e) => updateExperience(index, 'label', e.target.value)}
                        />
                        <button type="button" onClick={() => removeExperience(index)} className="p-2 text-red-500 hover:text-red-700">
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={addExperience} className="mt-3 flex items-center gap-1 text-sm text-primary-600 hover:text-primary-800">
                    <PlusIcon className="h-4 w-4" />
                    Add Experience
                  </button>
                </div>

                {/* ── Children Policy ── */}
                <SectionHeading>Children Policy</SectionHeading>

                <div className="col-span-2">
                  <label className="flex items-center gap-3 cursor-pointer select-none">
                    <div
                      onClick={() => setHotelForm((prev) => ({ ...prev, childrenAllowed: !prev.childrenAllowed }))}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${hotelForm.childrenAllowed ? 'bg-primary-600' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${hotelForm.childrenAllowed ? 'translate-x-6' : 'translate-x-1'}`} />
                    </div>
                    <span className="text-sm font-medium text-gray-700">Children Allowed at this hotel</span>
                  </label>
                </div>

                {hotelForm.childrenAllowed && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Children Price per Night (JOD)</label>
                      <input type="number" min="0" step="0.01" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="0.00" value={hotelForm.childrenPrice} onChange={field('childrenPrice')} />
                      <p className="text-xs text-gray-400 mt-1">Applies to every room here. Where RateTiger has published a child rate for a night, theirs is used instead.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Adult Min Age (years)</label>
                      <input type="number" min="1" max="21" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="13" value={hotelForm.adultMinAge} onChange={field('adultMinAge')} />
                      <p className="text-xs text-gray-400 mt-1">Guests below this age are treated as children</p>
                    </div>
                    <div className="col-span-2">
                      <label className="flex items-center gap-3 cursor-pointer select-none">
                        <div
                          onClick={() => setHotelForm((prev) => ({ ...prev, allowOlderChildren: !prev.allowOlderChildren }))}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${hotelForm.allowOlderChildren ? 'bg-primary-600' : 'bg-gray-300'}`}
                        >
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${hotelForm.allowOlderChildren ? 'translate-x-6' : 'translate-x-1'}`} />
                        </div>
                        <span className="text-sm font-medium text-gray-700">Allow older children (age 6+)</span>
                      </label>
                      <p className="text-xs text-gray-400 mt-1 ml-14">
                        {hotelForm.allowOlderChildren
                          ? 'Guests can add children under 6 or age 6 and up.'
                          : 'Only children under 6 can be added — no older child age band shown.'}
                      </p>
                    </div>

                    {/* ── What one room here holds ──
                        These were written into the website's code until the
                        owner asked to be able to change them. The guest's
                        search panel offers exactly this, and the bill is
                        worked out from it, so the two cannot disagree. */}
                    <div className="col-span-2 pt-2">
                      <p className="text-sm font-semibold text-gray-700">What one room here holds</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        A guest who needs more places books another room. These numbers decide what
                        the booking panel lets them choose, and what the bill charges for.
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Adults per room</label>
                      <input type="number" min="1" max="10" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="2" value={hotelForm.maxAdultsPerRoom} onChange={field('maxAdultsPerRoom')} />
                      <p className="text-xs text-gray-400 mt-1">Most rooms take 2.</p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Most people in one room</label>
                      <input type="number" min="1" max="12" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="3" value={hotelForm.maxPersonsPerRoom} onChange={field('maxPersonsPerRoom')} />
                      <p className="text-xs text-gray-400 mt-1">Adults and children together. 2 adults and 2 children is 4, so at 3 that needs two rooms.</p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Children under 6, per room</label>
                      <input type="number" min="0" max="10" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="1" value={hotelForm.maxUnderSixPerRoom} onChange={field('maxUnderSixPerRoom')} />
                      <p className="text-xs text-gray-400 mt-1">Always free, whatever this is set to. Set 0 to take none at all.</p>
                    </div>

                    {hotelForm.allowOlderChildren && (
                      <>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Children aged 6–{Math.max(1, Number(hotelForm.adultMinAge) || 13) - 1}, per room
                          </label>
                          <input type="number" min="0" max="10" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="1" value={hotelForm.maxOlderChildrenPerRoom} onChange={field('maxOlderChildrenPerRoom')} />
                          <p className="text-xs text-gray-400 mt-1">
                            A guest wanting a second one books a second room.
                          </p>
                        </div>
                        {/* Beside the count it qualifies, because the two
                            are one decision: how many older children a room
                            takes, and whether it takes them at all once the
                            adults have filled it. Petra Panorama's large room
                            sleeps four adults and has no bed for a fifth
                            person of 6-12; a child under 6 shares with a
                            parent, so that count is left alone. */}
                        <div>
                          <label className="flex items-center gap-3 cursor-pointer select-none">
                            <div
                              onClick={() => setHotelForm((prev) => ({ ...prev, olderChildNeedsAdultPlace: !prev.olderChildNeedsAdultPlace }))}
                              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${hotelForm.olderChildNeedsAdultPlace ? 'bg-primary-600' : 'bg-gray-300'}`}
                            >
                              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${hotelForm.olderChildNeedsAdultPlace ? 'translate-x-6' : 'translate-x-1'}`} />
                            </div>
                            <span className="text-sm font-medium text-gray-700">
                              A child of 6+ needs a free adult place
                            </span>
                          </label>
                          <p className="text-xs text-gray-400 mt-1 ml-14">
                            {hotelForm.olderChildNeedsAdultPlace
                              ? `On. A room with ${Math.max(1, Number(hotelForm.maxAdultsPerRoom) || 2)} adults is not offered a child of 6+ at all. Each adult fewer makes room for one. Children under 6 are not affected.`
                              : 'Off. A child of 6+ may be added however many adults are in the room.'}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <label className="flex items-center gap-3 cursor-pointer select-none">
                            <div
                              onClick={() => setHotelForm((prev) => ({ ...prev, olderChildTakesAdultPlace: !prev.olderChildTakesAdultPlace }))}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${hotelForm.olderChildTakesAdultPlace ? 'bg-primary-600' : 'bg-gray-300'}`}
                            >
                              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${hotelForm.olderChildTakesAdultPlace ? 'translate-x-6' : 'translate-x-1'}`} />
                            </div>
                            <span className="text-sm font-medium text-gray-700">A child of 6+ is free in an empty adult place</span>
                          </label>
                          {/* Written as the two cases the person is actually
                              choosing between, with this property's own adult
                              count in them. It used to describe the rule --
                              "a room with 2 adult places and fewer adults in
                              it carries that many older children free" -- and
                              the client could not tell from that what it
                              would cost a guest. */}
                          <p className="text-xs text-gray-400 mt-1 ml-14">
                            {hotelForm.olderChildTakesAdultPlace
                              ? `On. A room with ${Math.max(1, Number(hotelForm.maxAdultsPerRoom) || 2)} adults pays for a child of 6+. A room with fewer adults does not — the child takes an empty place.`
                              : 'Off. Every child of 6 and over is paid for, even when the room has an empty place.'}
                          </p>
                        </div>
                      </>
                    )}

                    {/* Every layout the four settings above allow, worked out
                        from them as they stand. The client gave these rules as
                        a table of room layouts, so the panel answers in the
                        same shape: change a number and read off what a guest
                        may now book and what it costs them, rather than
                        working it out from four separate boxes. */}
                    <div className="col-span-2">
                      <RoomOccupancyPreview
                        maxAdults={Math.max(1, Number(hotelForm.maxAdultsPerRoom) || 2)}
                        maxUnderSix={Math.max(0, Number(hotelForm.maxUnderSixPerRoom) || 0)}
                        maxOlder={hotelForm.allowOlderChildren ? Math.max(0, Number(hotelForm.maxOlderChildrenPerRoom) || 0) : 0}
                        maxPersons={Math.max(1, Number(hotelForm.maxPersonsPerRoom) || 3)}
                        freePlace={hotelForm.olderChildTakesAdultPlace}
                        needsPlace={hotelForm.olderChildNeedsAdultPlace}
                        adultMinAge={Math.max(1, Number(hotelForm.adultMinAge) || 13)}
                      />
                    </div>
                  </>
                )}

                {/* ── Which rooms a guest is offered ──
                    Outside the children block on purpose: this is about the
                    size of a room, not about children, and it holds whether
                    the property takes children or not. */}
                <div className="col-span-2 pt-2">
                  <label className="flex items-center gap-3 cursor-pointer select-none">
                    <div
                      onClick={() => setHotelForm((prev) => ({ ...prev, onlyRoomsThatFit: !prev.onlyRoomsThatFit }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${hotelForm.onlyRoomsThatFit ? 'bg-primary-600' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${hotelForm.onlyRoomsThatFit ? 'translate-x-6' : 'translate-x-1'}`} />
                    </div>
                    <span className="text-sm font-medium text-gray-700">Hide rooms that are too small</span>
                  </label>
                  {/* One example, in the words of what the guest does and
                      what they then see. The rule was written out in full
                      here before and nobody could tell from it what the
                      switch would actually do. */}
                  <p className="text-xs text-gray-400 mt-1 ml-14">
                    {hotelForm.onlyRoomsThatFit
                      ? 'On. A guest asking for 4 people in one room sees only the rooms that sleep 4 or more. Children under 6 are not counted — they share a bed.'
                      : 'Off. Every room is shown, even one that is too small for the guests.'}
                  </p>
                  <p className="text-xs text-gray-400 mt-1 ml-14">
                    Each room&apos;s size is its <strong>Sleeps</strong> number, set per room under Rooms.
                  </p>
                </div>

                {/* ── How many rooms at once ──
                    Outside the children block on purpose: a ceiling on rooms
                    has nothing to do with whether the property takes children,
                    and hiding it behind that switch would lose it. */}
                <div className="col-span-2 pt-2">
                  <label className="flex items-center gap-3 cursor-pointer select-none">
                    <div
                      onClick={() => setHotelForm((prev) => ({ ...prev, limitRoomsPerBooking: !prev.limitRoomsPerBooking }))}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${hotelForm.limitRoomsPerBooking ? 'bg-primary-600' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${hotelForm.limitRoomsPerBooking ? 'translate-x-6' : 'translate-x-1'}`} />
                    </div>
                    <span className="text-sm font-medium text-gray-700">Limit how many rooms one guest can book online</span>
                  </label>
                  <p className="text-xs text-gray-400 mt-1 ml-14">
                    {hotelForm.limitRoomsPerBooking
                      ? `Off the website, a guest can take ${Math.max(1, Number(hotelForm.maxRoomsPerBooking) || 1)} room${(Math.max(1, Number(hotelForm.maxRoomsPerBooking) || 1)) === 1 ? '' : 's'} at a time. Past that they are sent here. This desk is not limited.`
                      : 'Off. A guest can book as many rooms as the property has free for those nights.'}
                  </p>
                </div>

                {hotelForm.limitRoomsPerBooking && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Most rooms per booking</label>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                        placeholder="5"
                        value={hotelForm.maxRoomsPerBooking}
                        onChange={field('maxRoomsPerBooking')}
                      />
                      <p className="text-xs text-gray-400 mt-1">
                        Availability still applies. Whichever is smaller wins.
                      </p>
                    </div>
                    <div />
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        What the guest is told at that point
                      </label>
                      <textarea
                        rows={2}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                        placeholder={`You can book up to ${Math.max(1, Number(hotelForm.maxRoomsPerBooking) || 1)} rooms online. Email us or call and we will arrange the rest for you.`}
                        value={hotelForm.bulkBookingMessage}
                        onChange={field('bulkBookingMessage')}
                      />
                      <p className="text-xs text-gray-400 mt-1">
                        Shown under the heading &ldquo;Contact Reservation Team for More Rooms&rdquo;, which is
                        always there. Leave it empty and the guest is told how many rooms they may
                        book online, followed by this hotel&rsquo;s own phone number and email from the
                        Basic Information section above. Fill it in to say something else instead.
                      </p>
                    </div>
                  </>
                )}

                {/* ── The property's own clock ──
                    These were written into the website's code, so every
                    hotel said "Check-in 3:00 PM" whoever it belonged to.
                    They are the property's now, and the emails about a stay
                    will be timed off them. */}
                <SectionHeading>Check-in &amp; Check-out</SectionHeading>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Check-in from</label>
                  <input
                    type="time"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                    value={hotelForm.checkInTime}
                    onChange={field('checkInTime')}
                  />
                  <p className="text-xs text-gray-400 mt-1">Shown on the website and in the guest&apos;s confirmation.</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Check-out by</label>
                  <input
                    type="time"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                    value={hotelForm.checkOutTime}
                    onChange={field('checkOutTime')}
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">This property&apos;s time zone</label>
                  {/* Searchable: a plain select of four hundred zones only
                      jumps to what you type from the start of the name, so
                      finding Paris meant knowing it is filed under Europe. */}
                  <TimezonePicker
                    value={hotelForm.timezone}
                    onChange={(zone) => setHotelForm((prev) => ({ ...prev, timezone: zone }))}
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    The times above are on this clock, and so is anything sent at a set hour
                    &mdash; seven in the morning is a different moment in Amman than in Paris.
                    It is now {clockNow(hotelForm.timezone)} there.
                  </p>
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Where guests leave a review</label>
                  <input
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                    placeholder="https://g.page/r/…/review"
                    value={hotelForm.reviewUrl}
                    onChange={field('reviewUrl')}
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    This property&apos;s Google or TripAdvisor review page. The thank-you email sent
                    after a stay links to it. Leave it empty and that email simply carries no
                    review button &mdash; better than one that goes nowhere.
                  </p>
                </div>

                {/* ── This property's own line in its emails ──
                    The words are the hotel's; where they appear is the
                    email's. Settings -> Emails is where an admin adds the
                    "Special instruction" section to whichever emails should
                    carry it, and this is what it draws there. */}
                <div className="col-span-2 rounded-lg border border-gray-200 bg-gray-50/60 p-4">
                  <label className="flex items-center gap-3 cursor-pointer select-none">
                    <div
                      onClick={() => setHotelForm((prev) => ({ ...prev, emailInstructionOn: !prev.emailInstructionOn }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${hotelForm.emailInstructionOn ? 'bg-primary-600' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${hotelForm.emailInstructionOn ? 'translate-x-6' : 'translate-x-1'}`} />
                    </div>
                    <span className="text-sm font-medium text-gray-700">
                      Send a special instruction in this property&apos;s emails
                    </span>
                  </label>
                  <p className="text-xs text-gray-400 mt-1 ml-14">
                    {hotelForm.emailInstructionOn
                      ? 'On. What you write below is added to the emails about bookings at this property.'
                      : 'Off. Nothing extra is added to this property\u2019s emails, and what is written below is kept for when you switch it back on.'}
                  </p>

                  {hotelForm.emailInstructionOn && (
                    <div className="mt-3">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        What this property needs said
                      </label>
                      <RichTextEditor
                        value={hotelForm.emailInstruction}
                        onChange={(html) => setHotelForm((prev) => ({ ...prev, emailInstruction: html }))}
                        minHeight={110}
                        simple
                      />
                      <p className="text-xs text-gray-400 mt-1">
                        It appears in an email only where the <strong>Special instruction</strong> section has
                        been added to that email, in Settings &rarr; Emails. Add it to
                        &ldquo;Before the stay &mdash; offers&rdquo; and only that email carries it; add it to the
                        confirmation as well and both do. Other properties are unaffected &mdash; each one
                        sends its own, or none.
                      </p>
                    </div>
                  )}
                </div>

                {/* ── Contact ── */}
                <SectionHeading>Contact Details</SectionHeading>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Full street address" value={hotelForm.address} onChange={field('address')} />
                </div>

                {/* The booking confirmation and its email name the hotel and
                    stop there. A guest arriving in a country they do not know
                    has nothing to show a driver. Paste the link and they get a
                    map and a Directions button on both. */}
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Google Maps Link</label>
                  <div className="flex gap-2">
                    <input
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                      placeholder="https://maps.app.goo.gl/..."
                      value={hotelForm.mapUrl}
                      onChange={field('mapUrl')}
                    />
                    {hotelForm.mapUrl.trim() && (
                      <a
                        href={hotelForm.mapUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        Check
                      </a>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    Find the hotel on Google Maps, press <strong>Share</strong>, and paste the link here. The guest sees a map
                    on their booking confirmation and in the confirmation email, and tapping it opens directions.
                    Leave empty to show the address only.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="+44 20 0000 0000" value={hotelForm.phone} onChange={field('phone')} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input type="email" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="info@hotel.com" value={hotelForm.email} onChange={field('email')} />
                </div>

                {/* ── Images ── */}
                <SectionHeading>Images</SectionHeading>

                {/* Primary Image */}
                <div className="col-span-2">
                  <ImageField
                    label="Primary Image"
                    hint="Shown on hotel cards and listing pages"
                    value={hotelForm.image}
                    onChange={(url) => setHotelForm((prev) => ({ ...prev, image: url }))}
                  />
                </div>

                {/* Hero Image */}
                <div className="col-span-2">
                  <ImageField
                    label="Hero Image"
                    hint="Large banner shown at the top of the hotel detail page"
                    value={hotelForm.heroImage}
                    onChange={(url) => setHotelForm((prev) => ({ ...prev, heroImage: url }))}
                  />
                </div>

                {/* Gallery Images */}
                <div className="col-span-2">
                  <ImageListField
                    label="Gallery Images"
                    hint="Shown in the gallery on the hotel page. New pictures are added to the ones already there — use the cross on a photo to take it out."
                    value={existingGalleryImages}
                    onChange={(urls) => setHotelForm((prev) => ({ ...prev, galleryImages: urls.join(', ') }))}
                  />
                  <p className="mt-2 text-xs text-gray-400">{existingGalleryImages.length} saved</p>
                </div>

                {/* ── Descriptions ── */}
                <SectionHeading>Descriptions</SectionHeading>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Short Description</label>
                  <p className="text-xs text-gray-400 mb-1">Shown on hotel cards, booking header and search results</p>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="A short tagline for this hotel" value={hotelForm.shortDescription} onChange={field('shortDescription')} />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Full Description</label>
                  <p className="text-xs text-gray-400 mb-1">Detailed text shown in the About section and booking modal</p>
                  <textarea rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Full description of the hotel..." value={hotelForm.description} onChange={field('description')} />
                </div>

                {/* ── Amenities ── */}
                <SectionHeading>Amenities</SectionHeading>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Hotel Amenities</label>
                  <div className="flex gap-2 mb-3">
                    <input
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                      placeholder="e.g. Free Wi-Fi, Swimming Pool, Spa"
                      value={newAmenity}
                      onChange={(e) => setNewAmenity(e.target.value)}
                      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); addAmenity() } }}
                    />
                    <button type="button" onClick={addAmenity} className="px-4 py-2 bg-primary-600 text-white rounded-md text-sm hover:bg-primary-700">
                      Add
                    </button>
                  </div>
                  {hotelForm.amenities.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {hotelForm.amenities.map((amenity) => (
                        <span key={amenity} className="inline-flex items-center gap-1 px-3 py-1 bg-primary-100 text-primary-800 text-sm rounded-full">
                          {amenity}
                          <button type="button" onClick={() => removeAmenity(amenity)} className="hover:text-primary-600 ml-1">
                            <XMarkIcon className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {!hotelForm.amenities.length && <p className="text-sm text-gray-400">No amenities added yet.</p>}
                </div>

                {/* ── Nearby Places ── */}
                <SectionHeading>Nearby Places</SectionHeading>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Points of Interest</label>
                  <p className="text-xs text-gray-400 mb-3">These appear in the hotel details card on the detail page</p>
                  <div className="space-y-2">
                    {hotelForm.nearbyPlaces.map((place, index) => (
                      <div key={index} className="flex gap-2 items-center">
                        <input
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                          placeholder="Place name (e.g. City Centre)"
                          value={place.name}
                          onChange={(e) => updateNearbyPlace(index, 'name', e.target.value)}
                        />
                        <input
                          className="w-36 px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                          placeholder="Distance (e.g. 0.5 km)"
                          value={place.distance}
                          onChange={(e) => updateNearbyPlace(index, 'distance', e.target.value)}
                        />
                        <button type="button" onClick={() => removeNearbyPlace(index)} className="p-2 text-red-500 hover:text-red-700">
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={addNearbyPlace} className="mt-3 flex items-center gap-1 text-sm text-primary-600 hover:text-primary-800">
                    <PlusIcon className="h-4 w-4" />
                    Add Place
                  </button>
                </div>

                {/* ── Booking Defaults ── */}
                <SectionHeading>Booking Defaults</SectionHeading>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Default Arrival Date</label>
                  <p className="text-xs text-gray-400 mb-1">Pre-fills the date in the booking widget (e.g. 14/01/2026)</p>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="DD/MM/YYYY" value={hotelForm.bookingDefaultArrivalDate} onChange={field('bookingDefaultArrivalDate')} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Default Nights</label>
                    <input type="number" min="1" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="1" value={hotelForm.bookingDefaultNights} onChange={field('bookingDefaultNights')} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Default Adults</label>
                    <input type="number" min="1" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="2" value={hotelForm.bookingDefaultAdults} onChange={field('bookingDefaultAdults')} />
                  </div>
                </div>

                {/* ── Page Content ── */}
                <SectionHeading>Hero &amp; About Section</SectionHeading>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Hero Sale Text</label>
                  <p className="text-xs text-gray-400 mb-1">Promotional badge shown over the hero image (e.g. "Winter Sale Save 20%")</p>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. Winter Sale Save 20%" value={hotelForm.saleText} onChange={field('saleText')} />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">About Section Title</label>
                  <p className="text-xs text-gray-400 mb-1">Heading for the About section on the hotel detail page</p>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. A hotel like no other" value={hotelForm.aboutTitle} onChange={field('aboutTitle')} />
                </div>

                {/* ── Rooms Section ── */}
                <SectionHeading>Rooms Section</SectionHeading>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Section Title</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. A room designed with you in mind" value={hotelForm.roomsTitle} onChange={field('roomsTitle')} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Section Description</label>
                  <textarea rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Short introductory text for the rooms section" value={hotelForm.roomsDescription} onChange={field('roomsDescription')} />
                </div>

                {/* ── Book Direct Section ── */}
                <SectionHeading>Book Direct Section</SectionHeading>

                <div className="col-span-2">
                  <p className="text-xs text-gray-400 -mt-2 mb-2">
                    The band that invites guests to book with you directly. Leave a field blank to use the
                    standard wording. The arrow on the right opens the booking form.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Book Direct with Luxotel" value={hotelForm.bookDirectTitle} onChange={field('bookDirectTitle')} />
                  <p className="mt-1 text-xs text-gray-400">The first word is shown in the brand colour.</p>
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Subtitle</label>
                  <textarea rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Save on every room, every night when you book with us directly" value={hotelForm.bookDirectSubtitle} onChange={field('bookDirectSubtitle')} />
                </div>

                {/* ── Dining Section ── */}
                <SectionHeading>Dining Section</SectionHeading>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. Carefully" value={hotelForm.diningTitle} onChange={field('diningTitle')} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Subtitle (bold)</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. Selected For You" value={hotelForm.diningSubtitle} onChange={field('diningSubtitle')} />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Describe the dining experience at this hotel" value={hotelForm.diningDescription} onChange={field('diningDescription')} />
                </div>

                <div className="col-span-2">
                  <ImageField
                    label="Dining Background Image"
                    hint="Full-width background image for the Dining section on the hotel page"
                    value={hotelForm.diningImage}
                    onChange={(url) => setHotelForm((prev) => ({ ...prev, diningImage: url }))}
                  />
                </div>


                {/* The button on this section was written into the site: every
                    hotel showed the same words and it went nowhere. */}
                <div className="col-span-2 rounded-lg border border-gray-200 bg-gray-50 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Button</p>
                    <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={hotelForm.diningButtonEnabled}
                        onChange={(e) => setHotelForm((prev) => ({ ...prev, diningButtonEnabled: e.target.checked }))}
                        className="accent-primary-600"
                      />
                      Show this button
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Button Text</label>
                      <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
                        placeholder="Explore Dining"
                        disabled={!hotelForm.diningButtonEnabled}
                        value={hotelForm.diningButtonLabel}
                        onChange={field('diningButtonLabel')}
                      />
                      <p className="mt-1 text-xs text-gray-400">Leave empty for &ldquo;Explore Dining&rdquo;.</p>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Button Link</label>
                      <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
                        placeholder="/hotels/your-hotel/dining"
                        disabled={!hotelForm.diningButtonEnabled}
                        value={hotelForm.diningButtonLink}
                        onChange={field('diningButtonLink')}
                      />
                      <p className="mt-1 text-xs text-gray-400">A path on the site or a full web address. Empty and the button goes nowhere, so leave it off instead.</p>
                    </div>
                  </div>
                </div>

                {/* ── Business Section ── */}
                <SectionHeading>Business &amp; Events Section</SectionHeading>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. Business done" value={hotelForm.businessTitle} onChange={field('businessTitle')} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Subtitle (bold)</label>
                  <input className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="e.g. personally" value={hotelForm.businessSubtitle} onChange={field('businessSubtitle')} />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Describe business and events facilities" value={hotelForm.businessDescription} onChange={field('businessDescription')} />
                </div>

                <div className="col-span-2">
                  <ImageField
                    label="Business Background Image"
                    hint="Full-width background image for the Business & Events section on the hotel page"
                    value={hotelForm.businessImage}
                    onChange={(url) => setHotelForm((prev) => ({ ...prev, businessImage: url }))}
                  />
                </div>
                {/* The button on this section was written into the site: every
                    hotel showed the same words and it went nowhere. */}
                <div className="col-span-2 rounded-lg border border-gray-200 bg-gray-50 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Button</p>
                    <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={hotelForm.businessButtonEnabled}
                        onChange={(e) => setHotelForm((prev) => ({ ...prev, businessButtonEnabled: e.target.checked }))}
                        className="accent-primary-600"
                      />
                      Show this button
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Button Text</label>
                      <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
                        placeholder="Explore Meeting Rooms"
                        disabled={!hotelForm.businessButtonEnabled}
                        value={hotelForm.businessButtonLabel}
                        onChange={field('businessButtonLabel')}
                      />
                      <p className="mt-1 text-xs text-gray-400">Leave empty for &ldquo;Explore Meeting Rooms&rdquo;.</p>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Button Link</label>
                      <input
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
                        placeholder="/hotels/your-hotel/meetings"
                        disabled={!hotelForm.businessButtonEnabled}
                        value={hotelForm.businessButtonLink}
                        onChange={field('businessButtonLink')}
                      />
                      <p className="mt-1 text-xs text-gray-400">A path on the site or a full web address. Empty and the button goes nowhere, so leave it off instead.</p>
                    </div>
                  </div>
                </div>

                {/* ── Accessibility ── */}
                <SectionHeading>Accessibility Section</SectionHeading>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Accessibility Text</label>
                  <p className="text-xs text-gray-400 mb-1">Statement shown in the accessibility section at the bottom of the hotel page</p>
                  <textarea rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" placeholder="Describe accessibility features and commitments" value={hotelForm.accessibilityText} onChange={field('accessibilityText')} />
                </div>

                <div className="col-span-2">
                  <ImageField
                    label="Accessibility Image"
                    hint="Image shown in the Accessibility section at the bottom of the hotel page"
                    value={hotelForm.accessibilityImage}
                    onChange={(url) => setHotelForm((prev) => ({ ...prev, accessibilityImage: url }))}
                  />
                </div>

                {/* ── Text sizes ──
                    One row per part of the hotel page. Every box may be left
                    empty, and empty means "the size it is written at" -- the
                    number in grey. Nothing on any hotel page moves until
                    somebody types a number here. */}
                <SectionHeading>Text Sizes</SectionHeading>

                <div className="col-span-2">
                  <p className="text-xs text-gray-400 -mt-2 mb-3">
                    The size on a wide screen. Each one shrinks on its own for phones, so there is
                    nothing to fill in twice. Leave a box empty to keep the size the page already uses
                    (shown in grey). Weight goes from 100 (thin) to 900 (heavy).
                  </p>

                  <div className="overflow-hidden rounded-md border border-gray-200">
                    <div className="hidden sm:grid grid-cols-[1fr_6rem_6rem_6rem] gap-2 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-500">
                      <span>Section</span>
                      <span>Heading px</span>
                      <span>Weight</span>
                      <span>Body px</span>
                    </div>
                    {TEXT_SIZE_PARTS.map((part) => {
                      const row = hotelForm.textSizes[part.key]
                      const set = (key: keyof TextSizeRow) => (e: React.ChangeEvent<HTMLInputElement>) =>
                        setHotelForm((prev) => ({
                          ...prev,
                          textSizes: {
                            ...prev.textSizes,
                            [part.key]: { ...prev.textSizes[part.key], [key]: e.target.value },
                          },
                        }))
                      return (
                        <div
                          key={part.key}
                          className="grid grid-cols-2 sm:grid-cols-[1fr_6rem_6rem_6rem] items-center gap-2 border-t border-gray-100 px-3 py-2"
                        >
                          <div className="col-span-2 sm:col-span-1">
                            <p className="text-sm font-medium text-gray-700">{part.label}</p>
                            <p className="text-xs text-gray-400">{part.hint}</p>
                          </div>
                          <input
                            type="number"
                            min={16}
                            max={120}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                            placeholder={String(part.heading)}
                            value={row.headingSize}
                            onChange={set('headingSize')}
                          />
                          <input
                            type="number"
                            min={100}
                            max={900}
                            step={100}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                            placeholder="as is"
                            value={row.headingWeight}
                            onChange={set('headingWeight')}
                          />
                          <input
                            type="number"
                            min={12}
                            max={40}
                            className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                            placeholder={String(part.body)}
                            value={row.bodySize}
                            onChange={set('bodySize')}
                          />
                        </div>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setHotelForm((prev) => ({ ...prev, textSizes: EMPTY_TEXT_SIZES }))}
                    className="mt-2 text-xs text-gray-500 underline hover:text-gray-700"
                  >
                    Back to the sizes this page was written with
                  </button>
                </div>

                {/* ── Search engines ──
                    Last, and last on every screen that has it: a section
                    somebody has to go and find is a section nobody fills in.
                    The bottom of the form is a place that can be remembered.
                    (Rooms, Pages and Blog put it in the same place.) */}
                <SectionHeading>Search Engines &amp; Sharing</SectionHeading>

                <div className="col-span-2">
                  <SeoFields
                    value={hotelForm.seo}
                    onChange={(patch) => setHotelForm((prev) => ({ ...prev, seo: { ...prev.seo, ...patch } }))}
                    url={`${SITE_URL}/hotels/${slugPreview(hotelForm.slug) || slugPreview(hotelForm.name) || 'hotel'}`}
                    fallbackTitle={hotelForm.name || 'Hotel'}
                    fallbackDescription={hotelForm.shortDescription || hotelForm.description}
                  />
                </div>

              </div>

              {formError && <p className="mt-4 text-sm text-red-600">{formError}</p>}

              <div className="flex justify-end gap-3 pt-6 border-t border-gray-200 mt-6">
                <button type="button" onClick={() => setShowHotelModal(false)} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 text-sm">Cancel</button>
                <button type="submit" disabled={saving} className="px-6 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 disabled:opacity-60 text-sm">
                  {saving ? 'Saving...' : hotelForm.id ? 'Update Hotel' : 'Create Hotel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
