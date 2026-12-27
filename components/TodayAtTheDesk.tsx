'use client'

import {
  ArrowRightOnRectangleIcon,
  ArrowLeftOnRectangleIcon,
  KeyIcon,
  BanknotesIcon,
  PlusCircleIcon,
} from '@heroicons/react/24/outline'
import { formatMoney } from '../lib/currency'

// Who the desk is expecting today, at one property.
//
// This sits on Bookings and nowhere else. The front desk and the reservation
// team are given that page; they work a hotel at a time, and the numbers
// have to be the numbers for the hotel in the filter beside them -- which a
// copy on the Dashboard, where there is no hotel chosen, could not be.
//
// Each card is the filter for itself, so the number and the list behind it
// are never two separate controls that can disagree.

export type DeskView = 'arrivals' | 'departures' | 'inhouse' | 'tocollect' | 'bookedtoday'

export interface DeskToday {
  /** The property's own calendar day, not the viewer's. */
  date: string
  arriving: number
  arrived: number
  departing: number
  departed: number
  inHouse: number
  /** Arriving today with the money still to take. PENDING means not taken:
   *  a Pay at Hotel hold is not money in the account. */
  toCollect: number
  toCollectAmount: number
  /** Taken today, in this property's own day. */
  booked: number
  bookedAmount: number
}

const CARDS = [
  {
    key: 'arrivals' as DeskView,
    title: 'Arriving today',
    icon: ArrowRightOnRectangleIcon,
    tint: 'bg-emerald-50 text-emerald-600',
    ring: 'ring-emerald-500',
    count: (t: DeskToday) => t.arriving,
    sub: (t: DeskToday) =>
      t.arriving === 0
        ? 'Nobody expected'
        : `${t.arrived} checked in · ${t.arriving - t.arrived} still to come`,
  },
  {
    key: 'departures' as DeskView,
    title: 'Departing today',
    icon: ArrowLeftOnRectangleIcon,
    tint: 'bg-amber-50 text-amber-600',
    ring: 'ring-amber-500',
    count: (t: DeskToday) => t.departing,
    sub: (t: DeskToday) =>
      t.departing === 0
        ? 'Nobody leaving'
        : `${t.departed} checked out · ${t.departing - t.departed} still in`,
  },
  {
    key: 'inhouse' as DeskView,
    title: 'In house tonight',
    icon: KeyIcon,
    tint: 'bg-blue-50 text-blue-600',
    ring: 'ring-blue-500',
    count: (t: DeskToday) => t.inHouse,
    sub: (t: DeskToday) => (t.inHouse === 0 ? 'No rooms occupied' : 'Checked in and not yet out'),
  },
  {
    key: 'tocollect' as DeskView,
    title: 'To collect today',
    icon: BanknotesIcon,
    tint: 'bg-rose-50 text-rose-600',
    ring: 'ring-rose-500',
    count: (t: DeskToday) => t.toCollect,
    sub: (t: DeskToday) =>
      t.toCollect === 0
        ? 'Everyone arriving has paid'
        : `${formatMoney(t.toCollectAmount)} from today's arrivals`,
  },
  {
    key: 'bookedtoday' as DeskView,
    title: 'Booked today',
    icon: PlusCircleIcon,
    tint: 'bg-violet-50 text-violet-600',
    ring: 'ring-violet-500',
    count: (t: DeskToday) => t.booked,
    sub: (t: DeskToday) =>
      // What the stays are worth, not money received: some of it is only held
      // on a card or still owed.
      t.booked === 0 ? 'No bookings yet' : `Worth ${formatMoney(t.bookedAmount)}`,
  },
]

const number = (n: number) => new Intl.NumberFormat('en-GB').format(n)

function Face({
  title, count, sub, icon: Icon, tint,
}: {
  title: string
  count: number
  sub: string
  icon: React.ElementType
  tint: string
}) {
  return (
    <>
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${tint}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 text-left">
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <p className="text-2xl font-bold tracking-tight text-gray-900">{number(count)}</p>
        <p className="mt-0.5 text-xs text-gray-400">{sub}</p>
      </div>
    </>
  )
}

const shell =
  'flex w-full items-center gap-4 rounded-xl border border-gray-100 bg-white p-5 shadow-sm transition-all hover:border-gray-200 hover:shadow-md'

/** The five cards, each the filter for its own number. */
export default function TodayAtTheDesk({
  today,
  heading = 'Today at the desk',
  active,
  onPick,
}: {
  today: DeskToday
  heading?: string
  active: DeskView | ''
  onPick: (next: DeskView | '') => void
}) {
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-800">{heading}</h2>
        <span className="text-xs text-gray-400">
          {/* Midday, so a timezone cannot roll the label onto another day. */}
          {new Date(`${today.date}T12:00:00`).toLocaleDateString(undefined, {
            weekday: 'long', day: 'numeric', month: 'long',
          })}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {CARDS.map((card) => {
          const face = (
            <Face
              title={card.title}
              count={card.count(today)}
              sub={card.sub(today)}
              icon={card.icon}
              tint={card.tint}
            />
          )

          const on = active === card.key
          return (
            <button
              key={card.key}
              type="button"
              aria-pressed={on}
              // Pressing the one that is already on clears it, so the whole
              // list is one click away rather than a hunt for a reset.
              onClick={() => onPick(on ? '' : card.key)}
              className={`${shell} ${on ? `ring-2 ${card.ring}` : ''}`}
            >
              {face}
            </button>
          )
        })}
      </div>
    </div>
  )
}
