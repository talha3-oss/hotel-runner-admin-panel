import { shrinkImageFile } from './imageShrink'

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

const isLocalHost = (hostname: string) =>
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'

const normalizeAssetPath = (value: string) => encodeURI(value.trim().replace(/\\/g, '/'))

export function getApiAssetUrl(path?: string | null) {
  if (!path) return ''

  const normalizedPath = normalizeAssetPath(path)

  try {
    const directUrl = new URL(normalizedPath)

    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      directUrl.protocol === 'http:' &&
      !isLocalHost(directUrl.hostname)
    ) {
      directUrl.protocol = 'https:'
    }

    return directUrl.toString()
  } catch {
    const baseUrl = new URL(API_BASE_URL)
    const assetUrl = new URL(normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`, baseUrl)

    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      assetUrl.protocol === 'http:' &&
      !isLocalHost(assetUrl.hostname)
    ) {
      assetUrl.protocol = 'https:'
    }

    return assetUrl.toString()
  }
}

export async function adminLogin(email: string, password: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return res.json();
}

export async function getAdminMe(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json();
}

export async function updateAdminMe(token: string, data: { fullName?: string; email?: string; currentPassword?: string; newPassword?: string }) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/auth/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  });
  return res.json();
}

export type RoomStatus = 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'CLEANING'

// One line of a rate plan's "includes" list: the words, and the icon chosen
// to sit beside them on the booking site.
export interface PlanLine {
  icon?: string
  text: string
}

export interface RoomTypeOption {
  id: string
  name: string
  key?: string
  description: string | null
  includes?: PlanLine[]
  stayIncludes?: PlanLine[]
  cancellationText?: string | null
  // Where this plan sits in the list the guest reads, smallest first. Plans
  // nobody has placed share 0 and fall back to being sorted by name; a
  // derived plan -- a name typed on a room with no Rate Plan row behind it --
  // is sent as 9999 so it cannot outrank one somebody set up.
  sortOrder?: number
  /** On sale. Off hides the plan on the booking page and refuses it at
   *  every door behind that one. A derived plan has no row to turn off and
   *  is always true. */
  active?: boolean
  /** Whether booking on this plan takes the money there and then. True is
   *  Pay Now, false is Flexible — the guest books and the stay is settled
   *  later. This is what decides whether a card is charged, so a plan that
   *  says nothing is treated as Pay Now. */
  prepaid?: boolean
  createdAt: string | null
  updatedAt: string | null
  derived: boolean
}

export interface RoomTypePayload {
  name?: string
  key?: string
  description?: string
  includes?: PlanLine[]
  stayIncludes?: PlanLine[]
  cancellationText?: string
  /** Only sent by the on/off switch. Left out means "leave it as it is" --
   *  the edit form must not withdraw a plan by saying nothing about it. */
  active?: boolean
  /** Pay Now (true) or Flexible (false). Same rule as `active`, and for a
   *  larger reason: this decides whether a guest hands over money when they
   *  book, so a request that says nothing about it changes nothing. */
  prepaid?: boolean
}

export interface Room {
  id: string
  hotelId: string | null
  hotelName?: string
  locationName?: string
  countryName?: string
  name: string
  roomNumber: string
  roomType: string
  capacity: number
  bedType: string
  size: string
  price: number
  status: RoomStatus
  description: string | null
  amenities: string[]
  images: string[]
  discount?: number
  childrenPrice?: number
  childrenAllowed?: boolean
  adultMinAge?: number
  // Physical rooms of this room code the property has. Null until someone sets it.
  totalRooms?: number | null
  // What a search engine and a shared link show for this room's page. The
  // page belongs to the room code rather than to one rate plan, so these are
  // the same on every row that shares a code -- the server keeps them so.
  metaTitle?: string
  metaDescription?: string
  shareImage?: string
  noIndex?: boolean
  createdAt: string
  updatedAt: string
}

export interface RoomPayload {
  hotelId: string
  name: string
  roomNumber?: string
  roomNumbers?: string[]
  roomCount?: number
  roomType: string
  capacity: number
  bedType: string
  size: string
  price: number
  status: RoomStatus
  description?: string
  amenities: string[]
  images?: string[]
  discount?: number
  childrenPrice?: number
  childrenAllowed?: boolean
  adultMinAge?: number
  totalRooms?: number
}

export interface UploadImageResult {
  success: boolean
  message?: string
  data?: {
    filename: string
    originalName: string
    fileUrl: string
    size: number
    mimetype: string
  }
}

export async function fetchAdminRooms(token: string, query: Record<string, string> = {}) {
  const queryString = new URLSearchParams(query).toString()
  const url = `${API_BASE_URL}/api/v1/admin/rooms${queryString ? `?${queryString}` : ''}`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchAdminRoomTypes(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/types`, {
    headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    cache: 'no-store',
  })
  return res.json()
}

/** Saves the order of the rate plans: the ids, in the order they should read
 *  on this screen and on the guest's booking page. Derived plans have no row
 *  to write to and are ignored. */
export async function reorderAdminRoomTypes(token: string, ids: string[]) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/types/order`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ids }),
  })
  return res.json()
}

/** Saves the order of the rooms within one hotel: one room id per room code,
 *  top to bottom. The server writes the place to every rate-plan row of that
 *  code, and the website reads the same order. */
export async function reorderAdminRooms(token: string, ids: string[]) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/order`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ids }),
  })
  return res.json()
}

export async function createAdminRoomType(token: string, payload: RoomTypePayload) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/types`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function updateAdminRoomType(token: string, id: string, payload: RoomTypePayload) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/types/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function deleteAdminRoomType(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/types/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function createAdminRoom(token: string, payload: RoomPayload) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function updateAdminRoom(token: string, roomId: string, payload: Partial<RoomPayload>) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/${roomId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function deleteAdminRoom(token: string, roomId: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms/${roomId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

/** A picture, from anywhere in the panel.
 *
 *  Both of the names this used to have posted their own `fetch` straight at
 *  the endpoint, which meant a photograph off a camera went up at full size
 *  and was refused by the limit before the server could shrink it. They both
 *  go through `uploadMedia` now: one place that shrinks in the browser,
 *  reports progress and reads the reply. */
export async function uploadRoomImage(file: File): Promise<UploadImageResult> {
  return uploadMedia(file) as Promise<UploadImageResult>
}

export type HotelStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE'

export interface CountryTree {
  id: string
  name: string
  code: string
  flag?: string | null
  locations: Array<{
    id: string
    name: string
    active: boolean
    hotels: number
  }>
}

export interface LocationOption {
  id: string
  name: string
  active: boolean
  hotels: number
  countryId: string
  country: {
    id: string
    name: string
    code: string
  }
}

export interface Hotel {
  id: string
  propertyId?: string | null
  rateTigerHotelCode?: string | null
  rateTigerReservationCode?: string | null
  name: string
  slug?: string | null
  address?: string | null
  // This hotel's own footer, or null when it uses the site-wide one.
  footerContent?: Record<string, unknown> | null
  // The link pasted from Google Maps, and the pin pulled out of it by the
  // server. The receipt and the confirmation email draw a map from these.
  mapUrl?: string | null
  latitude?: number | null
  longitude?: number | null
  directionsUrl?: string | null
  phone?: string | null
  email?: string | null
  status: HotelStatus
  rating?: number | null
  amenities: string[]
  experiences?: unknown
  image?: string | null
  shortDescription?: string | null
  description?: string | null
  heroImage?: string | null
  galleryImages: string[]
  nearbyPlaces?: unknown
  bookingExtras?: unknown
  bookingDefaults?: unknown
  detailContent?: unknown
  childrenAllowed?: boolean
  childrenPrice?: number
  adultMinAge?: number
  allowOlderChildren?: boolean
  // How many people of each kind one room here takes, and whether a child old
  // enough to be charged may use a place no adult is using.
  maxAdultsPerRoom?: number
  maxUnderSixPerRoom?: number
  maxOlderChildrenPerRoom?: number
  /** The ceiling over all three -- a room may allow 2 adults and 2 children
   *  and still hold only 3 people between them. */
  maxPersonsPerRoom?: number
  olderChildTakesAdultPlace?: boolean
  olderChildNeedsAdultPlace?: boolean
  onlyRoomsThatFit?: boolean
  // What a search engine and a shared link show for this hotel's page.
  metaTitle?: string
  metaDescription?: string
  shareImage?: string
  noIndex?: boolean
  /** How many rooms one guest may book online in a single go. Null or absent
   *  means no ceiling of ours -- only what the property has free. */
  maxRoomsPerBooking?: number | null
  /** What the guest is told once they reach it. Empty falls back to a plain
   *  English sentence. */
  bulkBookingMessage?: string | null
  /** When a guest may have their room and when they must leave it, "HH:MM"
   *  on a 24-hour clock, read against the zone below. */
  checkInTime?: string
  checkOutTime?: string
  /** The property's own clock, as an IANA zone. Every email about the stay
   *  is timed off it -- seven in the morning is a different moment in Amman
   *  than in Paris, and the server's clock is neither. */
  timezone?: string
  /** This property's Google or TripAdvisor review page, for the thank-you
   *  email's button. Null leaves the button out. */
  reviewUrl?: string | null
  /** This property's own line in the emails about it, and whether it is sent.
   *  Drawn wherever an admin has put the "Special instruction" section in
   *  Settings -> Emails; off or empty means nothing is drawn. */
  emailInstruction?: string | null
  emailInstructionOn?: boolean
  locationId: string
  location: string
  country: string
  rooms: number
}

export async function fetchCountriesTree(token: string, search = '') {
  const query = new URLSearchParams()
  if (search.trim()) query.set('search', search.trim())
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/countries/tree?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function createCountry(token: string, payload: { name: string; code: string; flag?: string }) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/countries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function updateCountry(token: string, id: string, payload: { name?: string; code?: string; flag?: string }) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/countries/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function deleteCountry(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/countries/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function fetchLocations(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/locations`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function createLocation(token: string, payload: { name: string; countryId: string; active: boolean }) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/locations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function updateLocation(
  token: string,
  id: string,
  payload: { name?: string; countryId?: string; active?: boolean }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/locations/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function deleteLocation(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/locations/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function fetchHotels(token: string, search = '') {
  const query = new URLSearchParams()
  if (search.trim()) query.set('search', search.trim())
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/hotels?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    cache: 'no-store',
  })
  return res.json()
}

export async function createHotel(
  token: string,
  payload: {
    name: string
    locationId: string
    address?: string
    mapUrl?: string
    footerContent?: Record<string, unknown> | null
    phone?: string
    email?: string
    status?: HotelStatus
    rating?: number
    amenities?: string[]
    experiences?: unknown
    image?: string
    shortDescription?: string
    description?: string
    heroImage?: string
    galleryImages?: string[]
    nearbyPlaces?: unknown
    bookingExtras?: unknown
    bookingDefaults?: unknown
  }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/hotels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function updateHotel(
  token: string,
  id: string,
  payload: {
    name?: string
    locationId?: string
    address?: string
    mapUrl?: string
    footerContent?: Record<string, unknown> | null
    phone?: string
    email?: string
    status?: HotelStatus
    rating?: number
    amenities?: string[]
    experiences?: unknown
    image?: string
    shortDescription?: string
    description?: string
    heroImage?: string
    galleryImages?: string[]
    nearbyPlaces?: unknown
    bookingExtras?: unknown
    bookingDefaults?: unknown
  }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/hotels/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function deleteHotel(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/hotels/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export type HomePageSectionType =
  | 'HERO'
  | 'TEXT'
  | 'CARD'
  | 'FEATURE'
  | 'CTA'
  | 'LOCATION'
  | 'FOOTER'
  | 'NEWSLETTER'
  | 'CUSTOM'

export type HomePageSectionStatus = 'ACTIVE' | 'INACTIVE'

export interface HomePageSection {
  id: string
  name: string
  sectionKey: string
  groupKey: string
  sectionType: HomePageSectionType
  status: HomePageSectionStatus
  sortOrder: number
  badge: string | null
  eyebrow: string | null
  title: string | null
  subtitle: string | null
  description: string | null
  buttonLabel: string | null
  buttonLink: string | null
  secondaryButtonLabel: string | null
  secondaryButtonLink: string | null
  image: string | null
  imageAlt: string | null
  content: unknown
  createdAt: string
  updatedAt: string
}

export interface HomePageSectionPayload {
  name: string
  sectionKey: string
  groupKey: string
  sectionType: HomePageSectionType
  status: HomePageSectionStatus
  sortOrder: number
  badge?: string
  eyebrow?: string
  title?: string
  subtitle?: string
  description?: string
  buttonLabel?: string
  buttonLink?: string
  secondaryButtonLabel?: string
  secondaryButtonLink?: string
  imageAlt?: string
  content?: string
  removeImage?: boolean
  image?: File | null
}

const buildHomePageSectionFormData = (payload: Partial<HomePageSectionPayload>) => {
  const formData = new FormData()

  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return
    if (value instanceof File) {
      formData.append(key, value)
      return
    }
    formData.append(key, String(value))
  })

  return formData
}

export async function fetchAdminHomePageSections(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/homepage/sections`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function createAdminHomePageSection(token: string, payload: HomePageSectionPayload) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/homepage/sections`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: buildHomePageSectionFormData(payload),
  })
  return res.json()
}

export async function updateAdminHomePageSection(
  token: string,
  id: string,
  payload: Partial<HomePageSectionPayload>
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/homepage/sections/${id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: buildHomePageSectionFormData(payload),
  })
  return res.json()
}

export async function deleteAdminHomePageSection(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/homepage/sections/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function fetchPublicHomePageSections() {
  const res = await fetch(`${API_BASE_URL}/api/v1/homepage/sections`, { headers: asTeam() })
  return res.json()
}

// ─── Site settings (logo, favicon, name) ─────────────────────────────────────

export interface SiteSettings {
  siteName: string
  siteTagline: string
  logo: string
  favicon: string
  /** Height of the logo in the site's header on a wide screen, in pixels. */
  logoHeight: number
  /** Where "Terms and Conditions" and "Privacy Policy" point. They sit beside
   *  the tick a guest gives before paying. A path on the site or a full
   *  address; anything else is refused by the server and the built-in one is
   *  kept. */
  termsUrl: string
  privacyUrl: string
  /** Hotels that have terms of their own. The booking page looks the stay's
   *  hotel up here first and falls back to termsUrl. A hotel that is not in
   *  the list is not an error -- it uses the site-wide link. */
  termsByHotel: HotelTerms[]
}

export interface HotelTerms {
  hotelId: string
  url: string
}

export async function fetchSiteSettings(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/site`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function saveSiteSettings(token: string, settings: SiteSettings) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/site`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(settings),
  })
  return res.json()
}

export async function uploadHomepageSectionImage(file: File) {
  return uploadMedia(file)
}

// ── Upload limits ────────────────────────────────────────────────────────────

// ── What a guest may still ask for ────────────────────────────────────────
//
// How late a guest may ask the desk to cancel, move the dates or change the
// name on a booking, in days before arrival, and whether each is offered at
// all. The guest's booking page draws its panel from this, and the endpoint
// behind it checks the same thing.
export interface BookingPolicyRule { on: boolean; days: number }
export interface BookingPolicy {
  cancel: BookingPolicyRule
  dates: BookingPolicyRule
  name: BookingPolicyRule
}

export interface BookingPolicyResult {
  success: boolean
  message?: string
  policy?: BookingPolicy
  defaults?: BookingPolicy
  maxDays?: number
}

export const DEFAULT_BOOKING_POLICY: BookingPolicy = {
  cancel: { on: true, days: 0 },
  dates: { on: true, days: 0 },
  name: { on: true, days: 0 },
}

export async function fetchBookingPolicy(token: string): Promise<BookingPolicyResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/booking-policy`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function saveBookingPolicy(token: string, policy: BookingPolicy): Promise<BookingPolicyResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/booking-policy`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ policy }),
  })
  return res.json()
}

// ── The same two policies, for one property ───────────────────────────────
//
// Both policies are the property's from 2026-12-24: the site-wide screens
// above set the default, and a hotel can answer for itself. `own` is what
// that property has saved -- null when it has saved nothing, which means it
// uses the site's. The two have to be kept apart on the screen: "the same as
// the site" and "typed by hand to the same numbers" look identical in
// `policy` and behave differently the next time the site's figures move.
//
// Saving `null` is how a property is put back on the site's terms.

export interface HotelPolicyResult<T> {
  success: boolean
  message?: string
  /** What applies at this property: its own answers over the site's. */
  policy?: T
  /** What it has of its own, or null when it has none. */
  own?: T | null
  /** The site-wide one, for the screen to show beside it. */
  site?: T
  defaults?: T
  maxDays?: number
}

export async function fetchHotelBookingPolicy(
  token: string, hotelId: string
): Promise<HotelPolicyResult<BookingPolicy>> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/settings/booking-policy/hotel/${encodeURIComponent(hotelId)}`,
    { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
  )
  return res.json()
}

export async function saveHotelBookingPolicy(
  token: string, hotelId: string, policy: BookingPolicy | null
): Promise<HotelPolicyResult<BookingPolicy>> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/settings/booking-policy/hotel/${encodeURIComponent(hotelId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ policy }),
    }
  )
  return res.json()
}

export async function fetchHotelCancellationPolicy(
  token: string, hotelId: string
): Promise<HotelPolicyResult<CancellationPolicy>> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/settings/cancellation-policy/hotel/${encodeURIComponent(hotelId)}`,
    { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
  )
  return res.json()
}

export async function saveHotelCancellationPolicy(
  token: string, hotelId: string, policy: CancellationPolicy | null
): Promise<HotelPolicyResult<CancellationPolicy>> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/settings/cancellation-policy/hotel/${encodeURIComponent(hotelId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ policy }),
    }
  )
  return res.json()
}

// ── Chasing an unpaid booking ─────────────────────────────────────────────
//
// A Pay Later booking, or the Flexible rooms of a part-paid one, is written
// to once, as many days before arrival as PaymentTerms says, and what is not
// paid for by the property's own cut-off goes back on sale. One reminder goes
// a few days before that.
//
// Off until somebody switches it on. It is the one sweep in this system that
// cancels bookings of its own accord, and the day it arrives there is a
// backlog of unpaid stays that have never been chased.
export interface PaymentChaseSettings {
  on: boolean
  /** Whether the deadline closes the booking, or only shuts the Pay button. */
  cancelOn: boolean
  /** Days before the cut-off an unpaid guest is reminded. Nought is never. */
  reminderDays: number
}

export interface PaymentChaseResult {
  success: boolean
  message?: string
  chase?: PaymentChaseSettings
  defaults?: PaymentChaseSettings
}

export interface PaymentChaseRow {
  bookingRef: string
  hotelName?: string | null
  checkIn: string
  amountDue: number
  paymentMethod: string
  emailAt?: string
  payBy?: string | null
}

export interface PaymentChasePreview {
  success: boolean
  message?: string
  settings?: PaymentChaseSettings
  waiting?: number
  chase?: PaymentChaseRow[]
  close?: PaymentChaseRow[]
  /** Bookings nobody can chase: the guest never opened an account, so there
   *  is no way for them to pay online. Nothing asks them, and nothing
   *  cancels them for it -- these are the desk's to ring. */
  noAccount?: PaymentChaseRow[]
}

export const DEFAULT_PAYMENT_CHASE: PaymentChaseSettings = {
  on: false,
  cancelOn: true,
  reminderDays: 4,
}

export async function fetchPaymentChase(token: string): Promise<PaymentChaseResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/payment-chase`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function savePaymentChase(
  token: string, chase: PaymentChaseSettings
): Promise<PaymentChaseResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/payment-chase`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ chase }),
  })
  return res.json()
}

// ── When a Flexible stay is held on the card, linked, or charged ──────────
//
// Inside `windowDays` of arrival the bank holds the stay on the guest's card;
// further out they are sent a link on that day. The hold is charged
// `chargeHours` before the property's own cut-off, which is on its
// Cancellation Charges screen.
export interface PaymentTermsSettings {
  windowDays: number
  chargeHours: number
}
export const DEFAULT_PAYMENT_TERMS: PaymentTermsSettings = { windowDays: 25, chargeHours: 3 }

export interface PaymentTermsResult {
  success: boolean
  message?: string
  terms?: PaymentTermsSettings
  /** How long the bank keeps a hold, and whether card payments are on at all. */
  holdDays?: number
  cardsOn?: boolean
}

export async function fetchPaymentTerms(token: string): Promise<PaymentTermsResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/payment-terms`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function savePaymentTerms(token: string, terms: PaymentTermsSettings): Promise<PaymentTermsResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/payment-terms`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ terms }),
  })
  return res.json()
}

/** What a cancelled booking's guest is owed. Refunded at the bank by a person
 *  and recorded here: `at`, `amount` and `by` are filled in when it is. */
export interface BookingRefund {
  due: number
  /** What the guest paid, which no refund can be more than. */
  most: number
  at: string | null
  amount: number | null
  by: string | null
}

/** Money owed back to a guest. `payment` is one that never became a booking. */
export interface RefundRow {
  kind: 'booking' | 'payment'
  id: string
  bookingRef: string | null
  guest: string
  email: string | null
  hotel: string | null
  why: string
  at: string | null
  currency: string
  paid: number
  payments: { reference: string | null; transactionId: string; amount: number }[]
  refund: BookingRefund
}

/** A card the bank held for a Flexible booking, and how that ended. */
export interface HoldRow {
  id: string
  bookingRef: string
  guest: string
  hotel: string | null
  timeZone: string
  checkIn: string
  currency: string
  held: number
  transactionId: string | null
  reference: string | null
  state: 'held' | 'releasing' | 'charged' | 'released' | 'cancelled' | 'refused'
  /** When the bank took the hold. */
  heldAt?: string | null
  chargeAt: string | null
  endedAt: string | null
  taken: number
  /** Why somebody should look at it, or null. */
  attention?: string | null
  ifCancelled: { kept: number; released: number } | null
  refund: BookingRefund | null
}

/** Two instants, the second not included. See lib/dateRange. */
type Between = { from?: string; to?: string }

async function readPayments<T>(token: string, path: string, between: Between = {}): Promise<{ success: boolean; message?: string } & T> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/${path}?${new URLSearchParams(between)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

/** One transaction on the bank's own record. */
export interface BankPayment {
  transactionId: string
  reference: string | null
  at: string | null
  amount: number
  currency: string
  /** Taken, as against only held. */
  captured: boolean
  booking: { ref: string; guest: string; email: string; status: string } | null
  returned: boolean
  returnedBy: string | null
  /** Why there is no booking, where that is known. */
  reason: string | null
  /** The guest's unfinished booking, which the server is about to write. */
  willBeBooked: { ref: string; guest: string; hotel: string; checkIn: string } | null
  /** Minutes old: the guest may still be finishing. */
  waiting: boolean
}

/** Asks the bank, so it takes seconds and can fail on its own. The last two
 *  days, or those asked for. `more` means there were too many to send. */
export async function fetchBankPayments(token: string, between: Between = {}): Promise<{ ok: boolean; reason?: string; rows?: BankPayment[]; more?: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/unmatched?${new URLSearchParams(between)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

/** What can be done about a payment with no booking. Only `release` reaches
 *  the bank, and only for a hold that was never charged. */
export type PaymentAct = 'booking' | 'release' | 'refunded'
export async function actOnPayment(token: string, transactionId: string, act: PaymentAct): Promise<{ ok: boolean; message?: string }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/unmatched/${encodeURIComponent(transactionId)}/${act}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

/** All that is owed, and what was given back in those days. */
export const fetchRefunds = (token: string, between?: Between) => readPayments<{ rows?: RefundRow[] }>(token, 'refunds', between)
export const fetchCardHolds = (token: string, between?: Between) => readPayments<{ rows?: HoldRow[]; deskHolds?: number }>(token, 'preauths', between)

/** Record that a booking has been refunded at the bank. Sends the bank
 *  nothing; the server writes the name of whoever is signed in. */
export async function recordBookingRefund(
  token: string, bookingId: string, amount: number
): Promise<{ ok: boolean; message?: string }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/refunds/${encodeURIComponent(bookingId)}/refunded`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ amount }),
  })
  return res.json()
}

/** What the next sweep would do, without it doing anything. */
export async function previewPaymentChase(token: string): Promise<PaymentChasePreview> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/payment-chase/preview`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

// ── What a guest's own booking page offers ────────────────────────────────
//
// Two modules that are not finished: checking in and out online, and sending
// a passport ahead of arrival. Switched off, each one comes off the guest's
// page, the emails that point at it stop, and the endpoint behind it refuses
// -- all three from the one flag, so there is no way to be half off.

export interface GuestFeatures {
  onlineCheckIn: boolean
  passportUpload: boolean
}

export interface GuestFeaturesResult {
  success: boolean
  features?: GuestFeatures
  defaults?: GuestFeatures
  message?: string
}

export const DEFAULT_GUEST_FEATURES: GuestFeatures = {
  onlineCheckIn: false,
  passportUpload: false,
}

export async function fetchGuestFeatures(token: string): Promise<GuestFeaturesResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/guest-features`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function saveGuestFeatures(token: string, features: GuestFeatures): Promise<GuestFeaturesResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/guest-features`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ features }),
  })
  return res.json()
}

// ── What search engines are told ──────────────────────────────────────────
//
// Verification tokens, the analytics ids, and the site's own address. Nothing
// here is secret -- every one of these ends up in the HTML of every page --
// but all of it is written here rather than in the website's code, so a new
// property or a re-verification is a save rather than a deploy.

export interface SeoSettings {
  siteUrl: string
  googleVerification: string
  bingVerification: string
  extraHeadTags: string
  ga4Id: string
  gtmId: string
  indexNowKey: string
  allowIndexing: boolean
}

export interface SeoResult {
  success: boolean
  message?: string
  seo?: SeoSettings
  defaults?: SeoSettings
}

export interface SitemapResult {
  success: boolean
  message?: string
  count?: number
  newest?: string | null
  entries?: { path: string; lastmod: string | null; priority?: number }[]
}

export const DEFAULT_SEO_SETTINGS: SeoSettings = {
  siteUrl: '',
  googleVerification: '',
  bingVerification: '',
  extraHeadTags: '',
  ga4Id: '',
  gtmId: '',
  indexNowKey: '',
  allowIndexing: true,
}

export async function fetchSeoSettings(token: string): Promise<SeoResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/seo`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function saveSeoSettings(token: string, seo: SeoSettings): Promise<SeoResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/seo`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ seo }),
  })
  return res.json()
}

/** What the sitemap holds right now -- a count and the newest change -- so
 *  the panel can show that it works without anybody opening an XML file. */
export async function fetchSitemapStatus(token: string): Promise<SitemapResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/seo/sitemap`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

/** Push every address to IndexNow by hand. Pages ping on their own when they
 *  are saved; this is for a first setup, or edits made before the key was in. */
export async function submitIndexNow(token: string): Promise<{ success: boolean; message?: string }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/seo/indexnow`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

// ── What a cancellation costs ─────────────────────────────────────────────
//
// A different thing from the booking policy above, which is only about how
// late a guest may still *ask* for something. This is money: given that a
// booking is off, how much of it is kept.
//
// The hotel's own written terms are the defaults (confirmed 2026-11-26) --
// free until fourteen days out, half a night until seven, a whole night
// after that, a whole night for a no-show, and prepaid is non-refundable.
// Every figure is here because a hotel's terms move with the season.
export interface CancellationPolicy {
  on: boolean
  /** Free while the property's clock is still before `cutoffTime` on the day
   *  this many days before arrival. */
  freeDays: number
  /** The reduced charge applies until the same hour this many days out. */
  midDays: number
  /** The hour both of those days end at, on the property's clock. "11:59".
   *  Also the deadline for paying for a Flexible stay. */
  cutoffTime: string
  midPercent: number
  latePercent: number
  noShowOn: boolean
  /** Night audit, on the property's clock. "06:00". */
  noShowTime: string
  /** Whether that hour falls on the morning after arrival (the default)
   *  or on the arrival day itself. Six in the morning means tomorrow. */
  noShowNextDay: boolean
  noShowPercent: number
  /** Off by default: "Prepaid reservations are non-refundable." */
  prepaidRefundable: boolean
}

export interface CancellationPolicyResult {
  success: boolean
  message?: string
  policy?: CancellationPolicy
  defaults?: CancellationPolicy
  maxDays?: number
}

export const DEFAULT_CANCELLATION_POLICY: CancellationPolicy = {
  on: true,
  freeDays: 14,
  midDays: 7,
  cutoffTime: '11:59',
  midPercent: 50,
  latePercent: 100,
  noShowOn: true,
  noShowTime: '06:00',
  noShowNextDay: true,
  noShowPercent: 100,
  prepaidRefundable: false,
}

export async function fetchCancellationPolicy(token: string): Promise<CancellationPolicyResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/cancellation-policy`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function saveCancellationPolicy(token: string, policy: CancellationPolicy): Promise<CancellationPolicyResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/cancellation-policy`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ policy }),
  })
  return res.json()
}

// ── How long a guest's passport is kept ───────────────────────────────────
//
// The files are encrypted where they sit, which protects a copy that has
// left the server -- a stolen disk, a backup in the wrong place. Against
// somebody who has the server it buys nothing, because the key is in .env
// beside them. Not holding the document any longer than the desk needs it is
// the part that does, which is what this sets.
export interface PassportRetention { on: boolean; days: number }

export interface PassportRetentionResult {
  success: boolean
  message?: string
  retention?: PassportRetention
  defaults?: PassportRetention
  minDays?: number
  maxDays?: number
}

export interface PassportPurgeResult {
  success: boolean
  message?: string
  on?: boolean
  days?: number
  cutoff?: string
  bookings?: number
  files?: number
  failed?: number
}

// Off, because starting to delete guests' documents is a decision somebody
// makes, not something a deploy begins doing.
export const DEFAULT_PASSPORT_RETENTION: PassportRetention = { on: false, days: 7 }

export async function fetchPassportRetention(token: string): Promise<PassportRetentionResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/passport-retention`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function savePassportRetention(token: string, retention: PassportRetention): Promise<PassportRetentionResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/passport-retention`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ retention }),
  })
  return res.json()
}

// Sweeps now rather than on the hourly timer. Here because the alternative
// way to see whether this is working is to wait a week.
export async function runPassportPurge(token: string): Promise<PassportPurgeResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/passport-retention/run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

// ── Pay Later ─────────────────────────────────────────────────────────────
//
// The third way to pay: the guest leaves a card on the booking page's own
// form, the booking is confirmed with nothing charged, and this property's
// reservations desk takes the payment themselves on their own terminal.
//
// Two settings, and the second matters more than it looks. The card number
// is the only thing in this system that can be spent, so how long it is kept
// after the stay is the whole of its safety: encryption protects a copy that
// has left the server and nothing else.
export interface PayLaterSettings { on: boolean; days: number }

export interface PayLaterSettingsResult {
  success: boolean
  message?: string
  payLater?: PayLaterSettings
  defaults?: PayLaterSettings
  minDays?: number
  maxDays?: number
}

export interface PayLaterPurgeResult {
  success: boolean
  message?: string
  days?: number
  cutoff?: string
  bookings?: number
}

// Off, because offering a way of booking that takes no money is a decision
// somebody makes, not something a deploy begins doing.
export const DEFAULT_PAY_LATER: PayLaterSettings = { on: false, days: 7 }

export async function fetchPayLater(token: string): Promise<PayLaterSettingsResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/pay-later`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function savePayLater(token: string, payLater: PayLaterSettings): Promise<PayLaterSettingsResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/pay-later`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ payLater }),
  })
  return res.json()
}

/** Deletes the cards that are already due, now, instead of waiting for the
 *  hourly sweep. */
export async function runPayLaterPurge(token: string): Promise<PayLaterPurgeResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/pay-later/run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

/** The card the guest left, as the desk sees it. `number` is the whole of it
 *  and is only ever sent to this panel -- the guest's own page gets four
 *  digits. Null once it has been deleted. */
export interface PayLaterCard {
  brand: string
  last4: string
  masked: string
  expiry: string | null
  number: string | null
  addedAt?: string | null
  removed: boolean
  removedAt?: string | null
  /** The number is there and this server cannot read it back -- a changed
   *  encryption key, or a row from another installation. */
  unreadable?: boolean
}

/** The desk recording that it has taken the money itself -- on its own
 *  terminal, for a booking that never went through the gateway.
 *
 *  Only the status and the moment it was said are written. Nothing here
 *  pretends a bank reported anything, and the server refuses this outright
 *  for a booking that does carry a gateway payment: that status is the
 *  bank's answer and must not be typed over. */
export async function markBookingPaid(token: string, bookingId: string, paid = true): Promise<{ success: boolean; message?: string; booking?: BookingRecord }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${encodeURIComponent(bookingId)}/paid`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ paid }),
  })
  return res.json()
}

/** Takes the card off a booking, which is what the desk presses the moment
 *  they have charged it. Everything else about it stays. */
export async function removePayLaterCard(token: string, bookingId: string): Promise<{ success: boolean; message?: string }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${encodeURIComponent(bookingId)}/card`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

// ── The travel sites named in the booking page's savings banner ───────────
//
// Only their names and logos are settings. The price shown under each one is
// the rate this property already publishes to them -- the room's full price,
// before Luxotel's own direct-booking discount, which is never sent out. So
// there is no figure here to keep in step by hand.
export interface RateCompareItem { name: string; logo: string }
export interface RateCompare {
  on: boolean
  items: RateCompareItem[]
  /** How tall every logo in the row is drawn, in pixels. One height for the
   *  whole row: the marks arrive at every proportion, and a shared baseline
   *  is what makes it read as a row rather than a pile. */
  logoHeight: number
}

export interface RateCompareResult {
  success: boolean
  message?: string
  rateCompare?: RateCompare
  defaults?: RateCompareItem[]
  maxItems?: number
  heightRange?: { min: number; max: number; default: number }
}

export const DEFAULT_RATE_COMPARE: RateCompare = {
  on: true,
  items: [
    { name: 'Booking.com', logo: '' },
    { name: 'Expedia', logo: '' },
    { name: 'Airbnb', logo: '' },
  ],
  logoHeight: 20,
}

export async function fetchRateCompare(token: string): Promise<RateCompareResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/rate-compare`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function saveRateCompare(token: string, rateCompare: RateCompare): Promise<RateCompareResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/rate-compare`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ rateCompare }),
  })
  return res.json()
}

/** One adult's document on a booking, and whether it is in. One per adult
 *  rather than one per booking: four adults across two rooms is four
 *  documents, and the desk needs to know which of them is missing. */
export interface PassportSlot {
  roomIndex: number
  person: number
  roomName: string | null
  lead: boolean
  uploaded: boolean
  // Stays true once the retention sweep has taken the file away -- they did
  // send one, and saying otherwise would have the desk chase a guest who
  // did everything right. This is what says the image itself has gone.
  deletedAt: string | null
  fileName: string | null
  fileType: string | null
  uploadedAt: string | null
}

/** Where the desk reads one. Not a public address: the files are outside
 *  everything the API serves as static files, and this endpoint is the only
 *  way to them, behind the admin check -- so it is opened with the token
 *  rather than linked to. */
export function passportUrl(bookingId: string, roomIndex: number, person: number): string {
  return `${API_BASE_URL}/api/v1/bookings/${encodeURIComponent(bookingId)}/passport?room=${roomIndex}&person=${person}`
}

/** Opens one guest's document in a new tab. The browser will not send the
 *  admin token on an ordinary link, so the file is fetched here and shown
 *  from a blob instead. */
export async function openPassport(
  token: string,
  bookingId: string,
  roomIndex: number,
  person: number
): Promise<{ ok: boolean; message?: string }> {
  try {
    const res = await fetch(passportUrl(bookingId, roomIndex, person), { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) {
      const said = await res.json().catch(() => null)
      return { ok: false, message: said?.message || 'That document could not be opened.' }
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener')
    // Long enough for the new tab to have read it; the object would
    // otherwise sit in memory until the panel is reloaded.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return { ok: true }
  } catch {
    return { ok: false, message: 'Could not reach the server.' }
  }
}

export interface UploadLimits {
  /** Megabytes. */
  image: number
  video: number
  /** How hard a picture is squeezed, 50–95. Not a "compression percentage":
   *  how much a given picture saves depends on what is in it. */
  quality: number
  /** The longest side a stored picture may keep. */
  maxEdge: number
}

/** The ends of the two sliders, as the API reports them. */
export interface UploadRange { min: number; max: number; default: number }

export interface UploadLimitsResult {
  success: boolean
  message?: string
  limits?: UploadLimits
  /** The ceiling the panel cannot raise: the proxy in front of the API
   *  refuses a larger body before the app ever sees it. */
  maxMb?: number
  minMb?: { image: number; video: number }
  defaults?: UploadLimits
  quality?: UploadRange
  maxEdge?: UploadRange
}

export const DEFAULT_UPLOAD_LIMITS: UploadLimits = { image: 5, video: 60, quality: 82, maxEdge: 2560 }

export async function fetchUploadLimits(token: string): Promise<UploadLimitsResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/uploads`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function saveUploadLimits(
  token: string,
  limits: Partial<UploadLimits>
): Promise<UploadLimitsResult> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/uploads`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(limits),
  })
  return res.json()
}

// The limits are a setting, so nothing in the panel should print a number
// written into its own source. Held for a few minutes rather than fetched
// every time a picker opens; a change made in Settings is in hand on the next
// page load at worst.
let limitsCache: { at: number; limits: UploadLimits } | null = null
const LIMITS_TTL_MS = 5 * 60 * 1000

export async function getUploadLimits(): Promise<UploadLimits> {
  if (limitsCache && Date.now() - limitsCache.at < LIMITS_TTL_MS) return limitsCache.limits
  const token = localStorage.getItem('adminToken')
  if (!token) return DEFAULT_UPLOAD_LIMITS
  try {
    const r = await fetchUploadLimits(token)
    const limits = r.success && r.limits ? r.limits : DEFAULT_UPLOAD_LIMITS
    limitsCache = { at: Date.now(), limits }
    return limits
  } catch {
    return DEFAULT_UPLOAD_LIMITS
  }
}

/** Saving from Settings has to drop what everything else is holding. */
export function clearUploadLimitsCache() {
  limitsCache = null
}

export interface UploadResult {
  success: boolean
  message?: string
  data?: { fileUrl: string; filename?: string; size?: number; mimetype?: string }
}

/** Which endpoint a file takes is decided by what it is, not by asking. */
export const isVideoFile = (file: File) =>
  file.type.startsWith('video/') || /\.(mp4|webm|ogv|mov|m4v)$/i.test(file.name)

/** Uploads a picture or a video and reports how far along it is.
 *
 *  XMLHttpRequest rather than fetch: fetch cannot report upload progress at
 *  all, so a sixty megabyte video sat behind the word "Uploading…" with no
 *  way to tell a slow upload from a stuck one. That is the whole reason this
 *  exists -- the request itself is the same one.
 *
 *  `onProgress` is given a whole percent, or null when the browser cannot say
 *  (a request whose length it does not know), so a caller can fall back to an
 *  indeterminate bar rather than a bar frozen at zero. */
export async function uploadMedia(
  file: File,
  onProgress?: (percent: number | null) => void,
  limitMb?: number,
  /** Let this one upload be a vector. The server refuses SVG everywhere
   *  else, cleans the file it does accept, and refuses it outright if
   *  anything scriptable survives. */
  allowSvg?: boolean
): Promise<UploadResult> {
  const video = isVideoFile(file)
  const field = video ? 'video' : 'image'
  const url = `${API_BASE_URL}/${video ? 'upload-video-multer' : 'upload-image-multer'}`
    + (!video && allowSvg ? '?svg=1' : '')

  // Shrunk here, before a byte is sent, and shrunk again by the server once
  // it lands. The second pass is the better one; this one exists because a
  // file over the limit never reaches it. Videos are left alone -- re-encoding
  // one in a browser tab is not a thing worth attempting.
  // What it weighed before any of this, so the library can report the whole
  // saving later rather than only the server's half of it.
  const originalBytes = file.size

  let browserEncoded = false

  if (!video) {
    const settings = await getUploadLimits()
    const ceiling = (limitMb ?? settings.image) * 1024 * 1024
    const shrunk = await shrinkImageFile(file, ceiling, settings.quality, settings.maxEdge)
    browserEncoded = shrunk !== file
    file = shrunk
    if (file.size > ceiling) {
      const mb = Math.round((file.size / 1024 / 1024) * 10) / 10
      return {
        success: false,
        message: `That picture is still ${mb} MB after shrinking. The limit is `
          + `${Math.round(ceiling / 1024 / 1024)} MB — it can be changed in Settings → Uploads.`,
      }
    }
  }

  return new Promise((resolve) => {
    const form = new FormData()
    form.append(field, file)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('Authorization', `Bearer ${localStorage.getItem('adminToken') || ''}`)
    xhr.setRequestHeader('X-Original-Bytes', String(originalBytes))
    // Already re-encoded here, so the server should not do it a second time:
    // the bytes a second pass saves are the detail the first one left.
    if (browserEncoded) xhr.setRequestHeader('X-Browser-Encoded', '1')
    // Content-Type is left alone on purpose: the browser has to set the
    // multipart boundary itself.

    xhr.upload.onprogress = (e) => {
      if (!onProgress) return
      onProgress(e.lengthComputable ? Math.round((e.loaded / e.total) * 100) : null)
    }

    // The bytes are gone but the server has not answered yet, which on a big
    // file is a long wait. Showing 100% is honest about the upload and the
    // caller says "finishing" rather than implying it is done.
    xhr.upload.onload = () => onProgress?.(100)

    xhr.onload = () => {
      try {
        resolve(JSON.parse(xhr.responseText))
      } catch {
        resolve({ success: false, message: `The server replied with ${xhr.status}.` })
      }
    }

    // A file over the limit is refused while it is still being sent, and the
    // browser reports that as a failed request rather than letting the reply
    // be read -- so the size is named here as well as by the API.
    xhr.onerror = () =>
      resolve({
        success: false,
        message: limitMb
          ? `The upload failed. ${video ? 'Videos' : 'Pictures'} must be ${limitMb} MB or less.`
          : 'The upload failed. The file may be too large.',
      })
    xhr.onabort = () => resolve({ success: false, message: 'Upload cancelled.' })

    xhr.send(form)
  })
}

export interface AdminUser {
  id: string
  email: string
  fullName: string | null
  firstName: string | null
  lastName: string | null
  status: string
  createdAt: string
  phoneNumber: string | null
  country: string | null
}

export async function fetchAllUsers(token: string, query: Record<string, string> = {}) {
  const qs = new URLSearchParams(query).toString()
  const url = `${API_BASE_URL}/api/v1/users/get-all${qs ? `?${qs}` : ''}`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    cache: 'no-store',
  })
  return res.json()
}

export async function updateAdminUser(
  token: string,
  id: string,
  payload: { firstName?: string; lastName?: string; phoneNumber?: string; country?: string; status?: string }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/users/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function deleteAdminUser(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/users/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export interface CookieConsentRecord {
  id: string
  createdAt: string
  sessionId: string
  page: string | null
  analytics: boolean
  marketing: boolean
  functional: boolean
  necessary: boolean
  ipAddress: string | null
}

export interface CookieStats {
  total: number
  analyticsAccepted: number
  marketingAccepted: number
  functionalAccepted: number
  thisMonth: number
  analyticsRate: number
  marketingRate: number
}

export interface BookingRecord {
  id: string
  createdAt: string
  bookingRef: string
  status: string
  /** When the stay actually began and ended, and who closed it: GUEST from
   *  their bookings page, ADMIN from here, AUTO by the sweep at the
   *  property's check-out time. */
  checkedInAt?: string | null
  checkedOutAt?: string | null
  checkedOutBy?: string | null
  /** The documents the party sent ahead of arriving, one entry per adult,
   *  so reception does not ask for them again. The files themselves are
   *  never named to the browser -- they are fetched through openPassport
   *  above. Absent on a server that predates this. */
  passports?: PassportSlot[] | null
  /** The coupon redeemed on this booking and what it took off, as the
   *  server worked it out. Null where no coupon was used, and on every
   *  booking taken before 2026-11-18. */
  couponCode?: string | null
  couponAmount?: number | null
  firstName: string
  lastName: string
  email: string
  phone: string
  hotelName: string
  checkIn: string
  checkOut: string
  nights: number
  adults: number
  children: number
  rooms: { id: string; name: string; publicRate: number; claytonRate: number }[]
  extras: {
    id: string; name: string; price: number; total: number
    /** Which room it was taken for, and how many days. Null on a booking
     *  taken before add-ons belonged to a room. */
    roomIndex?: number | null
    roomName?: string | null
    mornings?: number | null
    /** How many of that room's party it is for. */
    people?: number | null
  }[]
  specialRequests?: string | null
  subtotal: number
  discount: number
  total: number
  /** "now", "hotel", "later", "hold", "early" when the guest paid for a
   *  Flexible stay when booking it, or "partial" when the booking holds both
   *  Pay Now rooms and Flexible ones. The server decides it. */
  paymentMethod: string
  /** The same, in words. Written by the server so every screen, email and
   *  invoice says one thing. */
  paymentLabel?: string
  /** Only on the single-booking view. A Flexible stay's card: when it is
   *  charged, anything that went wrong charging it, and what is owed back. */
  card?: {
    chargeAt: string | null
    chargeAmount: number
    problem: string | null
    refund: BookingRefund | null
  } | null
  /** Only on the single-booking view, and only while money is owing: when the
   *  payment link goes and when it has to be paid by. */
  chase?: {
    on: boolean
    sent?: boolean
    noAccount?: boolean
    /** The cut-off had gone before a link could be sent. */
    tooLate?: boolean
    emailAt?: string
    payBy?: string | null
    /** When the reminder goes, or went. Neither when none is due. */
    remindAt?: string | null
    remindedAt?: string | null
  } | null
  hotelTimeZone?: string
  /** PAID, PENDING, or PARTIAL — some of the stay paid for and some not. */
  paymentStatus: string
  /** What had to be paid when the booking was made, and what is still owed
   *  now. Both zero on an ordinary fully prepaid booking. `amountDue` goes
   *  to zero when the guest pays the balance or the desk marks it paid. */
  payNowTotal?: number
  amountDue?: number
  /** When that money has to be in by, where the guest has been written to
   *  and told. Null means nobody has chased this booking and nothing
   *  closes. Past it, the guest's own payment page stops taking it and the
   *  rooms that were never paid for go back on sale -- see
   *  services/paymentChase in the backend. */
  paymentDueAt?: string | null
  /** Rooms that went back on sale because nobody paid for them in time.
   *  `whole` is the booking itself being cancelled for it. */
  unpaidReleases?: {
    at: string
    payBy: string | null
    owed: number
    whole: boolean
    rooms: {
      id: string | null; name: string; ratePlan: string | null; claytonRate: number
      party: { adults?: number; underSix?: number; olderChildren?: number } | null
    }[]
  }[] | null
  /** The guest paying off the rest from their own booking page, when they
   *  have. Kept apart from paymentRef, which is the first payment. */
  balancePaymentRef?: string | null
  /** What the bank filed that second payment under -- its Merchant
   *  Reference Number, searchable on their own dashboard. */
  balanceMerchantRef?: string | null
  balanceAmount?: number | null
  balancePaidAt?: string | null
  /** The card left on a Pay Later booking, with its number, for the desk
   *  that has to charge it. Only on the single-booking view -- a list of
   *  fifty does not carry card numbers. Null on every other booking. */
  payLaterCard?: PayLaterCard | null
  /** What the bank did, for bookings taken by card. All null on a booking
   *  written before the gateway existed, or taken at the desk.
   *
   *  `paymentRef` is the bank's transaction id and `paymentMerchantRef`
   *  is the LUX-…-… we sent with it, which their dashboard shows as the
   *  Merchant Reference Number — the two numbers somebody needs to match
   *  a line here against a line there by hand. */
  paymentProvider?: string | null
  paymentRef?: string | null
  paymentMerchantRef?: string | null
  paymentAmount?: number | null
  paymentCurrency?: string | null
  paymentCapturedAt?: string | null
  paymentAuthorizedAt?: string | null
  paymentAuthAmount?: number | null
  paymentCardBrand?: string | null
  paymentCardLast4?: string | null
  paymentApprovalCode?: string | null
  invoice: { id: string; invoiceRef: string; status: string; sentAt: string | null } | null
  // Whether RateTiger was told about this booking. SENT / PENDING / FAILED /
  // SKIPPED; null on bookings made before delivery existed.
  rateTigerStatus?: string | null
  rateTigerResId?: string | null
  rateTigerAttempts?: number
  rateTigerLastError?: string | null
  rateTigerSentAt?: string | null
  childrenAges?: string[]
  hotelId?: string | null
  /** Who is in which room, as the stay was booked. Null on bookings taken
   *  before 2026-11-05, which were priced from the totals. */
  roomOccupancy?: { adults: number; underSix: number; olderChildren: number }[] | null
}

export interface InvoiceRecord {
  id: string
  createdAt: string
  invoiceRef: string
  status: string
  sentAt: string | null
  booking: BookingRecord
}

/** One booking, by its reference or its id -- the endpoint takes either, so
 *  a page can be addressed by the reference an admin actually reads. */
export async function fetchAdminBooking(token: string, ref: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${encodeURIComponent(ref)}`, {
    headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchAdminBookings(
  token: string,
  // from/to are YYYY-MM-DD and mean "stays that touch these days", not
  // "stays that start in them" -- a guest who arrived before the window and
  // is still here during it belongs in the answer.
  query: {
    search?: string; status?: string; page?: number; limit?: number
    from?: string; to?: string
    /** The Payments screen's: whether it is paid, how, and when it was
     *  booked, as instants. `totals` asks for the money over all of them. */
    paymentStatus?: string; method?: string; bookedFrom?: string; bookedTo?: string; totals?: '1'
    /** One property's bookings. Matched on the hotel's name too, because
     *  bookings taken before hotelId existed carry only the name. */
    hotelId?: string
    /** What the desk faces today, against the property's own calendar day.
     *  Not expressible as from/to, which means "stays that touch". */
    desk?: 'arrivals' | 'departures' | 'inhouse' | 'tocollect' | 'bookedtoday'
  } = {}
) {
  const qs = new URLSearchParams(
    Object.fromEntries(
      Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => [k, String(v)])
    )
  ).toString()
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchAdminInvoices(
  token: string,
  query: { search?: string; page?: number; limit?: number } = {}
) {
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))
  ).toString()
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/invoices${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function updateBookingStatus(token: string, id: string, status: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status }),
  })
  return res.json()
}

// Changing a booking is two calls on purpose. The preview works out what the
// change would cost and what would stand in its way; nothing is written until
// the second call. The money comes back from the server rather than being
// worked out here, so what the admin approves is what gets stored.
export interface BookingChange {
  checkIn?: string
  checkOut?: string
  adults?: number
  childrenAges?: string[]
  /** One entry per room, in the same order as roomIds. The server prices each
   *  room on its own when it has this, and pools the totals when it does not
   *  -- which charges less, because an empty place in one room is no use to a
   *  child in another. */
  roomOccupancy?: { adults: number; underSix: number; olderChildren: number }[]
  roomIds?: string[]
  /** The add-ons on the stay, one entry per add-on per room it is taken for.
   *  `roomIndex` points into `roomIds`. Only the id, the room and the
   *  days decide anything: the server checks the property offers it with
   *  that room, re-reads its own price and prices it over whoever is in that
   *  room, so nothing here can invent a price. Sending the key at all
   *  replaces the whole list -- an empty array clears the extras, leaving it
   *  out keeps them. */
  extras?: { id: string; name?: string; roomIndex?: number; mornings?: number; people?: number; total?: number }[]
  /** Whatever the guest asked for, in their own words. */
  specialRequests?: string | null
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
}

export interface BookingChangeQuote {
  success: boolean
  message?: string
  before?: BookingRecord
  after?: {
    checkIn: string
    checkOut: string
    nights: number
    adults: number
    children: number
    rooms: { id: string; name: string; publicRate: number; claytonRate: number }[]
    subtotal: number
    discount: number
    total: number
  }
  detail?: {
    // Whether the room rates were taken afresh or held at what the guest
    // agreed when they booked.
    repriced: boolean
    lines: {
      id: string
      name: string
      publicRate: number
      currentRate: number
      pricedByChannel: boolean
      /** Children of 6–12 charged for in this room, and what they come to
       *  for the whole stay. Null when the party was not given room by room,
       *  because then the charge belongs to the booking rather than to any
       *  one room. */
      chargeableChildren?: number | null
      childrenTotal?: number | null
    }[]
    roomsTotal: number
    childrenTotal: number
    chargeableChildren?: number
    perChildStay?: number
    childPricedByChannel?: boolean
    extrasTotal: number
    couponHeld: number
  }
  // Anything that would stop the change: no room left, or a night RateTiger
  // has closed. Empty means it can go ahead.
  blocked?: string[]
  difference?: number
}

/** A booking an admin writes down for a guest who rang up or walked in.
 *  Everything about the stay is handled exactly as it is on the website --
 *  the price is the server's, the rooms must be on sale, RateTiger is told.
 *  The guest's confirmation can be held back; nothing else can. */
// ── The emails the site sends ──────────────────────────────────────────────

/** One section of an email. `type` says what it is; the rest is whatever
 *  that type lets the admin write. Sections whose content comes from the
 *  booking carry nothing but `on`. */
export interface EmailBlock {
  type: string
  on: boolean
  title?: string
  subtitle?: string
  /** The header bar's picture. When set it is printed in place of `title`,
   *  which becomes its alt text. A full web address: the email is read
   *  somewhere else entirely and cannot resolve a path of ours. */
  logo?: string
  /** How tall that picture is drawn, in pixels. Unset means the size the
   *  email was always drawn at, which is the server's and differs between
   *  the invoice layout and the plainer one. */
  logoHeight?: number
  /** The same on a phone. Unset means it follows `logoHeight`. */
  logoHeightMobile?: number
  text?: string
  heading?: string
  image?: string
  label?: string
  url?: string
}

/** When one of the four timed emails goes out.
 *
 *  `anchor` and `dir` are the server's and cannot be changed here: an email
 *  called "the day before arrival" does not become one sent after departure
 *  by typing in a box. `days`, `time` and `on` are the admin's. */
export interface EmailSchedule {
  on: boolean
  /** The number in the box. Days for the date-anchored emails, minutes for
   *  the unfinished-booking reminder — `unit` says which. One field rather
   *  than two because it is one column on the server. */
  days: number
  /** "HH:MM" on a 24-hour clock, read at the property, not here. Empty for
   *  a delay measured in minutes, which has no hour of day. */
  time: string
  anchor: 'checkIn' | 'checkOut' | 'draft'
  dir: 'before' | 'on' | 'after'
  /** False for the check-out email, which is fixed to the day of departure
   *  and can only have its hour moved. */
  editDays: boolean
  /** What `days` is counted in, and what it is counted from: 'days' from a
   *  date on the stay, 'minutes' from the moment the guest opened the card
   *  form. */
  unit: 'days' | 'minutes'
  /** The bounds the server will clamp to, so the box refuses the same
   *  numbers rather than silently having them changed underneath. */
  min: number
  max: number
}

export interface EmailTemplate {
  kind: string
  name: string
  note: string
  subject: string
  blocks: EmailBlock[]
  /** Whether the admin has saved an arrangement, or this is the built-in. */
  custom: boolean
  /** True for the four that go out because a date arrived. */
  timed?: boolean
  /** Only on those four; null everywhere else. */
  schedule?: EmailSchedule | null
}

/** Somebody who has asked not to receive the timed emails. */
export interface EmailOptOut {
  id: string
  email: string
  /** Which email carried the link they pressed. */
  source: string | null
  createdAt: string
}

export interface EmailBlockKind {
  type: string
  label: string
  /** Its content comes from the booking: it can be moved and turned off,
   *  but not written. */
  locked: boolean
  fields: string[]
  /** Only offered on these emails, or null for all of them. */
  only: string[] | null
}

export async function fetchEmailTemplates(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/emails`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json() as Promise<{
    success: boolean
    emails?: EmailTemplate[]
    blockKinds?: EmailBlockKind[]
    tokens?: { name: string; about: string }[]
    message?: string
  }>
}

export async function saveEmailTemplate(
  token: string, kind: string, payload: { subject: string; blocks: EmailBlock[] }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/emails/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function resetEmailTemplate(token: string, kind: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/emails/${kind}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

/** What it would look like, drawn against a made-up booking. Nothing is
 *  sent and nothing is saved. */
export async function previewEmailTemplate(
  token: string, kind: string, payload: { subject: string; blocks: EmailBlock[] }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/emails/${kind}/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json() as Promise<{ success: boolean; subject?: string; html?: string; message?: string }>
}

/** Moving when a timed email goes out. Saved on its own, so changing the
 *  hour does not count as rewriting the email. */
export async function saveEmailSchedule(
  token: string, kind: string, schedule: { on: boolean; days: number; time: string }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/emails/${kind}/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(schedule),
  })
  return res.json() as Promise<{ success: boolean; message?: string; schedule?: EmailSchedule }>
}

// ─── Maintenance mode ────────────────────────────────────────────────────────

/** A section of the closed page. Which fields it has is the server's answer. */
export type MaintenanceBlock = { type: string; on: boolean } & Record<string, string | number | boolean | undefined>

export interface MaintenancePage {
  background: string
  image: string
  /** Plays over the picture. */
  video: string
  /** How dark the two are made, 0 to 90. */
  shade: number
  text: string
  accent: string
  blocks: MaintenanceBlock[]
}

export interface Maintenance {
  success: boolean
  message?: string
  on: boolean
  since: string | null
  by: string | null
  /** Whether a password lets somebody in while it is closed. Never the password. */
  hasPassword: boolean
  page: MaintenancePage
  standard: MaintenancePage
  kinds: { type: string; label: string; fields: string[]; sizes: Record<string, { min: number; max: number; usual: number }> }[]
}

async function maintenanceCall<T>(token: string, path = '', body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/maintenance${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    cache: 'no-store',
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  return res.json()
}

export const fetchMaintenance = (token: string) => maintenanceCall<Maintenance>(token)
export const switchMaintenance = (token: string, on: boolean) => maintenanceCall<Maintenance>(token, '/switch', { on })
export const saveMaintenancePage = (token: string, page: MaintenancePage) => maintenanceCall<Maintenance>(token, '/page', { page })
/** An empty one takes the password away. */
export const setMaintenancePassword = (token: string, password: string) =>
  maintenanceCall<Maintenance>(token, '/password', { password })
/** Pictures of ours come with {{assets}} in front, for the caller to fill. */
export const previewMaintenance = (token: string, page: MaintenancePage) =>
  maintenanceCall<{ success: boolean; html?: string; message?: string }>(token, '/preview', { page })

/** Whether the website is closed. Open to anybody, as the website asks it too. */
export async function fetchMaintenanceState(): Promise<boolean> {
  const res = await fetch(`${API_BASE_URL}/api/v1/site-settings/maintenance`, { cache: 'no-store' })
  return (await res.json())?.on === true
}

/** One sentence a booking's emails can say about paying, cancelling or a refund. */
export interface BookingWord {
  key: string
  group: 'payment' | 'cancellation' | 'refund'
  /** Which bookings get it. */
  when: string
  /** The values it may use, written {{like_this}}. */
  tokens: string[]
  /** The sentence it came with. */
  standard: string
  /** What it says now. */
  text: string
}

type BookingWordsAnswer = {
  success: boolean
  words?: BookingWord[]
  /** Example values, to show a sentence filled in. */
  sample?: Record<string, string>
  message?: string
}

export async function fetchBookingWords(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/email-wording`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json() as Promise<BookingWordsAnswer>
}

/** All of them at once, by key. One left blank goes back to its standard. */
export async function saveBookingWords(token: string, words: Record<string, string>) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/email-wording`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ words }),
  })
  return res.json() as Promise<BookingWordsAnswer>
}

/** Who has unsubscribed. The owner asked to be able to see this, so that a
 *  guest who opted out is not written to again by hand either. */
export async function fetchEmailOptOuts(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/email-optouts`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json() as Promise<{ success: boolean; optOuts?: EmailOptOut[]; message?: string }>
}

/** Putting somebody back on the list, for the guest who rings up and asks. */
export async function removeEmailOptOut(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/email-optouts/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json() as Promise<{ success: boolean; message?: string }>
}

export interface ManualBooking extends BookingChange {
  /** Which country the guest's number belongs to, so the server can read a
   *  locally written one. Ignored when the number carries its own code. */
  phoneCountry?: string
  hotelId: string
  hotelName: string
  rooms: { id: string }[]
  nights: number
  paymentMethod: 'hotel' | 'now' | 'later'
  sendEmail?: boolean
}

export async function quoteNewBooking(
  token: string,
  stay: { hotelId?: string; checkIn?: string; checkOut?: string; adults?: number; childrenAges?: string[]; roomOccupancy?: BookingChange['roomOccupancy']; roomIds?: string[]; extras?: BookingChange['extras'] }
): Promise<BookingChangeQuote> {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(stay),
  })
  return res.json()
}

export async function createManualBooking(token: string, booking: ManualBooking) {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/manual`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(booking),
  })
  return res.json()
}

export async function previewBookingChange(token: string, id: string, changes: BookingChange): Promise<BookingChangeQuote> {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${id}/preview-change`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(changes),
  })
  return res.json()
}

export async function applyBookingChange(token: string, id: string, changes: BookingChange) {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(changes),
  })
  return res.json()
}

export async function fetchCookieStats(
  token: string,
  query: { page?: number; limit?: number } = {}
) {
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v)]))
  ).toString()
  const url = `${API_BASE_URL}/api/v1/cookies/stats${qs ? `?${qs}` : ''}`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

// ─── Dashboard Stats ──────────────────────────────────────────────────────────

/** Just the three counts the desk works from. Separate from the dashboard's
 *  stats, which read a year of bookings — far too much to ask for three
 *  numbers on a page somebody refreshes all morning. */
export async function fetchDeskToday(token: string, hotelId?: string) {
  const qs = hotelId ? `?hotelId=${encodeURIComponent(hotelId)}` : ''
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/today${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchDashboardStats(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/bookings/stats`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchHotelCount(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/properties/hotels`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchRoomCount(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/rooms`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

// ─── Landing Pages ────────────────────────────────────────────────────────────

export interface LandingPageMeta {
  id: string
  name: string
  slug: string
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
  updatedAt: string
}

export interface PageSection {
  sectionKey: string
  sectionType: string
  groupKey: string
  sortOrder: number
  name: string
  status: 'ACTIVE' | 'INACTIVE'
  badge: string | null
  eyebrow: string | null
  title: string | null
  subtitle: string | null
  description: string | null
  buttonLabel: string | null
  buttonLink: string | null
  secondaryButtonLabel: string | null
  secondaryButtonLink: string | null
  image: string | null
  imageAlt: string | null
  content: unknown
}

export async function fetchAdminPages(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/admin/pages`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchAdminPageById(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/admin/pages/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function createLandingPage(token: string, payload: { name: string; slug: string }) {
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/admin/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function updateLandingPage(
  token: string,
  id: string,
  // hotelId moves the page under a hotel, or back to the top level with null.
  // Left out entirely, it stays where it is.
  payload: {
    name?: string
    slug?: string
    status?: string
    sections?: unknown
    hotelId?: string | null
    // What a search engine and a shared link show for this page.
    metaTitle?: string
    metaDescription?: string
    shareImage?: string
    noIndex?: boolean
  }
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/admin/pages/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
  return res.json()
}

export async function deleteLandingPage(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/admin/pages/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

// ─── Navigation Menu ──────────────────────────────────────────────────────────

export interface NavItem {
  id?: string
  label: string
  href: string
  order: number
  visible: boolean
  openInNewTab: boolean
  children?: NavItem[]
}

/** Says who is asking on a route the website uses too. Those are closed to
 *  everybody but the team while the website is in maintenance. */
export function asTeam(): Record<string, string> {
  const token = typeof window === 'undefined' ? null : localStorage.getItem('adminToken')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/** `hotel` is a hotel id for that hotel's own menu, or empty for the site-wide
 *  one. `exact` stops a hotel with no menu falling back to the site-wide one,
 *  which this screen needs so an empty menu shows as empty rather than as a
 *  copy it is about to save. */
export async function fetchNavMenu(_token?: string, hotel = '') {
  const query = new URLSearchParams()
  if (hotel) { query.set('hotel', hotel); query.set('exact', '1') }
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/nav-menu?${query.toString()}`, {
    cache: 'no-store',
    headers: asTeam(),
  })
  return res.json()
}

// The two buttons under the menu on the site. They are not links in the list
// -- they do not reorder with it, and Book Now does not go to an address at
// all, it opens the booking panel on the right of the page.
export interface MenuButtons {
  manageBooking: { label: string; href: string; visible: boolean }
  bookNow: { label: string; visible: boolean }
}

// How big the menu's text is on the site. A size per level rather than per
// link, so four sub-links are four the same.
export interface MenuText {
  menuSize: number
  subSize: number
  headingSize: number
}

export const DEFAULT_MENU_TEXT: MenuText = { menuSize: 22, subSize: 18, headingSize: 20 }

export const DEFAULT_MENU_BUTTONS: MenuButtons = {
  manageBooking: { label: 'Manage Booking', href: '/account/bookings', visible: true },
  bookNow: { label: 'Book Now', visible: true },
}

export async function saveNavMenu(
  token: string,
  items: NavItem[],
  buttons?: MenuButtons,
  hotel = '',
  text?: MenuText
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/admin/nav-menu`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      items,
      ...(buttons ? { buttons } : {}),
      ...(hotel ? { hotel } : {}),
      ...(text ? { text } : {}),
    }),
  })
  return res.json()
}

// ── Coupons ──────────────────────────────────────────────────────────────────

export interface Coupon {
  id: string
  code: string
  discount: number
  description: string | null
  isActive: boolean
  maxUses: number | null
  usedCount: number
  /** Which property the code is for. Null is the whole website, which is
   *  what every coupon written before 2026-11-18 is. */
  hotelId: string | null
  /** The property's name, so the list does not have to look it up. Null
   *  when the coupon is site-wide, or when the hotel is gone. */
  hotelName?: string | null
  createdAt: string
  updatedAt: string
}

export type CouponPayload = {
  code: string
  discount: number
  description?: string
  isActive?: boolean
  maxUses?: number | null
  /** Empty or null means the whole website. */
  hotelId?: string | null
}

export async function fetchAdminCoupons(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/coupons`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function createAdminCoupon(token: string, data: CouponPayload) {
  const res = await fetch(`${API_BASE_URL}/api/v1/coupons`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function updateAdminCoupon(token: string, id: string, data: Partial<CouponPayload>) {
  const res = await fetch(`${API_BASE_URL}/api/v1/coupons/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function deleteAdminCoupon(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/coupons/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

// ── FAQs ──────────────────────────────────────────────────────────────────────

export interface Faq {
  id: string
  question: string
  answer: string
  category: string | null
  sortOrder: number
  isActive: boolean
  /** Null for the site-wide list, a hotel's id for that hotel's own. */
  hotelId: string | null
  createdAt: string
  updatedAt: string
}

export type FaqPayload = {
  question: string
  answer: string
  category?: string
  sortOrder?: number
  isActive?: boolean
}

// ─── Newsletter / Marketing ───────────────────────────────────────────────────

export interface Subscriber {
  id: string
  firstName: string | null
  email: string
  consent: boolean
  source: string | null
  createdAt: string
  unsubscribedAt: string | null
  /** When the welcome email went to them, or null while it has not. The five
   *  addresses on the list before that email existed have null here; nothing
   *  writes to them until somebody presses Send. */
  welcomeSentAt: string | null
}

export async function fetchSubscribers(
  token: string,
  params: { search?: string; page?: number; limit?: number } = {}
) {
  const query = new URLSearchParams()
  if (params.search) query.set('search', params.search)
  if (params.page) query.set('page', String(params.page))
  if (params.limit) query.set('limit', String(params.limit))

  const res = await fetch(`${API_BASE_URL}/api/v1/newsletter/admin?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

/** Sends the welcome email to one subscriber. `force` is for sending it a
 *  second time: without it the server refuses a row that already has a date,
 *  which is what stops a double-click sending two. */
export async function sendWelcomeEmail(token: string, id: string, force = false) {
  const res = await fetch(`${API_BASE_URL}/api/v1/newsletter/admin/${id}/welcome`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ force }),
  })
  return res.json()
}

export async function deleteSubscriber(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/newsletter/admin/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

/** The export arrives as a file, not JSON, so it is fetched rather than linked:
 *  a plain link cannot carry the Authorization header. */
export async function downloadSubscribersCsv(token: string, search = '') {
  const query = new URLSearchParams()
  if (search) query.set('search', search)
  const res = await fetch(`${API_BASE_URL}/api/v1/newsletter/admin/export?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Export failed.')
  return res.blob()
}

/** `hotel` is a hotel id for that hotel's own block, or empty for the
 *  site-wide one. A hotel that has not set its own shows the site-wide block,
 *  and saving here is what makes it the hotel's. */
export async function saveFaqCta(
  token: string,
  cta: { title: string; text: string; buttonLabel: string; buttonHref: string; enabled: boolean },
  hotel = ''
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/faqs/admin/cta`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...cta, ...(hotel ? { hotel } : {}) }),
  })
  return res.json()
}

/** `hotel` is a hotel id for that hotel's own questions, or empty for the
 *  site-wide list. A hotel with none of its own comes back empty rather than
 *  showing the site-wide questions as though they were its -- the screen says
 *  so in words instead, and offers to copy them. */
export async function fetchAdminFaqs(token: string, hotel = '') {
  const query = new URLSearchParams()
  if (hotel) query.set('hotel', hotel)
  const res = await fetch(`${API_BASE_URL}/api/v1/faqs/admin?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function createAdminFaq(token: string, data: FaqPayload, hotel = '') {
  const res = await fetch(`${API_BASE_URL}/api/v1/faqs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...data, ...(hotel ? { hotel } : {}) }),
  })
  return res.json()
}

/** Start this hotel off with a copy of the site-wide questions, rather than
 *  retyping twenty that differ in two words. */
export async function copyFaqsFromSite(token: string, hotel: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/faqs/admin/copy-from-site`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ hotel }),
  })
  return res.json()
}

/** Delete this hotel's own questions so it goes back to the site-wide list. */
export async function resetFaqsToSite(token: string, hotel: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/faqs/admin/reset-to-site`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ hotel }),
  })
  return res.json()
}

export async function updateAdminFaq(token: string, id: string, data: Partial<FaqPayload>) {
  const res = await fetch(`${API_BASE_URL}/api/v1/faqs/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function deleteAdminFaq(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/faqs/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

// ── Team Management ───────────────────────────────────────────────────────────

export interface TeamMember {
  id: string
  email: string
  fullName: string | null
  roleLabel: string | null
  status: string
  isSuperAdmin: boolean
  permissions: string[]
  createdAt: string
}

export type TeamMemberPayload = {
  email?: string
  password?: string
  fullName: string
  roleLabel?: string
  permissions: string[]
  status?: string
}

export async function fetchTeamMembers(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/team`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function createTeamMember(token: string, data: TeamMemberPayload) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/team`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function updateTeamMember(token: string, id: string, data: Partial<TeamMemberPayload>) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/team/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function deleteTeamMember(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/team/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

// ── Blog ──────────────────────────────────────────────────────────────────────

export interface BlogPost {
  id: string
  title: string
  slug: string
  excerpt: string | null
  content: string
  coverImage: string | null
  category: string | null
  tags: string[]
  author: string
  isPublished: boolean
  sortOrder: number
  // What a search engine and a shared link show for this post.
  metaTitle?: string
  metaDescription?: string
  shareImage?: string
  noIndex?: boolean
  createdAt: string
  updatedAt: string
}

export type BlogPayload = {
  title: string
  excerpt?: string
  content: string
  coverImage?: string
  category?: string
  tags?: string[]
  author?: string
  isPublished?: boolean
  sortOrder?: number
  // What a search engine and a shared link show for this post.
  metaTitle?: string
  metaDescription?: string
  shareImage?: string
  noIndex?: boolean
}

export async function fetchAdminBlogs(token: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/blog/admin`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function createAdminBlog(token: string, data: BlogPayload) {
  const res = await fetch(`${API_BASE_URL}/api/v1/blog`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function updateAdminBlog(token: string, id: string, data: Partial<BlogPayload>) {
  const res = await fetch(`${API_BASE_URL}/api/v1/blog/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  })
  return res.json()
}

export async function deleteAdminBlog(token: string, id: string) {
  const res = await fetch(`${API_BASE_URL}/api/v1/blog/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

export async function createAdminContentPage(
  token: string,
  name: string,
  slug: string,
  hotelId: string | null = null
) {
  const res = await fetch(`${API_BASE_URL}/api/v1/pages/admin/content-pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name, slug, sections: [], hotelId }),
  })
  return res.json()
}

// ─── Gallery ──────────────────────────────────────────────────────────────────

export interface GalleryFile {
  folder: string
  name: string
  url: string
  size: number
  uploadedAt: string
  inUse: boolean
  /** Pictures and videos sit in one library. A video has no thumbnail --
   *  pulling a frame out of one needs ffmpeg, which the server does not have
   *  -- so the grid plays it instead. */
  kind: 'image' | 'video'
}

export interface GalleryListResult {
  success: boolean
  total: number
  page: number
  limit: number
  pages: number
  folders: string[]
  totalBytes: number
  files: GalleryFile[]
  message?: string
}

export async function fetchGallery(
  token: string,
  params: {
    search?: string; page?: number; limit?: number; folder?: string
    kind?: 'image' | 'video'
    /** Offer vectors too. Only the price-comparison logo field asks for this:
     *  an SVG is accepted nowhere else, so it is not put in front of a field
     *  that cannot take one. */
    includeSvg?: boolean
  } = {}
): Promise<GalleryListResult> {
  const query = new URLSearchParams()
  if (params.search) query.set('search', params.search)
  if (params.page) query.set('page', String(params.page))
  if (params.limit) query.set('limit', String(params.limit))
  if (params.folder) query.set('folder', params.folder)
  if (params.kind) query.set('kind', params.kind)
  if (params.includeSvg) query.set('includeSvg', 'true')

  const res = await fetch(`${API_BASE_URL}/api/v1/admin/gallery?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function deleteGalleryImage(
  token: string,
  folder: string,
  name: string,
  force = false
): Promise<{ success: boolean; message?: string; inUse?: boolean }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/gallery/${folder}/${name}${force ? '?force=true' : ''}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
  )
  return res.json()
}

/** The small copy the grid shows. Public on purpose — the full-size file
 *  already is, and an <img> cannot carry a token. */
/** Everything about one file, asked for when the panel opens it rather than
 *  with the listing: dimensions mean opening the file, and the listing covers
 *  every picture on the disk. */
export interface GalleryDetails extends GalleryFile {
  width: number | null
  height: number | null
  format: string | null
  /** A PNG reduced to 256 colours. What the palette bug left behind, and not
   *  something that can be undone -- only replaced. */
  palette: boolean
  shrunk: { before: number; after: number; reason: string | null; originalName: string | null } | null
}

export async function fetchGalleryDetails(
  token: string,
  folder: string,
  name: string
): Promise<{ success: boolean; file?: GalleryDetails; message?: string }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/gallery/details/${encodeURIComponent(folder)}/${encodeURIComponent(name)}`,
    { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
  )
  return res.json()
}

export function galleryThumbUrl(file: { folder: string; name: string }, width = 320) {
  return `${API_BASE_URL}/api/v1/admin/gallery/thumb/${file.folder}/${file.name}?w=${width}`
}

// ── RateTiger message log ─────────────────────────────────────────────────
//
// What RateTiger sent us and what we answered, kept in the database. pm2's
// log files hold the same thing but rotate away, clip long messages, and need
// a shell on the server -- which is no use when the question is "what did
// they send on the 21st" three weeks later.

export interface RateTigerLogRow {
  id: string
  createdAt: string
  direction: 'IN' | 'OUT'
  kind: string
  path: string | null
  hotelCode: string | null
  requestId: string | null
  statusCode: number | null
  ok: boolean
  note: string | null
  durationMs: number | null
}

export interface RateTigerLogList {
  success: boolean
  message?: string
  total: number
  page: number
  limit: number
  pages: number
  kinds: string[]
  retentionDays: number
  logs: RateTigerLogRow[]
}

export interface RateTigerLogDetail {
  success: boolean
  message?: string
  log?: RateTigerLogRow & { request: unknown; response: unknown }
}

export async function fetchRateTigerLogs(
  token: string,
  params: { page?: number; limit?: number; kind?: string; direction?: string; status?: string; search?: string } = {}
): Promise<RateTigerLogList> {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') q.set(k, String(v))
  }
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/ratetiger-logs?${q}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

export async function fetchRateTigerLog(token: string, id: string): Promise<RateTigerLogDetail> {
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/ratetiger-logs/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  return res.json()
}

/** An unfinished booking: a stay somebody opened the card form for and
 *  has not paid for.
 *
 *  Not a booking. Nothing is held by one, the property is not expecting
 *  anybody, and no email has gone out -- all of that waits on the money.
 *  It is listed on its own screen for exactly that reason.
 */
export interface BookingDraftRow {
  bookingRef: string
  /** live: the guest can still finish it. expired: the half hour ran out.
   *  paid: it became a booking. */
  state: 'live' | 'expired' | 'paid'
  guest: string | null
  email: string
  hasAccount: boolean
  hotelName: string
  checkIn: string
  checkOut: string
  nights: number
  adults: number
  children: number
  amount: number
  currency: string
  mode: string
  /** One reference per attempt at the card form. Also what to search for on
   *  Payments when there is money to account for. */
  references: string[]
  createdAt: string
  expiresAt: string
  usedAt: string | null
  bookingId: string | null
  /** When the "you did not finish booking" email went out, or null if it
   *  has not. Each draft gets one, ever. A row can be null for three
   *  different reasons -- the email is switched off, the delay has not
   *  passed, or it was written before the reminder existed -- so the
   *  screen says "not yet" rather than "never". */
  remindedAt: string | null
}

export interface BookingDraftList {
  success: boolean
  drafts: BookingDraftRow[]
  total: number
  page: number
  limit: number
  counts: { live: number; expired: number; paid: number; open: number; all: number }
  /** What each window tab would show, already filtered the same way the
   *  list is, so a tab's number is what pressing it gives you. */
  windows: { h24: number; h48: number; all: number }
  /** The window in force: '24', '48' or 'all'. Not always what was asked
   *  for -- a search is answered from every row there is. */
  within: '24' | '48' | 'all'
  searchedEverything: boolean
  /** How long a row is kept before it is purged, and how long the guest's
   *  button lasts. The two are deliberately very different. */
  keepDays: number
  minutes: number
}

export async function fetchBookingDrafts(
  token: string,
  query: Record<string, string> = {}
): Promise<BookingDraftList> {
  const queryString = new URLSearchParams(query).toString()
  const res = await fetch(
    `${API_BASE_URL}/api/v1/bookings/drafts${queryString ? `?${queryString}` : ''}`,
    {
      headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      cache: 'no-store',
    }
  )
  return res.json()
}
