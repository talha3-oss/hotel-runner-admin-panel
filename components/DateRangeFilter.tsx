'use client'

import { useEffect, useState } from 'react'
import { CalendarDaysIcon } from '@heroicons/react/24/outline'
import { DateRange, Preset, PRESETS, rangeFor } from '../lib/dateRange'

const field = 'rounded-lg border border-gray-300 bg-white py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500'

/** One end of a chosen range. What is typed stays here until it is a whole
 *  date: a browser reports the year 0002 on the way to 2026. */
function Day({ label, value, min, max, onChange }: {
  label: string; value: string; min?: string; max?: string; onChange: (day: string) => void
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { setDraft(value) }, [value])
  return (
    <input
      type="date" aria-label={label} value={draft} min={min} max={max}
      onChange={e => {
        const day = e.target.value
        setDraft(day)
        if (day >= '2000-01-01' && day.length === 10 && !(min && day < min) && !(max && day > max)) onChange(day)
      }}
      onBlur={() => setDraft(value)}
      className={`${field} px-3`}
    />
  )
}

/** The date filter every tab of the Payments screen uses. `of` says which date
 *  it goes by. `any` is off where there is no such thing as every date. */
export default function DateRangeFilter({ of, value, onChange, any = true }: {
  of: string
  value: DateRange
  onChange: (range: DateRange) => void
  any?: boolean
}) {
  const pick = (preset: Preset) => {
    if (preset !== 'custom') return onChange(rangeFor(preset))
    // Starts from what is already on the screen, so there is something to adjust.
    const start = value.from ? value : rangeFor('month')
    onChange({ ...start, preset })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <CalendarDaysIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <select aria-label={`${of} date`} value={value.preset} onChange={e => pick(e.target.value as Preset)} className={`${field} pl-9 pr-8`}>
          {PRESETS.filter(p => any || p.key !== 'any').map(p => (
            <option key={p.key} value={p.key}>{of}: {p.label}</option>
          ))}
        </select>
      </div>
      {value.preset === 'custom' && (
        <>
          <Day label={`${of} from`} value={value.from} max={value.to} onChange={from => onChange({ ...value, from })} />
          <span className="text-sm text-gray-400">to</span>
          <Day label={`${of} to`} value={value.to} min={value.from} onChange={to => onChange({ ...value, to })} />
        </>
      )}
    </div>
  )
}
