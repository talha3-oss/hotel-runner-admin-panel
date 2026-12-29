'use client'

import { ChangeEvent, FormEvent, Fragment, useCallback, useEffect, useRef, useState } from 'react'
import {
  PlusIcon, PencilIcon, TrashIcon, EyeIcon, EyeSlashIcon,
  ArrowUpIcon, ArrowDownIcon, PhotoIcon, CheckCircleIcon, XCircleIcon,
  ArrowTopRightOnSquareIcon, VideoCameraIcon,
} from '@heroicons/react/24/outline'
import MediaPicker from '../../../components/MediaPicker'
import { resolveSiteHref } from '../../../lib/siteUrl'
import { SOCIAL_PLATFORMS, socialLabel, socialPath } from '../../../lib/socialPlatforms'
import {
  fetchAdminHomePageSections, createAdminHomePageSection, updateAdminHomePageSection,
  deleteAdminHomePageSection, fetchNavMenu, saveNavMenu, getApiAssetUrl,
  uploadHomepageSectionImage,
  HomePageSection, HomePageSectionType, HomePageSectionStatus, HomePageSectionPayload,
  MenuButtons, DEFAULT_MENU_BUTTONS, MenuText, DEFAULT_MENU_TEXT,
  fetchHotels, updateHotel, Hotel, galleryThumbUrl,
} from '../../../lib/api'
import { useConfirm } from '../../../components/ConfirmProvider'
import Allow from '../../../components/Allow'

// ── Types ─────────────────────────────────────────────────────────────────────

// One level of nesting: a link can sit under another one, and no deeper. A
// menu that nests further is a menu nobody can find anything in, and the panel
// that slides in on the site has no room to show it.
interface NavItem { id: string; label: string; href: string; visible: boolean; openInNewTab: boolean; order: number; children?: NavItem[] }

// Whether a link actually goes anywhere. "#" is what gets typed to get past a
// box insisting on an address when the link is meant to be a heading; the site
// treated it as a real one, which is how a parent appeared twice in its own
// panel. It counts as no address here too, so the two agree.
// ── Menu tree helpers ────────────────────────────────────────────────────────
//
// A link is addressed by the path of ids from the top of the menu down to it,
// so the same four functions work whether it is on the first level or the
// fifth. Each returns a new tree rather than changing the one it is given.

const MAX_MENU_DEPTH = 5

function updateInTree(items: NavItem[], path: string[], patch: Partial<NavItem>): NavItem[] {
  if (path.length === 0) return items
  const [head, ...rest] = path
  return items.map(item => {
    if (item.id !== head) return item
    if (rest.length === 0) return { ...item, ...patch }
    return { ...item, children: updateInTree(item.children || [], rest, patch) }
  })
}

function removeFromTree(items: NavItem[], path: string[]): NavItem[] {
  if (path.length === 0) return items
  const [head, ...rest] = path
  if (rest.length === 0) return items.filter(item => item.id !== head)
  return items.map(item =>
    item.id === head ? { ...item, children: removeFromTree(item.children || [], rest) } : item
  )
}

/** `parentPath` empty adds at the top level. */
function addToTree(items: NavItem[], parentPath: string[], made: NavItem): NavItem[] {
  if (parentPath.length === 0) return [...items, { ...made, order: items.length }]
  const [head, ...rest] = parentPath
  return items.map(item => {
    if (item.id !== head) return item
    const children = item.children || []
    return {
      ...item,
      children: rest.length === 0
        ? [...children, { ...made, order: children.length }]
        : addToTree(children, rest, made),
    }
  })
}

function moveInTree(items: NavItem[], path: string[], dir: -1 | 1): NavItem[] {
  if (path.length === 0) return items
  const [head, ...rest] = path

  if (rest.length === 0) {
    const index = items.findIndex(item => item.id === head)
    const swap = index + dir
    if (index < 0 || swap < 0 || swap >= items.length) return items
    const next = [...items]
    ;[next[index], next[swap]] = [next[swap], next[index]]
    return next.map((item, i) => ({ ...item, order: i }))
  }

  return items.map(item =>
    item.id === head ? { ...item, children: moveInTree(item.children || [], rest, dir) } : item
  )
}

/** Numbers each level before saving, so the order on screen is the order
 *  stored. Depth-first, because that is how the server writes it back. */
function withOrder(items: NavItem[]): NavItem[] {
  return items.map((item, index) => ({
    ...item,
    order: index,
    children: withOrder(item.children || []),
  }))
}

/** The links along a path, top down — used to say where a new sub-link is
 *  going when it is several levels in and one name no longer says. */
function findInTree(items: NavItem[], path: string[]): NavItem[] {
  const trail: NavItem[] = []
  let level = items
  for (const id of path) {
    const found = level.find(item => item.id === id)
    if (!found) break
    trail.push(found)
    level = found.children || []
  }
  return trail
}

function countLinks(items: NavItem[]): number {
  return items.reduce((total, item) => total + 1 + countLinks(item.children || []), 0)
}

const isRealHref = (href?: string) => {
  const value = (href || '').trim()
  if (!value) return false
  if (/^#!?$/.test(value)) return false
  if (/^javascript:/i.test(value)) return false
  return true
}
type LinkItem = { label: string; href: string }
interface CardItem { title: string; link: string; image: string; imageAlt: string; linkLabel: string; _file?: File }
interface SocialLink { platform: string; href: string }
interface FooterData {
  newsletterTitle: string; subscribeButtonLabel: string; consentText: string
  privacyLabel: string; privacyLink: string; leftColumnTitle: string
  leftLinks: LinkItem[]; rightColumnTitle: string; rightLinks: LinkItem[]
  copyrightText: string; partnerLogos: string[]
  partnerGroupTitle: string; partnerGroupSubtitle: string
  socialLinks: SocialLink[]
  socialIconSize: number
}
interface SectionForm {
  name: string; sectionKey: string; groupKey: string
  sectionType: HomePageSectionType; status: HomePageSectionStatus; sortOrder: number
  badge: string; eyebrow: string; title: string; subtitle: string; description: string
  buttonLabel: string; buttonLink: string; secondaryButtonLabel: string; secondaryButtonLink: string
  buttonEnabled: boolean
  // Whether the button opens the booking panel rather than going to an
  // address. Health & Safety had no way to say this, so somebody gave its
  // button "/" and it sent the guest back to the page they were already on.
  buttonOpensPanel: boolean
  imageAlt: string
  // A background video for the section. Kept in content rather than as a
  // column of its own: it is one optional field, and adding a column means a
  // migration on a live database for something the section's JSON already
  // holds comfortably.
  videoUrl: string
  // type-specific content fields
  locationPlaceholder: string      // HERO
  secondaryTitle: string           // TEXT
  secondaryDescription: string     // TEXT
  cards: CardItem[]               // LOCATION
  // Typography, stored under content.style. One size each: it is the size on a
  // wide screen, and the site scales it down on narrow ones, so there is no
  // second field to fill in for phones.
  headingSize: number
  headingWeight: number
  bodySize: number
}

// Roughly what the reference design runs to. Shown as a count, never enforced:
// a section that genuinely needs more should not be blocked by a guideline.
const DESCRIPTION_TARGET_WORDS = 56

const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

const HEADING_WEIGHTS = [
  { value: 300, label: '300 · Light' },
  { value: 400, label: '400 · Regular' },
  { value: 500, label: '500 · Medium' },
  { value: 600, label: '600 · Semibold' },
  { value: 700, label: '700 · Bold' },
  { value: 900, label: '900 · Black' },
]

// ── Constants ─────────────────────────────────────────────────────────────────

const SECTION_TYPES: HomePageSectionType[] = ['HERO','TEXT','CARD','FEATURE','CTA','LOCATION','FOOTER','NEWSLETTER','CUSTOM']
const TYPE_COLORS: Record<string, string> = {
  HERO:'bg-purple-100 text-purple-700 border-purple-200', TEXT:'bg-blue-100 text-blue-700 border-blue-200',
  CARD:'bg-green-100 text-green-700 border-green-200', FEATURE:'bg-orange-100 text-orange-700 border-orange-200',
  CTA:'bg-yellow-100 text-yellow-700 border-yellow-200', LOCATION:'bg-teal-100 text-teal-700 border-teal-200',
  FOOTER:'bg-gray-100 text-gray-700 border-gray-200', NEWSLETTER:'bg-pink-100 text-pink-700 border-pink-200',
  CUSTOM:'bg-slate-100 text-slate-700 border-slate-200',
}

/** The sizes a section is actually drawn at on the site, where they differ
 *  from the form's own defaults. The hero is the only one: it has always been
 *  128px, and every section was saved with {60, 300, 18} whether or not
 *  anybody touched a slider -- so showing 60 in the hero's boxes, and writing
 *  it back on the next save, would shrink the biggest thing on the homepage.
 *
 *  The site reads the same stored triple as "nothing set" for the hero
 *  (readSectionStyle in Front-end-luxotel/lib/sectionStyle.ts); these numbers
 *  are the other half of that, and the first real save makes it moot. */
const BLOCK_WRITTEN_SIZES: Record<string, { headingSize: number; headingWeight: number; bodySize: number }> = {
  'hotels-hero-banner': { headingSize: 128, headingWeight: 700, bodySize: 48 },
}

const UNTOUCHED = { headingSize: 60, headingWeight: 300, bodySize: 18 }

const EMPTY_FORM: SectionForm = {
  name:'', sectionKey:'', groupKey:'general', sectionType:'FEATURE', status:'ACTIVE', sortOrder:0,
  badge:'', eyebrow:'', title:'', subtitle:'', description:'',
  buttonLabel:'', buttonLink:'', secondaryButtonLabel:'', secondaryButtonLink:'', buttonEnabled:true, buttonOpensPanel:false, imageAlt:'',
  videoUrl:'',
  locationPlaceholder:'', secondaryTitle:'', secondaryDescription:'', cards:[],
  headingSize:60, headingWeight:300, bodySize:18,
}

const DEFAULT_FOOTER: FooterData = {
  newsletterTitle:'Sign Up for Exclusive Offers', subscribeButtonLabel:'Subscribe',
  consentText:'By clicking subscribe, you agree to our Terms and that you have read our Privacy Policy',
  privacyLabel:'Privacy Policy', privacyLink:'/privacy-policy', leftColumnTitle:'LuxHotel',
  leftLinks:[{label:'Gift Cards',href:'/gift-cards'},{label:'Contact Us',href:'/contact'},{label:'Hotel FAQs',href:'/faqs'}],
  rightColumnTitle:'Useful Links',
  rightLinks:[{label:'Special Offers',href:'/special-offers'},{label:'Sitemap',href:'/sitemap'},{label:'Corporate Rates',href:'/corporate-rates'}],
  copyrightText:`© ${new Date().getFullYear()} Luxotel. All rights reserved.`,
  partnerLogos:[], partnerGroupTitle:'Dalata Hotel Group', partnerGroupSubtitle:'Part of the',
  socialLinks:[], socialIconSize:20,
}

// What the homepage actually does with each section.
//
// The editor offered every field the section's *type* allowed, which is not
// the same question: Book Direct is a CTA, so it was given a button label and
// a URL, but its button opens the booking panel and ignores both. An admin
// filled fields in and watched the site take no notice. This says, per
// section, where it appears and which fields reach it -- and a key the
// homepage has never heard of is marked as such rather than looking editable.
const HOMEPAGE_BLOCKS: Record<string, { label: string; where: string; uses: string[] }> = {
  'hotels-hero-banner': {
    label: 'Hero banner',
    where: 'The full-screen banner at the top of the homepage.',
    uses: ['badge', 'eyebrow', 'title', 'image', 'video', 'buttonLabel', 'locationPlaceholder', 'style'],
  },
  'hotels-story-intro': {
    label: 'Story intro',
    where: 'The paragraph under the banner. Its Secondary Title and Description are the heading above the locations carousel — not this section.',
    uses: ['title', 'description', 'secondary', 'style'],
  },
  'hotels-location-cards': {
    label: 'Locations carousel',
    where: 'The locations carousel. It shows the published hotels whenever there are any; these cards are only used when there are none.',
    uses: ['cards', 'style'],
  },
  'hotels-dining-feature': {
    label: 'Dining feature',
    where: 'The first picture-and-text feature, under the locations.',
    uses: ['title', 'subtitle', 'description', 'button', 'image', 'style'],
  },
  'hotels-book-direct-offer': {
    label: 'Book Direct strip',
    where: 'The Book Direct band. Its button opens the booking panel, so it has no label or address of its own.',
    uses: ['title', 'description', 'style'],
  },
  'hotels-business-feature': {
    label: 'Business feature',
    where: 'The second picture-and-text feature.',
    uses: ['title', 'subtitle', 'description', 'button', 'image', 'style'],
  },
  'hotels-gift-cards': {
    label: 'Gift cards',
    where: 'The left half of the Gift Cards / Health & Safety pair at the foot of the page.',
    uses: ['title', 'description', 'button', 'image', 'style'],
  },
  'hotels-health-safety': {
    label: 'Health & Safety',
    where: 'The right half of the Gift Cards / Health & Safety pair.',
    uses: ['title', 'description', 'button', 'image', 'style'],
  },
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function parseFooterContent(c: Record<string, unknown>): Partial<FooterData> {
  const str = (v: unknown, fb: string) => (typeof v === 'string' && v ? v : fb)
  const links = (v: unknown, fb: LinkItem[]) => {
    if (!Array.isArray(v)) return fb
    const p = v.filter(x => x && typeof x === 'object').map(x => ({ label: String((x as Record<string,unknown>).label||''), href: String((x as Record<string,unknown>).href||'') })).filter(x => x.label)
    return p.length ? p : fb
  }
  return {
    newsletterTitle: str(c.newsletterTitle, DEFAULT_FOOTER.newsletterTitle),
    subscribeButtonLabel: str(c.subscribeButtonLabel, DEFAULT_FOOTER.subscribeButtonLabel),
    consentText: str(c.consentText, DEFAULT_FOOTER.consentText),
    privacyLabel: str(c.privacyLabel, DEFAULT_FOOTER.privacyLabel),
    privacyLink: str(c.privacyLink, DEFAULT_FOOTER.privacyLink),
    leftColumnTitle: str(c.leftColumnTitle, DEFAULT_FOOTER.leftColumnTitle),
    leftLinks: links(c.leftLinks, DEFAULT_FOOTER.leftLinks),
    rightColumnTitle: str(c.rightColumnTitle, DEFAULT_FOOTER.rightColumnTitle),
    rightLinks: links(c.rightLinks, DEFAULT_FOOTER.rightLinks),
    copyrightText: str(c.copyrightText, DEFAULT_FOOTER.copyrightText),
    partnerLogos: Array.isArray(c.partnerLogos) ? (c.partnerLogos as unknown[]).filter(x => typeof x === 'string') as string[] : [],
    partnerGroupTitle: str(c.partnerGroupTitle, DEFAULT_FOOTER.partnerGroupTitle),
    partnerGroupSubtitle: str(c.partnerGroupSubtitle, DEFAULT_FOOTER.partnerGroupSubtitle),
    socialLinks: Array.isArray(c.socialLinks)
      ? (c.socialLinks as unknown[])
          .filter(x => x && typeof x === 'object' && !Array.isArray(x))
          .map(x => ({
            platform: String((x as Record<string, unknown>).platform || ''),
            href: String((x as Record<string, unknown>).href || ''),
          }))
          .filter(x => x.platform)
      : [],
    socialIconSize: (() => {
      const n = Number(c.socialIconSize)
      // Held to a range: a footer saved with 200 instead of 20 would push
      // everything below it off a phone screen.
      return Number.isFinite(n) ? Math.min(Math.max(Math.round(n), 14), 48) : DEFAULT_FOOTER.socialIconSize
    })(),
  }
}

function sectionToForm(section: HomePageSection): SectionForm {
  const c = (section.content && typeof section.content === 'object' && !Array.isArray(section.content))
    ? section.content as Record<string, unknown>
    : {}
  const style = (c.style && typeof c.style === 'object' && !Array.isArray(c.style))
    ? c.style as Record<string, unknown>
    : {}
  const cards: CardItem[] = Array.isArray(c.cards)
    ? (c.cards as Record<string,unknown>[]).map(card => ({
        title: String(card.title || ''), link: String(card.link || ''),
        image: String(card.image || ''), imageAlt: String(card.imageAlt || ''),
        linkLabel: String(card.linkLabel || 'Discover'),
      }))
    : []
  return {
    name: section.name, sectionKey: section.sectionKey, groupKey: section.groupKey,
    sectionType: section.sectionType, status: section.status, sortOrder: section.sortOrder,
    badge: section.badge || '', eyebrow: section.eyebrow || '',
    title: section.title || '', subtitle: section.subtitle || '', description: section.description || '',
    buttonLabel: section.buttonLabel || '', buttonLink: section.buttonLink || '',
    secondaryButtonLabel: section.secondaryButtonLabel || '', secondaryButtonLink: section.secondaryButtonLink || '',
    imageAlt: section.imageAlt || '',
    videoUrl: String(c.videoUrl || ''),
    locationPlaceholder: String(c.locationPlaceholder || ''),
    secondaryTitle: String(c.secondaryTitle || ''),
    secondaryDescription: String(c.secondaryDescription || ''),
    buttonEnabled: c.buttonEnabled !== false,
    buttonOpensPanel: c.buttonOpensPanel === true,
    cards,
    ...(() => {
      const written = BLOCK_WRITTEN_SIZES[section.sectionKey]
      // Nothing stored, or the triple the form once wrote by itself into every
      // section: show what the site is drawing instead.
      const untouched =
        !Object.keys(style).length ||
        (numOr(style.headingSize, 0) === UNTOUCHED.headingSize &&
          numOr(style.headingWeight, 0) === UNTOUCHED.headingWeight &&
          numOr(style.bodySize, 0) === UNTOUCHED.bodySize)
      const base = written && untouched ? written : UNTOUCHED
      return {
        headingSize: untouched ? base.headingSize : numOr(style.headingSize, base.headingSize),
        headingWeight: untouched ? base.headingWeight : numOr(style.headingWeight, base.headingWeight),
        bodySize: untouched ? base.bodySize : numOr(style.bodySize, base.bodySize),
      }
    })(),
  }
}

const numOr = (value: unknown, fallback: number) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function buildContent(form: SectionForm, existing: unknown): Record<string, unknown> {
  // Whatever was already in the section's content is kept underneath. This
  // used to be built from scratch, so saving a section threw away any key the
  // form did not know about -- including the keys belonging to its own type
  // the moment somebody changed the type and changed it back.
  const kept = (existing && typeof existing === 'object' && !Array.isArray(existing))
    ? existing as Record<string, unknown>
    : {}

  // The style rides alongside whatever the section type stores, rather than
  // inside the switch, so adding a type cannot quietly drop it.
  return { ...kept, ...typeContent(form), videoUrl: form.videoUrl, style: {
    headingSize: form.headingSize,
    headingWeight: form.headingWeight,
    bodySize: form.bodySize,
  } }
}

function typeContent(form: SectionForm): Record<string, unknown> {
  switch (form.sectionType) {
    case 'HERO':
      // The hero's button always opens the panel; there is nothing to choose.
      return { locationPlaceholder: form.locationPlaceholder, buttonEnabled: form.buttonEnabled }
    case 'TEXT':
      return { secondaryTitle: form.secondaryTitle, secondaryDescription: form.secondaryDescription }
    case 'LOCATION':
      return { cards: form.cards.map(({ _file: _f, ...card }) => card) }
    default:
      return { buttonEnabled: form.buttonEnabled, buttonOpensPanel: form.buttonOpensPanel }
  }
}

// ── SectionCard ───────────────────────────────────────────────────────────────

// A card shows its picture 128px tall, and was handed the original upload --
// four of them, several megabytes between them, every time this screen opened.
// The gallery's thumbnailer already serves a small copy of anything under
// /uploads, so the card asks for that and falls back to the original for a
// path it cannot take apart.
function cardThumb(image: string) {
  const full = image.startsWith('http') ? image : getApiAssetUrl(image)
  const m = image.match(/^\/?uploads\/([^/]+)\/([^/?#]+)$/)
  return m ? galleryThumbUrl({ folder: m[1], name: m[2] }, 320) : full
}

function SectionCard({ section, onEdit, onDelete, onMove, canMoveUp, canMoveDown, moving }: {
  section: HomePageSection
  onEdit: () => void
  onDelete: () => void
  onMove: (by: -1 | 1) => void
  canMoveUp: boolean
  canMoveDown: boolean
  moving: boolean
}) {
  const imageUrl = section.image ? cardThumb(section.image) : null
  const block = HOMEPAGE_BLOCKS[section.sectionKey]
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden hover:shadow-md transition-shadow flex flex-col">
      {imageUrl ? (
        <div className="h-32 flex-shrink-0"><img src={imageUrl} alt={section.imageAlt || section.name} loading="lazy" className="w-full h-full object-cover" /></div>
      ) : (
        <div className="h-32 bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center flex-shrink-0">
          <PhotoIcon className="h-10 w-10 text-gray-300" />
        </div>
      )}
      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-gray-900 truncate">{section.name}</h3>
            <p className="text-xs text-gray-400 font-mono truncate">{section.sectionKey}</p>
          </div>
          <span className="text-xs font-mono text-gray-400 flex-shrink-0">#{section.sortOrder}</span>
        </div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${TYPE_COLORS[section.sectionType] || TYPE_COLORS.CUSTOM}`}>{section.sectionType}</span>
          {section.status === 'ACTIVE'
            ? <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-green-700 bg-green-50 border border-green-100 px-2 py-0.5 rounded-full"><CheckCircleIcon className="h-3 w-3" /> Active</span>
            : <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-gray-500 bg-gray-50 border border-gray-100 px-2 py-0.5 rounded-full"><XCircleIcon className="h-3 w-3" /> Inactive</span>}
          {/* A section under a key of its own, rather than one of the eight
              the homepage has a purpose-built block for. It still appears --
              the homepage draws it from whatever fields are filled in -- so
              this says which kind it is, not that it is invisible. */}
          {!block && (
            <span className="inline-block rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
              Custom section
            </span>
          )}
        </div>
        <p className="mb-2 text-[11px] text-gray-400">
          {block
            ? block.where
            : 'Drawn from Title, Secondary Title, Description, Button and Image. With a picture it appears as a full-width feature band; without one, as a centred block of text. Sort Order places it on the page.'}
        </p>
        {section.title && <p className="text-xs text-gray-500 line-clamp-1 mb-3 flex-1">{section.title}</p>}
        <div className="flex gap-2 mt-auto">
          {/* Order on this screen is order on the page now, so it is worth
              being able to change it without opening the editor and typing a
              number. */}
          <div className="flex overflow-hidden rounded-md border border-gray-300">
            <Allow to="update" module="homepage">
              <button type="button" title="Move up" disabled={!canMoveUp || moving} onClick={() => onMove(-1)}
                className="px-2 py-1.5 text-gray-500 hover:bg-gray-50 disabled:opacity-25">
                <ArrowUpIcon className="h-3.5 w-3.5" />
              </button>
            </Allow>
            <Allow to="update" module="homepage">
              <button type="button" title="Move down" disabled={!canMoveDown || moving} onClick={() => onMove(1)}
                className="border-l border-gray-300 px-2 py-1.5 text-gray-500 hover:bg-gray-50 disabled:opacity-25">
                <ArrowDownIcon className="h-3.5 w-3.5" />
              </button>
            </Allow>
          </div>
          <Allow to="update" module="homepage">
            <button onClick={onEdit} className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors">
              <PencilIcon className="h-3.5 w-3.5" /> Edit
            </button>
          </Allow>
          <Allow to="delete" module="homepage">
            <button onClick={onDelete} className="inline-flex items-center justify-center rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition-colors">
              <TrashIcon className="h-3.5 w-3.5" />
            </button>
          </Allow>
        </div>
      </div>
    </div>
  )
}

// ── Field helper ──────────────────────────────────────────────────────────────

function Field({ label, children, span2 }: { label: string; children: React.ReactNode; span2?: boolean }) {
  return (
    <div className={span2 ? 'sm:col-span-2' : ''}>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  )
}
const inp = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500'
const monoInp = inp + ' font-mono'
const textarea = inp + ' resize-none'

// ── Main ──────────────────────────────────────────────────────────────────────

export default function HomepagePage() {
  const askConfirm = useConfirm()
  const [tab, setTab] = useState<'sections'|'nav'|'footer'>('sections')

  // Sections
  const [sections, setSections] = useState<HomePageSection[]>([])
  const [loadingSections, setLoadingSections] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingSection, setEditingSection] = useState<HomePageSection | null>(null)
  const [form, setForm] = useState<SectionForm>({ ...EMPTY_FORM })
  const [sectionImage, setSectionImage] = useState<File | null>(null)
  const [sectionImagePreview, setSectionImagePreview] = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [sectionSaving, setSectionSaving] = useState(false)
  const [cardImageUploading, setCardImageUploading] = useState<number | null>(null)
  // Which picker is open. The library is offered beside every upload button
  // now: a photograph already uploaded had to be uploaded again to be used
  // again, which is how four hundred files and three copies of the same
  // picture got there.
  const [pickingImage, setPickingImage] = useState(false)
  const [pickingVideo, setPickingVideo] = useState(false)
  const [pickingCard, setPickingCard] = useState<number | null>(null)
  const [pickingPartnerLogo, setPickingPartnerLogo] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)

  // Nav
  const [navItems, setNavItems] = useState<NavItem[]>([])
  const [loadingNav, setLoadingNav] = useState(true)
  const [navSaving, setNavSaving] = useState(false)
  const [editingNav, setEditingNav] = useState<NavItem | null>(null)
  const [navForm, setNavForm] = useState({ label:'', href:'', visible:true, openInNewTab:false })
  const [showNavModal, setShowNavModal] = useState(false)
  const [buttons, setButtons] = useState<MenuButtons>(DEFAULT_MENU_BUTTONS)
  const [menuText, setMenuText] = useState<MenuText>(DEFAULT_MENU_TEXT)

  // Whose menu and footer are being edited: '' is the site-wide pair, or a
  // hotel's id for that hotel's own. A hotel with none of its own falls back
  // to the site-wide ones on the site, so most hotels never need either.
  const [scope, setScope] = useState('')
  const [hotels, setHotels] = useState<Hotel[]>([])
  const [navInherited, setNavInherited] = useState(false)
  // Whether the footer on screen belongs to the chosen hotel, or is the
  // site-wide one shown because that hotel has none.
  const [footerIsOwn, setFooterIsOwn] = useState(true)

  // Footer
  const [footerSection, setFooterSection] = useState<HomePageSection | null>(null)
  const [footer, setFooter] = useState<FooterData>(DEFAULT_FOOTER)
  const [footerSaving, setFooterSaving] = useState(false)
  const [footerDirty, setFooterDirty] = useState(false)
  const [partnerLogoUploading, setPartnerLogoUploading] = useState(false)
  const partnerLogoInputRef = useRef<HTMLInputElement>(null)

  // Nav dirty
  const [navDirty, setNavDirty] = useState(false)

  // Page editor

  // Shared
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadSections = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setLoadingSections(true)
    try {
      const r = await fetchAdminHomePageSections(token)
      if (r.success) {
        let allSections: HomePageSection[] = r.sections || []

        // Seed any missing homepage sections so the admin always shows all of them
        const SEED_SECTIONS: HomePageSectionPayload[] = [
          {
            name: 'Hero Banner', sectionKey: 'hotels-hero-banner', groupKey: 'homepage',
            sectionType: 'HERO', status: 'ACTIVE', sortOrder: 10,
            badge: 'HOTELS', eyebrow: 'Welcome to Luxotel',
            title: "where it's personal", buttonLabel: 'BOOK NOW',
            content: JSON.stringify({ locationPlaceholder: 'Choose your location' }),
          },
          {
            name: 'Story Intro', sectionKey: 'hotels-story-intro', groupKey: 'homepage',
            sectionType: 'TEXT', status: 'ACTIVE', sortOrder: 20,
            title: "At Luxotel, we're dedicated to experiences centred around you, our guest.",
            description: "We know a personal touch is about human connection in all its wonderful ways, from small gestures to going the extra mile.",
            content: JSON.stringify({ secondaryTitle: 'Our Locations', secondaryDescription: '' }),
          },
          {
            name: 'Location Cards', sectionKey: 'hotels-location-cards', groupKey: 'homepage',
            sectionType: 'LOCATION', status: 'ACTIVE', sortOrder: 30,
            title: 'Our Locations',
            content: JSON.stringify({ cards: [] }),
          },
          {
            name: 'Dining Feature', sectionKey: 'hotels-dining-feature', groupKey: 'homepage',
            sectionType: 'FEATURE', status: 'ACTIVE', sortOrder: 40,
            title: 'Experience', subtitle: 'flavour',
            description: 'Discover a world of flavours at Luxotel, from the perfect start to your day with our Vitality Breakfast to our signature Red Bean Roastery coffee.',
            buttonLabel: 'Explore Dining',
          },
          {
            name: 'Book Direct Offer', sectionKey: 'hotels-book-direct-offer', groupKey: 'homepage',
            sectionType: 'CTA', status: 'ACTIVE', sortOrder: 50,
            title: 'Book Direct & Save',
            description: 'Get the best rate guaranteed when you book directly with us.',
            buttonLabel: 'Book Now', buttonLink: '/booking',
          },
          {
            name: 'Business Feature', sectionKey: 'hotels-business-feature', groupKey: 'homepage',
            sectionType: 'FEATURE', status: 'ACTIVE', sortOrder: 60,
            title: 'Business done', subtitle: 'personally',
            description: 'State of the art technology, inviting decor, exquisite catering and our dedicated meeting and events teams ensure all your meetings run smoothly.',
            buttonLabel: 'Explore our Conference Venues',
          },
          {
            name: 'Gift Cards', sectionKey: 'hotels-gift-cards', groupKey: 'homepage',
            sectionType: 'CARD', status: 'ACTIVE', sortOrder: 70,
            title: 'Gift Cards',
            description: 'Give the gift of a Luxotel experience.',
            buttonLabel: 'Shop Gift Cards', buttonLink: '/gift-cards',
          },
          {
            name: 'Health & Safety', sectionKey: 'hotels-health-safety', groupKey: 'homepage',
            sectionType: 'FEATURE', status: 'ACTIVE', sortOrder: 80,
            description: 'Your health and safety is our top priority.',
            buttonLabel: 'Learn More', buttonLink: '/health-safety',
          },
        ]

        const existingKeys = new Set(allSections.map((s: HomePageSection) => s.sectionKey))
        const missing = SEED_SECTIONS.filter(s => !existingKeys.has(s.sectionKey))

        if (missing.length > 0) {
          const made = await Promise.all(missing.map(payload => createAdminHomePageSection(token, payload)))
          const refreshed = await fetchAdminHomePageSections(token)
          if (refreshed.success) allSections = refreshed.sections || []

          // A section that could not be created used to fail in silence: the
          // screen simply showed one card fewer, every time, and the block it
          // belongs to sat on the homepage with wording nobody could reach.
          const refused = made
            .map((r, i) => (r?.success ? null : `${missing[i].name} (${r?.message || 'no answer from the server'})`))
            .filter(Boolean)
          if (refused.length > 0) {
            setError(`These homepage sections could not be created, so they are missing from this screen and cannot be edited: ${refused.join('; ')}`)
          }
        }

        setSections(allSections)
        const fs = allSections.find((s: HomePageSection) => s.sectionType === 'FOOTER' || s.sectionKey === 'hotels-newsletter-footer')
        if (fs) {
          setFooterSection(fs)
          const c = fs.content as Record<string,unknown> | null
          if (c && typeof c === 'object') setFooter(prev => ({ ...prev, ...parseFooterContent(c) }))
          setFooterDirty(false)
        }
      }
    } finally { setLoadingSections(false) }
  }, [])

  // The footer being edited follows the picker. A hotel with none of its own
  // shows the site-wide one as a starting point, and saving is what makes it
  // the hotel's -- looking is not the same as taking a copy.
  const loadScopedFooter = useCallback(async () => {
    if (!scope) {
      const c = footerSection?.content as Record<string, unknown> | null
      setFooter(c && typeof c === 'object' ? { ...DEFAULT_FOOTER, ...parseFooterContent(c) } : DEFAULT_FOOTER)
      setFooterDirty(false)
      setFooterIsOwn(true)
      return
    }

    const hotel = hotels.find(h => h.id === scope)
    const own = hotel?.footerContent
    if (own && typeof own === 'object' && Object.keys(own).length > 0) {
      setFooter({ ...DEFAULT_FOOTER, ...parseFooterContent(own as Record<string, unknown>) })
      setFooterIsOwn(true)
    } else {
      const c = footerSection?.content as Record<string, unknown> | null
      setFooter(c && typeof c === 'object' ? { ...DEFAULT_FOOTER, ...parseFooterContent(c) } : DEFAULT_FOOTER)
      setFooterIsOwn(false)
    }
    setFooterDirty(false)
  }, [scope, hotels, footerSection])

  useEffect(() => { loadScopedFooter() }, [loadScopedFooter])

  const loadNav = useCallback(async () => {
    setLoadingNav(true)
    try {
      const r = await fetchNavMenu(undefined, scope)
      setNavInherited(!!r.inheritedFromSite)
      if (r.success) {
        setNavItems(r.items || [])
        setButtons(r.buttons ? { ...DEFAULT_MENU_BUTTONS, ...r.buttons } : DEFAULT_MENU_BUTTONS)
        setMenuText(r.text ? { ...DEFAULT_MENU_TEXT, ...r.text } : DEFAULT_MENU_TEXT)
        setNavDirty(false)
      }
    } finally { setLoadingNav(false) }
  }, [scope])

  // Only the sections are needed to draw the screen as it opens.
  //
  // It used to ask for all three at once -- the sections, the navigation menu
  // and every hotel -- so the cards waited behind two requests belonging to
  // tabs nobody had opened, the hotels one 39 KB of property detail wanted
  // for a dropdown of names. The other two are fetched when their tab is.
  useEffect(() => { loadSections() }, [loadSections])

  useEffect(() => { if (tab === 'nav') loadNav() }, [tab, loadNav])

  // The list behind the "Menu for" / "Footer for" picker, so only those two
  // tabs need it. Read-only, and fetched once: a failure costs nothing more
  // than the site-wide menu being the only one on offer.
  const hotelsAsked = useRef(false)
  useEffect(() => {
    if (tab !== 'nav' && tab !== 'footer') return
    if (hotelsAsked.current) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    hotelsAsked.current = true
    fetchHotels(token).then(r => { if (r.success) setHotels(r.hotels || []) }).catch(() => { hotelsAsked.current = false })
  }, [tab])

  // ── Section CRUD ────────────────────────────────────────────────────────────

  // The cards on screen, in the order the homepage will draw them. One list
  // rather than three copies of the same filter and sort.
  const visibleSections = [...sections]
    .filter(s => s.sectionType !== 'FOOTER' && s.sectionKey !== 'hotels-newsletter-footer')
    .sort((a, b) => a.sortOrder - b.sortOrder)

  const sf = (updates: Partial<SectionForm>) => setForm(p => ({ ...p, ...updates }))

  // Which fields the homepage reads for the section being edited. A key the
  // homepage does not know falls back to what its type allows, so a section
  // of somebody's own keeps every field it had.
  const editingBlock = HOMEPAGE_BLOCKS[form.sectionKey]
  const uses = (field: string, fallback: boolean) =>
    editingBlock ? editingBlock.uses.includes(field) : fallback

  const openCreate = () => {
    setEditingSection(null)
    setForm({ ...EMPTY_FORM, sortOrder: sections.length > 0 ? Math.max(...sections.map(s => s.sortOrder)) + 10 : 10 })
    setSectionImage(null); setSectionImagePreview(''); setRemoveImage(false)
    setError(''); setSuccess(''); setShowModal(true)
    setPickedImage('')
  }

  const openEdit = (section: HomePageSection) => {
    setEditingSection(section)
    setForm(sectionToForm(section))
    setSectionImage(null)
    setSectionImagePreview(section.image ? getApiAssetUrl(section.image) : '')
    setRemoveImage(false)
    setPickedImage('')
    setError(''); setSuccess(''); setShowModal(true)
  }

  // Swapping two cards' sort orders, which is now what the page order is. Two
  // saves rather than renumbering the lot: fewer writes, and a failure leaves
  // the pair as they were rather than half a list.
  const [movingSection, setMovingSection] = useState('')

  const moveSection = async (section: HomePageSection, by: -1 | 1) => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    const ordered = visibleSections
    const index = ordered.findIndex(s => s.id === section.id)
    const other = ordered[index + by]
    if (!other) return

    setMovingSection(section.id); setError(''); setSuccess('')
    try {
      // Equal orders would leave the two in whatever order the database
      // returned them, so a pair that already matches is pushed apart.
      const a = section.sortOrder
      const b = other.sortOrder === a ? a + by * 10 : other.sortOrder
      const results = await Promise.all([
        updateAdminHomePageSection(token, section.id, { sortOrder: b }),
        updateAdminHomePageSection(token, other.id, { sortOrder: a }),
      ])
      if (results.every(r => r.success)) {
        setSections(prev => prev.map(s =>
          s.id === section.id ? { ...s, sortOrder: b } : s.id === other.id ? { ...s, sortOrder: a } : s
        ))
        setSuccess('Order saved. The homepage follows this order.')
      } else {
        setError(results.find(r => !r.success)?.message || 'Could not save the new order.')
        await loadSections()
      }
    } catch {
      setError('Could not reach the server.')
    } finally {
      setMovingSection('')
    }
  }

  const handleSectionImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null
    setSectionImage(file); setRemoveImage(false)
    if (file) setSectionImagePreview(URL.createObjectURL(file))
    e.target.value = ''
  }

  const handleCardImageChange = async (idx: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setCardImageUploading(idx)
    try {
      const result = await uploadHomepageSectionImage(file)
      if (result.success && result.data?.fileUrl) {
        setForm(p => {
          const cards = [...p.cards]
          cards[idx] = { ...cards[idx], image: result.data!.fileUrl }
          return { ...p, cards }
        })
      }
    } finally { setCardImageUploading(null) }
  }

  // A picture chosen from the library is an address, not a file to upload, so
  // it cannot ride along with the save the way a fresh upload does. It is sent
  // as the section's image instead, and the preview follows it.
  const [pickedImage, setPickedImage] = useState('')

  const pickSectionImage = (url: string) => {
    setPickedImage(url)
    setSectionImage(null)
    setRemoveImage(false)
    setSectionImagePreview(getApiAssetUrl(url))
  }

  const handleSectionSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setSectionSaving(true); setError('')
    try {
      const contentJson = buildContent(form, editingSection?.content)
      const payload = {
        name: form.name.trim(), sectionKey: form.sectionKey.trim(),
        groupKey: form.groupKey.trim() || 'general',
        sectionType: form.sectionType, status: form.status, sortOrder: form.sortOrder,
        badge: form.badge,
        eyebrow: form.eyebrow,
        title: form.title,
        subtitle: form.subtitle,
        description: form.description,
        buttonLabel: form.buttonLabel,
        buttonLink: form.buttonLink,
        secondaryButtonLabel: form.secondaryButtonLabel,
        secondaryButtonLink: form.secondaryButtonLink,
        imageAlt: form.imageAlt,
        content: JSON.stringify(contentJson),
        ...(sectionImage && { image: sectionImage }),
        ...(!sectionImage && pickedImage && { image: pickedImage }),
        ...(removeImage && { removeImage: true }),
      }
      const result = editingSection
        ? await updateAdminHomePageSection(token, editingSection.id, payload as Parameters<typeof updateAdminHomePageSection>[2])
        : await createAdminHomePageSection(token, payload as Parameters<typeof createAdminHomePageSection>[1])
      if (result.success) { setSuccess(editingSection ? 'Section updated.' : 'Section created.'); setShowModal(false); await loadSections() }
      else setError(result.message || 'Failed to save section.')
    } finally { setSectionSaving(false) }
  }

  const handleDeleteSection = async (id: string, name: string) => {
    const ok = await askConfirm({
      title: 'Delete this section?',
      lines: [name, 'It comes off the homepage straight away.'],
      warning: 'This cannot be undone.',
      confirmLabel: 'Delete section',
    })
    if (!ok) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    try {
      const r = await deleteAdminHomePageSection(token, id)
      if (r.success) { setSections(prev => prev.filter(s => s.id !== id)); setSuccess('Section deleted.') }
      else setError(r.message || 'Failed to delete.')
    } catch { setError('Connection error.') }
  }

  // ── Nav ─────────────────────────────────────────────────────────────────────

  // Where in the tree a link sits: the ids from the top down to it. One level
  // of nesting used to be the most there could be, so "which parent" was a
  // single id; a sub-menu can have sub-menus of its own now, so it takes the
  // whole path.
  const [navPath, setNavPath] = useState<string[]>([])

  const openNavCreate = (parentPath: string[] = []) => {
    setEditingNav(null); setNavPath(parentPath)
    setNavForm({ label:'', href:'', visible:true, openInNewTab:false }); setShowNavModal(true)
  }
  const openNavEdit = (item: NavItem, parentPath: string[] = []) => {
    setEditingNav(item); setNavPath(parentPath)
    setNavForm({ label:item.label, href:item.href, visible:item.visible, openInNewTab:item.openInNewTab }); setShowNavModal(true)
  }

  const handleNavSave = () => {
    // A link with sub-links does not need an address of its own: on the site,
    // tapping it opens its panel rather than going anywhere.
    if (!navForm.label.trim()) return
    if (!editingNav?.children?.length && !isRealHref(navForm.href)) return

    setNavItems(prev => editingNav
      ? updateInTree(prev, [...navPath, editingNav.id], navForm)
      : addToTree(prev, navPath, { id: Date.now().toString(), ...navForm, order: 0, children: [] }))
    setNavDirty(true)
    setShowNavModal(false)
  }

  const removeNav = (path: string[]) => {
    setNavItems(prev => removeFromTree(prev, path))
    setNavDirty(true)
  }

  const toggleNavVisible = (path: string[], visible: boolean) => {
    setNavItems(prev => updateInTree(prev, path, { visible: !visible }))
    setNavDirty(true)
  }

  // Reordering happens among siblings: a link moves within the level it is on,
  // never out of the one above it.
  const moveNav = (path: string[], dir: -1 | 1) => {
    setNavItems(prev => moveInTree(prev, path, dir))
    setNavDirty(true)
  }

  // One function for every level. A link five deep gets the same row as one at
  // the top, indented to show where it sits.
  const renderNavRows = (items: NavItem[], parentPath: string[], depth: number): React.ReactNode[] =>
    items.flatMap((item, index) => {
      const path = [...parentPath, item.id]
      const children = item.children || []
      const canNest = depth + 1 < MAX_MENU_DEPTH

      const row = (
        <tr key={path.join('/')} className={depth > 0 ? 'bg-gray-50/60 hover:bg-gray-50' : 'hover:bg-gray-50'}>
          <td className="px-4 py-2.5">
            <div className="flex flex-col gap-0.5" style={{ paddingLeft: depth * 16 }}>
              <button onClick={() => moveNav(path, -1)} disabled={index === 0}
                className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20"><ArrowUpIcon className="h-3.5 w-3.5" /></button>
              <button onClick={() => moveNav(path, 1)} disabled={index === items.length - 1}
                className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20"><ArrowDownIcon className="h-3.5 w-3.5" /></button>
            </div>
          </td>
          <td className="px-4 py-2.5 text-sm text-gray-900">
            <span style={{ paddingLeft: depth * 16 }} className="inline-flex items-center">
              {depth > 0 && <span className="mr-2 text-gray-300">└</span>}
              <span className={depth === 0 ? 'font-medium' : ''}>{item.label}</span>
              {children.length > 0 && (
                <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                  {children.length} sub-link{children.length === 1 ? '' : 's'}
                </span>
              )}
            </span>
          </td>
          <td className="px-4 py-2.5 text-sm font-mono">
            {isRealHref(item.href)
              ? <span className="text-gray-500">{item.href}</span>
              : children.length > 0
                ? <span className="font-sans italic text-gray-300">heading only</span>
                : <span className="font-sans italic text-amber-600">no address yet — add one</span>}
          </td>
          <td className="px-4 py-2.5 hidden sm:table-cell">
            <button onClick={() => toggleNavVisible(path, item.visible)}>
              {item.visible ? <EyeIcon className="h-4 w-4 text-green-500" /> : <EyeSlashIcon className="h-4 w-4 text-gray-300" />}
            </button>
          </td>
          <td className="px-4 py-2.5 hidden md:table-cell">
            <span className={`text-xs font-medium ${item.openInNewTab ? 'text-blue-600' : 'text-gray-400'}`}>{item.openInNewTab ? 'Yes' : 'No'}</span>
          </td>
          <td className="px-4 py-2.5 text-right">
            <div className="flex items-center justify-end gap-2">
              {canNest ? (
                <button onClick={() => openNavCreate(path)} title="Add a link under this one"
                  className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"><PlusIcon className="h-3.5 w-3.5" /> Sub-link</button>
              ) : (
                <span title={`${MAX_MENU_DEPTH} levels is as deep as the menu goes.`}
                  className="inline-flex cursor-not-allowed items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-300"><PlusIcon className="h-3.5 w-3.5" /> Sub-link</span>
              )}
              <button onClick={() => openNavEdit(item, parentPath)}
                className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"><PencilIcon className="h-3.5 w-3.5" /> Edit</button>
              {resolveSiteHref(item.href) ? (
                <a href={resolveSiteHref(item.href)!} target="_blank" rel="noopener noreferrer" title="View on site"
                  className="inline-flex items-center gap-1 rounded-md border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-100"><ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" /> View</a>
              ) : (
                <span title="This link has no web address, so there is nothing to open."
                  className="inline-flex cursor-not-allowed items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-300"><ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" /> View</span>
              )}
              <button
                onClick={async () => {
                  const under = countLinks(children)
                  const ok = await askConfirm({
                    title: 'Delete this menu link?',
                    lines: under
                      ? [item.label || 'This link',
                         `It has ${under} link${under === 1 ? '' : 's'} under it, and ${under === 1 ? 'that one goes' : 'those go'} too.`]
                      : [item.label || 'This link'],
                    confirmLabel: 'Delete link',
                  })
                  if (!ok) return
                  removeNav(path)
                }}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100"><TrashIcon className="h-3.5 w-3.5" /></button>
            </div>
          </td>
        </tr>
      )

      return [row, ...renderNavRows(children, path, depth + 1)]
    })

  const saveNav = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setNavSaving(true); setError('')
    try {
      const r = await saveNavMenu(token, withOrder(navItems), buttons, scope, menuText)
      if (r.success) {
        setNavItems(r.items || navItems)
        if (r.buttons) setButtons({ ...DEFAULT_MENU_BUTTONS, ...r.buttons })
        if (r.text) setMenuText({ ...DEFAULT_MENU_TEXT, ...r.text })
        setSuccess('Navigation menu saved.')
        setNavDirty(false)
      }
      else setError(r.message || 'Failed to save.')
    } finally { setNavSaving(false) }
  }

  // ── Footer ──────────────────────────────────────────────────────────────────

  const saveFooter = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setFooterSaving(true); setError('')
    try {
      // A hotel's footer is kept on the hotel, not as another homepage
      // section: it belongs to that property and goes when it does.
      if (scope) {
        const r = await updateHotel(token, scope, { footerContent: footer as unknown as Record<string, unknown> })
        if (r.success) {
          setHotels(prev => prev.map(h => h.id === scope
            ? { ...h, footerContent: footer as unknown as Record<string, unknown> }
            : h))
          setFooterIsOwn(true)
          setFooterDirty(false)
          setSuccess('Footer saved for this hotel.')
        } else {
          setError(r.message || 'Failed to save footer.')
        }
        return
      }

      let sectionId = footerSection?.id
      if (!sectionId) {
        // Footer section doesn't exist in this DB yet — create it on first save
        const created = await createAdminHomePageSection(token, {
          name: 'Footer',
          sectionKey: 'hotels-newsletter-footer',
          groupKey: 'general',
          sectionType: 'FOOTER',
          status: 'ACTIVE',
          sortOrder: 999,
          content: JSON.stringify(footer),
        } as Parameters<typeof createAdminHomePageSection>[1])
        if (!created.success) { setError(created.message || 'Failed to create footer section.'); return }
        setFooterSection(created.section)
        setSuccess('Footer created and saved.'); setFooterDirty(false)
        return
      }
      // Send the status too. Saving footer settings means you want them on the
      // site, but the public sections endpoint only returns ACTIVE rows — so a
      // section left INACTIVE swallows every save silently, with the admin
      // panel still showing the content it just stored.
      const r = await updateAdminHomePageSection(token, sectionId, { status: 'ACTIVE', content: JSON.stringify(footer) } as Parameters<typeof updateAdminHomePageSection>[2])
      if (r.success) { setSuccess('Footer saved.'); setFooterDirty(false) }
      else setError(r.message || 'Failed to save footer.')
    } finally { setFooterSaving(false) }
  }

  const handlePartnerLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    e.target.value = ''
    setPartnerLogoUploading(true)
    try {
      const uploaded: string[] = []
      for (const file of files) {
        const result = await uploadHomepageSectionImage(file)
        if (result.success && result.data?.fileUrl) uploaded.push(result.data.fileUrl)
      }
      if (uploaded.length) { setFooter(prev => ({ ...prev, partnerLogos: [...prev.partnerLogos, ...uploaded] })); setFooterDirty(true) }
    } finally { setPartnerLogoUploading(false) }
  }

  const updateLink = (side: 'leftLinks'|'rightLinks', idx: number, field: 'label'|'href', value: string) => {
    setFooter(prev => { const links = [...prev[side]]; links[idx] = { ...links[idx], [field]: value }; return { ...prev, [side]: links } })
    setFooterDirty(true)
  }
  const addLink = (side: 'leftLinks'|'rightLinks') => { setFooter(prev => ({ ...prev, [side]: [...prev[side], { label:'', href:'' }] })); setFooterDirty(true) }
  const removeLink = (side: 'leftLinks'|'rightLinks', idx: number) => { setFooter(prev => ({ ...prev, [side]: prev[side].filter((_,i) => i !== idx) })); setFooterDirty(true) }

  // ── Page editor ─────────────────────────────────────────────────────────────

  // ── Cards helpers ───────────────────────────────────────────────────────────

  const addCard = () => setForm(p => ({ ...p, cards: [...p.cards, { title:'', link:'', image:'', imageAlt:'', linkLabel:'Discover' }] }))
  const removeCard = (idx: number) => setForm(p => ({ ...p, cards: p.cards.filter((_,i) => i !== idx) }))
  const updateCard = (idx: number, field: keyof CardItem, value: string) => setForm(p => {
    const cards = [...p.cards]; cards[idx] = { ...cards[idx], [field]: value }; return { ...p, cards }
  })

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Home Content</h1>
          <p className="mt-1 text-sm text-gray-500">Manage homepage sections, navigation menu, and footer.</p>
        </div>
        <div className="flex gap-2">
          {tab === 'sections' && <Allow to="write" module="homepage"><button onClick={openCreate} className="inline-flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"><PlusIcon className="h-4 w-4" /> Add Section</button></Allow>}
          {tab === 'nav' && <>
            <button onClick={() => openNavCreate([])} className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"><PlusIcon className="h-4 w-4" /> Add Link</button>
            <Allow to="update" module="homepage">
              <button onClick={saveNav} disabled={navSaving} className="inline-flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50 transition-colors">{navSaving ? 'Saving…' : 'Save Menu'}</button>
            </Allow>
          </>}
          {tab === 'footer' && <Allow to="update" module="homepage"><button onClick={saveFooter} disabled={footerSaving} className="inline-flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50 transition-colors">{footerSaving ? 'Saving…' : 'Save Footer'}</button></Allow>}
        </div>
      </div>

      {error && <div className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {success && <div className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div>}

      {/* Unsaved changes banners */}
      {tab === 'footer' && footerDirty && !footerSaving && (
        <div className="flex items-center justify-between rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>⚠ You have unsaved changes — click <strong>Save Footer</strong> to publish them to the site.</span>
          <Allow to="update" module="homepage">
            <button onClick={saveFooter} className="ml-4 flex-shrink-0 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 transition-colors">Save Footer</button>
          </Allow>
        </div>
      )}
      {tab === 'nav' && navDirty && !navSaving && (
        <div className="flex items-center justify-between rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>⚠ You have unsaved changes — click <strong>Save Menu</strong> to publish them to the site.</span>
          <Allow to="update" module="homepage">
            <button onClick={saveNav} className="ml-4 flex-shrink-0 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 transition-colors">Save Menu</button>
          </Allow>
        </div>
      )}
      {tab === 'sections' && (
        <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-700">
          These are the blocks of the homepage, in the order the site draws them — use the
          arrows on a card to move one. <strong>Edit</strong> changes what a section says;
          <strong> Inactive</strong> takes it off the page altogether.
        </div>
      )}

      <div className="border-b border-gray-200">
        <nav className="flex gap-6">
          {(['sections','nav','footer'] as const).map(t => (
            <button key={t} onClick={() => { setTab(t); setError(''); setSuccess('') }}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {t === 'sections' ? 'Homepage Sections' : t === 'nav' ? 'Navigation Menu' : 'Footer'}
            </button>
          ))}
        </nav>
      </div>

      {/* Whose menu and footer. The site used to have one of each, shared by
          every page; a hotel can have its own now, and falls back to the
          site-wide pair when it has none. */}
      {(tab === 'nav' || tab === 'footer') && (
        <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center">
          <label className="shrink-0 text-sm font-medium text-gray-700" htmlFor="menuScope">
            {tab === 'nav' ? 'Menu for' : 'Footer for'}
          </label>
          <select
            id="menuScope"
            value={scope}
            onChange={async e => {
              // Read before the await: after it, the event is spent.
              const next = e.target.value
              if (navDirty || footerDirty) {
                const ok = await askConfirm({
                  title: 'Switch without saving?',
                  lines: ['You have changes here that have not been saved. Switching loses them.'],
                  confirmLabel: 'Switch anyway',
                })
                if (!ok) return
              }
              setScope(next); setError(''); setSuccess('')
            }}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 sm:w-72"
          >
            <option value="">The whole site (home page and everything else)</option>
            {hotels.map(h => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>

          {scope ? (
            (tab === 'nav' ? navInherited : !footerIsOwn) ? (
              <p className="text-xs text-amber-700">
                This hotel has no {tab === 'nav' ? 'menu' : 'footer'} of its own, so it uses the site-wide one.
                What you see is that one — saving here makes it this hotel&apos;s.
              </p>
            ) : (
              <p className="text-xs text-gray-400">
                Shown on this hotel&apos;s pages, including its rooms.
              </p>
            )
          ) : (
            <p className="text-xs text-gray-400">
              Used everywhere a hotel has not set its own.
            </p>
          )}
        </div>
      )}

      {/* ── SECTIONS TAB ── */}
      {tab === 'sections' && (
        loadingSections ? <div className="py-12 text-center text-sm text-gray-400">Loading sections…</div> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visibleSections.map((section, i) => (
              <SectionCard
                key={section.id}
                section={section}
                onEdit={() => openEdit(section)}
                onDelete={() => handleDeleteSection(section.id, section.name)}
                onMove={(by) => moveSection(section, by)}
                canMoveUp={i > 0}
                canMoveDown={i < visibleSections.length - 1}
                moving={movingSection === section.id}
              />
            ))}
            {visibleSections.length === 0 && (
              <div className="col-span-full py-16 text-center text-sm text-gray-400">No sections yet. Click <strong>Add Section</strong>.</div>
            )}
          </div>
        )
      )}

      {/* ── NAV TAB ── */}
      {tab === 'nav' && (
        loadingNav ? <div className="py-12 text-center text-sm text-gray-400">Loading…</div> : (
          <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {navItems.length === 0 ? <div className="py-16 text-center text-sm text-gray-400">No nav items yet.</div> : (
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase w-14">Order</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Label</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">URL</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase hidden sm:table-cell">Visible</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase hidden md:table-cell">New Tab</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {renderNavRows(navItems, [], 0)}
                </tbody>
              </table>
            )}
            <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 text-xs text-gray-400">Reorder with arrows · toggle visibility with the eye icon · <strong>Sub-link</strong> puts a link underneath another one, which opens as a sliding panel on the site — up to five levels deep · click <strong>Save Menu</strong> to publish. These are links only — the pages themselves live under <strong>Pages</strong>.</div>
          </div>

          {/* Text sizes. One per level rather than one per link: nobody should
              sit choosing a size for each of four sub-links. */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="border-b border-gray-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-gray-900">Menu Text Size</h3>
              <p className="mt-0.5 text-xs text-gray-500">
                One size per level. Every link on the same level is the same size, so there is nothing to set
                link by link.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 p-4 lg:grid-cols-[1fr,260px]">
              <div className="space-y-4">
                {([
                  ['menuSize', 'Main menu', 'The links on the first panel.'],
                  ['headingSize', 'Panel heading', 'The name at the top of a sub-menu, beside the back arrow.'],
                  ['subSize', 'Sub-menu links', 'Every level below the first.'],
                ] as [keyof MenuText, string, string][]).map(([field, label, hint]) => (
                  <div key={field}>
                    <div className="flex items-center gap-3">
                      <label className="w-32 shrink-0 text-xs font-medium text-gray-600" htmlFor={field}>{label}</label>
                      <input
                        id={field}
                        type="range"
                        min={12}
                        max={40}
                        step={1}
                        value={menuText[field]}
                        onChange={e => { setMenuText(p => ({ ...p, [field]: Number(e.target.value) })); setNavDirty(true) }}
                        className="h-1.5 flex-1 cursor-pointer accent-primary-600"
                      />
                      <span className="w-12 shrink-0 text-right font-mono text-xs text-gray-500">{menuText[field]}px</span>
                    </div>
                    <p className="mt-0.5 pl-[8.5rem] text-xs text-gray-400">{hint}</p>
                  </div>
                ))}
              </div>

              {/* Drawn at the sizes being chosen, on the dark panel they will
                  sit on. */}
              <div className="rounded-lg bg-[#2b2b2b] p-4">
                <p className="mb-3 text-[10px] uppercase tracking-wide text-white/30">Preview</p>
                <p style={{ fontSize: menuText.menuSize }} className="py-1 text-white">Our Hotels</p>
                <p style={{ fontSize: menuText.headingSize }} className="mt-3 py-1 font-medium text-white">↩ Jordan</p>
                <div className="mt-1 border-t border-gray-600 pt-2">
                  <p style={{ fontSize: menuText.subSize }} className="py-1 text-white">Aqaba Luxotel</p>
                  <p style={{ fontSize: menuText.subSize }} className="py-1 text-white">Petra Panorama</p>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-400">
              Click <strong>Save Menu</strong> to publish these too.
            </div>
          </div>

          {/* The two buttons under the menu. They are not links in the list --
              they never reordered with it, and Book Now does not go to an
              address at all. Until now nothing here could change them and
              neither of them did anything on the site. */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="border-b border-gray-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-gray-900">Menu Buttons</h3>
              <p className="mt-0.5 text-xs text-gray-500">The two buttons below the menu on the site.</p>
            </div>

            <div className="divide-y divide-gray-100">
              <div className="p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Manage Booking</span>
                  <button
                    onClick={() => { setButtons(p => ({ ...p, manageBooking: { ...p.manageBooking, visible: !p.manageBooking.visible } })); setNavDirty(true) }}
                    title={buttons.manageBooking.visible ? 'Showing on the site' : 'Hidden'}
                    className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800"
                  >
                    {buttons.manageBooking.visible
                      ? <><EyeIcon className="h-4 w-4 text-green-500" /> Showing</>
                      : <><EyeSlashIcon className="h-4 w-4 text-gray-300" /> Hidden</>}
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600">Button Text</label>
                    <input className={inp} value={buttons.manageBooking.label}
                      onChange={e => { setButtons(p => ({ ...p, manageBooking: { ...p.manageBooking, label: e.target.value } })); setNavDirty(true) }} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600">Goes To</label>
                    <input className={inp} value={buttons.manageBooking.href} placeholder="/account/bookings"
                      onChange={e => { setButtons(p => ({ ...p, manageBooking: { ...p.manageBooking, href: e.target.value } })); setNavDirty(true) }} />
                    <p className="mt-1 text-xs text-gray-400">
                      A path on the site, such as <code className="font-mono">/account/bookings</code> — the guest&apos;s own bookings. A guest who is not signed in is asked to sign in first and then sent on.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Book Now</span>
                  <button
                    onClick={() => { setButtons(p => ({ ...p, bookNow: { ...p.bookNow, visible: !p.bookNow.visible } })); setNavDirty(true) }}
                    title={buttons.bookNow.visible ? 'Showing on the site' : 'Hidden'}
                    className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800"
                  >
                    {buttons.bookNow.visible
                      ? <><EyeIcon className="h-4 w-4 text-green-500" /> Showing</>
                      : <><EyeSlashIcon className="h-4 w-4 text-gray-300" /> Hidden</>}
                  </button>
                </div>
                <div className="sm:w-1/2">
                  <label className="mb-1 block text-xs font-medium text-gray-600">Button Text</label>
                  <input className={inp} value={buttons.bookNow.label}
                    onChange={e => { setButtons(p => ({ ...p, bookNow: { ...p.bookNow, label: e.target.value } })); setNavDirty(true) }} />
                  <p className="mt-1 text-xs text-gray-400">
                    This one has no address: it opens the booking panel on the right of whichever page the guest is on.
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-400">
              Click <strong>Save Menu</strong> to publish these too.
            </div>
          </div>
          </div>
        )
      )}

      {/* ── FOOTER TAB ── */}
      {tab === 'footer' && (
        <div className="space-y-6 max-w-4xl">
          {!footerSection && <div className="rounded-md border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-400">Initialising footer settings…</div>}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Newsletter & Brand</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {([['partnerGroupSubtitle','Partner Group Subtitle (e.g. "Part of the")'],['partnerGroupTitle','Partner Group Title (e.g. "Dalata Hotel Group")'],['newsletterTitle','Newsletter Title'],['subscribeButtonLabel','Subscribe Button Label'],['consentText','Consent Text'],['privacyLabel','Privacy Policy Label'],['privacyLink','Privacy Policy URL'],['copyrightText','Copyright Text']] as [keyof FooterData, string][]).map(([field, label]) => (
                <div key={field} className={field === 'consentText' ? 'sm:col-span-2' : ''}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                  <input className={inp} value={footer[field] as string} onChange={e => { setFooter(prev => ({ ...prev, [field]: e.target.value })); setFooterDirty(true) }} />
                </div>
              ))}
            </div>
          </div>

          {/* Social Links — the footer left a gap between its two rules for
              these and there was no way to say what went in it. */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Social Links</h3>
                <p className="mt-0.5 text-xs text-gray-400">
                  Shown as icons in the middle of the footer. Leave this empty and no icons appear.
                </p>
              </div>
              <button
                onClick={() => {
                  setFooter(prev => ({ ...prev, socialLinks: [...prev.socialLinks, { platform: 'facebook', href: '' }] }))
                  setFooterDirty(true)
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                <PlusIcon className="h-4 w-4" /> Add Account
              </button>
            </div>

            {/* One size for the row. Icons of different sizes next to each
                other read as a mistake, not a choice. */}
            <div className="mb-5 flex items-center gap-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
              <label className="shrink-0 text-xs font-medium text-gray-600" htmlFor="socialIconSize">Icon Size</label>
              <input
                id="socialIconSize"
                type="range"
                min={14}
                max={48}
                step={1}
                value={footer.socialIconSize}
                onChange={e => { setFooter(prev => ({ ...prev, socialIconSize: Number(e.target.value) })); setFooterDirty(true) }}
                className="h-1.5 flex-1 cursor-pointer accent-primary-600"
              />
              <span className="w-12 shrink-0 text-right font-mono text-xs text-gray-500">{footer.socialIconSize}px</span>
              <span
                className="flex shrink-0 items-center justify-center rounded bg-gray-900 p-2"
                title="What the guest sees, at this size"
                style={{ width: footer.socialIconSize + 16, height: footer.socialIconSize + 16 }}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
                  width={footer.socialIconSize} height={footer.socialIconSize} className="text-white">
                  <path d={socialPath(footer.socialLinks[0]?.platform || 'facebook')} />
                </svg>
              </span>
            </div>

            {footer.socialLinks.length === 0 ? (
              <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                No accounts yet. Click <strong>Add Account</strong> to list one.
              </p>
            ) : (
              <div className="space-y-3">
                {footer.socialLinks.map((social, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    {/* The icon the guest will see, so a wrong pick is caught
                        here rather than on the live site. */}
                    <span
                      title={socialLabel(social.platform)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-900 text-white"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4">
                        <path d={socialPath(social.platform)} />
                      </svg>
                    </span>

                    <select
                      value={social.platform}
                      onChange={e => {
                        const platform = e.target.value
                        setFooter(prev => ({
                          ...prev,
                          socialLinks: prev.socialLinks.map((s, i) => i === idx ? { ...s, platform } : s),
                        }))
                        setFooterDirty(true)
                      }}
                      className="w-40 shrink-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      {SOCIAL_PLATFORMS.map(p => (
                        <option key={p.key} value={p.key}>{p.label}</option>
                      ))}
                    </select>

                    <input
                      className={inp}
                      placeholder={SOCIAL_PLATFORMS.find(p => p.key === social.platform)?.example || 'https://'}
                      value={social.href}
                      onChange={e => {
                        const href = e.target.value
                        setFooter(prev => ({
                          ...prev,
                          socialLinks: prev.socialLinks.map((s, i) => i === idx ? { ...s, href } : s),
                        }))
                        setFooterDirty(true)
                      }}
                    />

                    <div className="flex shrink-0 flex-col gap-0.5">
                      <button
                        onClick={() => {
                          setFooter(prev => {
                            if (idx === 0) return prev
                            const arr = [...prev.socialLinks]
                            ;[arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]
                            return { ...prev, socialLinks: arr }
                          })
                          setFooterDirty(true)
                        }}
                        disabled={idx === 0}
                        title="Move up"
                        className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20"
                      >
                        <ArrowUpIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setFooter(prev => {
                            if (idx === prev.socialLinks.length - 1) return prev
                            const arr = [...prev.socialLinks]
                            ;[arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]]
                            return { ...prev, socialLinks: arr }
                          })
                          setFooterDirty(true)
                        }}
                        disabled={idx === footer.socialLinks.length - 1}
                        title="Move down"
                        className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20"
                      >
                        <ArrowDownIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        setFooter(prev => ({ ...prev, socialLinks: prev.socialLinks.filter((_, i) => i !== idx) }))
                        setFooterDirty(true)
                      }}
                      title="Remove"
                      className="shrink-0 rounded-md border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-4 text-xs text-gray-400">
              Paste the full web address, starting with <code className="font-mono">https://</code> — a row without one is left
              off the site. LinkedIn is not in the list: its logo was withdrawn from the icon set we use, and drawing someone
              else&apos;s trademark by hand is worse than leaving it out.
            </p>
          </div>

          {/* Partner Logos */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Partner Logos</h3>
                <p className="text-xs text-gray-400 mt-0.5">Logos shown at the bottom of the footer.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className={`flex items-center gap-2 cursor-pointer px-4 py-2 border border-dashed border-gray-400 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors text-sm text-gray-600 ${partnerLogoUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                  <PhotoIcon className="h-4 w-4 text-gray-400" />
                  {partnerLogoUploading ? 'Uploading…' : 'Upload Logos'}
                  <input ref={partnerLogoInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePartnerLogoUpload} />
                </label>
                <button type="button" onClick={() => setPickingPartnerLogo(true)}
                  className="flex items-center gap-2 px-4 py-2 border border-dashed border-gray-400 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors text-sm text-gray-600">
                  <PhotoIcon className="h-4 w-4 text-gray-400" /> Choose from gallery
                </button>
              </div>
            </div>
            {pickingPartnerLogo && (
              <MediaPicker
                kind="image"
                allowSvg
                // A row of logos, so several at a time.
                multiple
                onPickMany={(urls) => {
                  setFooter(prev => ({
                    ...prev,
                    partnerLogos: [
                      ...prev.partnerLogos,
                      ...urls.filter((u) => u && !prev.partnerLogos.includes(u)),
                    ],
                  }))
                  setFooterDirty(true)
                }}
                onPick={(url) => {
                  setFooter(prev => prev.partnerLogos.includes(url)
                    ? prev
                    : { ...prev, partnerLogos: [...prev.partnerLogos, url] })
                  setFooterDirty(true)
                }}
                onClose={() => setPickingPartnerLogo(false)}
              />
            )}
            {footer.partnerLogos.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 py-10 text-center text-sm text-gray-400">No partner logos yet.</div>
            ) : (
              <div className="flex flex-wrap gap-4">
                {footer.partnerLogos.map((logo, i) => (
                  <div key={i} className="relative group">
                    <div className="h-20 w-32 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden p-2">
                      <img src={getApiAssetUrl(logo)} alt="" className="h-full w-full object-contain" />
                    </div>
                    <button type="button" onClick={() => { setFooter(prev => ({ ...prev, partnerLogos: prev.partnerLogos.filter((_,j) => j!==i) })); setFooterDirty(true) }}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600">✕</button>
                    <p className="text-[10px] text-gray-400 text-center mt-1">Logo {i+1}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(['leftLinks','rightLinks'] as const).map(side => (
            <div key={side} className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-gray-900">{side === 'leftLinks' ? 'Left' : 'Right'} Column Links</h3>
                <button onClick={() => addLink(side)} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700 font-medium"><PlusIcon className="h-4 w-4" /> Add Link</button>
              </div>
              <div className="mb-3">
                <label className="block text-xs font-medium text-gray-600 mb-1">Column Title</label>
                <input className={inp} value={side==='leftLinks' ? footer.leftColumnTitle : footer.rightColumnTitle}
                  onChange={e => { setFooter(prev => ({ ...prev, [side==='leftLinks' ? 'leftColumnTitle' : 'rightColumnTitle']: e.target.value })); setFooterDirty(true) }} />
              </div>
              <div className="space-y-2">
                {footer[side].map((link, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <input className={inp} placeholder="Label" value={link.label} onChange={e => updateLink(side, idx, 'label', e.target.value)} />
                    <input className={monoInp} placeholder="/url" value={link.href} onChange={e => updateLink(side, idx, 'href', e.target.value)} />
                    <button onClick={() => removeLink(side, idx)} className="text-red-400 hover:text-red-600 p-1 flex-shrink-0"><TrashIcon className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── SECTION MODAL ── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-3xl rounded-xl bg-white shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 flex-shrink-0">
              <div>
                <h2 className="text-base font-bold text-gray-900">{editingSection ? `Edit: ${editingSection.name}` : 'New Section'}</h2>
                {form.sectionType && <span className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border mt-1 ${TYPE_COLORS[form.sectionType] || TYPE_COLORS.CUSTOM}`}>{form.sectionType}</span>}
              </div>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-700 text-xl">&times;</button>
            </div>

            <form onSubmit={handleSectionSubmit} className="flex-1 overflow-y-auto p-6 space-y-8">
              {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

              {/* Where this section comes out. Eight keys have a block built
                  for them and only take certain fields; anything else is
                  drawn from whatever is filled in here. */}
              {editingBlock ? (
                <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
                  <strong>{editingBlock.label}.</strong> {editingBlock.where} Only the fields below
                  reach it — the rest have been left out rather than shown doing nothing.
                </p>
              ) : (
                <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
                  <strong>Custom section.</strong> This key is not one of the eight the homepage has
                  a block built for, so it is drawn from what is filled in here: Title, Secondary
                  Title, Description, Button and Image. With a picture it appears as a full-width
                  feature band, without one as a centred block of text. Sort Order decides where on
                  the page it lands.
                </p>
              )}

              {/* ── Basic Info ── */}
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4 pb-2 border-b">Section Settings</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Section Name *">
                    <input required className={inp} value={form.name} onChange={e => sf({ name: e.target.value })} placeholder="e.g. Dining Feature" />
                  </Field>
                  <Field label={`Section Key * ${editingSection ? '(read-only)' : '(slug format)'}`}>
                    <input required className={monoInp + (editingSection ? ' bg-gray-50 text-gray-500' : '')} value={form.sectionKey}
                      onChange={e => sf({ sectionKey: e.target.value.toLowerCase().replace(/\s+/g,'-') })} placeholder="hotels-dining-feature" readOnly={!!editingSection} />
                  </Field>
                  <Field label="Section Type">
                    <select className={inp} value={form.sectionType} onChange={e => sf({ sectionType: e.target.value as HomePageSectionType })}>
                      {SECTION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                  <Field label="Group Key">
                    <input className={monoInp} value={form.groupKey} onChange={e => sf({ groupKey: e.target.value })} placeholder="general" />
                  </Field>
                  <Field label="Status">
                    <select className={inp} value={form.status} onChange={e => sf({ status: e.target.value as HomePageSectionStatus })}>
                      <option value="ACTIVE">Active — visible on site</option>
                      <option value="INACTIVE">Inactive — hidden from site</option>
                    </select>
                  </Field>
                  <Field label="Sort Order">
                    <input type="number" className={inp} value={form.sortOrder} onChange={e => sf({ sortOrder: Number(e.target.value) })} />
                  </Field>
                </div>
              </div>

              {/* ── Content fields (type-aware) ── */}
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4 pb-2 border-b">Content</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                  {/* Fields shown for most types */}
                  {form.sectionType !== 'LOCATION' && (<>
                    {uses('badge', ['HERO','TEXT','CTA','NEWSLETTER','CUSTOM'].includes(form.sectionType)) && (
                      <Field label="Badge / Label"><input className={inp} value={form.badge} onChange={e => sf({ badge: e.target.value })} placeholder="e.g. HOTELS" /></Field>
                    )}
                    {uses('eyebrow', ['HERO','FEATURE','CTA','NEWSLETTER','CUSTOM'].includes(form.sectionType)) && (
                      <Field label="Eyebrow Text"><input className={inp} value={form.eyebrow} onChange={e => sf({ eyebrow: e.target.value })} placeholder="Small text above title" /></Field>
                    )}
                    {uses('title', true) && (
                      <Field label="Title" span2={form.sectionType === 'TEXT'}>
                        <input className={inp} value={form.title} onChange={e => sf({ title: e.target.value })} placeholder="Main heading" />
                      </Field>
                    )}
                    {uses('subtitle', ['HERO','FEATURE','CTA','NEWSLETTER','CUSTOM'].includes(form.sectionType)) && (
                      <Field label="Subtitle / Bold Title">
                        <input className={inp} value={form.subtitle} onChange={e => sf({ subtitle: e.target.value })} placeholder="Highlighted subtitle" />
                      </Field>
                    )}
                    <Field label="Description" span2>
                      <textarea rows={3} className={textarea} value={form.description} onChange={e => sf({ description: e.target.value })} placeholder="Body text shown in this section" />
                      {(() => {
                        const words = countWords(form.description)
                        const over = words > DESCRIPTION_TARGET_WORDS
                        return (
                          <p className={`mt-1 text-xs ${over ? 'text-red-600' : 'text-gray-500'}`}>
                            {words} / {DESCRIPTION_TARGET_WORDS} words
                            {over && ' — longer than the design allows for; it will still save, but the section grows taller.'}
                          </p>
                        )
                      })()}
                    </Field>

                    {/* Typography. Every block with words of its own reads it
                        now. The carousel's own sizes set the heading above it,
                        which is written in the Story intro section -- the two
                        sections share that one heading. */}
                    <div className={`sm:col-span-2 rounded-lg border border-gray-200 bg-gray-50 p-4 ${uses('style', true) ? '' : 'hidden'}`}>
                      <p className="text-sm font-medium text-gray-700">Typography</p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        Sizes are for a wide screen. The site scales them down on phones, so there is nothing to set twice.
                      </p>
                      <div className="mt-3 grid gap-4 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Heading size — {form.headingSize}px
                          </label>
                          <input type="range" min={16} max={120} step={2} className="w-full"
                            value={form.headingSize}
                            onChange={e => sf({ headingSize: Number(e.target.value) })} />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">Heading weight</label>
                          <select className={inp} value={form.headingWeight}
                            onChange={e => sf({ headingWeight: Number(e.target.value) })}>
                            {HEADING_WEIGHTS.map(w => <option key={w.value} value={w.value}>{w.label}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Body size — {form.bodySize}px
                          </label>
                          <input type="range" min={12} max={60} step={1} className="w-full"
                            value={form.bodySize}
                            onChange={e => sf({ bodySize: Number(e.target.value) })} />
                        </div>
                      </div>
                      <p
                        className="mt-3 break-words text-gray-900"
                        style={{ fontSize: Math.min(form.headingSize, 72), fontWeight: form.headingWeight, lineHeight: 1.1 }}
                      >
                        {form.title || 'Heading preview'}
                      </p>
                      {form.headingSize > 72 && (
                        <p className="mt-1 text-xs text-gray-400">
                          Shown here at 72px so it fits this box; the page draws it at {form.headingSize}px.
                        </p>
                      )}
                      <p className="mt-1 text-gray-600" style={{ fontSize: form.bodySize }}>
                        {form.description ? form.description.slice(0, 90) : 'Body text preview'}
                      </p>
                    </div>
                  </>)}

                  {/* TEXT — secondary block */}
                  {uses('secondary', form.sectionType === 'TEXT') && (<>
                    <Field label="Secondary Title">
                      <input className={inp} value={form.secondaryTitle} onChange={e => sf({ secondaryTitle: e.target.value })} placeholder="e.g. Our Locations" />
                    </Field>
                    <Field label="Secondary Description" span2>
                      <textarea rows={3} className={textarea} value={form.secondaryDescription} onChange={e => sf({ secondaryDescription: e.target.value })} placeholder="Description for the secondary block (e.g. locations intro)" />
                    </Field>
                  </>)}

                  {/* HERO — location placeholder */}
                  {uses('locationPlaceholder', form.sectionType === 'HERO') && (
                    <Field label="Location Search Placeholder">
                      <input className={inp} value={form.locationPlaceholder} onChange={e => sf({ locationPlaceholder: e.target.value })} placeholder="e.g. Choose your location" />
                    </Field>
                  )}

                  {/* LOCATION — cards editor */}
                  {uses('cards', form.sectionType === 'LOCATION') && (
                    <div className="sm:col-span-2 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-700">Location Cards</p>
                        <button type="button" onClick={addCard} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700 font-medium">
                          <PlusIcon className="h-4 w-4" /> Add Card
                        </button>
                      </div>
                      {form.cards.length === 0 && <p className="text-sm text-gray-400">No cards yet. Click Add Card.</p>}
                      {form.cards.map((card, idx) => (
                        <div key={idx} className="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-gray-500 uppercase">Card {idx + 1}</span>
                            <button type="button" onClick={() => removeCard(idx)} className="text-red-400 hover:text-red-600 text-xs flex items-center gap-1"><TrashIcon className="h-3.5 w-3.5" /> Remove</button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">Title</label>
                              <input className={inp} value={card.title} onChange={e => updateCard(idx, 'title', e.target.value)} placeholder="e.g. Luxotel Amman Grand" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">Link URL</label>
                              <input className={monoInp} value={card.link} onChange={e => updateCard(idx, 'link', e.target.value)} placeholder="/hotels/amman" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">Button Label</label>
                              <input className={inp} value={card.linkLabel} onChange={e => updateCard(idx, 'linkLabel', e.target.value)} placeholder="Discover" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">Image</label>
                              {card.image ? (
                                <div className="relative group inline-block">
                                  <img src={getApiAssetUrl(card.image)} alt="" className="h-16 w-24 object-cover rounded-lg border border-gray-200" />
                                  <button type="button" onClick={() => updateCard(idx, 'image', '')}
                                    className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">✕</button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  <button type="button" onClick={() => setPickingCard(idx)}
                                    className="inline-flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg bg-white text-xs text-gray-500 hover:bg-gray-50 transition-colors">
                                    <PhotoIcon className="h-4 w-4 text-gray-400" /> Choose from gallery
                                  </button>
                                  <label className={`inline-flex items-center gap-2 cursor-pointer px-3 py-2 border border-dashed border-gray-300 rounded-lg bg-white text-xs text-gray-500 hover:bg-gray-50 transition-colors ${cardImageUploading === idx ? 'opacity-50 pointer-events-none' : ''}`}>
                                    <PhotoIcon className="h-4 w-4 text-gray-400" />
                                    {cardImageUploading === idx ? 'Uploading…' : 'Upload Image'}
                                    <input type="file" accept="image/*" className="hidden" onChange={e => handleCardImageChange(idx, e)} />
                                  </label>
                                </div>
                              )}
                              {pickingCard === idx && (
                                <MediaPicker
                                  kind="image"
                                  onPick={(url) => updateCard(idx, 'image', url)}
                                  onClose={() => setPickingCard(null)}
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ── Buttons ── */}
              {uses('button', ['HERO','FEATURE','CTA','NEWSLETTER','CUSTOM'].includes(form.sectionType)) || uses('buttonLabel', false) ? (
                <div>
                  <div className="flex items-center justify-between mb-4 pb-2 border-b">
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Buttons</h3>
                    {/* The hero always shows its button; everywhere else it
                        can be turned off. */}
                    <label className={`flex items-center gap-2 cursor-pointer select-none ${uses('button', true) ? '' : 'hidden'}`}>
                      <span className="text-xs text-gray-500">{form.buttonEnabled ? 'Button visible' : 'Button hidden'}</span>
                      <button
                        type="button"
                        onClick={() => sf({ buttonEnabled: !form.buttonEnabled })}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none ${form.buttonEnabled ? 'bg-green-500' : 'bg-gray-300'}`}
                      >
                        <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${form.buttonEnabled ? 'translate-x-4' : 'translate-x-1'}`} />
                      </button>
                    </label>
                  </div>
                  <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 transition-opacity ${form.buttonEnabled ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                    <Field label="Primary Button Label"><input className={inp} value={form.buttonLabel} onChange={e => sf({ buttonLabel: e.target.value })} placeholder="e.g. Book Now" /></Field>
                    {/* The hero's button opens the booking panel, so it takes
                        a label and nothing else. Everywhere else the choice
                        is the admin's: open the panel, or go to an address.
                        Without it, a section whose button was meant to open
                        the panel had to be given a link, and "/" is what it
                        got -- a button that put the guest back on the page
                        they were already reading. */}
                    {uses('button', true) && (
                      <Field label="Where the button goes">
                        <div className="space-y-2">
                          <label className="flex items-start gap-2 cursor-pointer select-none rounded-lg border border-gray-200 px-3 py-2">
                            <input type="radio" className="mt-0.5" checked={!form.buttonOpensPanel}
                                   onChange={() => sf({ buttonOpensPanel: false })} />
                            <span className="text-sm text-gray-700">
                              To an address
                              <input className={monoInp + ' mt-1.5'} value={form.buttonLink}
                                     onChange={e => sf({ buttonLink: e.target.value, buttonOpensPanel: false })}
                                     placeholder="/gift-cards" />
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer select-none rounded-lg border border-gray-200 px-3 py-2">
                            <input type="radio" checked={form.buttonOpensPanel}
                                   onChange={() => sf({ buttonOpensPanel: true })} />
                            <span className="text-sm text-gray-700">Opens the Book Now panel</span>
                          </label>
                        </div>
                      </Field>
                    )}
                    {/* No block on the homepage draws a second button. Offered
                        only on a section of somebody's own, where it is at
                        least not a promise this page cannot keep. */}
                    {!editingBlock && (<>
                      <Field label="Secondary Button Label"><input className={inp} value={form.secondaryButtonLabel} onChange={e => sf({ secondaryButtonLabel: e.target.value })} /></Field>
                      <Field label="Secondary Button URL"><input className={monoInp} value={form.secondaryButtonLink} onChange={e => sf({ secondaryButtonLink: e.target.value })} /></Field>
                    </>)}
                  </div>
                </div>
              ) : null}

              {/* ── Image ── */}
              {uses('image', form.sectionType !== 'TEXT' && form.sectionType !== 'FOOTER') && (
                <div>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4 pb-2 border-b">
                    {form.sectionKey === 'hotels-health-safety'
                      ? 'Floating Person / Overlay Image'
                      : form.sectionKey === 'hotels-gift-cards'
                      ? 'Gift Section Background Image'
                      : form.sectionKey === 'hotels-dining-feature'
                      ? 'Dining Section Background Image'
                      : form.sectionKey === 'hotels-business-feature'
                      ? 'Business Section Background Image'
                      : form.sectionType === 'HERO'
                      ? 'Hero Background Image (used when there is no video)'
                      : form.sectionType === 'LOCATION'
                      ? 'Section Background Image (optional)'
                      : 'Background / Feature Image'}
                  </h3>
                  <div className="flex gap-4 items-start">
                    <div className="flex-shrink-0">
                      {sectionImagePreview && !removeImage ? (
                        <div className="relative">
                          <img src={sectionImagePreview} alt="" className="h-28 w-44 object-cover rounded-lg border border-gray-200" />
                          <button type="button" onClick={() => { setSectionImage(null); setSectionImagePreview(''); setRemoveImage(!!editingSection?.image) }}
                            className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-600">✕</button>
                        </div>
                      ) : (
                        <div className="h-28 w-44 bg-gray-100 rounded-lg border border-dashed border-gray-300 flex items-center justify-center"><PhotoIcon className="h-8 w-8 text-gray-300" /></div>
                      )}
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => setPickingImage(true)}
                          className="flex items-center gap-2 px-4 py-2 border border-dashed border-gray-400 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors text-sm text-gray-600">
                          <PhotoIcon className="h-4 w-4 text-gray-400" /> Choose from gallery
                        </button>
                        <label className="flex items-center gap-2 cursor-pointer px-4 py-2 border border-dashed border-gray-400 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors text-sm text-gray-600">
                          <PhotoIcon className="h-4 w-4 text-gray-400" /> Upload Image
                          <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleSectionImageChange} />
                        </label>
                      </div>
                      <input className={inp} placeholder="Alt text for accessibility" value={form.imageAlt} onChange={e => sf({ imageAlt: e.target.value })} />
                    </div>
                  </div>

                  {/* A background video. Optional, and the picture above is
                      what shows when there is none -- so a section always has
                      something behind it, and a phone on a slow connection
                      still gets the picture. Only the hero plays one. */}
                  <div className={`mt-6 ${uses('video', true) ? '' : 'hidden'}`}>
                    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1 pb-2 border-b">
                      Background Video (optional)
                    </h3>
                    <p className="mb-3 text-xs text-gray-400">
                      Plays muted and on a loop behind this section. Used instead of the picture
                      above when both are set. MP4, WebM, Ogg or MOV.
                    </p>
                    <div className="flex gap-4 items-start">
                      <div className="flex-shrink-0">
                        {form.videoUrl ? (
                          <div className="relative">
                            <video
                              src={getApiAssetUrl(form.videoUrl)}
                              className="h-28 w-44 rounded-lg border border-gray-200 bg-black object-cover"
                              muted
                              playsInline
                              preload="metadata"
                              controls
                            />
                            <button type="button" onClick={() => sf({ videoUrl: '' })}
                              className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-600">&times;</button>
                          </div>
                        ) : (
                          <div className="h-28 w-44 bg-gray-100 rounded-lg border border-dashed border-gray-300 flex items-center justify-center"><VideoCameraIcon className="h-8 w-8 text-gray-300" /></div>
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <button type="button" onClick={() => setPickingVideo(true)}
                          className="flex items-center gap-2 px-4 py-2 border border-dashed border-gray-400 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors text-sm text-gray-600">
                          <VideoCameraIcon className="h-4 w-4 text-gray-400" />
                          {form.videoUrl ? 'Change video' : 'Choose or upload video'}
                        </button>
                        {form.videoUrl && (
                          <p className="text-xs text-gray-400 break-all">{form.videoUrl}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {pickingImage && (
                    <MediaPicker kind="image" onPick={pickSectionImage} onClose={() => setPickingImage(false)} />
                  )}
                  {pickingVideo && (
                    <MediaPicker kind="video" onPick={(url) => sf({ videoUrl: url })} onClose={() => setPickingVideo(false)} />
                  )}
                </div>
              )}
            </form>

            <div className="flex gap-3 border-t border-gray-100 px-6 py-4 flex-shrink-0">
              <button onClick={handleSectionSubmit as unknown as React.MouseEventHandler} disabled={sectionSaving}
                className="flex-1 rounded-lg bg-primary-600 hover:bg-primary-700 text-white py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors">
                {sectionSaving ? 'Saving…' : editingSection ? 'Update Section' : 'Create Section'}
              </button>
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 py-2.5 text-sm font-semibold transition-colors">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* ── NAV MODAL ── */}
      {showNavModal && (() => {
        // A link with sub-links does not need an address: on the site, tapping
        // it opens its panel rather than going anywhere.
        const navHrefOptional = !!editingNav?.children?.length
        // Where this one is being added, for the line under the title.
        const navParentLabel = navPath.length
          ? findInTree(navItems, navPath).map(step => step.label).join(' › ')
          : ''
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  {editingNav ? 'Edit Link' : navPath.length ? 'Add Sub-link' : 'Add Link'}
                </h2>
                {navParentLabel && (
                  <p className="mt-0.5 text-xs text-gray-400">Under {navParentLabel}</p>
                )}
              </div>
              <button onClick={() => setShowNavModal(false)} className="text-gray-400 hover:text-gray-700 text-xl">&times;</button>
            </div>
            <div className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Label *</label><input className={inp} value={navForm.label} onChange={e => setNavForm(p => ({ ...p, label: e.target.value }))} placeholder="e.g. Hotels" /></div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  URL {navHrefOptional ? <span className="text-xs font-normal text-gray-400">(optional)</span> : '*'}
                </label>
                <input className={monoInp} value={navForm.href} onChange={e => setNavForm(p => ({ ...p, href: e.target.value }))} placeholder="/hotels" />
                {!navHrefOptional && navForm.href.trim() && !isRealHref(navForm.href) && (
                  <p className="mt-1 text-xs text-amber-600">
                    &ldquo;#&rdquo; is not an address — a link with it goes nowhere. Give this one a real path,
                    or add sub-links to it and it becomes a heading instead.
                  </p>
                )}
                {navHrefOptional && (
                  <p className="mt-1 text-xs text-gray-400">
                    This link has sub-links, so it can be a heading only — tapping it on the site opens its panel.
                    Give it an address as well and it appears at the top of that panel.
                  </p>
                )}
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700">
                  <input type="checkbox" checked={navForm.visible} onChange={e => setNavForm(p => ({ ...p, visible: e.target.checked }))} className="h-4 w-4 rounded border-gray-300 text-primary-600" /> Visible
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700">
                  <input type="checkbox" checked={navForm.openInNewTab} onChange={e => setNavForm(p => ({ ...p, openInNewTab: e.target.checked }))} className="h-4 w-4 rounded border-gray-300 text-primary-600" /> New tab
                </label>
              </div>
              <div className="flex gap-3 pt-1">
                <button onClick={handleNavSave} disabled={!navForm.label.trim() || (!navHrefOptional && !isRealHref(navForm.href))} className="flex-1 rounded-lg bg-primary-600 hover:bg-primary-700 text-white py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors">{editingNav ? 'Update' : 'Add'}</button>
                <button onClick={() => setShowNavModal(false)} className="flex-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 py-2.5 text-sm font-semibold transition-colors">Cancel</button>
              </div>
            </div>
          </div>
        </div>
        )
      })()}
    </div>
  )
}
