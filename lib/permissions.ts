// What a member of the team may do in the panel.
//
// A permission is "<module>:<action>". This is the same table as the server's
// utils/teamPermissions.js, with names for people to read; keep the two in
// step. Hiding a button here is a courtesy: the server refuses on its own.

export type Action = 'read' | 'write' | 'update' | 'delete'

export const ACTIONS: { key: Action; label: string; hint: string }[] = [
  { key: 'read', label: 'Read', hint: 'Open and look' },
  { key: 'write', label: 'Write', hint: 'Add new' },
  { key: 'update', label: 'Update', hint: 'Change' },
  { key: 'delete', label: 'Delete', hint: 'Remove' },
]

type Module = {
  key: string
  label: string
  /** Not every module has all four: nobody creates a payment by hand. */
  actions: Action[]
  /** Said where an action means something particular here. */
  note?: string
}

const ALL: Action[] = ['read', 'write', 'update', 'delete']

export const MODULE_GROUPS: { label: string; modules: Module[] }[] = [
  {
    label: 'Bookings and money',
    modules: [
      { key: 'bookings', label: 'Bookings', actions: ALL, note: 'Delete is cancelling a booking, or removing its saved card.' },
      { key: 'payments', label: 'Payments', actions: ['read', 'update'], note: 'Update is charging or releasing a card hold, and marking a refund.' },
      { key: 'invoices', label: 'Invoices', actions: ['read'] },
      { key: 'customers', label: 'Customers', actions: ['read', 'update', 'delete'] },
      { key: 'coupons', label: 'Coupons', actions: ALL },
    ],
  },
  {
    label: 'Hotels and rooms',
    modules: [
      { key: 'hotels', label: 'Hotels', actions: ALL },
      { key: 'locations', label: 'Countries & Locations', actions: ALL },
      { key: 'rooms', label: 'Rooms', actions: ALL },
      { key: 'ratePlans', label: 'Rate Plans', actions: ALL },
      { key: 'ari', label: 'Rates & Availability', actions: ['read'] },
      { key: 'extras', label: 'Extras', actions: ALL },
    ],
  },
  {
    label: 'Website',
    modules: [
      { key: 'homepage', label: 'Homepage Content', actions: ALL, note: 'Update covers the menu and the footer too.' },
      { key: 'pages', label: 'Pages', actions: ALL },
      { key: 'blog', label: 'Blog', actions: ALL },
      { key: 'faqs', label: 'FAQs', actions: ALL },
      { key: 'gallery', label: 'Gallery', actions: ['read', 'write', 'delete'] },
      { key: 'marketing', label: 'Marketing', actions: ['read', 'write', 'delete'], note: 'Write is sending the welcome email.' },
      { key: 'cookies', label: 'Cookie Consents', actions: ['read'] },
    ],
  },
  {
    label: 'System',
    modules: [{ key: 'settings', label: 'Settings', actions: ['read', 'update'], note: 'Every tab: email, payments and policies included.' }],
  },
]

export const MODULES = MODULE_GROUPS.flatMap((group) => group.modules)

export type Person = { isSuperAdmin?: boolean; permissions?: string[] } | null

/** Whether somebody may do this. A bare "<module>" is from before the four
 *  actions existed, and still means all of them. */
export function allows(person: Person, module: string, action: Action): boolean {
  if (person?.isSuperAdmin) return true
  const held = person?.permissions || []
  return held.includes(module) || held.includes(`${module}:${action}`)
}

/** What somebody holds, one entry for each action, with old ones written out. */
export const heldBy = (person: Person): string[] =>
  MODULES.flatMap(({ key, actions }) => actions.filter((a) => allows(person, key, a)).map((a) => `${key}:${a}`))

/** Ticks or unticks one action in a module. Nothing can be changed unseen, so
 *  ticking anything ticks Read, and unticking Read lets go of the rest. */
export function withAction(held: string[], module: Module, action: Action, on: boolean): string[] {
  if (!module.actions.includes(action)) return held
  const others = held.filter((p) => !p.startsWith(`${module.key}:`))
  const kept = module.actions.filter((a) =>
    a === action ? on : on ? a === 'read' || held.includes(`${module.key}:${a}`) : action !== 'read' && held.includes(`${module.key}:${a}`)
  )
  return [...others, ...kept.map((a) => `${module.key}:${a}`)]
}
