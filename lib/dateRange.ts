/** Days picked on a screen, as YYYY-MM-DD, both included. Blank is no limit. */
export interface DateRange { preset: Preset; from: string; to: string }
export type Preset = 'any' | 'today' | 'week' | 'month' | 'thisMonth' | 'lastMonth' | 'custom'

const pad = (n: number) => String(n).padStart(2, '0')
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const midnight = (day: string, plus = 0) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d + plus)
}

export const PRESETS: { key: Preset; label: string }[] = [
  { key: 'any', label: 'Any date' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'Last 30 days' },
  { key: 'thisMonth', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'custom', label: 'Choose dates…' },
]

export function rangeFor(preset: Exclude<Preset, 'custom'>, now = new Date()): DateRange {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate()
  const between = (from: Date, to: Date) => ({ preset, from: dayOf(from), to: dayOf(to) })
  switch (preset) {
    case 'today': return between(now, now)
    case 'week': return between(new Date(y, m, d - 6), now)
    case 'month': return between(new Date(y, m, d - 29), now)
    case 'thisMonth': return between(new Date(y, m, 1), now)
    case 'lastMonth': return between(new Date(y, m - 1, 1), new Date(y, m, 0))
    default: return { preset, from: '', to: '' }
  }
}

export const ANY_DATE = rangeFor('any')

/** The two ends as instants, the second one not included: midnight to midnight
 *  on this computer's clock, which is the clock the tables are drawn on. */
export function instantsOf({ from, to }: DateRange): { from?: string; to?: string } {
  return {
    ...(from ? { from: midnight(from).toISOString() } : {}),
    ...(to ? { to: midnight(to, 1).toISOString() } : {}),
  }
}

export function within(value: string | null | undefined, range: DateRange): boolean {
  if (!range.from && !range.to) return true
  if (!value) return false
  const at = new Date(value)
  return (!range.from || at >= midnight(range.from)) && (!range.to || at < midnight(range.to, 1))
}
