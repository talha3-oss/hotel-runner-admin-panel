'use client'

// One booking, in full.
//
// This was a modal on the list, and it had outgrown one: a guest, a stay, the
// rooms with who is in each of them, extras, the money, RateTiger's state,
// and an editor that changes all of it -- in a column you had to scroll to
// read. A booking also has a reference an admin says out loud, so it should
// have an address they can send to somebody.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { BedDouble, UtensilsCrossed, User, PersonStanding, Baby, Pencil, AlertTriangle, ChevronDown, Check, ShieldCheck } from 'lucide-react'
import {
  fetchAdminBooking, updateBookingStatus, fetchAdminRooms, fetchAdminRoomTypes,
  previewBookingChange, applyBookingChange, fetchHotels, openPassport,
  removePayLaterCard, markBookingPaid,
  BookingRecord, BookingChange, BookingChangeQuote, Hotel,
} from '../../../../lib/api'
import { formatMoney } from '../../../../lib/currency'
import { RoomLines, RoomOption } from '../RoomPicker'
import PaymentSchedule from '../PaymentSchedule'
import { useConfirm } from '../../../../components/ConfirmProvider'
import {
  ExtrasPicker, ExtrasRoom, PickedExtra, extrasPayload, pickedFromBooking, readHotelExtras,
  extrasWithBooked, pickedAfterRemoval,
} from '../ExtrasPicker'
import {
  STATUS_COLORS, STATUS_LABELS, STATUS_DOTS, STATUS_BORDERS, STATUS_ORDER,
  RT_LABELS, RT_COLORS, RT_HINTS, API_BASE_URL,
  fmtDate, partyPerRoom, partyLabel, partyParts, paymentLine, RoomParty,
} from '../shared'
import Allow, { useCan } from '../../../../components/Allow'

const fmt = formatMoney

/** The status, as a control rather than a native dropdown.
 *
 *  A <select> cannot carry a colour dot, cannot be sized to match the button
 *  beside it, and draws the operating system's own list -- so the page had a
 *  pill that did not look like anything else on it. This is the same
 *  rectangle as "Change booking", and the menu is the page's own.
 *
 *  It never reports the status it already has: see askStatus. */
function StatusMenu({ value, options, disabled, onPick }: {
  value: string
  /** What this person may move it to. */
  options: string[]
  disabled?: boolean
  onPick: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  // Clicking anywhere else, or pressing Escape, closes it -- a menu that can
  // only be dismissed by choosing something traps the admin into a change.
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 ${STATUS_COLORS[value] || 'bg-gray-100 text-gray-600'} ${STATUS_BORDERS[value] || 'border-gray-300'}`}
      >
        <span className={`h-2 w-2 rounded-full ${STATUS_DOTS[value] || 'bg-gray-400'}`} />
        {STATUS_LABELS[value] || value}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 z-20 mt-1.5 w-44 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
        >
          {options.map((option) => (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={option === value}
              onClick={() => { setOpen(false); onPick(option) }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
            >
              <span className={`h-2 w-2 rounded-full ${STATUS_DOTS[option]}`} />
              <span className="flex-1">{STATUS_LABELS[option]}</span>
              {option === value && <Check className="h-4 w-4 text-primary-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white">
      <div className="flex items-baseline justify-between border-b border-gray-100 px-5 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">{title}</h2>
        {aside}
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  )
}

// Who the icon beside a count stands for. Three ages, three shapes -- an
// adult and a child of 6-12 were the same person drawn smaller, which at this
// size is no difference at all, and the whole point of the icon is to be read
// without reading the words.
const PARTY_ICONS = {
  adults: User,
  older: PersonStanding,
  underSix: Baby,
} as const

/** A party with an icon on each piece of it. */
function Party({ party, adultMinAge }: { party: RoomParty; adultMinAge: number }) {
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {partyParts(party, adultMinAge).map((part) => {
        const Icon = PARTY_ICONS[part.kind]
        return (
          <span key={part.kind} className="flex items-center gap-1.5 whitespace-nowrap text-sm text-gray-700">
            <Icon className="h-4 w-4 shrink-0 text-primary-600" />
            {part.text}
          </span>
        )
      })}
    </span>
  )
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-gray-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-gray-900">{value}</dd>
    </div>
  )
}

/** An instant as the clock at the property read it. */
const atProperty = (iso: string, zone: string) => {
  try {
    return new Date(iso).toLocaleString('en-GB', {
      timeZone: zone, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return new Date(iso).toLocaleString('en-GB')
  }
}

export default function BookingPage() {
  const can = useCan()
  const params = useParams<{ ref: string }>()
  const router = useRouter()
  const ref = decodeURIComponent(String(params?.ref || ''))

  const [booking, setBooking] = useState<BookingRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [statusUpdating, setStatusUpdating] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [rtSending, setRtSending] = useState(false)
  const [rtResult, setRtResult] = useState<{ ok: boolean; text: string } | null>(null)
  // Why a guest's document would not open. Rare, and only ever "it is not
  // there any more" -- but a button that does nothing is a support call.
  const [passportProblem, setPassportProblem] = useState('')

  // The Pay Later card: whether its number is on screen, and the press that
  // deletes it. Hidden until somebody asks for it -- a booking page is open
  // at a desk other people walk past, and there is no reason for a card
  // number to be sitting on it while somebody reads the guest's dates.
  const [cardShown, setCardShown] = useState(false)
  const [cardRemoving, setCardRemoving] = useState(false)
  const [cardCopied, setCardCopied] = useState(false)

  // The desk saying it has taken the money on its own terminal. Only shown
  // where that is the only way it could have happened: a booking with no
  // gateway payment behind it. A card payment's status is the bank's
  // answer, and the server refuses to let it be typed over.
  const [payMarking, setPayMarking] = useState(false)
  const askConfirm = useConfirm()
  const markPaid = async (paid: boolean) => {
    if (!booking) return
    // Asked first, both ways: one stray press used to write it straight away.
    const owed = fmt(Number(booking.amountDue) > 0 ? Number(booking.amountDue) : Number(booking.total))
    const sure = await askConfirm(paid
      ? {
          title: 'Mark this booking as paid?',
          lines: [`${booking.bookingRef} — ${owed}`, 'Only confirm if the hotel has already received this money. Nothing is charged to the guest’s card.'],
          confirmLabel: 'Confirm', tone: 'primary',
        }
      : {
          title: 'Mark this booking as unpaid?',
          lines: [booking.bookingRef, 'The money will show as still to be collected. Nothing is returned to the guest.'],
          confirmLabel: 'Confirm', tone: 'primary',
        })
    if (!sure) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setPayMarking(true)
    try {
      const res = await markBookingPaid(token, booking.id, paid)
      if (res.success && res.booking) {
        // The card is not on the answer -- that is a query of its own on
        // the server -- so it is carried across rather than dropped.
        setBooking({ ...booking, ...res.booking, payLaterCard: booking.payLaterCard })
      }
    } finally {
      setPayMarking(false)
    }
  }

  const removeCard = async () => {
    if (!booking) return
    if (!window.confirm(
      'Delete this card?\n\nThe number is gone for good and cannot be charged afterwards. '
      + 'Everything else about the card — the brand, the last four digits and the expiry — stays on the booking.'
    )) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setCardRemoving(true)
    try {
      const res = await removePayLaterCard(token, booking.id)
      if (res.success) {
        setCardShown(false)
        setBooking({
          ...booking,
          payLaterCard: booking.payLaterCard
            ? { ...booking.payLaterCard, number: null, removed: true, removedAt: new Date().toISOString() }
            : null,
        })
      }
    } finally {
      setCardRemoving(false)
    }
  }

  // One line per adult: who has sent a document and who has not. An older
  // server does not send this at all, which reads as nothing to show.
  const passports = booking?.passports || []
  // Counted as received even once the file has been deleted: the question
  // this answers is "did this party send their documents", and they did.
  const received = passports.filter((p) => p.uploaded).length

  // Changing the booking. Nothing is written until Apply, and the quote is
  // what Apply sends -- so the figure approved is the figure stored.
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<BookingChange>({})
  const [quote, setQuote] = useState<BookingChangeQuote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [applying, setApplying] = useState(false)
  const [picked, setPicked] = useState<PickedExtra[]>([])

  // Kept, not read and thrown away, because the editor needs the property's
  // add-ons as well as how many people one of its rooms holds.
  const [hotelExtras, setHotelExtras] = useState<ReturnType<typeof readHotelExtras>>([])

  // What the editor offers while it is open: the above, plus whatever this
  // booking already carries. Frozen when the editor opens rather than
  // recomputed, so the list does not shift under the admin mid-edit.
  const [editExtras, setEditExtras] = useState<ReturnType<typeof readHotelExtras>>([])

  // Whether the two lists the editor is built from have arrived.
  //
  // Flags rather than a length check, because both are legitimately empty --
  // a property may sell no add-ons at all -- and "empty" has to be told from
  // "not here yet". Opening the editor before they land gives it no room
  // codes and no add-ons to offer, which is exactly what the pencil on the
  // bookings list did: it opens this page with the editor already open, and
  // the editor won the race every time.
  const [roomsReady, setRoomsReady] = useState(false)
  // The property's zone, for saying when the guest actually arrived and left.
  const [hotelZone, setHotelZone] = useState('Asia/Amman')
  const [extrasReady, setExtrasReady] = useState(false)

  // A Room row is one (room, rate plan) pair, so the same room appears once
  // per plan under the same name and code.
  const [roomOptions, setRoomOptions] = useState<RoomOption[]>([])

  // What one room at this property holds, so an over-filled room says so
  // while the admin is typing rather than after pressing Check.
  const [roomLimits, setRoomLimits] = useState({ adults: 2, underSix: 2, olderChildren: 2, persons: 3 })
  const [adultMinAge, setAdultMinAge] = useState(13)

  const load = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Admin token not found.'); setLoading(false); return }
    try {
      const result = await fetchAdminBooking(token, ref)
      if (result?.success && result.booking) setBooking(result.booking)
      else setError(result?.message || 'Booking not found.')
    } catch {
      setError('Unable to reach the server.')
    } finally {
      setLoading(false)
    }
  }, [ref])

  useEffect(() => { load() }, [load])

  const loadRooms = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    try {
      const [roomsResult, typesResult] = await Promise.all([
        fetchAdminRooms(token, { limit: '200' }),
        fetchAdminRoomTypes(token),
      ])
      const codes = new Map<string, string>()
      for (const t of (typesResult?.roomTypes || typesResult?.data || []) as { name: string; key?: string }[]) {
        const name = String(t.name || '').trim().toLowerCase()
        const key = String(t.key || '').trim()
        if (!name || !key) continue
        const existing = codes.get(name)
        if (!existing || key.length < existing.length) codes.set(name, key)
      }
      setRoomOptions(
        ((roomsResult?.rooms || roomsResult?.data || []) as { id: string; name: string; roomNumber?: string; roomType?: string }[])
          .map((r) => ({
            id: r.id,
            name: r.name,
            roomNumber: String(r.roomNumber || ''),
            planName: String(r.roomType || ''),
            planCode: codes.get(String(r.roomType || '').trim().toLowerCase()) || '',
          }))
      )
    } catch {
      /* the dropdown falls back to ids */
    } finally {
      // Ready either way: a list that could not be read is not a reason to
      // leave the editor shut for ever.
      setRoomsReady(true)
    }
  }, [])

  useEffect(() => { loadRooms() }, [loadRooms])

  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    // Nothing to wait for: no hotel on the booking means no add-ons to read.
    if (!token || !booking?.hotelId) { if (booking) setExtrasReady(true); return }
    let live = true
    fetchHotels(token)
      .then((result) => {
        if (!live) return
        const hotel = ((result?.hotels || result?.data || []) as Hotel[]).find((h) => h.id === booking.hotelId)
        if (!hotel) return
        const whole = (value: unknown, fallback: number, floor: number) => {
          const n = Math.floor(Number(value))
          return Number.isFinite(n) && n >= floor ? n : fallback
        }
        setRoomLimits({
          adults: whole(hotel.maxAdultsPerRoom, 2, 1),
          underSix: whole(hotel.maxUnderSixPerRoom, 2, 0),
          olderChildren: whole(hotel.maxOlderChildrenPerRoom, 2, 0),
          persons: whole(hotel.maxPersonsPerRoom, 3, 1),
        })
        setAdultMinAge(whole(hotel.adultMinAge, 13, 1))
        setHotelExtras(readHotelExtras(hotel))
        setHotelZone(String(hotel.timezone || 'Asia/Amman'))
      })
      .catch(() => {})
      .finally(() => { if (live) setExtrasReady(true) })
    return () => { live = false }
  }, [booking?.hotelId])

  // Rooms taken off for want of a payment, and the booking itself where that
  // is why it is cancelled.
  const releases = Array.isArray(booking?.unpaidReleases) ? booking!.unpaidReleases : []
  const cancelledUnpaid = booking?.status === 'CANCELLED' ? releases.find((r) => r.whole) : undefined
  const releasedRooms = releases.filter((r) => !r.whole).flatMap((r) => r.rooms.map((room) => ({ ...room, payBy: r.payBy })))
  const hotelWhen = (at: string) =>
    new Date(at).toLocaleString('en-GB', {
      timeZone: booking?.hotelTimeZone || 'Asia/Amman',
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    })

  const planOf = (roomId: string) => roomOptions.find((r) => r.id === roomId)

  const rooms = Array.isArray(booking?.rooms)
    ? (booking!.rooms as {
        id: string; name: string; publicRate: number; claytonRate: number
        /** How this room was sold: a Pay Now plan or a Flexible one, written
         *  down with the booking rather than read off the plan now, because
         *  a plan can be switched in Rate Plans afterwards and that must not
         *  rewrite what a guest has already paid. Missing on bookings taken
         *  before 2026-12-23, which were never part paid. */
        prepaid?: boolean
      }[])
    : []

  // Has this room been paid for?
  //
  // Read off the booking's payment status, not off arithmetic. PARTIAL is
  // the one state where the answer differs room by room -- the Pay Now
  // rooms were charged and the Flexible ones were not -- and it stops being
  // PARTIAL the moment the rest arrives, whether the guest paid it from
  // their own page or the desk pressed Mark as paid. So PAID means all of
  // them and PENDING means none of them, with no room-level guessing.
  const roomPaid = (room: { prepaid?: boolean }) => {
    if (booking?.paymentStatus === 'PAID') return true
    if (booking?.paymentStatus === 'PARTIAL') return room.prepaid !== false
    return false
  }
  const extras = Array.isArray(booking?.extras)
    ? (booking!.extras as {
        id?: string; name: string; price: number; total: number
        roomIndex?: number | null; roomName?: string | null; mornings?: number | null; people?: number | null
      }[])
    : []

  // Who is in which room. Recorded on the booking since 2026-11-05; spread
  // evenly for older ones, which the page labels as the guess it is.
  const party = booking ? partyPerRoom(booking, rooms.length) : { rooms: [] as RoomParty[], recorded: true }

  // Cancelling tells RateTiger and puts the rooms back on sale, and the
  // dropdown did it the instant it was touched -- one mis-click on a
  // confirmed stay and the guest's booking was gone. Anything else is
  // reversible and goes straight through.
  const askStatus = (next: string) => {
    if (next === booking?.status) return
    if (next === 'CANCELLED') setConfirmCancel(true)
    else changeStatus(next)
  }

  const changeStatus = async (next: string) => {
    const token = localStorage.getItem('adminToken')
    if (!token || !booking) return
    setStatusUpdating(true)
    try {
      const result = await updateBookingStatus(token, booking.id, next)
      if (result.success) {
        setBooking({ ...booking, status: next })
        // A cancelled stay cannot be changed, so the editor has to go with
        // it. Left open it still showed the rooms, the add-ons and an Apply
        // button for a booking that is off -- the next thing typed there
        // would have been a change to a cancelled stay.
        if (next === 'CANCELLED') closeEditor()
        // And read the booking back rather than trusting the one field we
        // changed: cancelling also moves rateTigerStatus and the rooms, and
        // the page should show what is stored, not what we guessed.
        load()
      } else alert(result.message || 'Failed to update status.')
    } catch {
      alert('Unable to connect to server.')
    } finally {
      setStatusUpdating(false)
    }
  }

  // Sent in the background on a real booking, so without this there is
  // nothing to press and nothing to read but a badge.
  const sendToRateTiger = async (resStatus = 'Commit') => {
    if (!booking) return
    setRtSending(true)
    setRtResult(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/ratetiger-reservation/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bookingId: booking.id, resStatus }),
      }).then((r) => r.json())

      setRtResult(
        res.success
          ? { ok: true, text: res.resId ? `Delivered. Their reference: ${res.resId}` : 'Delivered to RateTiger.' }
          : { ok: false, text: res.reason || res.message || 'RateTiger did not accept it.' }
      )
      if (res.booking) setBooking((prev) => (prev ? { ...prev, ...res.booking } : prev))
    } catch {
      setRtResult({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setRtSending(false)
    }
  }

  // ── Changing it ──────────────────────────────────────────────────────────

  const openEditor = () => {
    if (!booking) return
    setQuote(null)
    // What is already on the booking, as something the form can edit. Read
    // back by name as well as id, so an add-on renamed since the booking was
    // taken is still ticked rather than quietly dropped on the next change.
    const asBooked: ExtrasRoom[] = rooms.map((room, index) => {
      const option = roomOptions.find((r) => r.id === room.id)
      return {
        index,
        code: String(option?.roomNumber || ''),
        name: String(option?.name || room.name || ''),
        adults: Math.max(1, party.rooms[index]?.adults || 1),
      }
    })
    // The property's add-ons plus anything this booking has that is no longer
    // among them, so nothing already paid for can go missing from the form.
    const offered = extrasWithBooked(hotelExtras, extras)
    setEditExtras(offered)
    setPicked(pickedFromBooking(offered, extras, asBooked, booking.nights))
    setForm({
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      roomIds: rooms.map((r) => r.id),
      roomOccupancy: party.rooms,
      firstName: booking.firstName, lastName: booking.lastName,
      email: booking.email, phone: booking.phone,
      specialRequests: booking.specialRequests ?? '',
    })
    setEditing(true)
  }

  // Arrived from the list's pencil. The editor is what they came for, so it
  // is already open -- and the flag is taken back out of the address, so a
  // reload, or the link sent to somebody else, is just the booking.
  //
  // Read from window rather than useSearchParams: that hook makes the whole
  // page need a Suspense boundary at build time, for one optional flag.
  const autoEdited = useRef(false)
  useEffect(() => {
    if (autoEdited.current || !booking || editing) return
    if (booking.status === 'CANCELLED') return
    if (!can('bookings', 'update')) return
    if (!new URLSearchParams(window.location.search).has('edit')) return
    // Wait for the rooms and the property's add-ons. Opening without them
    // builds the form from nothing: no room codes, so nothing matches, and
    // every add-on on the booking reads as one the property no longer
    // offers. Pressing the pencil on the list hit this every time, while
    // opening the editor by hand from this page never did -- by then both
    // had long since arrived.
    if (!roomsReady || !extrasReady) return
    autoEdited.current = true
    openEditor()
    window.history.replaceState(null, '', window.location.pathname)
    // openEditor reads this render's booking and rooms; listing it would
    // re-run this on every keystroke in the editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking, editing, roomsReady, extrasReady])

  const closeEditor = () => { setEditing(false); setQuote(null); setForm({}); setPicked([]) }

  // The rooms are what the admin edits; the totals are read off them, so the
  // two can never disagree about who is staying.
  const layout = form.roomOccupancy || []

  // How long the stay would be after this change, which is what the extras
  // are priced over -- not the nights the booking has now.
  const editNights = Math.max(
    1,
    Math.round((Date.parse(form.checkOut || '') - Date.parse(form.checkIn || '')) / 86400000) || 1
  )

  // The rooms as the extras are priced over them.
  const extrasRooms: ExtrasRoom[] = (form.roomIds || []).map((id, index) => {
    const room = roomOptions.find((r) => r.id === id)
    return {
      index,
      code: String(room?.roomNumber || ''),
      name: String(room?.name || ''),
      adults: Math.max(1, layout[index]?.adults || 1),
    }
  })

  const totals = {
    adults: layout.reduce((sum, r) => sum + r.adults, 0),
    underSix: layout.reduce((sum, r) => sum + r.underSix, 0),
    olderChildren: layout.reduce((sum, r) => sum + r.olderChildren, 0),
  }

  const changePayload = (): BookingChange => ({
    ...form,
    adults: Math.max(1, totals.adults),
    childrenAges: [
      ...Array(totals.underSix).fill('under6'),
      ...Array(totals.olderChildren).fill('6-12'),
    ],
    // Always sent while the editor is open, so unticking the last add-on
    // takes it off. Leaving the key out would keep what the booking has.
    extras: extrasPayload(editExtras, extrasRooms, picked, editNights),
    specialRequests: form.specialRequests ?? null,
  })

  const runQuote = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token || !booking) return
    setQuoting(true)
    try {
      setQuote(await previewBookingChange(token, booking.id, changePayload()))
    } catch {
      setQuote({ success: false, message: 'Unable to reach the server.' })
    } finally {
      setQuoting(false)
    }
  }

  const runApply = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token || !booking) return
    setApplying(true)
    try {
      const result = await applyBookingChange(token, booking.id, changePayload())
      if (result.success) { setBooking(result.booking); closeEditor() }
      else setQuote({ success: false, message: result.message || 'The change was refused.' })
    } catch {
      setQuote({ success: false, message: 'Unable to reach the server.' })
    } finally {
      setApplying(false)
    }
  }

  if (loading) {
    return (
      <div className="p-8">
        <div className="h-5 w-40 animate-pulse rounded bg-gray-200" />
        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-lg bg-gray-100" />
          ))}
        </div>
      </div>
    )
  }

  if (error || !booking) {
    return (
      <div className="p-8">
        <Link href="/dashboard/bookings" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeftIcon className="h-4 w-4" /> Bookings
        </Link>
        <p className="mt-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error || 'Booking not found.'}
        </p>
      </div>
    )
  }

  const nights = Math.max(1, booking.nights || 1)

  // Everybody staying. The card listed the ages and left the reader to add
  // them up, which is the one number a hotel is looking for.
  const totalGuests =
    booking.adults + party.rooms.reduce((sum, r) => sum + r.underSix + r.olderChildren, 0)

  return (
    <div className="p-6 lg:p-8">
      {/* ── Header ── */}
      <Link href="/dashboard/bookings" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeftIcon className="h-4 w-4" /> Bookings
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-mono text-2xl font-bold text-gray-900">{booking.bookingRef}</h1>
          <p className="mt-0.5 text-xs text-gray-400">
            Invoice: {booking.invoice?.invoiceRef || '—'} · Booked on {fmtDate(booking.createdAt)}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* One control, not a badge next to a copy of itself. It carries the
              status colour so the page still reads at a glance. */}
          <StatusMenu
            value={booking.status}
            options={STATUS_ORDER.filter((s) => s === booking.status || can('bookings', s === 'CANCELLED' ? 'delete' : 'update'))}
            disabled={statusUpdating}
            onPick={askStatus}
          />

          {booking.status !== 'CANCELLED' && !editing && (
            <Allow to="update" module="bookings">
              <button
                onClick={openEditor}
                // border-transparent only so it stands exactly as tall as the
                // status control beside it, which now has a real border.
                className="inline-flex items-center gap-2 rounded-md border border-transparent bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700"
              >
                <Pencil className="h-4 w-4" />
                Change booking
              </button>
            </Allow>
          )}
        </div>
      </div>

      {/* ── Changing it ──
          Full width, because the rooms are a table and a table in a column
          is a column of tables. */}
      {editing && (
        <section className="mt-6 rounded-lg border border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-gray-900">Change booking</h2>
            <button onClick={closeEditor} className="text-xs text-gray-500 hover:text-gray-800">Cancel</button>
          </div>

          <div className="space-y-5 px-5 py-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-gray-600">
                Check-in
                <input
                  type="date" value={form.checkIn || ''}
                  onChange={(e) => { setForm({ ...form, checkIn: e.target.value }); setQuote(null) }}
                  className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-gray-600">
                Check-out
                <input
                  type="date" value={form.checkOut || ''}
                  onChange={(e) => { setForm({ ...form, checkOut: e.target.value }); setQuote(null) }}
                  className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                />
              </label>
              {([['firstName', 'First name'], ['lastName', 'Last name'], ['email', 'Email'], ['phone', 'Phone']] as const).map(([key, label]) => (
                <label key={key} className="text-xs text-gray-600">
                  {label}
                  <input
                    value={(form[key] as string) || ''}
                    onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setQuote(null) }}
                    className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                  />
                </label>
              ))}
            </div>

            <RoomLines
              roomIds={form.roomIds || []}
              occupancy={layout}
              options={roomOptions}
              limits={roomLimits}
              adultMinAge={adultMinAge}
              onChange={(roomIds, roomOccupancy, removedAt) => {
                setForm({ ...form, roomIds, roomOccupancy })
                // An add-on belongs to a room by its position, so taking a
                // room off has to move them with it.
                if (removedAt !== undefined) setPicked(pickedAfterRemoval(picked, removedAt))
                setQuote(null)
              }}
            />

            <ExtrasPicker
              extras={editExtras}
              rooms={extrasRooms}
              picked={picked}
              nights={editNights}
              onChange={(next) => { setPicked(next); setQuote(null) }}
            />

            <label className="block text-xs text-gray-600">
              Special requests
              <textarea
                value={(form.specialRequests as string) || ''}
                onChange={(e) => { setForm({ ...form, specialRequests: e.target.value }); setQuote(null) }}
                rows={2}
                maxLength={1000}
                placeholder="Anything the guest asked for — a quiet room, a late arrival, a cot."
                className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              />
              <span className="mt-0.5 block text-[11px] text-gray-400">
                Sent to the property with the change.
              </span>
            </label>

            <button
              onClick={runQuote}
              disabled={quoting}
              className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-50"
            >
              {quoting ? 'Checking…' : 'Check what this costs'}
            </button>

            {quote && !quote.success && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{quote.message}</div>
            )}

            {quote?.success && quote.after && quote.before && (
              <div className="space-y-2 rounded-md border border-gray-200 bg-white p-3">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="text-gray-400">&nbsp;</div>
                  <div className="font-medium text-gray-400">Now</div>
                  <div className="font-medium text-gray-400">After</div>

                  <div className="text-gray-500">Dates</div>
                  <div className="text-gray-700">{quote.before.checkIn} → {quote.before.checkOut}</div>
                  <div className="font-medium text-gray-900">{quote.after.checkIn} → {quote.after.checkOut}</div>

                  <div className="text-gray-500">Nights</div>
                  <div className="text-gray-700">{quote.before.nights}</div>
                  <div className="font-medium text-gray-900">{quote.after.nights}</div>

                  <div className="text-gray-500">Rooms</div>
                  <div className="text-gray-700">{quote.before.rooms?.length ?? 0}</div>
                  <div className="font-medium text-gray-900">{quote.after.rooms.length}</div>

                  <div className="text-gray-500">Total</div>
                  <div className="text-gray-700">{fmt(quote.before.total)}</div>
                  <div className="font-semibold text-gray-900">{fmt(quote.after.total)}</div>
                </div>

                {/* What the add-ons come to after the change. The total
                    carries it either way, but an admin who has just ticked
                    breakfast wants to see the number it added. */}
                {quote.detail && ((quote.detail.extrasTotal ?? 0) > 0 || extras.length > 0) && (
                  <div className="flex justify-between border-t border-gray-100 pt-2 text-xs">
                    <span className="text-gray-500">Extras</span>
                    <span className="tabular-nums text-gray-900">
                      {fmt(quote.detail.extrasTotal ?? 0)}
                    </span>
                  </div>
                )}

                {/* What the children come to, and in which room. The total
                    carries it either way; without this the admin cannot tell
                    whether a child is being charged for at all. */}
                {quote.detail && quote.after.children > 0 && (
                  <div className="border-t border-gray-100 pt-2 text-xs text-gray-500">
                    {(quote.detail.chargeableChildren ?? 0) === 0 ? (
                      <div>No charge for the children — they take a free place in the room.</div>
                    ) : quote.detail.lines.some((l) => (l.chargeableChildren ?? 0) > 0) ? (
                      quote.detail.lines
                        .filter((l) => (l.chargeableChildren ?? 0) > 0)
                        .map((l, i) => (
                          <div key={i}>
                            {l.name}: {l.chargeableChildren} child
                            {l.chargeableChildren !== 1 ? 'ren' : ''} aged 6–{adultMinAge - 1} ·{' '}
                            {fmt(l.childrenTotal || 0)} for the stay
                          </div>
                        ))
                    ) : (
                      <div>
                        Children: {fmt(quote.detail.childrenTotal)} for the stay, across the booking.
                      </div>
                    )}
                  </div>
                )}

                {quote.detail && (
                  <div className="border-t border-gray-100 pt-2 text-xs text-gray-500">
                    {quote.detail.repriced
                      ? 'The stay moved, so the rooms are priced at today’s rates.'
                      : 'The rooms keep the rate the guest booked at — only the stay itself is priced afresh.'}
                  </div>
                )}

                {/* Where the rate was held but today's is different, say so, or
                    the admin cannot tell they are honouring an old price. */}
                {quote.detail && !quote.detail.repriced &&
                  quote.detail.lines.some((l) => l.currentRate !== l.publicRate) && (
                  <div className="text-xs text-gray-500">
                    {quote.detail.lines.filter((l) => l.currentRate !== l.publicRate).map((l, i) => (
                      <div key={i}>{l.name}: booked at {fmt(l.publicRate)} a night, today’s rate is {fmt(l.currentRate)}.</div>
                    ))}
                  </div>
                )}

                {typeof quote.difference === 'number' && quote.difference !== 0 && (
                  <div className={`text-xs font-medium ${quote.difference > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {quote.difference > 0
                      ? `The guest owes ${fmt(quote.difference)} more.`
                      : `${fmt(Math.abs(quote.difference))} is due back to the guest.`}
                    {' '}Payment is not taken or refunded here — settle it separately.
                  </div>
                )}

                {quote.blocked && quote.blocked.length > 0 ? (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {quote.blocked.map((b, i) => <div key={i}>{b}</div>)}
                  </div>
                ) : (
                  <button
                    onClick={runApply}
                    disabled={applying}
                    className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {applying ? 'Applying…' : 'Apply this change'}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Asking before cancelling ──
          Not a browser confirm(): this one can say what cancelling does,
          which is the part an admin needs before pressing it. */}
      {confirmCancel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setConfirmCancel(false) }}
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Cancel {booking.bookingRef}?
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  The guest keeps their reference but the stay is off.
                  {booking.rateTigerStatus === 'SENT'
                    ? ' RateTiger is told, so the rooms go back on sale on every channel they feed.'
                    : ' RateTiger was never told about this booking, so nothing is sent to them.'}
                </p>
                <p className="mt-2 text-sm text-gray-500">
                  A card on hold is released automatically. If money is owed back, this page then shows how much; you refund it at the bank.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmCancel(false)}
                className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Keep the booking
              </button>
              <button
                // Held open until it is actually done, so "Cancelling..."
                // is read rather than the dialog vanishing on the press and
                // the page looking unchanged for a moment.
                onClick={async () => { await changeStatus('CANCELLED'); setConfirmCancel(false) }}
                disabled={statusUpdating}
                className="rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {statusUpdating ? 'Cancelling…' : 'Yes, cancel it'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {/* ── Left: who and when ── */}
        <div className="space-y-5">
          <Section title="Guest">
            <p className="text-sm font-semibold text-gray-900">{booking.firstName} {booking.lastName}</p>
            <p className="mt-1 text-sm text-gray-500">{booking.email}</p>
            <p className="text-sm text-gray-500">{booking.phone}</p>

            {/* The documents the party sent ahead of arriving. The whole
                point of asking early is that reception does not ask again at
                the counter -- so it is here, under the guest's name, and one
                line per adult, because "2 of 4" is the thing the desk needs
                to know before it starts asking. */}
            {passports.length > 0 && (
              <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
                <p className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" /> Passport / ID
                  </span>
                  <span className={received === passports.length ? 'text-emerald-700' : 'text-amber-700'}>
                    {received} of {passports.length}
                  </span>
                </p>

                <ul className="mt-2 space-y-1.5">
                  {passports.map((slot) => {
                    const who = slot.lead
                      ? `${booking.firstName} ${booking.lastName}`
                      : `Room ${slot.roomIndex + 1} · Person ${slot.person}`
                    return (
                      <li key={`${slot.roomIndex}:${slot.person}`} className="flex items-center justify-between gap-3">
                        <span className={`truncate text-sm ${slot.uploaded ? 'text-gray-700' : 'text-gray-400'}`}>
                          {who}
                          {slot.uploaded && slot.uploadedAt && (
                            <span className="ml-1 text-xs text-gray-400">
                              · {atProperty(slot.uploadedAt, hotelZone)}
                            </span>
                          )}
                        </span>
                        {slot.uploaded && slot.deletedAt ? (
                          // Sent, and since removed under the retention
                          // setting. Shown rather than offering a View that
                          // can only fail.
                          <span
                            className="shrink-0 text-xs text-gray-400"
                            title={`Deleted ${atProperty(slot.deletedAt, hotelZone)} under the passport retention setting`}
                          >
                            Deleted
                          </span>
                        ) : slot.uploaded ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const token = localStorage.getItem('adminToken')
                              if (!token) return
                              setPassportProblem('')
                              const r = await openPassport(token, booking.id, slot.roomIndex, slot.person)
                              if (!r.ok) setPassportProblem(r.message || 'That document could not be opened.')
                            }}
                            className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                          >
                            View
                          </button>
                        ) : (
                          <span className="shrink-0 text-xs text-gray-400">Ask at desk</span>
                        )}
                      </li>
                    )
                  })}
                </ul>

                {passportProblem && <p className="mt-2 text-xs text-red-600">{passportProblem}</p>}
              </div>
            )}
          </Section>

          <Section title="Stay">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Hotel" value={booking.hotelName} />
              <Field label="Nights" value={nights} />
              <Field label="Check-in" value={booking.checkIn} />
              <Field label="Check-out" value={booking.checkOut} />
              {/* When they actually arrived and left, in the property's own
                  time -- the desk reading this is at the property. */}
              {booking.checkedInAt && (
                <Field label="Checked in" value={atProperty(booking.checkedInAt, hotelZone)} />
              )}
              {booking.checkedOutAt && (
                <Field
                  label="Checked out"
                  value={`${atProperty(booking.checkedOutAt, hotelZone)}${
                    booking.checkedOutBy === 'AUTO' ? ' — closed at check-out time'
                    : booking.checkedOutBy === 'GUEST' ? ' — by the guest, online'
                    : ''
                  }`}
                />
              )}
              <div className="col-span-2">
                <Field
                  label={`Guests — ${totalGuests} ${totalGuests === 1 ? 'person' : 'people'} in all`}
                  value={
                    <Party
                      party={{
                        adults: booking.adults,
                        underSix: party.rooms.reduce((s, r) => s + r.underSix, 0),
                        olderChildren: party.rooms.reduce((s, r) => s + r.olderChildren, 0),
                      }}
                      adultMinAge={adultMinAge}
                    />
                  }
                />
              </div>
            </dl>
          </Section>

          <Section title="Payment">
            <dl className="space-y-1">
              <div className="flex justify-between text-sm text-gray-600">
                <span>Public rate total</span><span>{fmt(booking.subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm text-green-600">
                <span>Luxotel saving</span><span>−{fmt(booking.discount)}</span>
              </div>
              {/* Its own line, or the three figures do not add up and the
                  desk reads it as a mistake. */}
              {Number(booking.couponAmount) > 0 && (
                <div className="flex justify-between text-sm text-green-600">
                  <span>Coupon{booking.couponCode ? ` ${booking.couponCode}` : ''}</span>
                  <span>−{fmt(Number(booking.couponAmount))}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-100 pt-2 text-base font-bold text-gray-900">
                <span>Total</span><span>{fmt(booking.total)}</span>
              </div>

              {/* What was taken and what is still owed. Only on a booking
                  that holds both kinds of room: on every other one these are
                  the total and nothing, and printing them would be two extra
                  lines saying what the line above already said. */}
              {Number(booking.amountDue) > 0 && Number(booking.payNowTotal) > 0 && (
                <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <div className="flex justify-between">
                    <span>Paid online (Pay Now rooms)</span>
                    <span className="font-medium">{fmt(Number(booking.payNowTotal))}</span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>Still to collect (Flexible rooms)</span>
                    <span className="font-medium">{fmt(Number(booking.amountDue))}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-amber-700">
                    The guest can pay this from their own booking page. If they do not, take the
                    money and press Mark as paid, or edit the booking and remove the rooms they
                    did not pay for.
                  </p>
                </div>
              )}

              {/* And on a Pay Later booking, where nothing was taken at all. */}
              {Number(booking.amountDue) > 0 && !(Number(booking.payNowTotal) > 0) && (
                <div className="mt-2 flex justify-between text-sm text-amber-700">
                  <span>Still to collect</span>
                  <span className="font-medium">{fmt(Number(booking.amountDue))}</span>
                </div>
              )}

              {/* When this customer is charged, or when they are asked to pay
                  and by when. See PaymentSchedule. */}
              <PaymentSchedule booking={booking} onChanged={() => void load()} />

              {booking.balancePaidAt && (
                <div className="mt-2 flex justify-between text-sm text-emerald-700">
                  {/* Named for the rooms the money was for, not for what
                      was left over. "Balance" reads as bookkeeping; the
                      desk thinks in rooms, and these are the Flexible
                      ones. */}
                  <span>Flexible rooms paid by the guest</span>
                  <span className="font-medium">{fmt(Number(booking.balanceAmount))}</span>
                </div>
              )}

              <p className="pt-1 text-xs text-gray-400">
                {paymentLine(booking)}
              </p>

              {/* Only where the money cannot have been taken by the
                  gateway. A Pay Later booking is the ordinary case: the
                  desk charges the card on its own terminal and nothing
                  tells this server, so somebody has to. */}
              {/* Anything still owed can be settled here, whether or not the
                  gateway took the first half. A fully prepaid booking shows
                  nothing: its status comes from the bank. */}
              {can('bookings', 'update') && ((!booking.paymentRef && booking.paymentMethod !== 'now') || Number(booking.amountDue) > 0) && (
                <div className="pt-2">
                  {booking.paymentStatus === 'PAID' ? (
                    <button
                      type="button"
                      onClick={() => markPaid(false)}
                      disabled={payMarking}
                      className="rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                    >
                      {payMarking ? 'Saving…' : 'Mark as unpaid'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => markPaid(true)}
                        disabled={payMarking}
                        className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-50"
                      >
                        {payMarking ? 'Saving…' : 'Mark as paid'}
                      </button>
                      <p className="mt-1.5 text-xs text-gray-400">
                        Press this once you have taken the money. It is what keeps the night audit
                        from cancelling the booking as an unpaid no-show.
                      </p>
                    </>
                  )}
                </div>
              )}
            </dl>
          </Section>

          {/* ── The card the guest left ──
              Only on a Pay Later booking, and this is the only screen in the
              whole project where a card number is shown at all. Three things
              about it are deliberate:

              it is hidden until somebody presses Show, because this page is
              open at a desk other people walk past; Remove is right beside
              it, because the moment the payment has been taken the number
              should go; and the page says when it will go on its own, so
              nobody is surprised by a booking whose card has vanished. */}
          {booking.payLaterCard && (
            <Section title="Card held for this booking">
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-mono text-sm text-gray-900">
                    {cardShown && booking.payLaterCard.number
                      ? booking.payLaterCard.number.replace(/(.{4})/g, '$1 ').trim()
                      : booking.payLaterCard.masked}
                  </span>
                  <span className="text-xs text-gray-500">
                    {booking.payLaterCard.brand}
                    {booking.payLaterCard.expiry ? ` · expires ${booking.payLaterCard.expiry}` : ''}
                  </span>
                </div>

                {booking.payLaterCard.removed ? (
                  <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-500">
                    The number has been deleted{booking.payLaterCard.removedAt
                      ? ` (${fmtDate(booking.payLaterCard.removedAt)})`
                      : ''}. If this booking is still unpaid, ask the guest for the card again.
                  </p>
                ) : booking.payLaterCard.unreadable ? (
                  <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                    This card cannot be read back on this server. Nothing is wrong with the booking,
                    but the number is not recoverable — ask the guest for it.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setCardShown((v) => !v)}
                        className="rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                      >
                        {cardShown ? 'Hide number' : 'Show number'}
                      </button>
                      {cardShown && booking.payLaterCard.number && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(booking.payLaterCard?.number || '')
                            setCardCopied(true)
                            setTimeout(() => setCardCopied(false), 2000)
                          }}
                          className="rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                        >
                          {cardCopied ? 'Copied' : 'Copy'}
                        </button>
                      )}
                      <Allow to="delete" module="bookings">
                        <button
                          type="button"
                          onClick={removeCard}
                          disabled={cardRemoving}
                          className="rounded-md border border-red-200 px-3 py-1.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          {cardRemoving ? 'Deleting…' : 'Remove card'}
                        </button>
                      </Allow>
                    </div>
                    <p className="text-xs text-gray-400">
                      Charge it on your own terminal, then press <strong>Remove card</strong>. The
                      security code was never asked for — card rules forbid storing one — so a
                      terminal that insists on it needs the guest on the telephone. The number is
                      deleted on its own a set number of days after check-out
                      (Settings &rarr; Payments).
                    </p>
                  </>
                )}
              </div>
            </Section>
          )}
        </div>

        {/* ── Right: the rooms and everything about them ── */}
        <div className="space-y-5 lg:col-span-2">
          <Section
            title="Rooms and who is in them"
            aside={
              !party.recorded && rooms.length > 0 ? (
                <span className="text-[11px] text-amber-600">
                  Booked before this was recorded — shown spread evenly
                </span>
              ) : null
            }
          >
            {cancelledUnpaid && (
              <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                Cancelled automatically: {fmt(cancelledUnpaid.owed)} was not paid
                {cancelledUnpaid.payBy && <> by <strong>{hotelWhen(cancelledUnpaid.payBy)}</strong> (hotel time)</>}.
              </p>
            )}
            {rooms.length === 0 ? (
              <p className="text-sm text-gray-400">No rooms on this booking.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {rooms.map((room, i) => {
                  const plan = planOf(room.id)
                  const here = party.rooms[i]
                  return (
                    <div key={i} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-sm font-medium text-gray-900">
                          <span className="w-4 shrink-0 text-right text-xs text-gray-400">{i + 1}</span>
                          <BedDouble className="h-4 w-4 shrink-0 text-primary-600" />
                          {room.name}
                          {/* Which rooms the money has come in for. The
                              reservations team reads this list to decide
                              whom to chase and what to take off a part-paid
                              booking, and until now it said only what the
                              rooms cost. */}
                          {/* A cancelled room nobody paid for is owed by nobody. */}
                          {(roomPaid(room) || booking.status !== 'CANCELLED') && (
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                roomPaid(room) ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                              }`}
                              title={
                                roomPaid(room)
                                  ? 'The money for this room is in'
                                  : room.prepaid === false
                                    ? 'Sold on a Flexible rate, so it was not charged when the booking was made'
                                    : 'Nothing has been taken for this booking yet'
                              }
                            >
                              {roomPaid(room) ? 'Paid' : 'Unpaid'}
                            </span>
                          )}
                        </p>
                        {plan?.planName && (
                          <p className="mt-1 flex items-center gap-2 text-xs text-gray-400">
                            <span className="w-4 shrink-0" />
                            <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-primary-500" />
                            {plan.planCode && <span className="font-mono">{plan.planCode}</span>}
                            {plan.planName}
                          </p>
                        )}
                      </div>

                      {here ? <Party party={here} adultMinAge={adultMinAge} /> : <span className="text-sm text-gray-400">—</span>}

                      {/* The stay total only when it is a different number
                          from the nightly one. On a one-night booking the two
                          are the same, and printing it twice reads as though
                          something has gone wrong. */}
                      <p className="whitespace-nowrap text-right text-sm text-gray-500">
                        {fmt(room.claytonRate)} / night
                        {nights > 1 && (
                          <span className="block text-xs text-gray-400">
                            {fmt(room.claytonRate * nights)} for {nights} nights
                          </span>
                        )}
                      </p>
                    </div>
                  )
                })}
              </div>
            )}

            {releasedRooms.length > 0 && (
              <div className="mt-4 border-t border-gray-200 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">No longer on this booking</p>
                {releasedRooms.map((room, i) => {
                  const people = room.party
                    ? (room.party.adults || 0) + (room.party.underSix || 0) + (room.party.olderChildren || 0)
                    : 0
                  return (
                    <div key={i} className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
                          <BedDouble className="h-4 w-4 shrink-0 text-gray-400" />
                          <span className="line-through">{room.name}</span>
                          <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            Cancelled &mdash; not paid
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {[
                            room.ratePlan,
                            people > 0 ? `${people} ${people === 1 ? 'person' : 'people'}` : null,
                            room.payBy ? `payment was due ${hotelWhen(room.payBy)} (hotel time)` : null,
                          ].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <p className="whitespace-nowrap text-sm text-gray-400">{fmt(room.claytonRate)} / night</p>
                    </div>
                  )
                })}
              </div>
            )}
          </Section>

          {extras.length > 0 && (
            <Section title="Extras">
              <div className="space-y-1">
                {extras.map((e, i) => (
                  <div key={i} className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 text-gray-700">
                      {e.name}
                      {/* Which room it is for, how many days of it, and for
                          how many people -- an add-on belongs to a room now,
                          and "Breakfast" on its own does not say whose. */}
                      {e.roomName && <span className="text-gray-400"> — {e.roomName}</span>}
                      {typeof e.mornings === 'number' && e.mornings > 0 && (
                        <span className="text-gray-400">
                          {' '}· {e.mornings} day{e.mornings === 1 ? '' : 's'}
                          {typeof e.people === 'number' && e.people > 0
                            ? ` · ${e.people} ${e.people === 1 ? 'person' : 'people'}`
                            : ''}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-gray-500">{fmt(e.total || e.price)}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {booking.specialRequests && (
            <Section title="Special requests">
              {/* As the guest wrote it, line breaks and all. It goes to the
                  property on the reservation as well. */}
              <p className="whitespace-pre-wrap text-sm text-gray-700">{booking.specialRequests}</p>
            </Section>
          )}

          {booking.rateTigerStatus && (
            <Section
              title="RateTiger"
              aside={
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${RT_COLORS[booking.rateTigerStatus] || 'bg-gray-100 text-gray-600'}`}>
                  {RT_LABELS[booking.rateTigerStatus] || booking.rateTigerStatus}
                </span>
              }
            >
              <p className="text-xs text-gray-500">{RT_HINTS[booking.rateTigerStatus] || ''}</p>
              {booking.rateTigerResId && (
                <p className="mt-1 text-xs text-gray-400">
                  Their reference: <span className="font-mono">{booking.rateTigerResId}</span>
                </p>
              )}
              {booking.rateTigerSentAt && (
                <p className="mt-1 text-xs text-gray-400">Delivered {fmtDate(booking.rateTigerSentAt)}</p>
              )}
              {booking.rateTigerLastError && booking.rateTigerStatus !== 'SENT' && (
                <p className="mt-1 break-words text-xs text-red-600">{booking.rateTigerLastError}</p>
              )}
              {/* A delivered push can still have gone to the wrong property:
                  RateTiger echoes the hotel it filed the booking against, and
                  a reply that names another one is recorded here. Amber, not
                  red — it did arrive, just not where it should have. */}
              {booking.rateTigerLastError && booking.rateTigerStatus === 'SENT' && (
                <p className="mt-2 break-words rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {booking.rateTigerLastError}
                </p>
              )}
              {(booking.rateTigerAttempts ?? 0) > 1 && (
                <p className="mt-1 text-xs text-gray-400">{booking.rateTigerAttempts} attempts</p>
              )}

              {rtResult && (
                <div className={`mt-2 rounded-md px-3 py-2 text-xs ${rtResult.ok ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'border border-red-200 bg-red-50 text-red-700'}`}>
                  {rtResult.text}
                </div>
              )}

              {booking.rateTigerStatus !== 'SKIPPED' && (
                <div className="mt-3 flex gap-2">
                  <Allow to="update" module="bookings">
                    <button
                      onClick={() => sendToRateTiger('Commit')}
                      disabled={rtSending}
                      className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      {rtSending ? 'Sending…' : booking.rateTigerStatus === 'SENT' ? 'Send again' : 'Send to RateTiger'}
                    </button>
                  </Allow>
                  {booking.status === 'CANCELLED' && (
                    <Allow to="update" module="bookings">
                      <button
                        onClick={() => sendToRateTiger('Cancel')}
                        disabled={rtSending}
                        className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Send cancellation
                      </button>
                    </Allow>
                  )}
                </div>
              )}
            </Section>
          )}
        </div>
      </div>
    </div>
  )
}
