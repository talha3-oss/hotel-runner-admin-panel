'use client'

import Link from 'next/link'
import {
  ArrowRightOnRectangleIcon,
  ArrowLeftOnRectangleIcon,
  KeyIcon,
} from '@heroicons/react/24/outline'

// Who the desk is expecting today.
//
// On the Dashboard these answer "what does today ask of me" the moment the
// panel opens. On Bookings they are the same three numbers *and* the filter
// that shows them, because the front desk and the reservation team work from
// that page and may never open the Dashboard at all.
//
// One component for both, so the wording and the arithmetic cannot drift
// apart between the page that counts and the page that lists.

export type DeskView = 'arrivals' | 'departures' | 'inhouse'

export interface DeskToday {
  /** The property's own calendar day, not the viewer's. */
  date: string
  arriving: number
  arrived: number
  departing: number
  departed: number
  inHouse: number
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

/**
 * The three cards.
 *
 * Given `onPick` they are the filter itself and show which one is on; given
 * nothing they link across to Bookings, which is what the Dashboard wants.
 */
export default function TodayAtTheDesk({
  today,
  heading = 'Today at the desk',
  active,
  onPick,
}: {
  today: DeskToday
  heading?: string
  active?: DeskView | ''
  onPick?: (next: DeskView | '') => void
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

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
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

          if (!onPick) {
            return (
              <Link key={card.key} href={`/dashboard/bookings?desk=${card.key}`} className={shell}>
                {face}
              </Link>
            )
          }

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
