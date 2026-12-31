'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  MagnifyingGlassIcon,
  EyeIcon,
  CreditCardIcon,
  BanknotesIcon,
  CheckCircleIcon,
  ClockIcon,
  XCircleIcon,
  CurrencyPoundIcon,
} from '@heroicons/react/24/outline'
import { fetchAdminBookings, BookingRecord } from '../../../lib/api'
import { formatMoneyExact } from '../../../lib/currency'
import { ANY_DATE, DateRange, instantsOf } from '../../../lib/dateRange'
import DateRangeFilter from '../../../components/DateRangeFilter'

// Loaded only when the tab is opened. It talks to the bank on mount, and
// most visits to this screen are to look at bookings.
const BankTransactions = dynamic(() => import('../../../components/BankTransactions'), { ssr: false })
const Refunds = dynamic(() => import('../../../components/Refunds'), { ssr: false })
const PreauthHolds = dynamic(() => import('../../../components/PreauthHolds'), { ssr: false })

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3402'

const PAYMENT_STATUS_STYLES: Record<string, string> = {
  PAID: 'bg-green-100 text-green-800',
  PARTIAL: 'bg-orange-100 text-orange-800',
  PENDING: 'bg-yellow-100 text-yellow-800',
  FAILED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-gray-100 text-gray-700',
}

const fmtCurrency = formatMoneyExact

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function methodIcon(method: string) {
  if (method === 'hotel') return <BanknotesIcon className="h-4 w-4 text-green-500" />
  return <CreditCardIcon className="h-4 w-4 text-blue-500" />
}

function statusIcon(status: string) {
  if (status === 'PAID') return <CheckCircleIcon className="h-4 w-4 text-green-500" />
  if (status === 'PENDING' || status === 'PARTIAL') return <ClockIcon className="h-4 w-4 text-yellow-500" />
  return <XCircleIcon className="h-4 w-4 text-red-500" />
}

/** One question to a tab, and the line under the heading that asks it. */
const TABS = [
  { key: 'bookings', label: 'Payments', about: 'What each booking has paid.' },
  { key: 'holds', label: 'Card holds', about: 'Flexible bookings whose card the bank holds, and what became of each. All of it happens by itself.' },
  { key: 'refunds', label: 'Refunds', about: 'Guests who are owed money back.' },
  { key: 'bank', label: 'Bank transactions', about: 'Everything on the bank\u2019s record, for looking a payment up.' },
] as const
type Tab = typeof TABS[number]['key']

export default function PaymentsPage() {
  const [bookings, setBookings] = useState<BookingRecord[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [totals, setTotals] = useState<{ collected: number; paid: number; toCollect: number; unpaid: number } | null>(null)
  // What is typed, and what has been searched for.
  const [search, setSearch] = useState('')
  const [asked, setAsked] = useState<{ search: string; status: string; method: string; booked: DateRange; page: number }>(
    { search: '', status: '', method: '', booked: ANY_DATE, page: 1 }
  )
  const { page } = asked
  // Any change of filter starts again from the first page.
  const filter = (change: Partial<typeof asked>) => setAsked(old => ({ ...old, page: 1, ...change }))
  const [selected, setSelected] = useState<BookingRecord | null>(null)
  const [tab, setTab] = useState<Tab>('bookings')
  const limit = 20

  // How many refunds are waiting and how many held cards are in trouble, for
  // the red counts on their tabs.
  //
  // The tab is where somebody actually deals with them, so it is where
  // the number belongs -- the bell in the header says the same thing from
  // the other side of the panel. Both read the one server figure, so
  // neither can be the one that is wrong.
  //
  // Asked on arrival. The screen behind the tab fetches live when it is
  // opened, so there is nothing to gain from polling here as well.
  const [waiting, setWaiting] = useState(0)
  const [heldTrouble, setHeldTrouble] = useState(0)
  const countWaiting = useCallback(async () => {
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/payments/alerts`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      setHeldTrouble(Number(data?.holds) || 0)
      // The refunds are known even when the bank is not answering.
      setWaiting((Number(data?.needsAttention) || 0) + (Number(data?.refunds) || 0))
    } catch {
      /* The tab still works; it just carries no number. */
    }
  }, [])
  useEffect(() => { void countWaiting() }, [countWaiting])

  // ?tab=refunds, so the bell in the header can land on the thing it is
  // ringing about rather than on this page's first tab.
  //
  // Read from window rather than useSearchParams: that hook would put
  // this whole page behind a Suspense boundary for one optional query
  // term, and there is nothing to wait for here.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('tab')
    // The bell's links said "unmatched" until this tab was renamed.
    const found = TABS.find(t => t.key === (asked === 'unmatched' ? 'refunds' : asked))
    if (found) setTab(found.key)
  }, [])

  const latest = useRef(0)
  const load = useCallback(async () => {
    const mine = ++latest.current
    setLoading(true)
    setError('')
    try {
      const { from, to } = instantsOf(asked.booked)
      const result = await fetchAdminBookings(localStorage.getItem('adminToken') || '', {
        search: asked.search, paymentStatus: asked.status, method: asked.method,
        bookedFrom: from, bookedTo: to, totals: '1', page: asked.page, limit,
      })
      // A slower answer to an earlier question must not land on this one.
      if (mine !== latest.current) return
      if (result?.success) {
        setBookings(result.bookings || [])
        setTotal(result.total || 0)
        setTotals(result.totals || null)
      } else {
        setError(result?.message || 'Failed to load payments.')
      }
    } catch {
      if (mine === latest.current) setError('Could not reach server.')
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [asked])
  useEffect(() => { void load() }, [load])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    filter({ search: search.trim() })
  }

  const counts: Record<Tab, number> = { bookings: 0, holds: heldTrouble, refunds: waiting, bank: 0 }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
        <p className="mt-1 text-sm text-gray-500">
          {TABS.find(t => t.key === tab)?.about}
        </p>
      </div>

      <div className="border-b border-gray-200">
        <nav className="-mb-px flex gap-6 overflow-x-auto">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`whitespace-nowrap border-b-2 py-3 text-sm font-medium ${
                tab === key
                  ? 'border-primary-600 text-primary-700'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
              }`}
            >
              {label}
              {counts[key] > 0 && (
                <span className="ml-2 inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                  {counts[key]}
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'holds' && <PreauthHolds />}

      {tab === 'refunds' && <Refunds onCount={setWaiting} />}

      {tab === 'bank' && <BankTransactions onRefunds={() => setTab('refunds')} />}

      {tab === 'bookings' && (<>
      {/* Over every booking the filters below let through, not this page. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Collected', value: totals ? fmtCurrency(totals.collected) : '—', icon: CurrencyPoundIcon, color: 'bg-emerald-50 text-emerald-600' },
          { label: 'Fully paid bookings', value: totals ? String(totals.paid) : '—', icon: CheckCircleIcon, color: 'bg-green-50 text-green-600' },
          { label: 'Still to collect', value: totals ? fmtCurrency(totals.toCollect) : '—', icon: ClockIcon, color: 'bg-yellow-50 text-yellow-600' },
          { label: 'Bookings not fully paid', value: totals ? String(totals.unpaid) : '—', icon: BanknotesIcon, color: 'bg-orange-50 text-orange-600' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-start gap-3">
              <div className={`p-2 rounded-lg ${color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-gray-500">{label}</p>
                <p className="text-lg font-bold text-gray-900 mt-0.5">{value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <form onSubmit={handleSearch} className="flex flex-wrap gap-3">
          <div className="relative min-w-[14rem] flex-1 lg:basis-3/4">
            <MagnifyingGlassIcon className="h-4 w-4 absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search booking ref, guest name, email…"
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700">
            Search
          </button>
          <select
            className="text-sm px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={asked.status}
            onChange={e => filter({ status: e.target.value })}
          >
            <option value="">All Status</option>
            <option value="PAID">Paid</option>
            <option value="PARTIAL">Part paid</option>
            <option value="PENDING">Pending</option>
          </select>
          <select
            className="text-sm px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={asked.method}
            onChange={e => filter({ method: e.target.value })}
          >
            <option value="">All Methods</option>
            <option value="now">Pay Now</option>
            <option value="early">Flexible, paid when booked</option>
            <option value="hold">Card pre-authorised</option>
            <option value="later">Pay later</option>
            <option value="partial">Part paid</option>
            <option value="hotel">Pay at Hotel</option>
          </select>
          <DateRangeFilter of="Booked" value={asked.booked} onChange={booked => filter({ booked })} />
        </form>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100">
            <thead>
              <tr className="bg-gray-50">
                {['Booking Ref', 'Guest', 'Hotel', 'Amount', 'Method', 'Payment Status', 'Booking Status', 'Date', ''].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && (
                <tr><td colSpan={9} className="px-5 py-10 text-center text-sm text-gray-400">Loading…</td></tr>
              )}
              {!loading && bookings.length === 0 && (
                <tr><td colSpan={9} className="px-5 py-10 text-center text-sm text-gray-400">No payment records found.</td></tr>
              )}
              {!loading && bookings.map(b => (
                <tr key={b.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm font-mono font-semibold text-gray-900">{b.bookingRef}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-700">{b.firstName} {b.lastName}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500 max-w-[140px] truncate">{b.hotelName}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm font-semibold text-gray-900">{fmtCurrency(b.total)}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-sm text-gray-700">
                      {methodIcon(b.paymentMethod)}
                      {b.paymentLabel || b.paymentMethod || 'Unknown'}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      {statusIcon(b.paymentStatus)}
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${PAYMENT_STATUS_STYLES[b.paymentStatus] || 'bg-gray-100 text-gray-700'}`}>
                        {b.paymentStatus}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                      b.status === 'CONFIRMED' ? 'bg-green-100 text-green-800' :
                      b.status === 'PENDING' ? 'bg-yellow-100 text-yellow-800' :
                      b.status === 'CANCELLED' ? 'bg-red-100 text-red-800' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {b.status.charAt(0) + b.status.slice(1).toLowerCase()}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-sm text-gray-500">{fmtDate(b.createdAt)}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <button
                      onClick={() => setSelected(b)}
                      className="text-gray-400 hover:text-primary-600 transition-colors"
                    >
                      <EyeIcon className="h-5 w-5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {total > limit && (
          <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
            <span>Showing {((page - 1) * limit) + 1}–{Math.min(page * limit, total)} of {total}</span>
            <div className="flex gap-2">
              <button
                disabled={page === 1}
                onClick={() => filter({ page: page - 1 })}
                className="px-3 py-1 border border-gray-300 rounded-md disabled:opacity-40 hover:bg-gray-50"
              >Prev</button>
              <button
                disabled={page * limit >= total}
                onClick={() => filter({ page: page + 1 })}
                className="px-3 py-1 border border-gray-300 rounded-md disabled:opacity-40 hover:bg-gray-50"
              >Next</button>
            </div>
          </div>
        )}
      </div>

      </>)}

      {/* Detail modal */}
      {selected && (
        // A fixed box on a short laptop screen ran off both ends and took
        // the last rows -- the bank's references, which are the reason
        // this opens at all -- out of reach of any scroll. It is a column
        // now: a header and a Close that stay put, and only the figures
        // between them move.
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="text-lg font-bold text-gray-900">Payment Detail</h2>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <div className="space-y-4 text-sm overflow-y-auto px-6 py-5">
              {[
                ['Booking Ref', selected.bookingRef],
                ['Guest', `${selected.firstName} ${selected.lastName}`],
                ['Email', selected.email],
                ['Phone', selected.phone],
                ['Hotel', selected.hotelName],
                ['Check-in / Check-out', `${selected.checkIn} → ${selected.checkOut}`],
                ['Nights', selected.nights],
                ['Adults / Children', `${selected.adults} / ${selected.children}`],
                ['Subtotal', fmtCurrency(selected.subtotal)],
                ['Discount', fmtCurrency(selected.discount)],
                // Shown only when there was one, and named, so the figures
                // above and below it add up on the page somebody is reading
                // when they ask why a payment is short.
                ...(Number(selected.couponAmount) > 0
                  ? [[`Coupon${selected.couponCode ? ` ${selected.couponCode}` : ''}`, fmtCurrency(Number(selected.couponAmount))] as [string, string]]
                  : []),
                ['Total', fmtCurrency(selected.total)],
                ['Payment Method', selected.paymentLabel || selected.paymentMethod || 'Unknown'],
                ['Payment Status', selected.paymentStatus],
                ['Booking Status', selected.status],
                ['Date', fmtDate(selected.createdAt)],

                // What the bank holds, for anyone checking this booking
                // against the bank's own dashboard. The two references are
                // the only way to do that by hand: theirs finds the
                // transaction, ours is what they print as the Merchant
                // Reference Number. Shown only for a booking that went
                // through the gateway -- one taken at the desk has none of
                // this and a row of dashes helps nobody.
                ...(selected.paymentRef
                  ? ([
                      ['Transaction ID', selected.paymentRef],
                      ...(selected.paymentMerchantRef ? [['Merchant Reference', selected.paymentMerchantRef]] : []),
                      ...(selected.paymentAmount != null
                        ? [[
                            // Named for the moment it was taken only where
                            // there was a second payment. On the ordinary
                            // booking there is one figure and qualifying it
                            // would just be noise.
                            selected.balancePaymentRef ? 'Charged at booking' : 'Charged by bank',
                            `${selected.paymentAmount} ${selected.paymentCurrency || ''}`.trim(),
                          ]]
                        : []),
                      ...(selected.paymentCardLast4
                        ? [['Card', `${selected.paymentCardBrand || 'Card'} •••• ${selected.paymentCardLast4}`]]
                        : []),
                      ...(selected.paymentApprovalCode ? [['Approval Code', selected.paymentApprovalCode]] : []),

                      // The rest of the bill, where the guest came back and
                      // settled it. It is a second payment at the bank --
                      // its own transaction, its own merchant reference --
                      // and leaving it off this panel is what made a 180
                      // booking read "Charged by bank 90".
                      ...(selected.balancePaymentRef
                        ? ([
                            ['Flexible rooms · Transaction ID', selected.balancePaymentRef],
                            ...(selected.balanceMerchantRef
                              ? [['Flexible rooms · Merchant Reference', selected.balanceMerchantRef]]
                              : []),
                            ...(selected.balanceAmount != null
                              ? [[
                                  'Flexible rooms paid',
                                  `${selected.balanceAmount} ${selected.paymentCurrency || ''}`.trim()
                                    + (selected.balancePaidAt ? ` on ${fmtDate(selected.balancePaidAt)}` : ''),
                                ]]
                              : []),
                            ...(selected.paymentAmount != null && selected.balanceAmount != null
                              ? [[
                                  'Taken by bank in total',
                                  `${Math.round((Number(selected.paymentAmount) + Number(selected.balanceAmount)) * 1000) / 1000} ${selected.paymentCurrency || ''}`.trim(),
                                ]]
                              : []),
                          ] as [string, string][])
                        : []),
                    ] as [string, string][])
                  : []),
              ].map(([label, value]) => {
                // The references are read off the screen and typed into
                // the bank's search box, so they are set in a monospaced
                // face where a 0 cannot be taken for an O.
                const code = label === 'Transaction ID' || label === 'Merchant Reference' || label === 'Approval Code'
                  || label === 'Flexible rooms · Transaction ID'
                  || label === 'Flexible rooms · Merchant Reference'
                return (
                  <div key={String(label)} className="flex justify-between gap-4 border-b border-gray-100 pb-2 last:border-0">
                    <span className="text-gray-500 flex-shrink-0">{label}</span>
                    <span className={`text-gray-900 text-right break-all ${code ? 'font-mono text-xs pt-0.5' : 'font-medium'}`}>
                      {String(value)}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex-shrink-0">
              <button
                onClick={() => setSelected(null)}
                className="w-full py-2.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
