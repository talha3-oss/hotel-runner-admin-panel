'use client'

import { useState } from 'react'
import { ComputerDesktopIcon, DevicePhoneMobileIcon } from '@heroicons/react/24/outline'
import ImageField from './ImageField'

// The four SEO fields, with the search result they produce drawn underneath.
//
// One component for hotels, rooms, pages and blog posts, because the four
// questions are the same everywhere and the day they stop being the same is
// the day a title behaves differently depending on which screen typed it.
//
// The preview is the point of this, more than the inputs are. A meta
// description is written blind otherwise: 160 characters is a number, and
// "this is where Google cuts your sentence off" is a picture. It is drawn at
// both widths because the mobile result is narrower and cuts sooner, and most
// of the people searching for a hotel are on a phone.
//
// Nothing here is required and nothing is refused for being long. Empty
// fields fall back on the website to the page's own name and first picture,
// which is what most pages will always use; the counter turns amber past
// Google's cut and that is all it does.

export interface PageSeo {
  metaTitle: string
  metaDescription: string
  shareImage: string
  noIndex: boolean
}

export const EMPTY_SEO: PageSeo = {
  metaTitle: '',
  metaDescription: '',
  shareImage: '',
  noIndex: false,
}

/** The four fields off any row the API returned, whatever else is on it. */
export function seoFrom(row: Partial<PageSeo> | null | undefined): PageSeo {
  return {
    metaTitle: row?.metaTitle || '',
    metaDescription: row?.metaDescription || '',
    shareImage: row?.shareImage || '',
    noIndex: row?.noIndex === true,
  }
}

// Where Google cuts. Not a rule, and not enforced -- it measures pixels, not
// characters, so these are the numbers everyone uses as a stand-in.
const TITLE_LIMIT = 60
const DESC_LIMIT = 160

const cut = (text: string, limit: number) =>
  text.length <= limit ? text : `${text.slice(0, limit).trimEnd()}…`

function Counter({ value, limit }: { value: string; limit: number }) {
  const over = value.length > limit
  return (
    <span className={`text-xs tabular-nums ${over ? 'text-amber-600' : 'text-gray-400'}`}>
      {value.length} / {limit}
      {over && ' — Google will cut this'}
    </span>
  )
}

export default function SeoFields({
  value,
  onChange,
  /** The address this page has, for the preview's breadcrumb. */
  url,
  /** What the website falls back to when nothing is typed. Shown greyed in
   *  the preview, so the owner can see they do not have to type anything. */
  fallbackTitle,
  fallbackDescription = '',
  siteName = 'Luxotel',
}: {
  value: PageSeo
  onChange: (patch: Partial<PageSeo>) => void
  url: string
  fallbackTitle: string
  fallbackDescription?: string
  siteName?: string
}) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')

  const usingFallbackTitle = !value.metaTitle.trim()
  const usingFallbackDesc = !value.metaDescription.trim()
  const shownTitle = usingFallbackTitle
    ? [fallbackTitle, siteName].filter(Boolean).join(' | ')
    : value.metaTitle
  const shownDesc = usingFallbackDesc
    ? fallbackDescription.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    : value.metaDescription

  const mobile = device === 'mobile'

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-semibold text-gray-700">Search engines &amp; sharing</p>
        <p className="mt-0.5 text-xs text-gray-400">
          What this page looks like in Google, and what a link to it shows when it is pasted into
          WhatsApp. Leave anything blank and the page uses its own name and first picture.
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="block text-sm font-medium text-gray-700">Meta title</label>
          <Counter value={value.metaTitle} limit={TITLE_LIMIT} />
        </div>
        <input
          type="text"
          value={value.metaTitle}
          onChange={(e) => onChange({ metaTitle: e.target.value })}
          placeholder={fallbackTitle}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
        />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="block text-sm font-medium text-gray-700">Meta description</label>
          <Counter value={value.metaDescription} limit={DESC_LIMIT} />
        </div>
        <textarea
          rows={3}
          value={value.metaDescription}
          onChange={(e) => onChange({ metaDescription: e.target.value })}
          placeholder="One or two sentences that would make somebody click."
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
        />
      </div>

      {/* The search result itself */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Preview</p>
          <div className="flex rounded-lg border border-gray-200 bg-white p-0.5">
            {([
              ['desktop', ComputerDesktopIcon, 'Desktop'],
              ['mobile', DevicePhoneMobileIcon, 'Mobile'],
            ] as const).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDevice(id)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${
                  device === id ? 'bg-gray-100 text-gray-800' : 'text-gray-400 hover:text-gray-600'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`rounded-lg bg-white p-4 shadow-sm ${mobile ? 'mx-auto max-w-[360px]' : ''}`}
        >
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-[10px] font-bold text-gray-500">
              {siteName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-xs text-gray-700">{siteName}</p>
              <p className="truncate text-xs text-gray-500">{url}</p>
            </div>
          </div>

          <p
            className={`mt-2 truncate text-[#1a0dab] ${mobile ? 'text-base' : 'text-xl'} ${
              usingFallbackTitle ? 'opacity-60' : ''
            }`}
          >
            {cut(shownTitle, TITLE_LIMIT) || 'Untitled page'}
          </p>
          <p
            className={`mt-1 text-sm text-[#4d5156] ${usingFallbackDesc ? 'opacity-60' : ''}`}
          >
            {cut(shownDesc, mobile ? 120 : DESC_LIMIT) ||
              'No description yet — Google will pick a line out of the page itself.'}
          </p>
        </div>

        {(usingFallbackTitle || usingFallbackDesc) && (
          <p className="mt-2 text-xs text-gray-400">
            Greyed text is what the website will use on its own. Type above to replace it.
          </p>
        )}
      </div>

      <ImageField
        value={value.shareImage}
        onChange={(src) => onChange({ shareImage: src })}
        label="Share picture"
        hint="Shown when this page is pasted into WhatsApp, Facebook or LinkedIn. Blank uses the page's first picture. 1200 × 630 is the size every platform crops to."
        previewClass="h-32 w-full"
      />

      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={value.noIndex}
          onChange={(e) => onChange({ noIndex: e.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
        />
        <span>
          <span className="text-sm font-medium text-gray-700">Hide this page from search engines</span>
          <span className="mt-0.5 block text-xs text-gray-400">
            The page stays on the website and anyone with the link can open it. It is kept out of
            Google and out of the sitemap.
          </span>
        </span>
      </label>
    </div>
  )
}
