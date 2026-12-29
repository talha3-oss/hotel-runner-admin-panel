'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  PlusIcon,
  PencilIcon,
  TrashIcon,
  XMarkIcon,
  DocumentTextIcon,
  ArrowTopRightOnSquareIcon,
  Cog6ToothIcon,
  MagnifyingGlassIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline'
import dynamic from 'next/dynamic'

// The section editor carries the rich text editor and the media library with
// it, and neither is on screen until somebody clicks Content. Loading it with
// the list meant waiting for both to see the list.
const PageEditorModal = dynamic(() => import('../homepage/PageEditorModal'), { ssr: false })
import { SITE_URL } from '../../../lib/siteUrl'
import {
  fetchAdminPages,
  createAdminContentPage,
  updateLandingPage,
  deleteLandingPage,
  fetchHotels,
  type Hotel,
} from '../../../lib/api'
import { useConfirm } from '../../../components/ConfirmProvider'
import SeoFields, { PageSeo, EMPTY_SEO, seoFrom } from '../../../components/SeoFields'
import Allow from '../../../components/Allow'


interface PageRow {
  id: string
  name: string
  slug: string
  status: string
  createdAt: string
  updatedAt: string
  // Which hotel the page belongs to, and the address it ends up at. Both come
  // from the server, so the panel and the site cannot disagree about where a
  // page lives.
  hotelId?: string | null
  hotel?: { id: string; name: string; slug?: string | null } | null
  path?: string
  // What a search engine and a shared link show for this page.
  metaTitle?: string
  metaDescription?: string
  shareImage?: string
  noIndex?: boolean
}

/** The backend cleans the slug the same way on save; doing it here as well
 *  means the field shows what the URL will actually be, rather than quietly
 *  changing underneath the person typing it.
 *
 *  A slash survives. It used to be replaced with a hyphen along with
 *  everything else that is not a letter or a digit, so "aqaba/spa" saved as
 *  "aqaba-spa" and the link that had been typed into the menu led nowhere. */
function cleanSlug(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .split('/')
    .map((segment) =>
      segment
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
    )
    .filter(Boolean)
    .join('/')
}

/** Where a page lives, from the hotel it is under and its own address. The
 *  same rule the server applies, so the preview in the dialog is the address
 *  that will actually work. */
function pagePath(hotel: Hotel | { slug?: string | null; id: string } | null | undefined, slug: string) {
  if (!hotel) return slug
  return `hotels/${hotel.slug || hotel.id}/${slug}`
}

function formatDate(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

// ─── Create / rename dialog ───────────────────────────────────────────────────

function PageSettingsModal({
  page,
  hotels,
  takenSlugs,
  onClose,
  onSaved,
}: {
  page: PageRow | null
  hotels: Hotel[]
  takenSlugs: string[]
  onClose: () => void
  onSaved: () => void
}) {
  const isNew = page === null
  const [name, setName] = useState(page?.name || '')
  const [slug, setSlug] = useState(page?.slug || '')
  const [status, setStatus] = useState(page?.status || 'ACTIVE')
  // Which hotel the page sits under. '' is the top level, which is where every
  // page used to go whether it was about a hotel or not.
  const [hotelId, setHotelId] = useState(page?.hotelId || '')
  // A new page takes its URL from the name until the URL is typed in directly,
  // at which point the two stop being tied together.
  const [slugTouched, setSlugTouched] = useState(!isNew)
  const [seo, setSeo] = useState<PageSeo>(page ? seoFrom(page) : EMPTY_SEO)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const effectiveSlug = cleanSlug(slugTouched ? slug : name)
  const parent = hotels.find((h) => h.id === hotelId) || null
  const fullPath = pagePath(parent, effectiveSlug)

  const save = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    if (!name.trim()) { setError('Give the page a name.'); return }
    if (!effectiveSlug) { setError('Give the page a web address.'); return }
    if (!hotelId && /^hotels(\/|$)/.test(effectiveSlug)) {
      setError('Addresses starting with hotels/ belong to the hotel pages. Choose the hotel above instead.')
      return
    }
    if (takenSlugs.includes(effectiveSlug)) {
      setError(`"${effectiveSlug}" is already used by another page. Addresses have to be different from each other even when the pages are under different hotels.`)
      return
    }

    setSaving(true)
    setError('')
    try {
      const result = isNew
        ? await createAdminContentPage(token, name.trim(), effectiveSlug, hotelId || null)
        : await updateLandingPage(token, page.id, {
            name: name.trim(),
            slug: effectiveSlug,
            status,
            hotelId: hotelId || null,
            ...seo,
          })
      if (result.success) onSaved()
      else setError(result.message || 'Could not save the page.')
    } catch {
      setError('Could not reach the server.')
    } finally {
      setSaving(false)
    }
  }

  const inp =
    'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none'

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="font-semibold text-gray-900">{isNew ? 'New Page' : 'Page Settings'}</h2>
          <button onClick={onClose}><XMarkIcon className="h-5 w-5 text-gray-400" /></button>
        </div>

        <div className="space-y-5 p-6">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Page Name</label>
            <input
              className={inp}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Cancellation Policy"
              autoFocus
            />
            <p className="mt-1.5 text-xs text-gray-500">
              Only shown here, to help you find the page in this list.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Belongs To</label>
            <select className={inp} value={hotelId} onChange={(e) => setHotelId(e.target.value)}>
              <option value="">The whole site — not one hotel</option>
              {hotels.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-gray-500">
              A page about one hotel has to sit under that hotel, or it opens with the
              site-wide menu and footer instead of the hotel&apos;s own — those are chosen
              from the address.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Web Address</label>
            <div className="flex items-center gap-2">
              {/* The hotel part is not typed and cannot be edited here: it
                  follows the hotel's own permalink, so renaming the hotel
                  moves its pages with it. */}
              <span className="whitespace-nowrap font-mono text-sm text-gray-400">
                /{parent ? `hotels/${parent.slug || parent.id}/` : ''}
              </span>
              <input
                className={`${inp} font-mono`}
                value={slugTouched ? slug : effectiveSlug}
                onChange={(e) => { setSlugTouched(true); setSlug(e.target.value) }}
                placeholder="cancellation-policy"
              />
            </div>
            <p className="mt-1.5 text-xs text-gray-500">
              The page will live at{' '}
              <span className="font-mono text-gray-700">{SITE_URL}/{fullPath || '…'}</span>
            </p>
            <p className="mt-1 text-xs text-gray-400">
              A slash is allowed and kept — <span className="font-mono">dining/breakfast</span>{' '}
              is one page sitting under another address.
            </p>
          </div>

          {!isNew && (
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
              <select className={inp} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="ACTIVE">Published — anyone can open it</option>
                <option value="INACTIVE">Hidden — the address returns Not Found</option>
              </select>
            </div>
          )}

          {/* A page that does not exist yet has no address to preview and
              nothing to describe, so this appears once it has been created
              -- the dialog is reopened from Page Settings. */}
          {!isNew && (
            <div className="border-t border-gray-200 pt-4">
              <SeoFields
                value={seo}
                onChange={(patch) => setSeo((prev) => ({ ...prev, ...patch }))}
                url={`${SITE_URL}/${fullPath}`}
                fallbackTitle={name || 'Page'}
              />
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex justify-end gap-3 border-t px-6 py-4">
          <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="rounded-lg bg-primary-600 px-6 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {saving ? 'Saving…' : isNew ? 'Create Page' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Pages table ──────────────────────────────────────────────────────────────

export default function PagesAdmin() {
  const askConfirm = useConfirm()
  const [pages, setPages] = useState<PageRow[]>([])
  const [hotels, setHotels] = useState<Hotel[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [settingsFor, setSettingsFor] = useState<PageRow | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [editing, setEditing] = useState<PageRow | null>(null)
  // Searching, narrowing by hotel and paging all happen here rather than on
  // the server: the list is one request of every page, which is what the
  // Settings dialog needs anyway to tell you an address is already taken.
  const [search, setSearch] = useState('')
  const [hotelFilter, setHotelFilter] = useState('all')
  const [pageNo, setPageNo] = useState(1)
  const PER_PAGE = 20

  const load = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setLoading(true)
    setError('')
    try {
      const [result, hotelResult] = await Promise.all([
        fetchAdminPages(token),
        // Only to fill the "Belongs To" list; a page still loads without it.
        fetchHotels(token).catch(() => ({ success: false })),
      ])
      if (hotelResult.success) setHotels(hotelResult.hotels || [])
      if (result.success) setPages(result.pages || [])
      else setError(result.message || 'Could not load the pages.')
    } catch {
      setError('Could not reach the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openNew = () => { setSettingsFor(null); setShowSettings(true) }
  const openSettings = (p: PageRow) => { setSettingsFor(p); setShowSettings(true) }

  const remove = async (p: PageRow) => {
    const ok = await askConfirm({
      title: 'Delete this page?',
      lines: [p.name, `Everything on it goes with it, and /${p.path || p.slug} stops working.`],
      warning: 'This cannot be undone.',
      confirmLabel: 'Delete page',
    })
    if (!ok) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    const result = await deleteLandingPage(token, p.id)
    if (result.success) load()
    else setError(result.message || 'Could not delete the page.')
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pages.filter((p) => {
      // 'site' is the pages that belong to no hotel — the ones that open with
      // the site-wide menu rather than a hotel's own.
      const matchesHotel =
        hotelFilter === 'all' ||
        (hotelFilter === 'site' ? !p.hotelId : p.hotelId === hotelFilter)
      if (!matchesHotel) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.path || p.slug).toLowerCase().includes(q) ||
        (p.hotel?.name || '').toLowerCase().includes(q)
      )
    })
  }, [pages, search, hotelFilter])

  // Typing or changing the hotel puts you back on the first page; otherwise a
  // search that matches three pages while you are on page four looks empty.
  useEffect(() => { setPageNo(1) }, [search, hotelFilter])

  // Clamped rather than stored, so deleting the last page of a list moves you
  // onto the one before it instead of showing nothing.
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const currentPage = Math.min(pageNo, totalPages)
  const firstOnPage = (currentPage - 1) * PER_PAGE
  const visible = filtered.slice(firstOnPage, firstOnPage + PER_PAGE)

  // A page keeps its own slug, so it is only a clash when another row has it.
  const takenSlugs = pages
    .filter((p) => p.id !== settingsFor?.id)
    .map((p) => p.slug)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pages</h1>
          <p className="mt-1 text-sm text-gray-500">
            Every page on the site apart from the homepage. Build one here, then add a link to it
            under Homepage Content → Navigation Menu if you want it in the menu. A page set to
            belong to a hotel lives under that hotel&apos;s address, which is what makes the
            hotel&apos;s own menu and footer show on it.
          </p>
        </div>
        <Allow to="write" module="pages">
          <button
            onClick={openNew}
            className="inline-flex h-10 shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-md bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 sm:self-center"
          >
            <PlusIcon className="h-4 w-4" /> New Page
          </button>
        </Allow>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name or address…"
              className="w-full rounded-md border border-gray-300 py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={hotelFilter}
            onChange={(e) => setHotelFilter(e.target.value)}
          >
            <option value="all">All hotels</option>
            <option value="site">The whole site — not one hotel</option>
            {hotels.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {loading ? (
          <div className="py-16 text-center text-sm text-gray-400">Loading pages…</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <DocumentTextIcon className="mx-auto h-10 w-10 text-gray-300" />
            {pages.length === 0 ? (
              <>
                <p className="mt-3 text-sm font-medium text-gray-700">No pages yet</p>
                <p className="mt-1 text-sm text-gray-400">Create one and it is live at its own address straight away.</p>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm font-medium text-gray-700">Nothing matches</p>
                <p className="mt-1 text-sm text-gray-400">
                  No page here answers to that. Clear the search or choose a different hotel.
                </p>
              </>
            )}
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Address</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Last Edited</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{p.name}</td>
                  <td className="px-4 py-3 font-mono text-sm text-gray-500">
                    /{p.path || p.slug}
                    {p.hotel && (
                      <span className="ml-2 inline-flex rounded bg-gray-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-gray-600">
                        {p.hotel.name}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        p.status === 'ACTIVE'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {p.status === 'ACTIVE' ? 'Published' : 'Hidden'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">{formatDate(p.updatedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Allow to="update" module="pages">
                        <button
                          onClick={() => setEditing(p)}
                          title="Edit what is on the page"
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-100"
                        >
                          <PencilIcon className="h-3.5 w-3.5" /> Content
                        </button>
                      </Allow>
                      <Allow to="update" module="pages">
                        <button
                          onClick={() => openSettings(p)}
                          title="Rename, change the address, publish or hide"
                          className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
                        >
                          <Cog6ToothIcon className="h-3.5 w-3.5" /> Settings
                        </button>
                      </Allow>
                      <a
                        href={`${SITE_URL}/${p.path || p.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open on the site"
                        className="inline-flex items-center gap-1 rounded-md border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-100"
                      >
                        <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" /> View
                      </a>
                      <Allow to="delete" module="pages">
                        <button
                          onClick={() => remove(p)}
                          title="Delete this page"
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </Allow>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {filtered.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 sm:flex-row">
            <p className="text-sm text-gray-500">
              Showing {firstOnPage + 1}–{firstOnPage + visible.length} of {filtered.length}
              {filtered.length === 1 ? ' page' : ' pages'}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPageNo(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeftIcon className="h-4 w-4" /> Previous
                </button>
                <span className="px-1 text-sm text-gray-500">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setPageNo(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next <ChevronRightIcon className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {showSettings && (
        <PageSettingsModal
          page={settingsFor}
          hotels={hotels}
          takenSlugs={takenSlugs}
          onClose={() => setShowSettings(false)}
          onSaved={() => { setShowSettings(false); load() }}
        />
      )}

      {editing && (
        <PageEditorModal
          slug={editing.slug}
          pageName={editing.name}
          onClose={() => { setEditing(null); load() }}
        />
      )}
    </div>
  )
}
