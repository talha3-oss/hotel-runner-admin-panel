// What the bookings list and one booking's page both need to say.
//
// They were one file until the detail outgrew a modal. These live here rather
// than in either of them so the two cannot start describing the same booking
// differently -- a badge that reads Sent on the list and Pending on the page
// is worse than no badge at all.

export const STATUS_COLORS: Record<string, string> = {
  CONFIRMED: 'bg-green-100 text-green-700',
  PENDING: 'bg-yellow-100 text-yellow-700',
  CANCELLED: 'bg-red-100 text-red-700',
  // The two ends of the stay itself, set by the guest's own buttons, the
  // desk, or the sweep that closes a stay at the property's check-out time.
  CHECKED_IN: 'bg-sky-100 text-sky-700',
  CHECKED_OUT: 'bg-gray-200 text-gray-700',
  // The guest never came. Amber rather than red: nothing went wrong with
  // the booking, and on a prepaid stay the property kept the money.
  NO_SHOW: 'bg-amber-100 text-amber-800',
}

// The same three statuses, as a dropdown wants them: a label to read and a
// dot to recognise. A native <select> cannot be told to show either, which is
// why the booking page draws its own.
export const STATUS_LABELS: Record<string, string> = {
  CONFIRMED: 'Confirmed',
  PENDING: 'Pending',
  CANCELLED: 'Cancelled',
  CHECKED_IN: 'Checked in',
  CHECKED_OUT: 'Checked out',
  NO_SHOW: 'No show',
}

export const STATUS_DOTS: Record<string, string> = {
  CONFIRMED: 'bg-green-500',
  PENDING: 'bg-yellow-500',
  CANCELLED: 'bg-red-500',
  CHECKED_IN: 'bg-sky-500',
  CHECKED_OUT: 'bg-gray-500',
  NO_SHOW: 'bg-amber-500',
}

// A border in the status's own colour, so the control reads as a button
// beside the one next to it rather than as a tinted patch of background.
export const STATUS_BORDERS: Record<string, string> = {
  CONFIRMED: 'border-green-300',
  PENDING: 'border-yellow-300',
  CANCELLED: 'border-red-300',
  CHECKED_IN: 'border-sky-300',
  CHECKED_OUT: 'border-gray-400',
  NO_SHOW: 'border-amber-300',
}

// In the order a stay goes through them, with the two that end it badly
// last. No show sits beside cancelled because that is where a stay goes
// when nobody arrives -- but it is not the same thing, and nothing moves
// when it is picked: no message to RateTiger, no email, no money.
export const STATUS_ORDER = ['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'NO_SHOW', 'CANCELLED']

export const PAYMENT_COLORS: Record<string, string> = {
  PAID: 'bg-blue-100 text-blue-700',
  PENDING: 'bg-gray-100 text-gray-600',
  // Some of the stay paid for and some not: a booking holding both Pay Now
  // rooms and Flexible ones. Its own colour, because it is neither of the
  // other two and reading it as "Paid" is how money goes uncollected.
  PARTIAL: 'bg-amber-100 text-amber-800',
}

// Whether RateTiger was told about this booking. Until they know, their
// channels keep offering a room that is already sold — so a booking stuck at
// Pending is a double-booking waiting to happen, not a cosmetic detail.
export const RT_LABELS: Record<string, string> = {
  SENT: 'Sent',
  PENDING: 'Pending',
  FAILED: 'Failed',
  SKIPPED: 'Not connected',
}

export const RT_COLORS: Record<string, string> = {
  SENT: 'bg-emerald-100 text-emerald-700',
  PENDING: 'bg-amber-100 text-amber-700',
  FAILED: 'bg-red-100 text-red-700',
  SKIPPED: 'bg-gray-100 text-gray-500',
}

export const RT_HINTS: Record<string, string> = {
  SENT: 'RateTiger has this booking.',
  PENDING: 'Not delivered yet — it is retried automatically every few minutes.',
  FAILED: 'RateTiger refused it. Retrying will not help; see the reason.',
  SKIPPED: 'This property has no RateTiger hotel code, so nothing is sent.',
}

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3402'

export function fmtDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch {
    return iso
  }
}

export type RoomParty = { adults: number; underSix: number; olderChildren: number }

/** Who is in each booked room.
 *
 *  A booking taken since 2026-11-05 carries its own arrangement. An older one
 *  carries none, so the party is spread as evenly as it divides -- which is a
 *  guess, and the page says so rather than presenting it as fact. */
export function partyPerRoom(
  booking: { adults: number; childrenAges?: string[]; children?: number; roomOccupancy?: RoomParty[] | null },
  roomCount: number
): { rooms: RoomParty[]; recorded: boolean } {
  const count = Math.max(1, roomCount)
  const stored = Array.isArray(booking.roomOccupancy) ? booking.roomOccupancy : null

  if (stored && stored.length === count) {
    return {
      recorded: true,
      rooms: stored.map((r) => ({
        adults: Math.max(1, Number(r.adults) || 1),
        underSix: Math.max(0, Number(r.underSix) || 0),
        olderChildren: Math.max(0, Number(r.olderChildren) || 0),
      })),
    }
  }

  const ages = Array.isArray(booking.childrenAges) ? booking.childrenAges : []
  const older = ages.filter((a) => a === '6-12').length
  const younger = ages.length > 0 ? ages.length - older : Number(booking.children) || 0
  const adults = Math.max(count, Number(booking.adults) || 1)

  const share = (total: number, floor: number) =>
    Array.from({ length: count }, (_, i) =>
      Math.max(floor, Math.floor(total / count) + (i < total % count ? 1 : 0))
    )

  const a = share(adults, 1)
  const o = share(older, 0)
  const u = share(younger, 0)
  return { recorded: false, rooms: a.map((_, i) => ({ adults: a[i], underSix: u[i], olderChildren: o[i] })) }
}

/** "2 adults, 1 child aged 6–12, 1 under 6" — whoever is actually there.
 *  For places that read as a sentence; where there is room to draw them,
 *  partyParts gives the same thing a piece at a time so each can have its
 *  own icon. */
export function partyLabel(party: RoomParty, adultMinAge = 13) {
  return partyParts(party, adultMinAge)
    .map((p) => p.text)
    .join(', ')
}

/** The same party split by who they are, so a row can put an icon beside
 *  each. An age band with nobody in it is left out entirely rather than
 *  drawn as a zero. */
export function partyParts(party: RoomParty, adultMinAge = 13) {
  return [
    { kind: 'adults' as const, count: party.adults, text: `${party.adults} adult${party.adults === 1 ? '' : 's'}` },
    party.olderChildren > 0
      ? {
          kind: 'older' as const,
          count: party.olderChildren,
          text: `${party.olderChildren} child${party.olderChildren === 1 ? '' : 'ren'} aged 6–${adultMinAge - 1}`,
        }
      : null,
    party.underSix > 0
      ? { kind: 'underSix' as const, count: party.underSix, text: `${party.underSix} under 6` }
      : null,
  ].filter(Boolean) as { kind: 'adults' | 'older' | 'underSix'; count: number; text: string }[]
}

/** How a booking is paid for and where that stands, on one line.
 *
 *  The label is the server's and already says what is held, owed or let go.
 *  The status only adds whether the money is in. On a cancelled booking that
 *  was never paid there is nothing left to wait for, so nothing is added:
 *  "Card hold released · PENDING" read as if the bank still had work to do. */
export function paymentLine(b: {
  status: string
  paymentStatus: string
  paymentMethod?: string | null
  paymentLabel?: string | null
}): string {
  const standing: Record<string, string> = {
    PAID: 'Paid',
    PENDING: b.status === 'CANCELLED' ? '' : 'Not paid yet',
  }
  return [b.paymentLabel || b.paymentMethod, standing[b.paymentStatus]].filter(Boolean).join(' · ')
}
