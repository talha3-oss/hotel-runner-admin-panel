'use client'

import { FormEvent, useEffect, useState } from 'react'
import EmailDesigner from './EmailDesigner'
import { useSearchParams } from 'next/navigation'
import {
  UserIcon, ShieldCheckIcon, CheckCircleIcon, EnvelopeIcon, EyeIcon, EyeSlashIcon, KeyIcon,
  PaperAirplaneIcon, GlobeAltIcon, PhotoIcon, TrashIcon, ArrowUpTrayIcon, VideoCameraIcon,
  DocumentTextIcon, CalendarDaysIcon, ScaleIcon, IdentificationIcon, CreditCardIcon,
  BanknotesIcon, DevicePhoneMobileIcon, MagnifyingGlassIcon,
} from '@heroicons/react/24/outline'
import {
  getAdminMe, updateAdminMe,
  fetchSiteSettings, saveSiteSettings, uploadHomepageSectionImage, getApiAssetUrl,
  fetchUploadLimits, saveUploadLimits, clearUploadLimitsCache, DEFAULT_UPLOAD_LIMITS, UploadLimits, UploadRange,
  fetchBookingPolicy, saveBookingPolicy, DEFAULT_BOOKING_POLICY, BookingPolicy,
  fetchGuestFeatures, saveGuestFeatures, DEFAULT_GUEST_FEATURES, GuestFeatures,
  fetchCancellationPolicy, saveCancellationPolicy, DEFAULT_CANCELLATION_POLICY, CancellationPolicy,
  fetchPassportRetention, savePassportRetention, runPassportPurge,
  DEFAULT_PASSPORT_RETENTION, PassportRetention,
  fetchPayLater, savePayLater, runPayLaterPurge,
  DEFAULT_PAY_LATER, PayLaterSettings,
  fetchPaymentChase, savePaymentChase, previewPaymentChase,
  DEFAULT_PAYMENT_CHASE, PaymentChaseSettings, PaymentChasePreview,
  fetchRateCompare, saveRateCompare, DEFAULT_RATE_COMPARE, RateCompare,
  fetchSeoSettings, saveSeoSettings, fetchSitemapStatus, submitIndexNow,
  DEFAULT_SEO_SETTINGS, SeoSettings,
  SiteSettings, HotelTerms,
  fetchHotels, Hotel,
  fetchHotelBookingPolicy, saveHotelBookingPolicy,
  fetchHotelCancellationPolicy, saveHotelCancellationPolicy,
} from '../../../lib/api'
import { passwordProblem } from '../../../lib/passwordRule'
import RateTigerLogs from '@/components/RateTigerLogs'
import PaymentLogs from '@/components/PaymentLogs'
import MediaPicker from '@/components/MediaPicker'
import { useConfirm } from '../../../components/ConfirmProvider'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3402'

interface AdminUser {
  id: string; email: string; fullName: string; profilePhoto?: string; role: string; status: string; createdAt: string
}

interface SmtpForm {
  smtp_host: string; smtp_port: string; smtp_secure: string
  smtp_username: string; smtp_password: string; smtp_from_email: string; smtp_from_name: string
  system_smtp_host: string; system_smtp_port: string; system_smtp_secure: string
  system_smtp_username: string; system_smtp_password: string
  system_smtp_from_email: string; system_smtp_from_name: string
}

const SMTP_DEFAULTS: SmtpForm = {
  smtp_host: '', smtp_port: '465', smtp_secure: 'true',
  smtp_username: '', smtp_password: '', smtp_from_email: '', smtp_from_name: 'Luxotel Reservations',
  system_smtp_host: '', system_smtp_port: '465', system_smtp_secure: 'true',
  system_smtp_username: '', system_smtp_password: '',
  system_smtp_from_email: '', system_smtp_from_name: 'Luxotel',
}

// The two mailboxes take the same seven fields, so one group renders both.
interface SmtpFieldKeys {
  host: keyof SmtpForm; port: keyof SmtpForm; secure: keyof SmtpForm
  username: keyof SmtpForm; password: keyof SmtpForm
  fromEmail: keyof SmtpForm; fromName: keyof SmtpForm
}

const BOOKING_FIELDS: SmtpFieldKeys = {
  host: 'smtp_host', port: 'smtp_port', secure: 'smtp_secure',
  username: 'smtp_username', password: 'smtp_password',
  fromEmail: 'smtp_from_email', fromName: 'smtp_from_name',
}

const SYSTEM_FIELDS: SmtpFieldKeys = {
  host: 'system_smtp_host', port: 'system_smtp_port', secure: 'system_smtp_secure',
  username: 'system_smtp_username', password: 'system_smtp_password',
  fromEmail: 'system_smtp_from_email', fromName: 'system_smtp_from_name',
}

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500'

function SmtpFieldGroup({
  fields, values, onChange, required, placeholders, passwordStored,
}: {
  fields: SmtpFieldKeys
  values: SmtpForm
  onChange: (field: keyof SmtpForm, value: string) => void
  required: boolean
  placeholders: { host: string; username: string; fromEmail: string; fromName: string }
  passwordStored: boolean
}) {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
      <div className="sm:col-span-2">
        <label className="block text-sm font-medium text-gray-700 mb-1.5">SMTP Host</label>
        <input type="text" required={required} value={values[fields.host]} onChange={e => onChange(fields.host, e.target.value)} placeholder={placeholders.host} className={inputClass} />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Port</label>
        <input type="number" required={required} value={values[fields.port]} onChange={e => onChange(fields.port, e.target.value)} placeholder="465" className={inputClass} />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Encryption</label>
        <select value={values[fields.secure]} onChange={e => onChange(fields.secure, e.target.value)} className={inputClass}>
          <option value="true">SSL / TLS (port 465)</option>
          <option value="false">STARTTLS (port 587)</option>
        </select>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Username</label>
        <input type="text" required={required} value={values[fields.username]} onChange={e => onChange(fields.username, e.target.value)} placeholder={placeholders.username} className={inputClass} />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            value={values[fields.password]}
            onChange={e => onChange(fields.password, e.target.value)}
            placeholder="••••••••"
            className={`${inputClass} pr-10`}
          />
          <button type="button" onClick={() => setShowPassword(p => !p)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            {showPassword ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-1 text-xs text-gray-400">
          {passwordStored ? 'A password is saved. Leave blank to keep it.' : 'No password saved yet.'}
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">From Email</label>
        <input type="email" required={required} value={values[fields.fromEmail]} onChange={e => onChange(fields.fromEmail, e.target.value)} placeholder={placeholders.fromEmail} className={inputClass} />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">From Name</label>
        <input type="text" value={values[fields.fromName]} onChange={e => onChange(fields.fromName, e.target.value)} placeholder={placeholders.fromName} className={inputClass} />
      </div>
    </div>
  )
}

// ── Each hotel's own reservations mailbox ───────────────────────────────
//
// The client's properties each have their own address. A guest should hear
// from the hotel they are staying at, and be able to reply to it; the hotel
// gets its own copy of every booking, change and cancellation, with the
// guest as the reply address. A hotel left blank here goes on being sent for
// by the Luxotel mailbox above, exactly as before.
//
// Its own component with its own state: the page's SMTP form posts every
// field it holds in one go, and a hotel's credentials have nothing to do
// with that request.
interface HotelMailbox {
  id: string
  name: string
  contactEmail: string
  host: string
  port: string
  secure: string
  username: string
  fromEmail: string
  fromName: string
  notifyEmail: string
  passwordSet: boolean
  ready: boolean
}

const BLANK_MAILBOX = {
  host: '', port: '465', secure: 'true', username: '',
  fromEmail: '', fromName: '', notifyEmail: '',
}

function HotelMailboxes() {
  const [hotels, setHotels] = useState<HotelMailbox[]>([])
  const [loading, setLoading] = useState(true)
  const [pickedId, setPickedId] = useState('')
  const [form, setForm] = useState({ ...BLANK_MAILBOX })
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = async (keep = '') => {
    const token = localStorage.getItem('adminToken') || ''
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/smtp/hotels`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json())
      if (!res.success) return
      setHotels(res.hotels || [])
      const next = keep || pickedId
      if (next) fill((res.hotels || []).find((h: HotelMailbox) => h.id === next))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  const fill = (hotel?: HotelMailbox) => {
    if (!hotel) { setForm({ ...BLANK_MAILBOX }); return }
    setForm({
      host: hotel.host, port: hotel.port || '465', secure: hotel.secure || 'true',
      username: hotel.username, fromEmail: hotel.fromEmail,
      fromName: hotel.fromName, notifyEmail: hotel.notifyEmail,
    })
  }

  const pick = (id: string) => {
    setPickedId(id)
    setPassword('')
    setMsg(null)
    fill(hotels.find(h => h.id === id))
  }

  const picked = hotels.find(h => h.id === pickedId) || null
  const ff = (field: keyof typeof BLANK_MAILBOX, value: string) =>
    setForm(prev => ({ ...prev, [field]: value }))

  const save = async () => {
    if (!pickedId) return
    setSaving(true); setMsg(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/smtp/hotels/${pickedId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...form, password }),
      }).then(r => r.json())
      if (res.success) {
        setPassword('')
        setMsg({
          ok: true,
          text: res.ready
            ? 'Saved. This hotel now sends its own confirmations.'
            : 'Saved. Host, username, password and From Email are all needed before it sends its own — until then the Luxotel mailbox sends for it.',
        })
        await load(pickedId)
      } else {
        setMsg({ ok: false, text: res.message || 'Could not save.' })
      }
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setSaving(false)
    }
  }

  // Saved first on purpose: the server tests what is stored, so testing an
  // unsaved password would report on the old one.
  const test = async () => {
    if (!pickedId) return
    setTesting(true); setMsg(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/smtp/hotels/${pickedId}/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json())
      setMsg({ ok: res.success, text: res.message })
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <section className="border-t border-gray-100 p-6">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">Each Hotel&apos;s Own Mailbox</h3>
          <p className="text-xs text-gray-400 mt-0.5 max-w-2xl">
            A guest gets their confirmation from the hotel they are staying at, and the hotel gets
            its own copy of every booking, change and cancellation — with the guest as the reply
            address, so the two can write to each other directly. A hotel left blank is sent for by
            the Luxotel mailbox above, as it is today.
          </p>
        </div>
        {pickedId && (
          <button
            type="button"
            onClick={test}
            disabled={testing || saving}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {testing ? 'Testing…' : '⚡ Test Connection'}
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Loading hotels…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Hotel</label>
              <select value={pickedId} onChange={e => pick(e.target.value)} className={inputClass}>
                <option value="">Choose a hotel…</option>
                {hotels.map(h => (
                  <option key={h.id} value={h.id}>
                    {h.name}{h.ready ? ' — own mailbox' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {picked && (
            <>
              <div
                className={`mt-4 rounded-lg px-4 py-2.5 text-xs ${
                  picked.ready
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {picked.ready ? (
                  <>Guests of {picked.name} hear from <strong>{picked.fromEmail}</strong>, and its copy goes to{' '}
                    <strong>{picked.notifyEmail || picked.fromEmail}</strong>.</>
                ) : (
                  <>
                    {picked.name} has no mailbox of its own yet, so the Luxotel mailbox sends for it.{' '}
                    {picked.contactEmail
                      ? <>Replies and its copy go to <strong>{picked.contactEmail}</strong>, the address on the hotel&apos;s record.</>
                      : <>It has no address on its record either, so it is not being told about its bookings at all.</>}
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-5">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">SMTP Host</label>
                  <input type="text" value={form.host} onChange={e => ff('host', e.target.value)} placeholder="mail.rumreserve.com" className={inputClass} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Port</label>
                  <input type="number" value={form.port} onChange={e => ff('port', e.target.value)} placeholder="465" className={inputClass} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Encryption</label>
                  <select value={form.secure} onChange={e => ff('secure', e.target.value)} className={inputClass}>
                    <option value="true">SSL / TLS (port 465)</option>
                    <option value="false">STARTTLS (port 587)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Username</label>
                  <input type="text" value={form.username} onChange={e => ff('username', e.target.value)} placeholder="reservations@rumreserve.com" className={inputClass} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`${inputClass} pr-10`}
                    />
                    <button type="button" onClick={() => setShowPassword(p => !p)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                      {showPassword ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-gray-400">
                    {picked.passwordSet ? 'A password is saved. Leave blank to keep it.' : 'No password saved yet.'}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">From Email</label>
                  <input type="email" value={form.fromEmail} onChange={e => ff('fromEmail', e.target.value)} placeholder="reservations@rumreserve.com" className={inputClass} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">From Name</label>
                  <input type="text" value={form.fromName} onChange={e => ff('fromName', e.target.value)} placeholder="Rum Reserve Reservations" className={inputClass} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Send the hotel&apos;s copy to</label>
                  <input type="email" value={form.notifyEmail} onChange={e => ff('notifyEmail', e.target.value)} placeholder="Leave blank to use the From Email" className={inputClass} />
                  <p className="mt-1 text-xs text-gray-400">
                    Where this hotel reads its bookings, if that is not the address it sends from.
                  </p>
                </div>
              </div>

              {msg && (
                <div className={`mt-5 rounded-lg px-4 py-2.5 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                  {msg.text}
                </div>
              )}

              <div className="flex justify-end pt-5">
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
                >
                  {saving ? 'Saving…' : `Save ${picked.name}'s Mailbox`}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}


// ── The words on the Login and Sign up pages ────────────────────────────
//
// Every other page's copy is the admin's; these two were written into the
// code, so changing "Not a member yet??" meant a release. A field left empty
// goes back to what the page shipped with rather than leaving a blank band
// across it, which is also why there is no "clear" here.
interface AuthFaq { q: string; a: string }

interface AuthPageContent {
  login: Record<string, string | boolean>
  signup: Record<string, string | string[] | AuthFaq[]>
}

const AUTH_FIELDS: {
  group: 'login' | 'signup'
  field: string
  label: string
  hint?: string
  lines?: number
  /** Fields with a block are drawn in a titled group of their own rather
   *  than in the page's main grid, which is the only way a screen with
   *  this many fields on it stays readable. */
  block?: 'terms' | 'tabs' | 'form' | 'loginTab'
}[] = [
  { group: 'login', field: 'heroTitle', label: 'Banner heading', hint: 'The large word over the picture.' },
  { group: 'login', field: 'formHeading', label: 'Form heading' },
  { group: 'login', field: 'formButton', label: 'Sign-in button', hint: 'The words on the button that signs a guest in.' },
  { group: 'login', field: 'breadcrumb', label: 'Trail line', hint: 'The small line under the picture.' },
  { group: 'login', field: 'emailLabel', label: 'Email label' },
  { group: 'login', field: 'emailPlaceholder', label: 'Email example', hint: 'The grey text inside the empty box.' },
  { group: 'login', field: 'passwordLabel', label: 'Password label' },
  { group: 'login', field: 'forgotLabel', label: 'Forgotten-password link' },
  { group: 'login', field: 'sideHeading', label: 'Side heading', hint: 'Over the sign-up invitation.' },
  { group: 'login', field: 'sideText', label: 'Side text', lines: 2 },
  { group: 'login', field: 'sideButton', label: 'Sign-up button' },
  { group: 'login', field: 'corporateText', label: 'Corporate text', lines: 2 },
  { group: 'login', field: 'corporateButton', label: 'Corporate button' },
  { group: 'signup', field: 'eyebrow', label: 'Small line above the title' },
  { group: 'signup', field: 'titleLine1', label: 'Title, first line' },
  { group: 'signup', field: 'titleLine2', label: 'Title, second line' },
  { group: 'signup', field: 'promise', label: 'The promise beside it', lines: 2 },
  { group: 'signup', field: 'promiseNote', label: 'Small print under it' },
  { group: 'signup', field: 'savingsHeading', label: 'Savings heading' },
  { group: 'signup', field: 'savingsText', label: 'Savings text', lines: 3 },
  { group: 'signup', field: 'benefitsHeading', label: 'Benefits heading' },
  { group: 'signup', field: 'faqHeading', label: 'Questions heading' },
  { group: 'signup', field: 'tabSignupSmall', label: 'Left tab, small line', block: 'tabs' },
  { group: 'signup', field: 'tabSignupLabel', label: 'Left tab, big line', block: 'tabs' },
  { group: 'signup', field: 'tabLoginSmall', label: 'Right tab, small line', block: 'tabs' },
  { group: 'signup', field: 'tabLoginLabel', label: 'Right tab, big line', block: 'tabs' },
  { group: 'signup', field: 'formHeading', label: 'Form heading', block: 'form' },
  { group: 'signup', field: 'firstNameLabel', label: 'First name label', block: 'form' },
  { group: 'signup', field: 'lastNameLabel', label: 'Last name label', block: 'form' },
  { group: 'signup', field: 'emailLabel', label: 'Email label', block: 'form' },
  { group: 'signup', field: 'passwordLabel', label: 'Password label', block: 'form' },
  { group: 'signup', field: 'passwordPlaceholder', label: 'Password example', hint: 'The grey text inside the empty box.', block: 'form' },
  { group: 'signup', field: 'consentText', label: 'The paragraph above the tick', lines: 2, block: 'form' },
  { group: 'signup', field: 'agreeIntro', label: 'Tick line, opening words', block: 'form' },
  { group: 'signup', field: 'agreeTermsLabel', label: 'Tick line, first link', hint: 'Goes to the terms address on the Site tab.', block: 'form' },
  { group: 'signup', field: 'agreeJoin', label: 'Tick line, word between the links', block: 'form' },
  { group: 'signup', field: 'agreePrivacyLabel', label: 'Tick line, second link', hint: 'Goes to the privacy address on the Site tab.', block: 'form' },
  { group: 'signup', field: 'submitButton', label: 'Sign-up button', block: 'form' },
  { group: 'signup', field: 'haveAccountText', label: 'Under the button', block: 'form' },
  { group: 'signup', field: 'haveAccountLink', label: 'Under the button, the link', block: 'form' },
  { group: 'signup', field: 'loginHeading', label: 'Heading', block: 'loginTab' },
  { group: 'signup', field: 'loginEmailLabel', label: 'Email label', block: 'loginTab' },
  { group: 'signup', field: 'loginPasswordLabel', label: 'Password label', block: 'loginTab' },
  { group: 'signup', field: 'loginButton', label: 'Sign-in button', block: 'loginTab' },
  { group: 'signup', field: 'forgotLabel', label: 'Forgotten-password link', block: 'loginTab' },
  { group: 'signup', field: 'newHereText', label: 'Under the button', block: 'loginTab' },
  { group: 'signup', field: 'newHereLink', label: 'Under the button, the link', block: 'loginTab' },
  { group: 'signup', field: 'termsHeading', label: 'Small-print heading', block: 'terms' },
  { group: 'signup', field: 'termsText', label: 'Small print', lines: 3, block: 'terms' },
  { group: 'signup', field: 'termsLinkLabel', label: 'Link wording', block: 'terms',
    hint: 'The part of the small print a guest can press. Leave it empty for no link at all.' },
  { group: 'signup', field: 'termsLinkUrl', label: 'Where the link goes', block: 'terms',
    hint: 'A full address, or one starting with / for a page on this site. Leave it empty and it uses the terms address from the Site tab, so changing it there moves this too.' },
]

function AuthPagesTab() {
  const [content, setContent] = useState<AuthPageContent | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('adminToken') || ''
    fetch(`${API_BASE_URL}/api/v1/admin/settings/auth-content`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(d => { if (d?.success) setContent(d.content) })
      .catch(() => setMsg({ ok: false, text: 'Could not reach the server.' }))
  }, [])

  const set = (group: 'login' | 'signup', field: string, value: string | boolean) =>
    setContent(prev => (prev ? { ...prev, [group]: { ...prev[group], [field]: value } } : prev))

  const benefits = (content?.signup?.benefits as string[]) || []

  // The questions on the sign-up page. Both halves of a row are needed --
  // the server drops a question with no answer and an answer with no
  // question -- and clearing the lot brings back the four the page
  // shipped with rather than leaving a heading over an empty box.
  const faqs = (content?.signup?.faqs as AuthFaq[]) || []
  const setFaqs = (next: AuthFaq[]) =>
    setContent(prev => (prev ? { ...prev, signup: { ...prev.signup, faqs: next } } : prev))
  const setFaq = (i: number, half: 'q' | 'a', value: string) =>
    setFaqs(faqs.map((row, n) => (n === i ? { ...row, [half]: value } : row)))
  const setBenefit = (i: number, value: string) =>
    setContent(prev => {
      if (!prev) return prev
      const next = [...((prev.signup.benefits as string[]) || [])]
      next[i] = value
      return { ...prev, signup: { ...prev.signup, benefits: next } }
    })

  const save = async () => {
    if (!content) return
    setSaving(true); setMsg(null)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/auth-content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(content),
      }).then(r => r.json())
      if (res.success) { setContent(res.content); setMsg({ ok: true, text: 'Saved. The pages show it straight away.' }) }
      else setMsg({ ok: false, text: res.message || 'Could not save.' })
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setSaving(false)
    }
  }

  const field = (row: typeof AUTH_FIELDS[number]) => {
    const value = String(content?.[row.group]?.[row.field] ?? '')
    return (
      <div key={`${row.group}.${row.field}`} className={row.lines ? 'sm:col-span-2' : ''}>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">{row.label}</label>
        {row.lines ? (
          <textarea rows={row.lines} value={value} onChange={e => set(row.group, row.field, e.target.value)} className={inputClass} />
        ) : (
          <input type="text" value={value} onChange={e => set(row.group, row.field, e.target.value)} className={inputClass} />
        )}
        {row.hint && <p className="mt-1 text-xs text-gray-400">{row.hint}</p>}
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
      <div className="px-6 py-4 border-b border-gray-100">
        <h2 className="text-base font-semibold text-gray-800">Login &amp; Signup Pages</h2>
        <p className="text-xs text-gray-400 mt-0.5">
          The words on the two pages guests see when they sign in or join. Leave a field empty and
          it goes back to the wording the site came with.
        </p>
      </div>

      {!content ? (
        <p className="p-6 text-sm text-gray-400">Loading…</p>
      ) : (
        <div className="p-6 space-y-8">
          <section>
            <h3 className="text-sm font-semibold text-gray-800 mb-4">Login page</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {AUTH_FIELDS.filter(f => f.group === 'login').map(field)}
            </div>

            {/* The two fields above are only drawn when this is on. There
                is no corporate sign-up yet -- the button goes nowhere --
                so the block is off until there is one. */}
            <div className="mt-5 pt-5 border-t border-gray-100">
              <Toggle
                checked={content.login.corporateOn === true}
                onChange={v => set('login', 'corporateOn', v)}
                label="Show the corporate sign-up block"
              />
              <p className="mt-1 text-xs text-gray-400">
                Off hides the corporate text and its button on the login page. Turn it on once the
                corporate sign-up is ready — the button has nothing behind it yet.
              </p>
            </div>
          </section>

          <section className="pt-6 border-t border-gray-100">
            <h3 className="text-sm font-semibold text-gray-800 mb-4">Sign up page</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {AUTH_FIELDS.filter(f => f.group === 'signup' && !f.block).map(field)}
            </div>

            <div className="mt-5">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">The three benefit cards</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[0, 1, 2].map(i => (
                  <input
                    key={i}
                    type="text"
                    value={benefits[i] || ''}
                    onChange={e => setBenefit(i, e.target.value)}
                    className={inputClass}
                  />
                ))}
              </div>
              <p className="mt-1 text-xs text-gray-400">Their icons stay as they are; only the words change.</p>
            </div>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">The two tabs</label>
              <p className="mb-3 text-xs text-gray-400">
                The pair of buttons over the form, one for joining and one for signing in.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {AUTH_FIELDS.filter(f => f.group === 'signup' && f.block === 'tabs').map(field)}
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">The sign-up form</label>
              <p className="mb-3 text-xs text-gray-400">
                Everything on the joining half: the heading, the names of the boxes, the paragraph
                above the tick, and the button underneath.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {AUTH_FIELDS.filter(f => f.group === 'signup' && f.block === 'form').map(field)}
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                The &ldquo;log me in&rdquo; half
              </label>
              <p className="mb-3 text-xs text-gray-400">
                What the same page shows once a guest presses the second tab.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {AUTH_FIELDS.filter(f => f.group === 'signup' && f.block === 'loginTab').map(field)}
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                The questions underneath
              </label>
              <p className="mb-3 text-xs text-gray-400">
                Shown under the heading above, each one opening when a guest presses it. A row needs
                both halves to appear. Remove them all and the four the site came with come back.
              </p>

              <div className="space-y-3">
                {faqs.map((row, i) => (
                  <div key={i} className="rounded-lg border border-gray-200 p-3">
                    <div className="flex items-start gap-2">
                      <span className="mt-2.5 text-xs font-semibold text-gray-400 w-5 shrink-0">{i + 1}.</span>
                      <div className="flex-1 space-y-2">
                        <input
                          type="text"
                          value={row.q}
                          onChange={e => setFaq(i, 'q', e.target.value)}
                          placeholder="The question"
                          className={inputClass}
                        />
                        <textarea
                          rows={2}
                          value={row.a}
                          onChange={e => setFaq(i, 'a', e.target.value)}
                          placeholder="The answer"
                          className={inputClass}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setFaqs(faqs.filter((_, n) => n !== i))}
                        aria-label={`Remove question ${i + 1}`}
                        className="mt-1.5 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded transition-colors shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {faqs.length < 10 && (
                <button
                  type="button"
                  onClick={() => setFaqs([...faqs, { q: '', a: '' }])}
                  className="mt-3 px-3 py-2 text-sm font-medium text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  + Add a question
                </button>
              )}
            </div>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                The small print at the bottom
              </label>
              <p className="mb-3 text-xs text-gray-400">
                The last thing on the sign-up page, under the questions. The link sits at the end of
                the wording below it.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {AUTH_FIELDS.filter(f => f.group === 'signup' && f.block === 'terms').map(field)}
              </div>
            </div>
          </section>

          {msg && (
            <div className={`rounded-lg px-4 py-2.5 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
              {msg.text}
            </div>
          )}

          <div className="flex justify-end">
            <button onClick={save} disabled={saving} className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
              {saving ? 'Saving…' : 'Save Page Content'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

interface PartnerApiForm {
  partner_api_key: string; partner_id: string
  partner_basic_auth_username: string; partner_basic_auth_password: string
}

const PARTNER_API_DEFAULTS: PartnerApiForm = {
  partner_api_key: '', partner_id: '',
  partner_basic_auth_username: '', partner_basic_auth_password: '',
}

// Where our bookings are sent. Every other RateTiger message arrives here; this
// is the one that leaves, so it needs their address rather than ours.
interface RtResForm {
  ratetiger_reservation_url: string
  ratetiger_channel_code: string
  ratetiger_channel_name: string
  ratetiger_auth_header_name: string
  ratetiger_auth_header_value: string
  ratetiger_auth_header2_name: string
  ratetiger_auth_header2_value: string
  ratetiger_auth_url: string
  ratetiger_auth_basic_username: string
  ratetiger_auth_basic_password: string
  ratetiger_api_key: string
  ratetiger_partner_id: string
}

const RT_RES_DEFAULTS: RtResForm = {
  ratetiger_reservation_url: '',
  ratetiger_channel_code: '',
  ratetiger_channel_name: '',
  ratetiger_auth_header_name: '',
  ratetiger_auth_header_value: '',
  ratetiger_auth_header2_name: '',
  ratetiger_auth_header2_value: '',
  ratetiger_auth_url: '',
  ratetiger_auth_basic_username: '',
  ratetiger_auth_basic_password: '',
  ratetiger_api_key: '',
  ratetiger_partner_id: '',
}

// The card gateway. Capital Bank's account, Areeba's gateway, CyberSource
// underneath -- see src/api/v1/integrations/capitalbank/README.md in the
// backend for which of those matters when.
//
// Kept here rather than in .env because the credentials arrive from the bank
// after the server is running, and because moving from the test gateway to
// the live one should not need a deploy.
interface PaymentsForm {
  capitalbank_enabled: boolean
  capitalbank_environment: string
  capitalbank_merchant_id: string
  capitalbank_key_id: string
  capitalbank_shared_secret: string
  capitalbank_currency: string
  capitalbank_amount_decimals: string
  capitalbank_country: string
  capitalbank_locale: string
  capitalbank_target_origins: string
  capitalbank_paynow_type: string
  capitalbank_payathotel_type: string
  capitalbank_payathotel_hidden: boolean
  capitalbank_three_ds: boolean
  capitalbank_hold_basis: string
  capitalbank_hold_fixed: string
  capitalbank_auto_return: boolean
}

const PAYMENTS_DEFAULTS: PaymentsForm = {
  capitalbank_enabled: false,
  capitalbank_environment: 'test',
  capitalbank_merchant_id: '',
  capitalbank_key_id: '',
  capitalbank_shared_secret: '',
  capitalbank_currency: 'JOD',
  // Three. Jordanian dinar is a three-decimal currency and the gateway
  // refuses two outright -- see the backend integration's README.
  capitalbank_amount_decimals: '3',
  capitalbank_country: 'JO',
  capitalbank_locale: 'en_US',
  capitalbank_target_origins: '',
  capitalbank_paynow_type: 'CAPTURE',
  capitalbank_payathotel_type: 'AUTH',
  // Off, so nothing changes for an installation that already sells both.
  capitalbank_payathotel_hidden: false,
  capitalbank_three_ds: false,
  capitalbank_hold_basis: 'first_night',
  capitalbank_hold_fixed: '0',
  // Off, and off on purpose. A payment is judged orphaned by our own
  // database failing to show a booking for it, and there are ordinary
  // ways for that to be wrong about a guest who is perfectly well booked
  // in. Finding it costs nothing; giving it back is the part a person
  // should be behind.
  capitalbank_auto_return: false,
}

/** A switch, not a tick-box.
 *
 *  A tick-box says "include this when I save"; a switch says "this is on".
 *  Everywhere it is used here the setting is already live the moment it is
 *  saved, and three of them decide whether a guest is charged money, so the
 *  control should read as a state rather than as a form field.
 */
function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${
        checked ? 'bg-primary-600' : 'bg-gray-200'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

export default function SettingsPage() {
  const askConfirm = useConfirm()
  const [user, setUser] = useState<AdminUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [activeTab, setActiveTab] = useState<'profile' | 'site' | 'uploads' | 'security' | 'email' | 'emails' | 'booking-policy' | 'guest-features' | 'seo' | 'cancellation' | 'passports' | 'rate-compare' | 'auth-pages' | 'partner-api' | 'payments' | 'payment-logs' | 'ratetiger' | 'ratetiger-logs'>('profile')

  // The header's menu links here with ?tab=..., so Profile and Settings land
  // where they say they will instead of always opening on Profile.
  const searchParams = useSearchParams()
  useEffect(() => {
    const wanted = searchParams.get('tab')
    const allowed = ['profile', 'site', 'uploads', 'security', 'email', 'emails', 'auth-pages', 'partner-api', 'ratetiger', 'ratetiger-logs']
    if (wanted && allowed.includes(wanted)) {
      setActiveTab(wanted as typeof activeTab)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Site settings — the name, logo and favicon the public site uses.
  const [site, setSite] = useState<SiteSettings>({
    siteName: '', siteTagline: '', logo: '', favicon: '', logoHeight: 56,
    termsUrl: '', privacyUrl: '', termsByHotel: [],
  })
  // Only to put names beside the ids in the terms list below. Nothing else on
  // this page needs the hotels.
  const [siteHotels, setSiteHotels] = useState<Hotel[]>([])
  const [siteSaving, setSiteSaving] = useState(false)
  const [siteUploading, setSiteUploading] = useState<'logo' | 'favicon' | null>(null)
  const [siteMsg, setSiteMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Profile form
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Password form
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // SMTP form
  const [smtp, setSmtp] = useState<SmtpForm>(SMTP_DEFAULTS)
  const [smtpLoading, setSmtpLoading] = useState(false)
  const [passwordStored, setPasswordStored] = useState({ booking: false, system: false })
  const [smtpTestingScope, setSmtpTestingScope] = useState<'booking' | 'system' | null>(null)
  const [smtpSaving, setSmtpSaving] = useState(false)
  const [smtpMsg, setSmtpMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Partner API form
  const [partnerApi, setPartnerApi] = useState<PartnerApiForm>(PARTNER_API_DEFAULTS)
  const [partnerApiLoading, setPartnerApiLoading] = useState(false)
  const [partnerApiSaving, setPartnerApiSaving] = useState(false)
  const [partnerApiMsg, setPartnerApiMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const [pay, setPay] = useState<PaymentsForm>(PAYMENTS_DEFAULTS)
  const [payLoading, setPayLoading] = useState(false)
  const [paySaving, setPaySaving] = useState(false)
  const [payTesting, setPayTesting] = useState(false)
  // Whether a shared secret is stored. A flag, not the value -- the secret
  // never leaves the server, so the box is always empty and blank on save
  // means "leave it alone".
  const [paySecretStored, setPaySecretStored] = useState(false)
  const [payMsg, setPayMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const [rtRes, setRtRes] = useState<RtResForm>(RT_RES_DEFAULTS)
  const [rtResLoading, setRtResLoading] = useState(false)
  const [rtResSaving, setRtResSaving] = useState(false)
  const [rtResRetrying, setRtResRetrying] = useState(false)
  const [rtAuthValueStored, setRtAuthValueStored] = useState(false)
  const [rtAuth2ValueStored, setRtAuth2ValueStored] = useState(false)
  const [rtBasicPasswordStored, setRtBasicPasswordStored] = useState(false)
  const [rtResMsg, setRtResMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [basicAuthPasswordStored, setBasicAuthPasswordStored] = useState(false)
  const [showBasicAuthPassword, setShowBasicAuthPassword] = useState(false)
  const [showPartnerApiKey, setShowPartnerApiKey] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('adminToken') || ''
    getAdminMe(token)
      .then(res => {
        if (res?.success && res.user) {
          setUser(res.user); setFullName(res.user.fullName || ''); setEmail(res.user.email || '')
        } else setLoadError(res?.message || 'Failed to load profile.')
      })
      .catch(() => setLoadError('Could not reach server.'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (activeTab !== 'email') return
    const token = localStorage.getItem('adminToken') || ''
    setSmtpLoading(true)
    fetch(`${API_BASE_URL}/api/v1/admin/settings/smtp`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (!data.success) return
        // The *_set flags say whether a password is stored; they are not fields.
        const { smtp_password_set, system_smtp_password_set, ...settings } = data.settings
        setPasswordStored({ booking: Boolean(smtp_password_set), system: Boolean(system_smtp_password_set) })
        setSmtp(prev => ({ ...prev, ...settings }))
      })
      .catch(() => {})
      .finally(() => setSmtpLoading(false))
  }, [activeTab])

  useEffect(() => {
    if (activeTab !== 'partner-api') return
    const token = localStorage.getItem('adminToken') || ''
    setPartnerApiLoading(true)
    fetch(`${API_BASE_URL}/api/v1/admin/settings/partner-api`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (!data.success) return
        // A flag, not a field — the password itself never leaves the server.
        const { partner_basic_auth_password_set, ...settings } = data.settings
        setBasicAuthPasswordStored(Boolean(partner_basic_auth_password_set))
        setPartnerApi(prev => ({ ...prev, ...settings }))
      })
      .catch(() => {})
      .finally(() => setPartnerApiLoading(false))
  }, [activeTab])

  // ── Pay Later ──────────────────────────────────────────────────────────
  //
  // Its own settings, its own endpoints: none of this is the bank's. The
  // guest leaves a card on the booking page's own form, the booking is
  // confirmed with nothing charged, and this desk takes the payment on its
  // own terminal afterwards.
  //
  // The day count is the safety of the whole feature. A card number is the
  // one thing in this system that can be spent, and the only real protection
  // is not keeping it -- so it is deleted this many days after check-out,
  // whether or not Pay Later is still switched on.
  const [payLater, setPayLater] = useState<PayLaterSettings>(DEFAULT_PAY_LATER)
  const [payLaterRange, setPayLaterRange] = useState({ min: 1, max: 365 })
  const [payLaterLoaded, setPayLaterLoaded] = useState(false)
  const [payLaterSaving, setPayLaterSaving] = useState(false)
  const [payLaterRunning, setPayLaterRunning] = useState(false)
  const [payLaterMsg, setPayLaterMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (activeTab !== 'payments' || payLaterLoaded) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchPayLater(token)
      .then(r => {
        if (r.success && r.payLater) setPayLater(r.payLater)
        if (r.minDays && r.maxDays) setPayLaterRange({ min: r.minDays, max: r.maxDays })
        setPayLaterLoaded(true)
      })
      .catch(() => {})
  }, [activeTab, payLaterLoaded])

  const handlePayLaterSave = async (next: PayLaterSettings) => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setPayLaterSaving(true)
    try {
      const r = await savePayLater(token, next)
      if (r.success) {
        // What came back, not what was typed: a day count outside what the
        // code allows is brought into range on the way in.
        if (r.payLater) setPayLater(r.payLater)
        setPayLaterMsg({
          ok: true,
          text: r.payLater?.on
            ? `Saved. Guests may book and pay later, and a card is deleted ${r.payLater.days} day${r.payLater.days === 1 ? '' : 's'} after check-out.`
            : 'Saved. Pay later is no longer offered. Cards already left are still deleted on the same schedule.',
        })
      } else {
        setPayLaterMsg({ ok: false, text: r.message || 'Could not save.' })
      }
    } catch {
      setPayLaterMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setPayLaterSaving(false)
    }
  }

  // ── Chasing an unpaid booking ──────────────────────────────────────────
  //
  // A Pay Later booking, or the Flexible rooms of a part-paid one, is written
  // to once a week before the property's own free-cancellation deadline, and
  // what is not paid for by the deadline goes back on sale.
  //
  // Off until it is switched on here. It is the one sweep in this system that
  // cancels bookings of its own accord, and the day it arrives there is a
  // backlog of unpaid stays that have never been chased -- the first pass
  // after it goes on writes to every one of them, which should be somebody's
  // decision rather than a deploy's.
  const [chase, setChase] = useState<PaymentChaseSettings>(DEFAULT_PAYMENT_CHASE)
  const [chaseLoaded, setChaseLoaded] = useState(false)
  const [chaseSaving, setChaseSaving] = useState(false)
  const [chaseMsg, setChaseMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [chasePreview, setChasePreview] = useState<PaymentChasePreview | null>(null)
  const [chasePreviewing, setChasePreviewing] = useState(false)

  useEffect(() => {
    if (activeTab !== 'payments' || chaseLoaded) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchPaymentChase(token)
      .then(r => {
        if (r.success && r.chase) setChase(r.chase)
        setChaseLoaded(true)
      })
      .catch(() => {})
  }, [activeTab, chaseLoaded])

  const handleChaseSave = async (next: PaymentChaseSettings) => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setChaseSaving(true)
    try {
      const r = await savePaymentChase(token, next)
      if (r.success) {
        // What came back, not what was typed: a figure outside what the code
        // can act on is brought into range on the way in.
        if (r.chase) setChase(r.chase)
        // Both boxes on this tab save through here, so the sentence has to
        // cover the one that is not the chase: an admin who has just typed a
        // prepay window and reads "nothing is chased" would reasonably think
        // they had saved the wrong thing.
        const prepaySaid = (r.chase?.prepayHours || 0) > 0
          ? ` Pay later is not offered within ${r.chase?.prepayHours} hours of arrival.`
          : ' Pay later is offered right up to arrival.'
        setChaseMsg({
          ok: true,
          text: (r.chase?.on
            ? `Saved. Guests are written to ${r.chase.leadDays} day${r.chase.leadDays === 1 ? '' : 's'} before the free-cancellation deadline and have ${r.chase.hours + r.chase.graceHours} hours to pay.`
            : 'Saved. Nothing is chased and nothing is cancelled.') + prepaySaid,
        })
      } else {
        setChaseMsg({ ok: false, text: r.message || 'Could not save.' })
      }
    } catch {
      setChaseMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setChaseSaving(false)
    }
  }

  // What the next sweep would do, without it doing anything. The other way
  // to find out whether the dates come out right is to wait a week and watch
  // a booking be cancelled, which is not a way to find out anything.
  const handleChasePreview = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setChasePreviewing(true)
    try {
      setChasePreview(await previewPaymentChase(token))
    } catch {
      setChaseMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setChasePreviewing(false)
    }
  }

  const handlePayLaterRun = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    const ok = await askConfirm({
      title: 'Delete the cards that are due now?',
      lines: ['Every card left on a booking whose stay ended longer ago than the number of days above is deleted.'],
      warning: 'This cannot be undone. A card that is deleted cannot be charged.',
      confirmLabel: 'Delete them',
    })
    if (!ok) return
    setPayLaterRunning(true)
    try {
      const r = await runPayLaterPurge(token)
      setPayLaterMsg({ ok: r.success, text: r.message || 'Done.' })
    } catch {
      setPayLaterMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setPayLaterRunning(false)
    }
  }

  useEffect(() => {
    if (activeTab !== 'payments') return
    const token = localStorage.getItem('adminToken') || ''
    setPayLoading(true)
    fetch(`${API_BASE_URL}/api/v1/admin/settings/payments`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (!data.success) return
        const st = data.settings || {}
        setPaySecretStored(Boolean(st.capitalbank_shared_secret_set))
        setPay(prev => ({
          ...prev,
          capitalbank_enabled: Boolean(st.capitalbank_enabled),
          capitalbank_environment: String(st.capitalbank_environment || 'test'),
          capitalbank_merchant_id: String(st.capitalbank_merchant_id || ''),
          capitalbank_key_id: String(st.capitalbank_key_id || ''),
          // Never sent back, so it stays empty here too.
          capitalbank_shared_secret: '',
          capitalbank_currency: String(st.capitalbank_currency || 'JOD'),
          capitalbank_amount_decimals: String(st.capitalbank_amount_decimals ?? '3'),
          capitalbank_country: String(st.capitalbank_country || 'JO'),
          capitalbank_locale: String(st.capitalbank_locale || 'en_US'),
          capitalbank_target_origins: String(st.capitalbank_target_origins || ''),
          capitalbank_paynow_type: String(st.capitalbank_paynow_type || 'CAPTURE'),
          capitalbank_payathotel_type: String(st.capitalbank_payathotel_type || 'AUTH'),
          capitalbank_payathotel_hidden: Boolean(st.capitalbank_payathotel_hidden),
          capitalbank_three_ds: Boolean(st.capitalbank_three_ds),
          capitalbank_hold_basis: String(st.capitalbank_hold_basis || 'first_night'),
          capitalbank_auto_return: Boolean(st.capitalbank_auto_return),
          capitalbank_hold_fixed: String(st.capitalbank_hold_fixed ?? '0'),
        }))
      })
      .catch(() => {})
      .finally(() => setPayLoading(false))
  }, [activeTab])

  useEffect(() => {
    if (activeTab !== 'ratetiger') return
    const token = localStorage.getItem('adminToken') || ''
    setRtResLoading(true)
    fetch(`${API_BASE_URL}/api/v1/admin/settings/ratetiger-reservation`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (!data.success) return
        // A flag, not a field — the auth value can be a credential and never
        // leaves the server.
        const {
          ratetiger_auth_header_value_set,
          ratetiger_auth_header2_value_set,
          ratetiger_auth_basic_password_set,
          ...settings
        } = data.settings
        setRtBasicPasswordStored(Boolean(ratetiger_auth_basic_password_set))
        setRtAuthValueStored(Boolean(ratetiger_auth_header_value_set))
        setRtAuth2ValueStored(Boolean(ratetiger_auth_header2_value_set))
        setRtRes(prev => ({ ...prev, ...settings }))
      })
      .catch(() => {})
      .finally(() => setRtResLoading(false))
  }, [activeTab])

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault(); setProfileMsg(null); setProfileSaving(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await updateAdminMe(token, { fullName, email })
      if (res?.success) { setUser(res.user); setProfileMsg({ ok: true, text: 'Profile updated successfully.' }) }
      else setProfileMsg({ ok: false, text: res?.message || 'Failed to save.' })
    } catch { setProfileMsg({ ok: false, text: 'Server error.' }) }
    finally { setProfileSaving(false) }
  }

  const handlePasswordSave = async (e: FormEvent) => {
    e.preventDefault(); setPwMsg(null)
    if (newPassword !== confirmPassword) { setPwMsg({ ok: false, text: 'New passwords do not match.' }); return }
    const weak = passwordProblem(newPassword)
    if (weak) { setPwMsg({ ok: false, text: weak }); return }
    setPwSaving(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await updateAdminMe(token, { currentPassword, newPassword })
      if (res?.success) {
        setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
        setPwMsg({ ok: true, text: 'Password changed successfully.' })
      } else setPwMsg({ ok: false, text: res?.message || 'Failed to change password.' })
    } catch { setPwMsg({ ok: false, text: 'Server error.' }) }
    finally { setPwSaving(false) }
  }

  const handleSmtpSave = async (e: FormEvent) => {
    e.preventDefault(); setSmtpMsg(null); setSmtpSaving(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/smtp`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(smtp),
      }).then(r => r.json())
      if (res.success) setSmtpMsg({ ok: true, text: 'SMTP settings saved successfully.' })
      else setSmtpMsg({ ok: false, text: res.message || 'Failed to save.' })
    } catch { setSmtpMsg({ ok: false, text: 'Server error.' }) }
    finally { setSmtpSaving(false) }
  }

  // Tests what is saved on the server, not what is typed in the form — so save
  // before testing, or the test still uses the previous credentials.
  const handleSmtpTest = async (scope: 'booking' | 'system') => {
    setSmtpMsg(null); setSmtpTestingScope(scope)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/smtp/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ scope }),
      }).then(r => r.json())
      setSmtpMsg({ ok: res.success, text: res.message })
    } catch { setSmtpMsg({ ok: false, text: 'Could not reach server.' }) }
    finally { setSmtpTestingScope(null) }
  }

  const sf = (field: keyof SmtpForm, value: string) => setSmtp(prev => ({ ...prev, [field]: value }))

  const handlePartnerApiSave = async (e: FormEvent) => {
    e.preventDefault(); setPartnerApiMsg(null); setPartnerApiSaving(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/partner-api`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(partnerApi),
      }).then(r => r.json())
      if (res.success) setPartnerApiMsg({ ok: true, text: 'Partner API settings saved successfully.' })
      else setPartnerApiMsg({ ok: false, text: res.message || 'Failed to save.' })
    } catch { setPartnerApiMsg({ ok: false, text: 'Server error.' }) }
    finally { setPartnerApiSaving(false) }
  }

  const pf = (field: keyof PartnerApiForm, value: string) => setPartnerApi(prev => ({ ...prev, [field]: value }))

  const handlePaySave = async (e: FormEvent) => {
    e.preventDefault(); setPayMsg(null); setPaySaving(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/payments`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(pay),
      }).then(r => r.json())
      if (res.success) {
        setPayMsg({ ok: true, text: 'Payment settings saved.' })
        if (pay.capitalbank_shared_secret.trim()) setPaySecretStored(true)
        setPay(prev => ({ ...prev, capitalbank_shared_secret: '' }))
      } else setPayMsg({ ok: false, text: res.message || 'Failed to save.' })
    } catch { setPayMsg({ ok: false, text: 'Server error.' }) }
    finally { setPaySaving(false) }
  }

  // A real signed call that charges nothing: it asks the gateway for a
  // payment session and throws it away. The only honest way to find out the
  // credentials are right before a guest does.
  const handlePayTest = async () => {
    setPayMsg(null); setPayTesting(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/payments/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json())
      setPayMsg({ ok: Boolean(res.success), text: res.message || (res.success ? 'Connected.' : 'Could not connect.') })
    } catch { setPayMsg({ ok: false, text: 'Server error.' }) }
    finally { setPayTesting(false) }
  }

  const yf = (field: keyof PaymentsForm, value: string | boolean) =>
    setPay(prev => ({ ...prev, [field]: value }) as PaymentsForm)

  const handleRtResSave = async (e: FormEvent) => {
    e.preventDefault(); setRtResMsg(null); setRtResSaving(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/ratetiger-reservation`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(rtRes),
      }).then(r => r.json())
      if (res.success) {
        setRtResMsg({ ok: true, text: 'RateTiger reservation settings saved.' })
        if (rtRes.ratetiger_auth_header_value.trim()) setRtAuthValueStored(true)
        if (rtRes.ratetiger_auth_header2_value.trim()) setRtAuth2ValueStored(true)
        if (rtRes.ratetiger_auth_basic_password.trim()) setRtBasicPasswordStored(true)
        setRtRes(prev => ({
          ...prev,
          ratetiger_auth_header_value: '',
          ratetiger_auth_header2_value: '',
          ratetiger_auth_basic_password: '',
        }))
      } else setRtResMsg({ ok: false, text: res.message || 'Failed to save.' })
    } catch { setRtResMsg({ ok: false, text: 'Server error.' }) }
    finally { setRtResSaving(false) }
  }

  const handleRtResRetry = async () => {
    setRtResMsg(null); setRtResRetrying(true)
    try {
      const token = localStorage.getItem('adminToken') || ''
      const res = await fetch(`${API_BASE_URL}/api/v1/admin/settings/ratetiger-reservation/retry`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json())
      if (res.success) {
        setRtResMsg({
          ok: true,
          text: res.attempted
            ? `Retried ${res.attempted} booking(s); ${res.sent ?? 0} delivered.`
            : 'Nothing is waiting to be sent.',
        })
      } else setRtResMsg({ ok: false, text: res.message || 'Retry failed.' })
    } catch { setRtResMsg({ ok: false, text: 'Server error.' }) }
    finally { setRtResRetrying(false) }
  }

  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchSiteSettings(token)
      // termsByHotel defaulted rather than taken as given: a server that
      // predates it sends nothing, and the list below maps over it.
      .then(r => {
        if (r.success && r.settings) {
          setSite({ ...r.settings, termsByHotel: r.settings.termsByHotel || [] })
        }
      })
      .catch(() => {})
    fetchHotels(token)
      .then(r => { if (r.success) setSiteHotels(r.hotels || []) })
      .catch(() => {})
  }, [])

  // One row of the per-hotel terms list.
  const setHotelTerms = (index: number, patch: Partial<HotelTerms>) =>
    setSite(p => ({
      ...p,
      termsByHotel: (p.termsByHotel || []).map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }))

  const removeHotelTerms = (index: number) =>
    setSite(p => ({ ...p, termsByHotel: (p.termsByHotel || []).filter((_, i) => i !== index) }))

  const addHotelTerms = () =>
    setSite(p => ({ ...p, termsByHotel: [...(p.termsByHotel || []), { hotelId: '', url: '' }] }))

  // Which of the two is being chosen from the library, if either.
  const [pickingSite, setPickingSite] = useState<'logo' | 'favicon' | null>(null)

  const uploadSiteImage = async (kind: 'logo' | 'favicon', file: File) => {
    setSiteUploading(kind)
    setSiteMsg(null)
    try {
      const r = await uploadHomepageSectionImage(file)
      const fileUrl = r.data?.fileUrl
      if (r.success && fileUrl) {
        setSite(prev => ({ ...prev, [kind]: fileUrl }))
        // Uploaded but not yet the site's — Save is what publishes it.
        setSiteMsg({ ok: true, text: 'Uploaded. Click Save Site Settings to publish it.' })
      } else {
        setSiteMsg({ ok: false, text: r.message || 'Upload failed.' })
      }
    } catch {
      setSiteMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setSiteUploading(null)
    }
  }

  const handleSiteSave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setSiteSaving(true)
    setSiteMsg(null)
    try {
      const r = await saveSiteSettings(token, site)
      if (r.success) {
        if (r.settings) setSite(r.settings)
        setSiteMsg({ ok: true, text: 'Site settings saved.' })
      } else {
        setSiteMsg({ ok: false, text: r.message || 'Failed to save.' })
      }
    } catch {
      setSiteMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setSiteSaving(false)
    }
  }

  const rf = (field: keyof RtResForm, value: string) => setRtRes(prev => ({ ...prev, [field]: value }))

  // ── Upload limits ──────────────────────────────────────────────────────
  const [limits, setLimits] = useState<UploadLimits>(DEFAULT_UPLOAD_LIMITS)
  const [limitsMax, setLimitsMax] = useState(190)
  // The ends of the two sliders come from the API rather than being written
  // here, so one place decides what is allowed.
  const [qualityRange, setQualityRange] = useState<UploadRange>({ min: 50, max: 95, default: 82 })
  const [edgeRange, setEdgeRange] = useState<UploadRange>({ min: 1600, max: 4096, default: 2560 })
  const [limitsDirty, setLimitsDirty] = useState(false)
  const [limitsSaving, setLimitsSaving] = useState(false)
  const [limitsLoaded, setLimitsLoaded] = useState(false)
  const [limitsMsg, setLimitsMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (activeTab !== 'uploads' || limitsLoaded) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchUploadLimits(token)
      .then(r => {
        if (r.success && r.limits) setLimits(r.limits)
        if (r.maxMb) setLimitsMax(r.maxMb)
        if (r.quality) setQualityRange(r.quality)
        if (r.maxEdge) setEdgeRange(r.maxEdge)
        setLimitsLoaded(true)
        setLimitsDirty(false)
      })
      .catch(() => {})
  }, [activeTab, limitsLoaded])

  const handleLimitsSave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setLimitsSaving(true)
    try {
      const r = await saveUploadLimits(token, limits)
      if (r.success) {
        // What came back, not what was typed: a number above what the proxy
        // allows is brought into range on the way in.
        if (r.limits) setLimits(r.limits)
        clearUploadLimitsCache()
        setLimitsDirty(false)
        setLimitsMsg({ ok: true, text: 'Saved. New uploads use these straight away — pictures already on the server are not changed.' })
      } else {
        setLimitsMsg({ ok: false, text: r.message || 'Could not save the limits.' })
      }
    } catch {
      setLimitsMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setLimitsSaving(false)
    }
  }

  const editLimit = (kind: keyof UploadLimits, raw: string) => {
    const n = Number(raw)
    setLimits(prev => ({ ...prev, [kind]: Number.isFinite(n) ? n : prev[kind] }))
    setLimitsDirty(true)
  }

  // ── What a guest may still ask for ─────────────────────────────────────
  //
  // Cancel, move the dates, change the name: how many days before arrival
  // each one closes, and whether it is offered at all. These used to be
  // offered to anybody whose stay had not ended, which is how a guest could
  // ask to cancel on the morning they arrived.
  const [policy, setPolicy] = useState<BookingPolicy>(DEFAULT_BOOKING_POLICY)
  const [policyMax, setPolicyMax] = useState(90)
  const [policyDirty, setPolicyDirty] = useState(false)
  const [policySaving, setPolicySaving] = useState(false)
  const [policyMsg, setPolicyMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // Which property this screen is editing. '' is the site-wide default,
  // which is what every property used before 2026-12-24 and what one with
  // nothing of its own still uses.
  const [policyHotelId, setPolicyHotelId] = useState('')
  // Whether the property being looked at has a policy of its own. Kept apart
  // from the figures on purpose: "the same as the site" and "typed by hand
  // to the same numbers" look identical in the boxes and behave differently
  // the next time the site's figures move.
  const [policyOwn, setPolicyOwn] = useState(false)
  const [policySite, setPolicySite] = useState<BookingPolicy>(DEFAULT_BOOKING_POLICY)

  useEffect(() => {
    if (activeTab !== 'booking-policy') return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    let live = true
    const load = policyHotelId
      ? fetchHotelBookingPolicy(token, policyHotelId)
      : fetchBookingPolicy(token)
    load
      .then(r => {
        if (!live) return
        if (r.success && r.policy) setPolicy(r.policy)
        if (r.maxDays) setPolicyMax(r.maxDays)
        const own = (r as { own?: BookingPolicy | null }).own
        setPolicyOwn(policyHotelId ? own != null : true)
        setPolicySite((r as { site?: BookingPolicy }).site || (policyHotelId ? policySite : r.policy || DEFAULT_BOOKING_POLICY))
        setPolicyDirty(false)
        setPolicyMsg(null)
      })
      .catch(() => {})
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, policyHotelId])

  // The two modules on a guest's booking page that are not finished yet.
  // Both default to off here as well as on the server, so a panel that
  // cannot reach the endpoint shows them off rather than inviting somebody
  // to switch off something that is already off.
  const [guestFeatures, setGuestFeatures] = useState<GuestFeatures>(DEFAULT_GUEST_FEATURES)
  const [featuresDirty, setFeaturesDirty] = useState(false)
  const [featuresSaving, setFeaturesSaving] = useState(false)
  const [featuresLoaded, setFeaturesLoaded] = useState(false)
  const [featuresMsg, setFeaturesMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (activeTab !== 'guest-features' || featuresLoaded) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchGuestFeatures(token)
      .then(r => {
        if (r.success && r.features) setGuestFeatures(r.features)
        setFeaturesLoaded(true)
        setFeaturesDirty(false)
      })
      .catch(() => {})
  }, [activeTab, featuresLoaded])

  const editFeatures = (patch: Partial<GuestFeatures>) => {
    setGuestFeatures(prev => ({ ...prev, ...patch }))
    setFeaturesDirty(true)
  }

  const handleFeaturesSave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setFeaturesSaving(true)
    try {
      const r = await saveGuestFeatures(token, guestFeatures)
      if (r.success) {
        if (r.features) setGuestFeatures(r.features)
        setFeaturesDirty(false)
        setFeaturesMsg({ ok: true, text: 'Saved. Guests see this on their booking page straight away.' })
      } else {
        setFeaturesMsg({ ok: false, text: r.message || 'Could not save these settings.' })
      }
    } catch {
      setFeaturesMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setFeaturesSaving(false)
    }
  }

  // ── What search engines are told ───────────────────────────────────────
  //
  // Verification tokens, analytics ids, the IndexNow key and the site's own
  // address. The address is the field everything else leans on: the sitemap
  // writes absolute URLs with it, robots.txt points at the sitemap with it,
  // and IndexNow refuses a URL from any other host.
  const [seo, setSeo] = useState<SeoSettings>(DEFAULT_SEO_SETTINGS)
  const [seoDirty, setSeoDirty] = useState(false)
  const [seoSaving, setSeoSaving] = useState(false)
  const [seoLoaded, setSeoLoaded] = useState(false)
  const [seoMsg, setSeoMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [sitemap, setSitemap] = useState<{ count: number; newest: string | null } | null>(null)
  const [pinging, setPinging] = useState(false)

  useEffect(() => {
    if (activeTab !== 'seo' || seoLoaded) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchSeoSettings(token)
      .then(r => {
        if (r.success && r.seo) setSeo(r.seo)
        setSeoLoaded(true)
        setSeoDirty(false)
      })
      .catch(() => {})
    // What the sitemap holds, so this page can show that it works rather
    // than asking somebody to go and read XML.
    fetchSitemapStatus(token)
      .then(r => {
        if (r.success) setSitemap({ count: r.count ?? 0, newest: r.newest ?? null })
      })
      .catch(() => {})
  }, [activeTab, seoLoaded])

  const editSeo = (patch: Partial<SeoSettings>) => {
    setSeo(prev => ({ ...prev, ...patch }))
    setSeoDirty(true)
  }

  const handleSeoSave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setSeoSaving(true)
    try {
      const r = await saveSeoSettings(token, seo)
      if (r.success) {
        if (r.seo) setSeo(r.seo)
        setSeoDirty(false)
        setSeoMsg({ ok: true, text: 'Saved. The website picks these up within five minutes.' })
      } else {
        setSeoMsg({ ok: false, text: r.message || 'Could not save these settings.' })
      }
    } catch {
      setSeoMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setSeoSaving(false)
    }
  }

  const handleIndexNow = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setPinging(true)
    try {
      const r = await submitIndexNow(token)
      setSeoMsg({ ok: r.success, text: r.message || (r.success ? 'Sent.' : 'Could not send.') })
    } catch {
      setSeoMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setPinging(false)
    }
  }

  // What a cancellation costs, and what a no-show costs. The hotel's own
  // written terms (confirmed 2026-11-26) are the defaults, so a panel
  // nobody has opened still charges what the hotel says it charges.
  const [charges, setCharges] = useState<CancellationPolicy>(DEFAULT_CANCELLATION_POLICY)
  const [chargesDirty, setChargesDirty] = useState(false)
  const [chargesSaving, setChargesSaving] = useState(false)
  const [chargesMsg, setChargesMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // As above: '' is the site-wide terms, a hotel id is that property's own.
  const [chargesHotelId, setChargesHotelId] = useState('')
  const [chargesOwn, setChargesOwn] = useState(false)
  const [chargesSite, setChargesSite] = useState<CancellationPolicy>(DEFAULT_CANCELLATION_POLICY)

  useEffect(() => {
    if (activeTab !== 'cancellation') return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    let live = true
    const load = chargesHotelId
      ? fetchHotelCancellationPolicy(token, chargesHotelId)
      : fetchCancellationPolicy(token)
    load
      .then(r => {
        if (!live) return
        if (r.success && r.policy) setCharges(r.policy)
        const own = (r as { own?: CancellationPolicy | null }).own
        setChargesOwn(chargesHotelId ? own != null : true)
        setChargesSite((r as { site?: CancellationPolicy }).site || (chargesHotelId ? chargesSite : r.policy || DEFAULT_CANCELLATION_POLICY))
        setChargesDirty(false)
        setChargesMsg(null)
      })
      .catch(() => {})
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, chargesHotelId])

  const editCharges = (patch: Partial<CancellationPolicy>) => {
    setCharges(prev => ({ ...prev, ...patch }))
    setChargesDirty(true)
    if (chargesHotelId) setChargesOwn(true)
  }

  const handleChargesSave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setChargesSaving(true)
    try {
      const r = chargesHotelId
        ? await saveHotelCancellationPolicy(token, chargesHotelId, chargesOwn ? charges : null)
        : await saveCancellationPolicy(token, charges)
      if (r.success) {
        // What came back, not what was typed. A figure outside what the
        // code can act on is brought into range on the way in, and the
        // screen should show what was actually kept.
        if (r.policy) setCharges(r.policy)
        setChargesDirty(false)
        setChargesMsg({
          ok: true,
          text: chargesHotelId
            ? (chargesOwn
                ? 'Saved. This property now charges on its own terms.'
                : 'Saved. This property is back on the site-wide terms.')
            : 'Saved. This applies to cancellations and no-shows from now on.',
        })
      } else {
        setChargesMsg({ ok: false, text: r.message || 'Could not save the charges.' })
      }
    } catch {
      setChargesMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setChargesSaving(false)
    }
  }

  const editPolicy = (kind: keyof BookingPolicy, patch: Partial<BookingPolicy[keyof BookingPolicy]>) => {
    setPolicy(prev => ({ ...prev, [kind]: { ...prev[kind], ...patch } }))
    setPolicyDirty(true)
    // Typing a figure into a property's screen is how a property gets a
    // policy of its own. Asking somebody to tick a box first and then type
    // is a way to have them type and wonder why nothing saved.
    if (policyHotelId) setPolicyOwn(true)
  }

  const handlePolicySave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setPolicySaving(true)
    try {
      const r = policyHotelId
        ? await saveHotelBookingPolicy(token, policyHotelId, policyOwn ? policy : null)
        : await saveBookingPolicy(token, policy)
      if (r.success) {
        // What came back, not what was typed: a day count outside what the
        // code allows is brought into range on the way in.
        if (r.policy) setPolicy(r.policy)
        setPolicyDirty(false)
        setPolicyMsg({
          ok: true,
          text: policyHotelId
            ? (policyOwn
                ? 'Saved. This property now has its own policy.'
                : 'Saved. This property is back on the site-wide policy.')
            : 'Saved. Guests see this on their booking page straight away.',
        })
      } else {
        setPolicyMsg({ ok: false, text: r.message || 'Could not save the policy.' })
      }
    } catch {
      setPolicyMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setPolicySaving(false)
    }
  }

  // ── How long a guest's passport is kept ────────────────────────────────
  //
  // The files are encrypted where they sit, which protects a copy that has
  // left the server. Against somebody who has the server it buys nothing --
  // the key is in .env beside them -- and the only thing that does is not
  // holding the document any longer than the desk needs it.
  //
  // Off until somebody turns it on. This deletes guests' data for good, so
  // it is not something a deploy should quietly begin doing.
  const [retention, setRetention] = useState<PassportRetention>(DEFAULT_PASSPORT_RETENTION)
  const [retentionRange, setRetentionRange] = useState({ min: 1, max: 365 })
  const [retentionDirty, setRetentionDirty] = useState(false)
  const [retentionSaving, setRetentionSaving] = useState(false)
  const [retentionLoaded, setRetentionLoaded] = useState(false)
  const [retentionRunning, setRetentionRunning] = useState(false)
  const [retentionMsg, setRetentionMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (activeTab !== 'passports' || retentionLoaded) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchPassportRetention(token)
      .then(r => {
        if (r.success && r.retention) setRetention(r.retention)
        if (r.minDays && r.maxDays) setRetentionRange({ min: r.minDays, max: r.maxDays })
        setRetentionLoaded(true)
        setRetentionDirty(false)
      })
      .catch(() => {})
  }, [activeTab, retentionLoaded])

  const handleRetentionSave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setRetentionSaving(true)
    try {
      const r = await savePassportRetention(token, retention)
      if (r.success) {
        // What came back, not what was typed: a day count outside what the
        // code allows is brought into range on the way in.
        if (r.retention) setRetention(r.retention)
        setRetentionDirty(false)
        setRetentionMsg({
          ok: true,
          text: r.retention?.on
            ? `Saved. Documents are deleted ${r.retention.days} day${r.retention.days === 1 ? '' : 's'} after check-out, from the next hourly sweep.`
            : 'Saved. Nothing is being deleted.',
        })
      } else {
        setRetentionMsg({ ok: false, text: r.message || 'Could not save.' })
      }
    } catch {
      setRetentionMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setRetentionSaving(false)
    }
  }

  const handleRetentionRun = async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    const ok = await askConfirm({
      title: 'Delete the old passports now?',
      lines: ['Every passport whose stay ended longer ago than the number of days above is deleted.'],
      warning: 'This cannot be undone. The documents are gone for good.',
      confirmLabel: 'Delete them',
    })
    if (!ok) return
    setRetentionRunning(true)
    try {
      const r = await runPassportPurge(token)
      setRetentionMsg({
        ok: r.success,
        text: r.success
          ? `${r.message}${r.failed ? ` ${r.failed} could not be removed — see the server log.` : ''}`
          : r.message || 'Could not run it.',
      })
    } catch {
      setRetentionMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setRetentionRunning(false)
    }
  }

  // ── The travel sites the booking page compares against ─────────────────
  //
  // Names and logos only. The price under each one is the rate this property
  // already publishes to them through RateTiger -- the room's full price,
  // before Luxotel's own discount, which is deliberately never sent out. So
  // there is no price to type here and nothing that can go stale.
  const [compare, setCompare] = useState<RateCompare>(DEFAULT_RATE_COMPARE)
  const [compareMax, setCompareMax] = useState(6)
  const [compareHeightRange, setCompareHeightRange] = useState({ min: 12, max: 56, default: 20 })
  const [compareDirty, setCompareDirty] = useState(false)
  const [compareSaving, setCompareSaving] = useState(false)
  const [compareLoaded, setCompareLoaded] = useState(false)
  // Which row's logo is being chosen. The library and the upload -- with its
  // progress bar -- both live in MediaPicker, so this screen only has to say
  // which row the chosen file belongs to.
  const [comparePicking, setComparePicking] = useState<number | null>(null)
  const [compareMsg, setCompareMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (activeTab !== 'rate-compare' || compareLoaded) return
    const token = localStorage.getItem('adminToken')
    if (!token) return
    fetchRateCompare(token)
      .then(r => {
        if (r.success && r.rateCompare) setCompare(r.rateCompare)
        if (r.maxItems) setCompareMax(r.maxItems)
        if (r.heightRange) setCompareHeightRange(r.heightRange)
        setCompareLoaded(true)
        setCompareDirty(false)
      })
      .catch(() => {})
  }, [activeTab, compareLoaded])

  const editCompareItem = (index: number, patch: Partial<{ name: string; logo: string }>) => {
    setCompare(prev => ({
      ...prev,
      items: prev.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }))
    setCompareDirty(true)
  }

  const handleCompareSave = async (e: FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setCompareSaving(true)
    try {
      const r = await saveRateCompare(token, compare)
      if (r.success) {
        // What came back, not what was typed: a row left without a name is
        // dropped on the way in, which is also how one is deleted.
        if (r.rateCompare) setCompare(r.rateCompare)
        setCompareDirty(false)
        setCompareMsg({ ok: true, text: 'Saved. The booking page shows this straight away.' })
      } else {
        setCompareMsg({ ok: false, text: r.message || 'Could not save.' })
      }
    } catch {
      setCompareMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setCompareSaving(false)
    }
  }

  const tabs = [
    { id: 'profile' as const, name: 'Profile', icon: UserIcon },
    { id: 'site' as const, name: 'Site Settings', icon: GlobeAltIcon },
    { id: 'uploads' as const, name: 'Uploads', icon: ArrowUpTrayIcon },
    { id: 'security' as const, name: 'Security', icon: ShieldCheckIcon },
    { id: 'email' as const, name: 'Email (SMTP)', icon: EnvelopeIcon },
    // What the site sends, as opposed to how it sends it.
    { id: 'emails' as const, name: 'Emails', icon: EnvelopeIcon },
    // How late a guest may ask the desk for something. Its own tab rather
    // than a corner of Site Settings: it is the one place three different
    // rules are set, and it changes what the guest's page offers.
    { id: 'booking-policy' as const, name: 'Booking Policy', icon: CalendarDaysIcon },
    // The two half-finished modules on a guest's own booking page.
    // Beside Booking Policy for the same reason that one is here: both
    // decide what the guest's page offers, not what anything costs.
    { id: 'guest-features' as const, name: 'Guest Page', icon: DevicePhoneMobileIcon },
    // What search engines are told: the verification tokens, the analytics
    // ids, and the sitemap that keeps itself. Here rather than under Site
    // Settings because none of it is about how the site looks, and all of it
    // is pasted from somebody else's dashboard.
    { id: 'seo' as const, name: 'SEO & Analytics', icon: MagnifyingGlassIcon },
    // What a cancellation costs, and what a no-show costs. Beside Booking
    // Policy because they read as one subject, and apart from it because
    // they are not: that one decides what a guest may ask for, this one
    // decides what it costs them. The hotel's written terms are the
    // defaults; the figures are editable because terms move by season.
    { id: 'cancellation' as const, name: 'Cancellation Charges', icon: BanknotesIcon },
    // The travel sites the booking page compares prices against. Beside
    // Booking Policy because both change what the guest is shown, not what
    // anything costs.
    // Its own tab rather than a line under Security: it is the only setting
    // that deletes a guest's data for good, and it deserves to be read before
    // it is switched on rather than found by somebody changing a password.
    { id: 'passports' as const, name: 'Guest Passports', icon: IdentificationIcon },
    { id: 'rate-compare' as const, name: 'Price Comparison', icon: ScaleIcon },
    { id: 'auth-pages' as const, name: 'Login & Signup', icon: UserIcon },
    { id: 'partner-api' as const, name: 'Partner API', icon: KeyIcon },
    // The card gateway. Above RateTiger because a payment that does not work
    // is a booking that never happens, while RateTiger is what happens after.
    { id: 'payments' as const, name: 'Payments', icon: CreditCardIcon },
    // Its own tab, beside the settings rather than inside them, for the
    // same reason as the RateTiger log: the settings are filled in once and
    // left, while this is opened in a hurry when somebody says they were
    // charged and the booking says otherwise.
    { id: 'payment-logs' as const, name: 'Payment Logs', icon: DocumentTextIcon },
    { id: 'ratetiger' as const, name: 'RateTiger', icon: PaperAirplaneIcon },
    // Its own tab rather than a section under RateTiger: the settings there
    // are filled in once and left, while this is read whenever a rate looks
    // wrong, and it was buried under a form nobody scrolls past.
    { id: 'ratetiger-logs' as const, name: 'RateTiger Logs', icon: DocumentTextIcon },
  ]

  const inp = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500'

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (loadError) return (
    <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{loadError}</div>
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-500">Manage your account, security, and email configuration.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Tab nav */}
        <nav className="lg:w-52 flex lg:flex-col gap-1">
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors w-full text-left ${
                activeTab === tab.id ? 'bg-primary-50 text-primary-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <tab.icon className="h-4 w-4 shrink-0" />
              {tab.name}
            </button>
          ))}
        </nav>

        <div className="flex-1 space-y-5">
          {/* Account info card */}
          {user && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 text-xl font-bold shrink-0">
                {(user.fullName || user.email).charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-base font-semibold text-gray-900">{user.fullName || '—'}</p>
                <p className="text-sm text-gray-500">{user.email}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircleIcon className="h-3 w-3" /> {user.status}
                  </span>
                  <span className="text-xs text-gray-400 uppercase tracking-wide">{user.role}</span>
                </div>
              </div>
            </div>
          )}

          {/* Profile tab */}
          {activeTab === 'profile' && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-800">Edit Profile</h2>
              </div>
              <form onSubmit={handleProfileSave} className="p-6 space-y-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label>
                  <input type="text" required value={fullName} onChange={e => setFullName(e.target.value)} className={inp} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Email Address</label>
                  <input type="email" required value={email} onChange={e => setEmail(e.target.value)} className={inp} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Role</label>
                  <input type="text" value={user?.role || ''} disabled className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-gray-50 text-gray-400 cursor-not-allowed" />
                </div>
                {profileMsg && (
                  <div className={`rounded-lg px-4 py-2.5 text-sm ${profileMsg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                    {profileMsg.text}
                  </div>
                )}
                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={profileSaving} className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
                    {profileSaving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Uploads tab — how large a picture or a video may be. */}
          {activeTab === 'uploads' && (
            <form onSubmit={handleLimitsSave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Upload Limits</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  The largest file the panel will accept. These used to be fixed and needed a
                  developer to change.
                </p>
              </div>

              {limitsMsg && (
                <div className={`rounded-lg border px-4 py-3 text-sm ${limitsMsg.ok
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {limitsMsg.text}
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="rounded-xl border border-gray-200 p-4">
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700" htmlFor="limitImage">
                    <PhotoIcon className="h-4 w-4 text-gray-400" /> Pictures
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      id="limitImage"
                      type="number"
                      min={1}
                      max={limitsMax}
                      value={limits.image}
                      onChange={(e) => editLimit('image', e.target.value)}
                      className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-500">MB</span>
                  </div>
                  <p className="mt-2 text-xs text-gray-400">
                    JPG, PNG, WebP, GIF and AVIF. A photograph straight off a camera is often
                    8&ndash;12 MB.
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200 p-4">
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700" htmlFor="limitVideo">
                    <VideoCameraIcon className="h-4 w-4 text-gray-400" /> Videos
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      id="limitVideo"
                      type="number"
                      min={1}
                      max={limitsMax}
                      value={limits.video}
                      onChange={(e) => editLimit('video', e.target.value)}
                      className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-500">MB</span>
                  </div>
                  <p className="mt-2 text-xs text-gray-400">
                    MP4, WebM, Ogg and MOV. A background video is decoration &mdash; the larger it
                    is, the longer a guest waits before the page settles.
                  </p>
                </div>
              </div>

              {/* ── Picture quality ─────────────────────────────────────
                  Two numbers, not one. "Compression percentage" cannot be
                  set: how much a given picture saves at a given quality
                  depends entirely on what is in it -- a flat graphic saves
                  far more than a sandstorm. Quality is the part that can be
                  asked for, and size is the part that decides whether the
                  site has to stretch the picture to fill a hero. */}
              <div className="rounded-xl border border-gray-200 p-4">
                <p className="text-sm font-medium text-gray-700">Picture quality</p>
                <p className="mt-0.5 text-xs text-gray-400">
                  Applied to every picture as it is uploaded, in the browser and again on the
                  server. Pictures already on the site are not touched.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <div className="flex items-baseline justify-between">
                      <label className="text-sm text-gray-700" htmlFor="limitQuality">Quality</label>
                      <span className="font-mono text-sm text-gray-900">{limits.quality}</span>
                    </div>
                    <input
                      id="limitQuality"
                      type="range"
                      min={qualityRange.min}
                      max={qualityRange.max}
                      step={1}
                      value={limits.quality}
                      onChange={(e) => editLimit('quality', e.target.value)}
                      className="mt-2 h-1.5 w-full cursor-pointer accent-primary-600"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                      <span>{qualityRange.min} · smallest files</span>
                      <span>{qualityRange.max} · sharpest</span>
                    </div>
                    <p className="mt-2 text-xs text-gray-400">
                      {qualityRange.default} is the default and is hard to tell from the original on
                      a photograph. Below about 70 the sky and other smooth areas start to band;
                      above 90 the files grow quickly for very little you can see.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between">
                      <label className="text-sm text-gray-700" htmlFor="limitEdge">Largest side kept</label>
                      <span className="font-mono text-sm text-gray-900">{limits.maxEdge}px</span>
                    </div>
                    <input
                      id="limitEdge"
                      type="range"
                      min={edgeRange.min}
                      max={edgeRange.max}
                      step={64}
                      value={limits.maxEdge}
                      onChange={(e) => editLimit('maxEdge', e.target.value)}
                      className="mt-2 h-1.5 w-full cursor-pointer accent-primary-600"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                      <span>{edgeRange.min}px</span>
                      <span>{edgeRange.max}px</span>
                    </div>
                    <p className="mt-2 text-xs text-gray-400">
                      A picture larger than this is scaled down to it; a smaller one is never
                      enlarged. {edgeRange.default}px covers a full-width hero on a retina screen,
                      which is the largest thing the site draws.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <p className="font-medium">The most that can be set is {limitsMax} MB.</p>
                <p className="mt-1 text-xs">
                  The server in front of the API refuses anything over 200 MB before the upload
                  ever reaches us, and nothing here could explain that failure &mdash; so a larger
                  number is brought back into range when you save. Raising it further is a change
                  to the server itself.
                </p>
              </div>

              <button
                type="submit"
                disabled={limitsSaving || !limitsDirty}
                className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
              >
                {limitsSaving ? 'Saving…' : 'Save Upload Settings'}
              </button>
            </form>
          )}

          {/* Security tab */}
          {/* Site Settings tab — the name, logo and favicon the public site
              uses. The logo used to be a link to a WordPress install on a
              different site, which nobody here could change. */}
          {activeTab === 'site' && (
            <form onSubmit={handleSiteSave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Site Settings</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  The name, logo and tab icon used across the public website.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Site Name</label>
                  <input className={inp} value={site.siteName} placeholder="Luxotel"
                    onChange={e => setSite(p => ({ ...p, siteName: e.target.value }))} />
                  <p className="mt-1 text-xs text-gray-400">Shown as the browser tab title.</p>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Tagline</label>
                  <input className={inp} value={site.siteTagline} placeholder="Luxury hotel experience"
                    onChange={e => setSite(p => ({ ...p, siteTagline: e.target.value }))} />
                  <p className="mt-1 text-xs text-gray-400">Used as the site description.</p>
                </div>
              </div>

              {/* Where the two links beside the guest's tick point. They were
                  buttons that went nowhere, so a guest agreed to terms they
                  could not open. */}
              <div className="rounded-xl border border-gray-200 p-4">
                <h3 className="text-sm font-medium text-gray-900">Terms &amp; Privacy</h3>
                <p className="mt-0.5 text-xs text-gray-500">
                  Where the two links go — beside &ldquo;I agree to the…&rdquo; on the payment
                  step, and on the sign-up form. A page on this site
                  (<code className="text-gray-600">/privacy-policy</code>) or a full
                  address (<code className="text-gray-600">https://…</code>). Leave a box
                  empty to go back to the built-in link.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Terms and Conditions
                    </label>
                    <input className={inp} value={site.termsUrl} placeholder="/terms-and-conditions"
                      onChange={e => setSite(p => ({ ...p, termsUrl: e.target.value }))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Privacy Policy
                    </label>
                    <input className={inp} value={site.privacyUrl} placeholder="/privacy-policy"
                      onChange={e => setSite(p => ({ ...p, privacyUrl: e.target.value }))} />
                  </div>
                </div>
                <p className="mt-2 text-xs text-gray-400">
                  Pages are written under Pages. A link the server does not recognise as a
                  path or a web address is ignored and the built-in one kept.
                </p>

                {/* Terms per hotel. The properties on this site are separate
                    businesses with terms of their own, so the link beside the
                    guest's tick has to follow the hotel they are booking
                    rather than the site. A hotel with no row keeps the
                    site-wide link above, which is how every hotel behaved
                    before this list existed. */}
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <h4 className="text-sm font-medium text-gray-900">Terms for one hotel</h4>
                  <p className="mt-0.5 text-xs text-gray-500">
                    On the payment step the guest sees the terms of the hotel they are
                    booking. Add a row per hotel that has its own; any hotel left out of
                    the list uses the Terms and Conditions box above.
                  </p>

                  <div className="mt-3 space-y-2">
                    {(site.termsByHotel || []).map((row, i) => (
                      <div key={i} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <select
                          className={`${inp} sm:w-64`}
                          value={row.hotelId}
                          onChange={e => setHotelTerms(i, { hotelId: e.target.value })}
                        >
                          <option value="">Choose a hotel…</option>
                          {siteHotels
                            // A hotel already on the list is not offered again:
                            // two rows for one hotel and the answer depends on
                            // which was read first.
                            .filter(h => h.id === row.hotelId
                              || !(site.termsByHotel || []).some(r => r.hotelId === h.id))
                            .map(h => (
                              <option key={h.id} value={h.id}>{h.name}</option>
                            ))}
                        </select>
                        <input
                          className={inp}
                          value={row.url}
                          placeholder="/terms-petra-panorama"
                          onChange={e => setHotelTerms(i, { url: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => removeHotelTerms(i)}
                          title="Remove this hotel"
                          className="inline-flex items-center justify-center rounded-lg border border-gray-200 px-3 py-2 text-gray-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={addHotelTerms}
                    className="mt-3 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    + Add a hotel
                  </button>
                  <p className="mt-2 text-xs text-gray-400">
                    A row with no hotel chosen, or with no address in it, is dropped when
                    you save — that hotel goes back to the site-wide terms.
                  </p>
                </div>
              </div>

              {/* Logo */}
              <div className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  {/* Drawn at the size it will be on the site, on the dark bar
                      it will sit on — guessing a number and then loading the
                      site to look is the part worth removing. */}
                  <div className="flex min-h-[80px] w-56 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-900 p-3">
                    {site.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getApiAssetUrl(site.logo)}
                        alt="Site logo"
                        className="w-auto max-w-full object-contain"
                        style={{ height: site.logoHeight }}
                      />
                    ) : (
                      <PhotoIcon className="h-8 w-8 text-gray-600" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-700">Logo</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      Shown in the middle of the header on every page. A wide PNG with a transparent
                      background works best — it sits on a dark bar, which is why the preview is dark.
                    </p>

                    <div className="mt-3 flex items-center gap-3">
                      <label className="shrink-0 text-xs font-medium text-gray-600" htmlFor="logoHeight">Size</label>
                      <input
                        id="logoHeight"
                        type="range"
                        min={24}
                        max={140}
                        step={1}
                        value={site.logoHeight}
                        onChange={e => setSite(p => ({ ...p, logoHeight: Number(e.target.value) }))}
                        className="h-1.5 flex-1 cursor-pointer accent-primary-600"
                      />
                      <span className="w-14 shrink-0 text-right font-mono text-xs text-gray-500">{site.logoHeight}px</span>
                    </div>
                    <p className="mt-1 text-xs text-gray-400">
                      Its height on a wide screen. Phones scale down from this on their own, so there is no
                      second number to fill in.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                        {siteUploading === 'logo' ? 'Uploading…' : site.logo ? 'Replace' : 'Upload'}
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadSiteImage('logo', f) }} />
                      </label>
                      <button type="button" onClick={() => setPickingSite('logo')}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                        Choose from gallery
                      </button>
                      {site.logo && (
                        <button type="button" onClick={() => setSite(p => ({ ...p, logo: '' }))}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100">
                          <TrashIcon className="h-3.5 w-3.5" /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Favicon */}
              <div className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white p-2">
                    {site.favicon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={getApiAssetUrl(site.favicon)} alt="Favicon" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <PhotoIcon className="h-6 w-6 text-gray-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-700">Favicon</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      The small icon on the browser tab. A square PNG, 64×64 or larger.
                      {' '}<strong>.ico and .svg are not accepted</strong> — an SVG can carry a script,
                      so nothing here serves one. A PNG works in every current browser.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                        {siteUploading === 'favicon' ? 'Uploading…' : site.favicon ? 'Replace' : 'Upload'}
                        <input type="file" accept="image/png,image/webp" className="hidden"
                          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadSiteImage('favicon', f) }} />
                      </label>
                      <button type="button" onClick={() => setPickingSite('favicon')}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                        Choose from gallery
                      </button>
                      {site.favicon && (
                        <button type="button" onClick={() => setSite(p => ({ ...p, favicon: '' }))}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100">
                          <TrashIcon className="h-3.5 w-3.5" /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {pickingSite && (
                <MediaPicker
                  kind="image"
                  onPick={(url) => setSite(p => ({ ...p, [pickingSite]: url }))}
                  onClose={() => setPickingSite(null)}
                />
              )}

              {siteMsg && (
                <p className={`text-sm ${siteMsg.ok ? 'text-green-600' : 'text-red-600'}`}>{siteMsg.text}</p>
              )}

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-sm font-medium text-gray-700">Your account</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  Your own name and sign-in email are under <strong>Profile</strong>, and your password
                  under <strong>Security</strong>. They belong to you rather than to the site, which is
                  why they are not on this tab.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setActiveTab('profile')}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100">
                    Name &amp; email
                  </button>
                  <button type="button" onClick={() => setActiveTab('security')}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100">
                    Change password
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button type="submit" disabled={siteSaving}
                  className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
                  {siteSaving ? 'Saving…' : 'Save Site Settings'}
                </button>
                <p className="text-xs text-gray-400">
                  Leaving the logo empty keeps the built-in one.
                </p>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-800">Change Password</h2>
              </div>
              <form onSubmit={handlePasswordSave} className="p-6 space-y-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Current Password</label>
                  <input type="password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} autoComplete="current-password" className={inp} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">New Password</label>
                  <input type="password" required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} autoComplete="new-password" className={inp} />
                  <p className="mt-1 text-xs text-gray-400">At least 8 characters, with a letter and a number.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Confirm New Password</label>
                  <input type="password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" className={inp} />
                </div>
                {pwMsg && (
                  <div className={`rounded-lg px-4 py-2.5 text-sm ${pwMsg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                    {pwMsg.text}
                  </div>
                )}
                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={pwSaving} className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
                    {pwSaving ? 'Changing…' : 'Change Password'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Email / SMTP tab */}
          {activeTab === 'emails' && <EmailDesigner />}

          {/* Booking Policy tab — how late a guest may ask the desk for
              something about a booking they already have. */}
          {activeTab === 'guest-features' && (
            <form onSubmit={handleFeaturesSave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Guest Page</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  Two things a guest can do from their own booking page. Switch one off while it is
                  being finished and it comes off their page completely &mdash; the emails that point at
                  it stop going out, and the page behind it stops accepting anything. Nothing already
                  sent or already done is deleted; it is simply not offered.
                </p>
              </div>

              {featuresMsg && (
                <div className={`rounded-lg border px-4 py-3 text-sm ${featuresMsg.ok
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {featuresMsg.text}
                </div>
              )}

              <div className="space-y-4">
                {([
                  [
                    'onlineCheckIn',
                    'Online check-in and check-out',
                    'The "What\u2019s Next?" card on the guest\u2019s booking page, with its Check in online and Check out buttons.',
                    'Off: the card is not shown at all, and the two emails that go with it \u2014 "check in online" the day before arrival, "check out online" on the morning they leave \u2014 are not sent.',
                  ],
                  [
                    'passportUpload',
                    'Passport / ID before arrival',
                    'The Passport / ID card, where a guest sends a document for each adult travelling ahead of their stay.',
                    'Off: the card is not shown, the email asking for the documents is not sent, and nothing new can be uploaded. Documents already sent stay where they are and are still readable from the booking.',
                  ],
                ] as const).map(([key, label, what, note]) => (
                  <div key={key} className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-gray-700">{label}</p>
                        <p className="mt-0.5 text-xs text-gray-400">{what}</p>
                      </div>
                      <label className="flex shrink-0 items-center gap-2 text-sm text-gray-600">
                        <input
                          type="checkbox"
                          checked={guestFeatures[key]}
                          onChange={(e) => editFeatures({ [key]: e.target.checked })}
                          className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        />
                        Offer this
                      </label>
                    </div>
                    {!guestFeatures[key] && (
                      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{note}</p>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={!featuresDirty || featuresSaving}
                  className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {featuresSaving ? 'Saving\u2026' : 'Save'}
                </button>
                {featuresDirty && <span className="text-xs text-gray-400">Unsaved changes</span>}
              </div>
            </form>
          )}

          {activeTab === 'seo' && (
            <form onSubmit={handleSeoSave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">SEO &amp; Analytics</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  What search engines are told about this site, and who is allowed to count its
                  visitors. The sitemap builds itself from your hotels, rooms and pages &mdash; add or
                  edit one and it is in there within the hour, with nothing to press here.
                </p>
              </div>

              {seoMsg && (
                <div className={`rounded-lg border px-4 py-3 text-sm ${seoMsg.ok
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {seoMsg.text}
                </div>
              )}

              {/* The address everything else is built on. First, and said
                  plainly, because nothing below it works until it is right. */}
              <div className="rounded-xl border border-gray-200 p-4">
                <label className="block text-sm font-medium text-gray-700">Website address</label>
                <input
                  type="text"
                  value={seo.siteUrl}
                  onChange={(e) => editSeo({ siteUrl: e.target.value })}
                  placeholder="https://www.luxotel.com"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
                <p className="mt-1 text-xs text-gray-400">
                  The address guests actually visit. Everything on this page needs it: the sitemap
                  lists full addresses, robots.txt points at the sitemap, and search engines refuse
                  anything from a different address. Set this first.
                </p>
                {!seo.siteUrl && (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                    Until this is filled in, the sitemap is served empty on purpose &mdash; a sitemap
                    with the wrong address in it is worse than none.
                  </p>
                )}
              </div>

              {/* Verification */}
              <div className="rounded-xl border border-gray-200 p-4 space-y-4">
                <div>
                  <p className="text-sm font-medium text-gray-700">Verify this site</p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    Each search engine gives you a short code to prove the site is yours. Paste the
                    code &mdash; or the whole &lt;meta&gt; tag, it is unpicked for you &mdash; save, then press
                    Verify in their dashboard.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">Google Search Console</label>
                  <input
                    type="text"
                    value={seo.googleVerification}
                    onChange={(e) => editSeo({ googleVerification: e.target.value })}
                    placeholder="google-site-verification code"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                  <p className="mt-1 text-xs text-gray-400">
                    Search Console &rarr; Settings &rarr; Ownership verification &rarr; HTML tag.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">Bing Webmaster Tools</label>
                  <input
                    type="text"
                    value={seo.bingVerification}
                    onChange={(e) => editSeo({ bingVerification: e.target.value })}
                    placeholder="msvalidate.01 code"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">Other verification tags</label>
                  <textarea
                    rows={3}
                    value={seo.extraHeadTags}
                    onChange={(e) => editSeo({ extraHeadTags: e.target.value })}
                    placeholder={'<meta name="yandex-verification" content="..." />'}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                  <p className="mt-1 text-xs text-gray-400">
                    One per line &mdash; Yandex, Pinterest, a domain check for an ad account. Only
                    &lt;meta&gt; tags are used from here; anything else is ignored, which is deliberate.
                  </p>
                </div>
              </div>

              {/* Analytics */}
              <div className="rounded-xl border border-gray-200 p-4 space-y-4">
                <div>
                  <p className="text-sm font-medium text-gray-700">Analytics</p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    Fill in either, or both. Nothing is loaded for a visitor until they have accepted
                    Analytics cookies on the banner &mdash; so your numbers will be lower than the real
                    traffic, and that is the law in the UK and the EU rather than a setting.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Google Analytics (GA4)</label>
                    <input
                      type="text"
                      value={seo.ga4Id}
                      onChange={(e) => editSeo({ ga4Id: e.target.value })}
                      placeholder="G-XXXXXXXXXX"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    />
                    <p className="mt-1 text-xs text-gray-400">Admin &rarr; Data streams &rarr; Measurement ID.</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Google Tag Manager</label>
                    <input
                      type="text"
                      value={seo.gtmId}
                      onChange={(e) => editSeo({ gtmId: e.target.value })}
                      placeholder="GTM-XXXXXXX"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    />
                    <p className="mt-1 text-xs text-gray-400">Container ID. Everything else goes inside GTM.</p>
                  </div>
                </div>
              </div>

              {/* The sitemap, and telling people about it */}
              <div className="rounded-xl border border-gray-200 p-4 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Sitemap</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      Built from your hotels, their room pages and the pages you make under Pages.
                      Submit the address below once in each search engine; they come back on their own
                      after that.
                    </p>
                  </div>
                  {sitemap && (
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-gray-700">{sitemap.count} addresses</p>
                      {sitemap.newest && (
                        <p className="text-xs text-gray-400">
                          newest change {new Date(sitemap.newest).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {seo.siteUrl && (
                  <div className="rounded-lg bg-gray-50 px-3 py-2 font-mono text-xs text-gray-600">
                    {seo.siteUrl}/sitemap.xml
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700">IndexNow key</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      value={seo.indexNowKey}
                      onChange={(e) => editSeo({ indexNowKey: e.target.value })}
                      placeholder="a long random string"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    />
                    <button
                      type="button"
                      onClick={() => editSeo({
                        indexNowKey: Array.from({ length: 32 }, () =>
                          'abcdef0123456789'[Math.floor(Math.random() * 16)]).join(''),
                      })}
                      className="shrink-0 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
                    >
                      Generate
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-gray-400">
                    With this set, Bing, Yandex and DuckDuckGo are told within minutes whenever you
                    save a page or a hotel, instead of waiting for them to come and look. Google does
                    not take part; it reads the sitemap. Any random string will do &mdash; press Generate.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleIndexNow}
                  disabled={pinging || !seo.indexNowKey || !seo.siteUrl || seoDirty}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {pinging ? 'Sending\u2026' : 'Send every address to IndexNow now'}
                </button>
                {seoDirty && (
                  <p className="text-xs text-gray-400">Save first &mdash; this sends what is stored, not what is typed.</p>
                )}
              </div>

              {/* Indexing switch, last, because it is the dangerous one */}
              <div className="rounded-xl border border-gray-200 p-4">
                <label className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Allow search engines to index this site</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      Leave this on for the live site. Off tells every crawler to stay away from
                      everything, which is for a test copy of the site &mdash; not for this one.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={seo.allowIndexing}
                    onChange={(e) => editSeo({ allowIndexing: e.target.checked })}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                </label>
                {!seo.allowIndexing && (
                  <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                    Off: the site is asking to be left out of Google and Bing entirely, and the
                    sitemap is served empty. Pages already indexed will drop out over the following
                    weeks.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={!seoDirty || seoSaving}
                  className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {seoSaving ? 'Saving\u2026' : 'Save'}
                </button>
                {seoDirty && <span className="text-xs text-gray-400">Unsaved changes</span>}
              </div>
            </form>
          )}

          {activeTab === 'booking-policy' && (
            <form onSubmit={handlePolicySave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Booking Policy</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  How late a guest may ask the reservations desk to cancel, move or rename a booking from
                  their own booking page. Nothing here changes a booking by itself &mdash; it decides what
                  the guest is offered, and what reaches your desk.
                </p>
              </div>

              {policyMsg && (
                <div className={`rounded-lg border px-4 py-3 text-sm ${policyMsg.ok
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {policyMsg.text}
                </div>
              )}

              {/* Which property these terms belong to.
                *
                * The site-wide entry is the default every property inherits;
                * picking a hotel edits that one alone. Both policies became
                * the property's on 2026-12-24 -- a beach resort and a city
                * hotel do not cancel on the same terms -- and the site-wide
                * one is what a property with nothing of its own still uses,
                * so nothing moved for anybody on the day it arrived. */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <label className="block text-sm font-medium text-gray-700">Applies to</label>
                <select
                  value={policyHotelId}
                  onChange={(e) => setPolicyHotelId(e.target.value)}
                  className="mt-2 w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A56D35] focus:outline-none"
                >
                  <option value="">Every property &mdash; the site-wide default</option>
                  {siteHotels.map(h => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
                {policyHotelId ? (
                  <label className="mt-3 flex items-start gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-gray-300"
                      checked={!policyOwn}
                      onChange={(e) => {
                        if (e.target.checked) { setPolicy(policySite); setPolicyOwn(false) }
                        else setPolicyOwn(true)
                        setPolicyDirty(true)
                      }}
                    />
                    <span>
                      Use the site-wide settings for this property.
                      <span className="mt-0.5 block text-xs text-gray-400">
                        Leave this ticked and the property follows whatever the site-wide screen says, now and
                        whenever it changes. Untick it, or simply change a figure below, and this property keeps
                        its own.
                      </span>
                    </span>
                  </label>
                ) : (
                  <p className="mt-2 text-xs text-gray-400">
                    This is what a property uses until it is given terms of its own.
                  </p>
                )}
              </div>


              <div className="space-y-4">
                {([
                  ['cancel', 'Cancel booking', 'The guest asks you to cancel the whole booking.'],
                  ['dates', 'Change dates', 'The guest asks for a different arrival date or a different number of nights.'],
                  ['name', 'Change guest name', 'The guest asks for the booking to be in somebody else\u2019s name.'],
                ] as const).map(([kind, label, note]) => (
                  <div key={kind} className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-gray-700">{label}</p>
                        <p className="mt-0.5 text-xs text-gray-400">{note}</p>
                      </div>
                      <label className="flex shrink-0 items-center gap-2 text-sm text-gray-600">
                        <input
                          type="checkbox"
                          checked={policy[kind].on}
                          onChange={(e) => editPolicy(kind, { on: e.target.checked })}
                          className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        />
                        Offer this
                      </label>
                    </div>

                    <div className={`mt-3 flex items-center gap-2 ${policy[kind].on ? '' : 'opacity-40'}`}>
                      <span className="text-sm text-gray-500">Closes</span>
                      <input
                        type="number"
                        min={0}
                        max={policyMax}
                        disabled={!policy[kind].on}
                        value={policy[kind].days}
                        onChange={(e) => {
                          const n = Number(e.target.value)
                          editPolicy(kind, { days: Number.isFinite(n) ? n : policy[kind].days })
                        }}
                        className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
                      />
                      <span className="text-sm text-gray-500">days before arrival</span>
                    </div>

                    <p className="mt-2 text-xs text-gray-400">
                      {policy[kind].on
                        ? policy[kind].days === 0
                          ? 'No day limit \u2014 the guest can ask up to the property\u2019s check-in time on the day they arrive. After that the option is shown closed, with a note to call the property.'
                          : `The guest can ask up to the end of the day ${policy[kind].days} day${policy[kind].days === 1 ? '' : 's'} before they arrive. After that the option is shown closed, with a note to call the property.`
                        : 'Not offered. The guest is told to contact the property directly.'}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                <p className="font-medium">Days are counted on the property&rsquo;s own calendar.</p>
                <p className="mt-1 text-xs">
                  Three days before arrival means three days where the hotel is, not three here &mdash; the
                  same as the timed emails. A guest who has already checked in is offered none of the three,
                  whatever is set above. Zero is the one day that does not run to midnight: it closes when
                  the room is ready, at the check-in time set on the hotel.
                </p>
              </div>

              <button
                type="submit"
                disabled={policySaving || !policyDirty}
                className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
              >
                {policySaving ? 'Saving…' : 'Save Policy'}
              </button>
            </form>
          )}

          {activeTab === 'cancellation' && (
            <form onSubmit={handleChargesSave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Cancellation Charges</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  What a cancellation costs, and what a guest who never arrives costs. This is about money
                  &mdash; Booking Policy, above, is only about how late a guest may still <em>ask</em>.
                  Charges apply to the flexible &ldquo;Pay at the hotel&rdquo; rate, which is the one that
                  leaves a hold on the card.
                </p>
              </div>

              {chargesMsg && (
                <div className={`rounded-lg border px-4 py-3 text-sm ${chargesMsg.ok
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {chargesMsg.text}
                </div>
              )}

              {/* Which property these terms belong to.
                *
                * The site-wide entry is the default every property inherits;
                * picking a hotel edits that one alone. Both policies became
                * the property's on 2026-12-24 -- a beach resort and a city
                * hotel do not cancel on the same terms -- and the site-wide
                * one is what a property with nothing of its own still uses,
                * so nothing moved for anybody on the day it arrived. */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <label className="block text-sm font-medium text-gray-700">Applies to</label>
                <select
                  value={chargesHotelId}
                  onChange={(e) => setChargesHotelId(e.target.value)}
                  className="mt-2 w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A56D35] focus:outline-none"
                >
                  <option value="">Every property &mdash; the site-wide default</option>
                  {siteHotels.map(h => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
                {chargesHotelId ? (
                  <label className="mt-3 flex items-start gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-gray-300"
                      checked={!chargesOwn}
                      onChange={(e) => {
                        if (e.target.checked) { setCharges(chargesSite); setChargesOwn(false) }
                        else setChargesOwn(true)
                        setChargesDirty(true)
                      }}
                    />
                    <span>
                      Use the site-wide settings for this property.
                      <span className="mt-0.5 block text-xs text-gray-400">
                        Leave this ticked and the property follows whatever the site-wide screen says, now and
                        whenever it changes. Untick it, or simply change a figure below, and this property keeps
                        its own.
                      </span>
                    </span>
                  </label>
                ) : (
                  <p className="mt-2 text-xs text-gray-400">
                    This is what a property uses until it is given terms of its own.
                  </p>
                )}
              </div>


              <div className="rounded-xl border border-gray-200 p-4">
                <div className="flex items-start justify-between gap-4">
                  <span>
                    <span className="block text-sm font-medium text-gray-700">Charge for late cancellations</span>
                    <span className="mt-0.5 block text-xs text-gray-400">
                      Switched off, every cancellation is free and the whole hold goes back to the guest.
                    </span>
                  </span>
                  <Toggle
                    checked={charges.on}
                    onChange={(v) => editCharges({ on: v })}
                    label="Charge for late cancellations"
                  />
                </div>
              </div>

              <div className={`space-y-4 ${charges.on ? '' : 'opacity-40 pointer-events-none'}`}>
                <div className="rounded-xl border border-gray-200 p-4">
                  <p className="text-sm font-medium text-gray-700">Free cancellation</p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    Nothing is charged while the property&rsquo;s clock is still before its check-in time
                    on this day.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-sm text-gray-500">Free until</span>
                    <input
                      type="number" min={0} max={365}
                      value={charges.freeDays}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        editCharges({ freeDays: Number.isFinite(n) ? n : charges.freeDays })
                      }}
                      className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-500">days before arrival</span>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-200 p-4">
                  <p className="text-sm font-medium text-gray-700">Closer than that</p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    A share of the first night, taken off the hold. Whatever is not taken is released in
                    the same breath.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      type="number" min={0} max={100}
                      value={charges.midPercent}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        editCharges({ midPercent: Number.isFinite(n) ? n : charges.midPercent })
                      }}
                      className="w-20 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-500">% of the first night, until</span>
                    <input
                      type="number" min={0} max={365}
                      value={charges.midDays}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        editCharges({ midDays: Number.isFinite(n) ? n : charges.midDays })
                      }}
                      className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-500">days before arrival</span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                    <span className="text-sm text-gray-500">After that</span>
                    <input
                      type="number" min={0} max={100}
                      value={charges.latePercent}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        editCharges({ latePercent: Number.isFinite(n) ? n : charges.latePercent })
                      }}
                      className="w-20 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-500">% of the first night</span>
                  </div>

                  {charges.midDays > charges.freeDays && (
                    <p className="mt-2 text-xs text-amber-600">
                      The reduced charge has to begin after the free window ends. Saving will pull this
                      back to {charges.freeDays} days.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-gray-700">Guest never arrives</p>
                      <p className="mt-0.5 text-xs text-gray-400">
                        The night audit. A Pay at Hotel booking whose guest has not checked in by this
                        hour on the arrival day is cancelled and charged. Prepaid bookings are never
                        touched by it.
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-2 text-sm text-gray-600">
                      <Toggle
                        checked={charges.noShowOn}
                        onChange={(v) => editCharges({ noShowOn: v })}
                        label="Cancel and charge a guest who never arrives"
                      />
                      Do this
                    </span>
                  </div>

                  <div className={`mt-3 flex flex-wrap items-center gap-2 ${charges.noShowOn ? '' : 'opacity-40'}`}>
                    <span className="text-sm text-gray-500">Not checked in by</span>
                    <select
                      disabled={!charges.noShowOn}
                      value={charges.noShowNextDay ? 'next' : 'same'}
                      onChange={(e) => editCharges({ noShowNextDay: e.target.value === 'next' })}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
                    >
                      <option value="next">the next morning at</option>
                      <option value="same">the arrival night at</option>
                    </select>
                    <input
                      type="time"
                      disabled={!charges.noShowOn}
                      value={charges.noShowTime}
                      onChange={(e) => editCharges({ noShowTime: e.target.value })}
                      className="w-32 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
                    />
                    <span className="text-sm text-gray-500">&rarr; charge</span>
                    <input
                      type="number" min={0} max={100}
                      disabled={!charges.noShowOn}
                      value={charges.noShowPercent}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        editCharges({ noShowPercent: Number.isFinite(n) ? n : charges.noShowPercent })
                      }}
                      className="w-20 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
                    />
                    <span className="text-sm text-gray-500">% of the first night</span>
                  </div>

                  <p className="mt-2 text-xs text-gray-400">
                    {charges.noShowNextDay
                      ? `A guest due on the 16th has until ${charges.noShowTime} on the 17th — a late flight, a long drive or a delayed ferry all land after midnight, and the room is empty either way by then.`
                      : `A guest due on the 16th has until ${charges.noShowTime} on the 16th. Anyone arriving after that is treated as a no-show, however good the reason.`}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 p-4">
                <div className="flex items-start justify-between gap-4">
                  <span>
                    <span className="block text-sm font-medium text-gray-700">Prepaid bookings are refundable</span>
                    <span className="mt-0.5 block text-xs text-gray-400">
                      Off, which is what the hotel&rsquo;s terms say: a booking paid in advance is
                      non-refundable. Switched on, a prepaid cancellation is charged by exactly the
                      windows above &mdash; the fee is kept and the rest of what the guest paid is
                      refunded, rather than all or nothing.
                    </span>
                  </span>
                  <Toggle
                    checked={charges.prepaidRefundable}
                    onChange={(v) => editCharges({ prepaidRefundable: v })}
                    label="Prepaid bookings are refundable"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                <p className="font-medium">What the guest is charged, as it stands</p>
                <ul className="mt-1.5 space-y-0.5 text-xs">
                  {charges.on ? (
                    <>
                      <li>
                        More than {charges.freeDays} days out, up to the property&rsquo;s check-in time
                        on that day &mdash; <strong>nothing</strong>, the whole hold is released.
                      </li>
                      <li>
                        From then until {Math.min(charges.midDays, charges.freeDays)} days out &mdash;{' '}
                        <strong>{charges.midPercent}% of the first night</strong>.
                      </li>
                      <li>Closer than that &mdash; <strong>{charges.latePercent}% of the first night</strong>.</li>
                      {charges.noShowOn && (
                        <li>
                          Not checked in by {charges.noShowTime}{' '}
                          {charges.noShowNextDay ? 'the morning after arrival' : 'on the arrival day'} &mdash;
                          cancelled, and <strong>{charges.noShowPercent}% of the first night</strong> taken.
                        </li>
                      )}
                    </>
                  ) : (
                    <li>Nothing. Every cancellation is free and the hold goes back whole.</li>
                  )}
                  <li>
                    Prepaid &mdash;{' '}
                    {charges.prepaidRefundable
                      ? <><strong>the same windows above</strong>, taken out of the refund: the charge is kept and the rest of what they paid goes back.</>
                      : <><strong>non-refundable</strong>, whenever they cancel.</>}
                  </li>
                </ul>
                <p className="mt-2 text-xs">
                  Every hour above is the <strong>property&rsquo;s own clock</strong>, and &ldquo;check-in
                  time&rdquo; is the one set on that hotel &mdash; so a hotel that opens its rooms at two
                  has its deadlines move with it. The charge comes off the hold, which is the first night
                  of every room booked, so it can never be more than that.
                </p>
              </div>

              <button
                type="submit"
                disabled={chargesSaving || !chargesDirty}
                className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
              >
                {chargesSaving ? 'Saving…' : 'Save Charges'}
              </button>
            </form>
          )}

          {activeTab === 'passports' && (
            <form onSubmit={handleRetentionSave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Guest Passports</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  Guests can send their passport ahead of arrival so there is nothing to hand over at the
                  desk. This decides how long the file is kept once the stay is over.
                </p>
              </div>

              {retentionMsg && (
                <div className={`rounded-lg border px-4 py-3 text-sm ${retentionMsg.ok
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {retentionMsg.text}
                </div>
              )}

              <div className="rounded-xl border border-gray-200 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Delete passports after the stay</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      The file is removed from the server for good. The booking still records that the guest
                      sent one and when &mdash; only the image goes.
                    </p>
                  </div>
                  <label className="flex shrink-0 items-center gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={retention.on}
                      onChange={(e) => { setRetention(p => ({ ...p, on: e.target.checked })); setRetentionDirty(true) }}
                      className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    Delete them
                  </label>
                </div>

                <div className={`mt-3 flex items-center gap-2 ${retention.on ? '' : 'opacity-40'}`}>
                  <span className="text-sm text-gray-500">Keep for</span>
                  <input
                    type="number"
                    min={retentionRange.min}
                    max={retentionRange.max}
                    disabled={!retention.on}
                    value={retention.days}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      setRetention(p => ({ ...p, days: Number.isFinite(n) ? n : p.days }))
                      setRetentionDirty(true)
                    }}
                    className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
                  />
                  <span className="text-sm text-gray-500">days after check-out</span>
                </div>

                <p className="mt-2 text-xs text-gray-400">
                  {retention.on
                    ? `A guest who checks out today has their passport deleted in ${retention.days} day${retention.days === 1 ? '' : 's'}. The sweep runs every hour, so it goes within an hour of becoming due.`
                    : 'Nothing is deleted. Every passport ever sent stays on the server until somebody removes it by hand.'}
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p className="font-medium">Why this matters more than the encryption does.</p>
                <p className="mt-1 text-xs">
                  Passport files are encrypted where they sit, which protects a copy that has left the server
                  &mdash; a stolen disk, a backup in the wrong place. It does <strong>not</strong> protect
                  against somebody who gets into the server itself, because the key has to live there for the
                  panel to show you the document. A file that is no longer on the server is the one thing that
                  cannot be taken. Keeping identity documents longer than you need them is also a
                  responsibility in itself.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={retentionSaving || !retentionDirty}
                  className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
                >
                  {retentionSaving ? 'Saving…' : 'Save'}
                </button>

                <button
                  type="button"
                  onClick={handleRetentionRun}
                  disabled={retentionRunning || !retention.on || retentionDirty}
                  title={retentionDirty ? 'Save first' : !retention.on ? 'Switch deletion on first' : undefined}
                  className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  {retentionRunning ? 'Running…' : 'Run the clean-up now'}
                </button>
                <span className="text-xs text-gray-400">
                  Runs by itself every hour. This button is for seeing it work without waiting.
                </span>
              </div>
            </form>
          )}

          {activeTab === 'rate-compare' && (
            <form onSubmit={handleCompareSave} className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Price Comparison</h2>
                <p className="mt-0.5 text-sm text-gray-500">
                  The travel sites named in the &ldquo;Instant Savings&rdquo; banner on the booking page,
                  each shown with the nightly rate you publish to them, next to the lower Luxotel one.
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Logos can be chosen from the media library or uploaded. This is the one place an
                  SVG is accepted &mdash; a logo stays sharp at any size as a vector. One height applies
                  to the whole row, so the logos line up however different their shapes are.
                </p>
              </div>

              {compareMsg && (
                <div className={`rounded-lg border px-4 py-3 text-sm ${compareMsg.ok
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'}`}>
                  {compareMsg.text}
                </div>
              )}

              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={compare.on}
                  onChange={(e) => { setCompare(p => ({ ...p, on: e.target.checked })); setCompareDirty(true) }}
                  className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                Show this comparison on the booking page
              </label>

              <div className={`flex items-center gap-3 ${compare.on ? '' : 'opacity-40'}`}>
                <label className="shrink-0 text-xs font-medium text-gray-600" htmlFor="compareLogoHeight">
                  Logo size
                </label>
                <input
                  id="compareLogoHeight"
                  type="range"
                  min={compareHeightRange.min}
                  max={compareHeightRange.max}
                  step={1}
                  disabled={!compare.on}
                  value={compare.logoHeight}
                  onChange={e => { setCompare(p => ({ ...p, logoHeight: Number(e.target.value) })); setCompareDirty(true) }}
                  className="h-1.5 max-w-xs flex-1 cursor-pointer accent-primary-600"
                />
                <span className="w-14 shrink-0 text-right font-mono text-xs text-gray-500">{compare.logoHeight}px</span>
                {compare.logoHeight !== compareHeightRange.default && (
                  <button
                    type="button"
                    onClick={() => { setCompare(p => ({ ...p, logoHeight: compareHeightRange.default })); setCompareDirty(true) }}
                    className="shrink-0 text-xs text-gray-400 underline hover:text-gray-600"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className={`space-y-3 ${compare.on ? '' : 'opacity-40'}`}>
                {compare.items.map((item, i) => (
                  <div key={i} className="flex items-center gap-4 rounded-xl border border-gray-200 p-4">
                    <div className="flex h-14 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                      {item.logo ? (
                        /* Drawn at the height it will have on the booking page,
                           so the slider below is judged against the real thing
                           rather than a number. */
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={getApiAssetUrl(item.logo)}
                          alt={item.name}
                          className="w-auto max-w-[104px] object-contain"
                          style={{ height: compare.logoHeight }}
                        />
                      ) : (
                        <span className="px-2 text-center text-[11px] leading-tight text-gray-400">No logo &mdash; the name is shown</span>
                      )}
                    </div>

                    <input
                      type="text"
                      value={item.name}
                      maxLength={40}
                      disabled={!compare.on}
                      placeholder="Site name, e.g. Booking.com"
                      onChange={(e) => editCompareItem(i, { name: e.target.value })}
                      className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50"
                    />

                    <button
                      type="button"
                      disabled={!compare.on}
                      onClick={() => setComparePicking(i)}
                      className="shrink-0 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                      {item.logo ? 'Replace' : 'Choose logo'}
                    </button>

                    {item.logo && (
                      <button
                        type="button"
                        onClick={() => editCompareItem(i, { logo: '' })}
                        className="shrink-0 rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-500 hover:bg-gray-50"
                      >
                        Clear logo
                      </button>
                    )}

                    <button
                      type="button"
                      title="Remove this site"
                      onClick={() => { setCompare(p => ({ ...p, items: p.items.filter((_, j) => j !== i) })); setCompareDirty(true) }}
                      className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                {compare.items.length === 0 && (
                  <p className="rounded-xl border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-400">
                    No sites listed &mdash; the banner shows its heading only.
                  </p>
                )}

                {compare.items.length < compareMax && (
                  <button
                    type="button"
                    onClick={() => { setCompare(p => ({ ...p, items: [...p.items, { name: '', logo: '' }] })); setCompareDirty(true) }}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    + Add a site
                  </button>
                )}
              </div>

              {comparePicking !== null && (
                <MediaPicker
                  kind="image"
                  // The one field in the panel that takes a vector: a company
                  // logo is drawn as one everywhere it comes from, and stays
                  // sharp at any size. Accepted nowhere else.
                  allowSvg
                  onPick={(url) => {
                    editCompareItem(comparePicking, { logo: url })
                    setCompareMsg({ ok: true, text: 'Logo chosen. Click Save to put it on the booking page.' })
                  }}
                  onClose={() => setComparePicking(null)}
                />
              )}

              <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                <p className="font-medium">You are not typing any prices here.</p>
                <p className="mt-1 text-xs">
                  The figure under every logo is the rate this property publishes to those sites &mdash;
                  the room&rsquo;s full price, before the per-room discount, which is the one thing never
                  sent out. The Luxotel figure beside it is the same room after that discount. Change a
                  room&rsquo;s price or its discount and this follows the same minute. If a room has no
                  discount there is nothing to show, so the comparison hides itself rather than printing
                  the same number four times.
                </p>
              </div>

              <button
                type="submit"
                disabled={compareSaving || !compareDirty}
                className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
              >
                {compareSaving ? 'Saving…' : 'Save Comparison'}
              </button>
            </form>
          )}

          {activeTab === 'email' && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-800">Email (SMTP) Settings</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Two house mailboxes — one guests see on booking confirmations, one for verification
                  codes and password resets — and, underneath, each hotel&apos;s own reservations address.
                </p>
              </div>

              {smtpLoading ? (
                <div className="flex justify-center py-12"><div className="w-6 h-6 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" /></div>
              ) : (
                <form onSubmit={handleSmtpSave} className="p-6 space-y-8">
                  <section>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-gray-800">Booking Emails</h3>
                        <p className="text-xs text-gray-400 mt-0.5">Confirmations and invoices sent to guests.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSmtpTest('booking')}
                        disabled={smtpTestingScope !== null}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        {smtpTestingScope === 'booking' ? 'Testing…' : '⚡ Test Connection'}
                      </button>
                    </div>
                    <SmtpFieldGroup
                      fields={BOOKING_FIELDS}
                      values={smtp}
                      onChange={sf}
                      required
                      passwordStored={passwordStored.booking}
                      placeholders={{
                        host: 'mail.luxotel.com',
                        username: 'bookings@luxotel.com',
                        fromEmail: 'bookings@luxotel.com',
                        fromName: 'Luxotel Reservations',
                      }}
                    />
                  </section>

                  <section className="pt-6 border-t border-gray-100">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-gray-800">System Emails</h3>
                        <p className="text-xs text-gray-400 mt-0.5">
                          Verification codes and password resets. Optional — leave blank to send
                          these from the booking mailbox above.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSmtpTest('system')}
                        disabled={smtpTestingScope !== null}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        {smtpTestingScope === 'system' ? 'Testing…' : '⚡ Test Connection'}
                      </button>
                    </div>
                    <SmtpFieldGroup
                      fields={SYSTEM_FIELDS}
                      values={smtp}
                      onChange={sf}
                      required={false}
                      passwordStored={passwordStored.system}
                      placeholders={{
                        host: 'mail.luxotel.com',
                        username: 'noreply@luxotel.com',
                        fromEmail: 'noreply@luxotel.com',
                        fromName: 'Luxotel',
                      }}
                    />
                  </section>

                  {smtpMsg && (
                    <div className={`rounded-lg px-4 py-2.5 text-sm ${smtpMsg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                      {smtpMsg.text}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <button type="submit" disabled={smtpSaving} className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
                      {smtpSaving ? 'Saving…' : 'Save SMTP Settings'}
                    </button>
                  </div>
                </form>
              )}

              {/* Outside the form above on purpose: that one posts every
                  field it holds in one request, and one hotel's credentials
                  have no business in it. */}
              <HotelMailboxes />
            </div>
          )}

          {activeTab === 'auth-pages' && <AuthPagesTab />}

          {/* Partner API tab */}
          {activeTab === 'partner-api' && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-800">Partner API Credentials</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  The API-Key and partner_id our distribution partners use to authenticate against
                  <code className="mx-1 px-1 py-0.5 rounded bg-gray-100 text-gray-600">POST /api/v1/authenticate</code>
                  Update these here if a partner ever needs new credentials.
                </p>
              </div>

              {partnerApiLoading ? (
                <div className="flex justify-center py-12"><div className="w-6 h-6 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" /></div>
              ) : (
                <form onSubmit={handlePartnerApiSave} className="p-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">API-Key</label>
                      <div className="relative">
                        <input
                          type={showPartnerApiKey ? 'text' : 'password'}
                          required
                          value={partnerApi.partner_api_key}
                          onChange={e => pf('partner_api_key', e.target.value)}
                          placeholder="e.g. NNb1156k4d987bb40gg339u216227j"
                          className={`${inp} pr-10 font-mono`}
                        />
                        <button type="button" onClick={() => setShowPartnerApiKey(p => !p)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                          {showPartnerApiKey ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">partner_id</label>
                      <input
                        type="text"
                        required
                        value={partnerApi.partner_id}
                        onChange={e => pf('partner_id', e.target.value)}
                        placeholder="e.g. 301900"
                        className={`${inp} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="pt-5 border-t border-gray-100">
                    <h3 className="text-sm font-semibold text-gray-800">BasicAuth Header</h3>
                    <p className="text-xs text-gray-400 mt-0.5 mb-4">
                      Issued by the partner. They send it as
                      <code className="mx-1 px-1 py-0.5 rounded bg-gray-100 text-gray-600">BasicAuth: Basic &lt;base64 of username:password&gt;</code>
                      on the same call. Without a match the request is rejected before the API-Key is even read.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Username</label>
                        <input
                          type="text"
                          required
                          value={partnerApi.partner_basic_auth_username}
                          onChange={e => pf('partner_basic_auth_username', e.target.value)}
                          placeholder="e.g. luxotel"
                          className={`${inp} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
                        <div className="relative">
                          <input
                            type={showBasicAuthPassword ? 'text' : 'password'}
                            value={partnerApi.partner_basic_auth_password}
                            onChange={e => pf('partner_basic_auth_password', e.target.value)}
                            placeholder="••••••••"
                            className={`${inp} pr-10 font-mono`}
                          />
                          <button type="button" onClick={() => setShowBasicAuthPassword(p => !p)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                            {showBasicAuthPassword ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                          </button>
                        </div>
                        <p className="mt-1 text-xs text-gray-400">
                          {basicAuthPasswordStored ? 'A password is saved. Leave blank to keep it.' : 'No password saved yet.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {partnerApiMsg && (
                    <div className={`rounded-lg px-4 py-2.5 text-sm ${partnerApiMsg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                      {partnerApiMsg.text}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <button type="submit" disabled={partnerApiSaving} className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
                      {partnerApiSaving ? 'Saving…' : 'Save Partner API Settings'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="p-6 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Card Payments — Capital Bank</h2>
                <p className="mt-1 text-sm text-gray-500">
                  The account is with Capital Bank, through Areeba&rsquo;s gateway. None of these
                  are public: the guest&rsquo;s browser never sees any of them, only a one-use
                  token this server creates for each payment. While this is switched off, nothing
                  on the site asks for a card.
                </p>
              </div>

              {payLoading ? (
                <div className="py-8 text-center text-sm text-gray-400">Loading…</div>
              ) : (
                <form onSubmit={handlePaySave} className="space-y-6">
                  <div className="rounded-xl border border-gray-200 p-4">
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={pay.capitalbank_enabled}
                        onChange={e => yf('capitalbank_enabled', e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span>
                        <span className="block text-sm font-medium text-gray-700">Take card payments</span>
                        <span className="mt-0.5 block text-xs text-gray-400">
                          Leave this off until the test below passes. Guests are not asked for a
                          card while it is off.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Gateway</label>
                      <select className={inp} value={pay.capitalbank_environment}
                              onChange={e => yf('capitalbank_environment', e.target.value)}>
                        <option value="test">Test — apitest.cybersource.com</option>
                        <option value="live">Live — api.cybersource.com (real money)</option>
                      </select>
                      <p className="mt-2 text-xs text-gray-400">
                        Test and live have different credentials. Switching here switches both.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Merchant ID</label>
                      <input type="text" className={inp} value={pay.capitalbank_merchant_id}
                             onChange={e => yf('capitalbank_merchant_id', e.target.value)}
                             placeholder="given by the bank" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Key ID</label>
                      <input type="text" className={inp} value={pay.capitalbank_key_id}
                             onChange={e => yf('capitalbank_key_id', e.target.value)}
                             placeholder="the serial number beside the shared secret" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Shared Secret {paySecretStored && <span className="text-xs font-normal text-emerald-600">— stored</span>}
                      </label>
                      <input type="password" className={inp} value={pay.capitalbank_shared_secret}
                             onChange={e => yf('capitalbank_shared_secret', e.target.value)}
                             placeholder={paySecretStored ? 'leave blank to keep the stored one' : 'paste it exactly, no spaces'} />
                      <p className="mt-2 text-xs text-gray-400">
                        Never shown again once saved. One missing character and every payment is
                        refused with no reason given, so paste rather than type it.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Website address the payment form runs on</label>
                    <textarea className={inp} rows={2} value={pay.capitalbank_target_origins}
                              onChange={e => yf('capitalbank_target_origins', e.target.value)}
                              placeholder={'https://frontend.luxotel.com'} />
                    <p className="mt-2 text-xs text-gray-400">
                      Must be https and must match exactly, including any subdomain. One per line.
                      The gateway refuses to draw the form on any address not listed here — which
                      is what stops somebody else putting our payment page on their site.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Currency</label>
                      <input type="text" className={inp} value={pay.capitalbank_currency}
                             onChange={e => yf('capitalbank_currency', e.target.value.toUpperCase())} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Decimal places</label>
                      <select className={inp} value={pay.capitalbank_amount_decimals}
                              onChange={e => yf('capitalbank_amount_decimals', e.target.value)}>
                        <option value="2">2 — 206.00</option>
                        <option value="3">3 — 206.000</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Country</label>
                      <input type="text" className={inp} value={pay.capitalbank_country}
                             onChange={e => yf('capitalbank_country', e.target.value.toUpperCase())} maxLength={2} />
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    <p className="font-medium">Jordanian dinar needs three decimal places.</p>
                    <p className="mt-1 text-xs">
                      Not a preference — the gateway refuses two outright for JOD. Leave this at
                      three unless a property is selling in another currency.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Pay Now</label>
                      <select className={inp} value={pay.capitalbank_paynow_type}
                              onChange={e => yf('capitalbank_paynow_type', e.target.value)}>
                        <option value="CAPTURE">Take the money now</option>
                        <option value="AUTH">Hold only, take it later</option>
                      </select>
                    </div>
                    <div className={pay.capitalbank_payathotel_hidden ? 'pointer-events-none opacity-40' : undefined}>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Pay at Hotel</label>
                      <select className={inp} value={pay.capitalbank_payathotel_type}
                              onChange={e => yf('capitalbank_payathotel_type', e.target.value)}>
                        <option value="AUTH">Hold only — the hotel takes it at the desk</option>
                        <option value="CAPTURE">Take the money now</option>
                      </select>
                    </div>
                    <div className={pay.capitalbank_payathotel_hidden ? 'pointer-events-none opacity-40' : undefined}>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">How much to hold</label>
                      <select className={inp} value={pay.capitalbank_hold_basis}
                              onChange={e => yf('capitalbank_hold_basis', e.target.value)}>
                        <option value="first_night">The first night of every room booked</option>
                        <option value="full_stay">The whole stay</option>
                        <option value="fixed">A set amount</option>
                        <option value="verify_only">Nothing — only check the card is real</option>
                      </select>
                    </div>
                    {pay.capitalbank_hold_basis === 'fixed' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Set amount</label>
                        <input type="number" min={0} step="0.01" className={inp}
                               value={pay.capitalbank_hold_fixed}
                               onChange={e => yf('capitalbank_hold_fixed', e.target.value)} />
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start gap-3">
                      <Toggle
                        checked={pay.capitalbank_payathotel_hidden}
                        onChange={v => yf('capitalbank_payathotel_hidden', v)}
                        label="Hide Pay at Hotel on the website"
                      />
                      <span>
                        <span className="block text-sm font-medium text-gray-700">
                          Hide Pay at Hotel on the website
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-400">
                          Switched on, a guest is only offered <strong>Pay Now</strong> &mdash; the
                          choice is gone from the booking page and the server refuses it as well, so
                          a page left open since before the change cannot still use it. The two
                          settings above keep their values and take effect again the moment this is
                          switched back off. Nothing already booked is touched: a hold that is
                          already on a card stays where it is.
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* ── Pay later ──
                      Not the bank's: no session, no hold, no gateway. The
                      guest types a card into the booking page's own form,
                      the booking is confirmed with nothing charged, and this
                      desk takes the payment on its own terminal. It saves on
                      its own endpoints, which is why it has a Save of its
                      own rather than riding on the one at the bottom. */}
                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start gap-3">
                      <Toggle
                        checked={payLater.on}
                        onChange={v => { setPayLater(p => ({ ...p, on: v })); void handlePayLaterSave({ ...payLater, on: v }) }}
                        label="Offer Pay later on the website"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-gray-700">
                          Offer Pay later on the website
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-400">
                          A third choice beside Pay Now and Pay at Hotel. The guest leaves a card
                          number and its expiry date on our own form, the booking is confirmed
                          immediately and <strong>nothing is charged</strong> &mdash; the payment stays
                          Pending until this desk takes it. The card is on the booking&rsquo;s own page
                          under <strong>Bookings &rarr; the booking</strong>. Switched off, the choice
                          is gone from the booking page and the server refuses it too, so a page left
                          open since before the change cannot still use it.
                        </span>

                        <span className="mt-3 block rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          A card number is the one thing here that can be spent. It is kept
                          encrypted, the security code is <strong>never</strong> asked for or stored,
                          and it is deleted on the schedule below &mdash; which is what actually
                          protects it. Charge it promptly and press <strong>Remove card</strong> on
                          the booking when you have.
                        </span>

                        <span className="mt-3 flex flex-wrap items-end gap-3">
                          <span className="block">
                            <span className="mb-1 block text-xs font-medium text-gray-600">
                              Delete the card this many days after check-out
                            </span>
                            <input
                              type="number"
                              min={payLaterRange.min}
                              max={payLaterRange.max}
                              value={payLater.days}
                              onChange={e => setPayLater(p => ({ ...p, days: Number(e.target.value) }))}
                              className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => void handlePayLaterSave(payLater)}
                            disabled={payLaterSaving}
                            className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
                          >
                            {payLaterSaving ? 'Saving…' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={handlePayLaterRun}
                            disabled={payLaterRunning}
                            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                          >
                            {payLaterRunning ? 'Deleting…' : 'Delete due cards now'}
                          </button>
                        </span>
                        {/* Cards are deleted whether or not the choice is
                            still being offered -- switching it off must not
                            strand the cards of bookings already taken on it. */}
                        <span className="mt-2 block text-xs text-gray-400">
                          The sweep runs every hour and deletes cards on this schedule even when Pay
                          later is switched off.
                        </span>
                        {payLaterMsg && (
                          <span className={`mt-2 block text-xs ${payLaterMsg.ok ? 'text-green-600' : 'text-red-600'}`}>
                            {payLaterMsg.text}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* ── Chasing an unpaid booking ──
                      A Pay Later booking, or the Flexible rooms of a
                      part-paid one, owes money after it is made. Nothing
                      ever asked for it: it sat on the guest's page with no
                      date on it and no consequence, and the room stayed
                      sold. This is the email that asks, the clock it starts,
                      and what happens when it runs out. */}
                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start gap-3">
                      <Toggle
                        checked={chase.on}
                        onChange={v => { setChase(p => ({ ...p, on: v })); void handleChaseSave({ ...chase, on: v }) }}
                        label="Ask guests for the money a booking still owes"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-gray-700">
                          Ask guests for the money a booking still owes
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-400">
                          One email to a guest whose booking is confirmed and not paid for &mdash; a
                          <strong> Pay later</strong> booking, or the <strong>Flexible</strong> rooms of a
                          part-paid one. It carries a button straight to the payment on their own booking
                          page. Pay at Hotel is never chased: its money is taken at your desk against a hold.
                          Neither is a guest who never opened an account &mdash; they have no way to sign in
                          and pay, so nothing is sent to them and nothing of theirs is ever cancelled.
                          The wording is yours, under <strong>Settings &rarr; Emails &rarr; Payment still to
                          be made</strong>.
                        </span>

                        <span className="mt-3 block rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          This is the one thing here that <strong>cancels bookings on its own</strong>. The
                          first pass after you switch it on writes to every unpaid booking you already have.
                          Press <strong>Show me what would happen</strong> below first.
                        </span>

                        <span className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <span className="block">
                            <span className="mb-1 block text-xs font-medium text-gray-600">
                              Email this many days before the free-cancellation deadline
                            </span>
                            <input
                              type="number" min={0} max={90}
                              value={chase.leadDays}
                              onChange={e => setChase(p => ({ ...p, leadDays: Number(e.target.value) }))}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                            />
                          </span>
                          <span className="block">
                            <span className="mb-1 block text-xs font-medium text-gray-600">
                              Hours the guest then has to pay
                            </span>
                            <input
                              type="number" min={1} max={720}
                              value={chase.hours}
                              onChange={e => setChase(p => ({ ...p, hours: Number(e.target.value) }))}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                            />
                          </span>
                          <span className="block">
                            <span className="mb-1 block text-xs font-medium text-gray-600">
                              Grace on the end of that
                            </span>
                            <input
                              type="number" min={0} max={168}
                              value={chase.graceHours}
                              onChange={e => setChase(p => ({ ...p, graceHours: Number(e.target.value) }))}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                            />
                          </span>
                          <span className="block">
                            <span className="mb-1 block text-xs font-medium text-gray-600">
                              Stop this many hours before arrival
                            </span>
                            <input
                              type="number" min={0} max={168}
                              value={chase.minHours}
                              onChange={e => setChase(p => ({ ...p, minHours: Number(e.target.value) }))}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                            />
                          </span>
                        </span>

                        {/* The deadline is the property's own: the free
                            window comes from Cancellation Charges, which is
                            set per hotel. So this reads as a sentence rather
                            than a date -- there is no one date. */}
                        <span className="mt-2 block text-xs text-gray-400">
                          A property whose free cancellation runs out 14 days before arrival writes to the
                          guest {chase.leadDays} day{chase.leadDays === 1 ? '' : 's'} before that &mdash;
                          {' '}{14 + chase.leadDays} days before they come &mdash; and gives them{' '}
                          {chase.hours + chase.graceHours} hours. A booking made after that moment is written
                          to an hour after it is made, with the same {chase.hours + chase.graceHours} hours.
                          Either way the deadline stops {chase.minHours} hour{chase.minHours === 1 ? '' : 's'}
                          {' '}before the guest arrives &mdash; a room given back as its guest walks in is a
                          room nobody can sell &mdash; and a booking already inside that is left alone
                          altogether.
                        </span>

                        {/* He asked what this figure still means now that a
                            stay inside 24 hours cannot be booked unpaid at
                            all. It is a fair question: on the website it is
                            no longer what leaves a booking unchased, it is
                            only the floor under every deadline. The bookings
                            that still reach it come from the desk, or from a
                            guest moving their dates closer. */}
                        <span className="mt-2 block text-xs text-gray-400">
                          A guest cannot book this close unpaid in the first place &mdash; see the box
                          below &mdash; so on the website this figure is simply the floor under every
                          deadline. What still reaches it is a booking your own desk left to pay later,
                          or one whose guest moved their dates nearer afterwards.
                        </span>

                        <span className="mt-3 block">
                          <label className="flex items-start gap-2 text-sm text-gray-600">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 rounded border-gray-300"
                              checked={chase.cancelOn}
                              onChange={e => setChase(p => ({ ...p, cancelOn: e.target.checked }))}
                            />
                            <span>
                              Release the rooms when the deadline passes
                              <span className="mt-0.5 block text-xs text-gray-400">
                                A <strong>Pay later</strong> booking is cancelled outright. A part-paid one
                                keeps the rooms that were paid for and loses only the ones that were not, at
                                the rates they were booked at &mdash; the guest&rsquo;s money is never
                                touched. Unticked, the deadline only closes the payment page and the booking
                                waits for your desk.
                              </span>
                            </span>
                          </label>
                        </span>

                        <span className="mt-3 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleChaseSave(chase)}
                            disabled={chaseSaving}
                            className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
                          >
                            {chaseSaving ? 'Saving…' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={handleChasePreview}
                            disabled={chasePreviewing}
                            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                          >
                            {chasePreviewing ? 'Looking…' : 'Show me what would happen'}
                          </button>
                        </span>

                        {chaseMsg && (
                          <span className={`mt-2 block text-xs ${chaseMsg.ok ? 'text-green-600' : 'text-red-600'}`}>
                            {chaseMsg.text}
                          </span>
                        )}

                        {chasePreview && (
                          <span className="mt-3 block rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
                            {!chasePreview.settings?.on ? (
                              <span className="block">
                                Switched off, so nothing is due. Switch it on above and look again.
                              </span>
                            ) : (
                              <>
                                <span className="block font-medium text-gray-700">
                                  {(chasePreview.chase?.length || 0)} to be written to now,{' '}
                                  {(chasePreview.close?.length || 0)} past the deadline,{' '}
                                  {chasePreview.waiting || 0} already written to and still inside their time.
                                </span>
                                {(chasePreview.noAccount?.length || 0) > 0 && (
                                  <span className="mt-1 block text-amber-700">
                                    {chasePreview.noAccount?.length} booking
                                    {chasePreview.noAccount?.length === 1 ? '' : 's'} cannot be chased at all:
                                    the guest never opened an account, so there is no way for them to pay
                                    online. Nothing is sent and nothing is cancelled &mdash; please ring
                                    them.{' '}
                                    {(chasePreview.noAccount || []).map(r => r.bookingRef).join(', ')}
                                  </span>
                                )}
                                {(chasePreview.chase || []).slice(0, 10).map(row => (
                                  <span key={`c-${row.bookingRef}`} className="mt-1 block">
                                    {row.bookingRef} &middot; {row.hotelName} &middot; arrives {row.checkIn}{' '}
                                    &middot; owes {row.amountDue} &middot; pay by{' '}
                                    {row.payBy ? new Date(row.payBy).toLocaleString() : '—'}
                                    {row.late ? ' (booked inside the window)' : ''}
                                  </span>
                                ))}
                                {(chasePreview.close || []).slice(0, 10).map(row => (
                                  <span key={`x-${row.bookingRef}`} className="mt-1 block text-red-600">
                                    {row.bookingRef} &middot; {row.hotelName} &middot; past its deadline{' '}
                                    {row.payBy ? new Date(row.payBy).toLocaleString() : ''} &middot; would be
                                    {' '}{row.paymentMethod === 'partial' ? 'reduced to its paid rooms' : 'cancelled'}
                                  </span>
                                ))}
                              </>
                            )}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* ── Too close to arrival to pay later ──
                      Its own box on purpose. Everything above needs days to
                      work -- an email, 48 hours, a cancellation -- and a
                      booking made the night before arrival has none of them.
                      This is the rule that keeps such a booking from ever
                      being taken unpaid, and it is deliberately *not* tied
                      to the switch above: it exists because the chase cannot
                      reach that close in, so switching the chase off must
                      not switch this off with it. */}
                  <div className="rounded-xl border border-gray-200 p-4">
                    <span className="block text-sm font-medium text-gray-700">
                      Stays this close to arrival are paid for today
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-400">
                      <strong>Pay later</strong> is not offered on a booking made right before the stay
                      begins &mdash; there is no time to write to the guest, wait for the money and still
                      resell the room. A <strong>Flexible</strong> room inside this window is charged with
                      the rest of the booking, and the guest is told why on the payment step. The booking
                      itself is never refused.
                    </span>

                    <span className="mt-3 block max-w-xs">
                      <span className="mb-1 block text-xs font-medium text-gray-600">
                        Hours before arrival (0 switches this off)
                      </span>
                      <input
                        type="number" min={0} max={720}
                        value={chase.prepayHours}
                        onChange={e => setChase(p => ({ ...p, prepayHours: Number(e.target.value) }))}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                      />
                    </span>

                    <span className="mt-2 block text-xs text-gray-400">
                      {chase.prepayHours > 0 ? (
                        <>
                          A guest booking a stay that starts within{' '}
                          {chase.prepayHours === 24
                            ? 'the next day'
                            : `${chase.prepayHours} hour${chase.prepayHours === 1 ? '' : 's'}`}{' '}
                          pays in full, whatever rate they picked. This applies whether or not the setting
                          above is switched on. Your own desk is not bound by it &mdash; a booking written
                          here can still be left to pay later if that is what you agreed.
                        </>
                      ) : (
                        <>
                          Switched off: a <strong>Flexible</strong> room can be booked unpaid for a stay
                          starting tonight, and nothing will chase it in time.
                        </>
                      )}
                    </span>

                    <span className="mt-3 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleChaseSave(chase)}
                        disabled={chaseSaving}
                        className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
                      >
                        {chaseSaving ? 'Saving…' : 'Save'}
                      </button>
                    </span>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={pay.capitalbank_three_ds}
                        onChange={e => yf('capitalbank_three_ds', e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span>
                        <span className="block text-sm font-medium text-gray-700">Ask the bank to verify the cardholder (3-D Secure)</span>
                        <span className="mt-0.5 block text-xs text-gray-400">
                          The guest gets their bank&rsquo;s own code screen before the payment goes
                          through. Usually required in Jordan — check with the bank, and only turn
                          it on if the account is enabled for it.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start gap-3">
                      <Toggle
                        checked={pay.capitalbank_auto_return}
                        onChange={v => yf('capitalbank_auto_return', v)}
                        label="Give unmatched payments back on their own"
                      />
                      <span>
                        <span className="block text-sm font-medium text-gray-700">
                          Give unmatched payments back on their own
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-400">
                          Leave this off. The server already looks every half hour for money the bank is
                          holding that no booking belongs to, and lists it under{' '}
                          <strong>Payments &rarr; Unmatched &amp; refunds</strong> with a Return button on
                          each row. Switched on, it sends the money back without asking &mdash; and it
                          decides a payment is unmatched by failing to find a booking for it <em>in our own
                          database</em>, which is also what a booking still being written, or one missing
                          its reference, looks like.
                        </span>
                      </span>
                    </div>
                  </div>

                  {payMsg && (
                    <div className={`rounded-lg px-4 py-2.5 text-sm ${payMsg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                      {payMsg.text}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-4 pt-2">
                    <div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handlePayTest}
                          disabled={payTesting}
                          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                        >
                          {payTesting ? 'Checking…' : 'Test connection'}
                        </button>
                      </div>
                      <p className="mt-1.5 max-w-lg text-xs text-gray-400">
                        Charges nothing — save first. Money the bank is holding that no booking
                        belongs to now lives under <strong>Payments &rarr; Unmatched &amp;
                        refunds</strong>, where it can be read row by row; it was never a setting.
                      </p>
                    </div>
                    <button type="submit" disabled={paySaving} className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
                      {paySaving ? 'Saving…' : 'Save Payment Settings'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === 'ratetiger' && (
            <div className="p-6 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Reservation Delivery</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Where bookings made on the Luxotel site are sent. Everything else RateTiger asks
                  for, they come and fetch — this is the one message that leaves us, so it needs
                  their address. Until it is filled in, bookings are saved and held, and they go out
                  automatically once it is set. Nothing is lost in the meantime.
                </p>
              </div>

              {rtResLoading ? (
                <div className="py-8 text-center text-sm text-gray-400">Loading…</div>
              ) : (
                <form onSubmit={handleRtResSave} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Reservation endpoint URL</label>
                    <input
                      type="url"
                      className={inp}
                      value={rtRes.ratetiger_reservation_url}
                      onChange={e => rf('ratetiger_reservation_url', e.target.value)}
                      placeholder="https://…ratetiger.com/…/hotelReservation"
                    />
                    <p className="mt-1 text-xs text-gray-400">
                      Ask RateTiger for this. New bookings, changes and cancellations all go to this
                      one address.
                    </p>
                  </div>

                  <div className="pt-2 border-t border-gray-100">
                    <h3 className="text-sm font-semibold text-gray-800 mb-1">Channel identity</h3>
                    <p className="text-xs text-gray-500 mb-3">
                      RateTiger issues these; they identify Luxotel as the source of the booking.
                      Every reservation message must carry them.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">channelCode</label>
                        <input
                          type="text"
                          className={inp}
                          value={rtRes.ratetiger_channel_code}
                          onChange={e => rf('ratetiger_channel_code', e.target.value)}
                          placeholder="e.g. 259010"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">channelName</label>
                        <input
                          type="text"
                          className={inp}
                          value={rtRes.ratetiger_channel_name}
                          onChange={e => rf('ratetiger_channel_name', e.target.value)}
                          placeholder="e.g. Luxotel-Website"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-gray-100">
                    <h3 className="text-sm font-semibold text-gray-800 mb-1">Authentication</h3>
                    <p className="text-xs text-gray-500 mb-3">
                      RateTiger authenticates the same way we do, in reverse: we post the
                      credentials they issued to their <span className="font-mono">/authenticate</span>,
                      they return a token, and the reservation carries it. That is why there is no
                      single value to paste — a token is fetched per hour and refreshed on its own.
                      These default to the credentials already saved under Partner API, so normally
                      there is nothing to fill in here.
                    </p>

                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Authenticate URL</label>
                        <input
                          type="url"
                          className={inp}
                          value={rtRes.ratetiger_auth_url}
                          onChange={e => rf('ratetiger_auth_url', e.target.value)}
                          placeholder="derived from the reservation URL"
                        />
                        <p className="mt-1 text-xs text-gray-400">
                          Worked out from the reservation URL above; set it only if theirs sits elsewhere.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">BasicAuth username</label>
                        <input
                          type="text"
                          className={inp}
                          value={rtRes.ratetiger_auth_basic_username}
                          onChange={e => rf('ratetiger_auth_basic_username', e.target.value)}
                          placeholder="from Partner API"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">BasicAuth password</label>
                        <input
                          type="password"
                          className={inp}
                          value={rtRes.ratetiger_auth_basic_password}
                          onChange={e => rf('ratetiger_auth_basic_password', e.target.value)}
                          placeholder={rtBasicPasswordStored ? '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022' : 'from Partner API'}
                        />
                        <p className="mt-1 text-xs text-gray-400">
                          {rtBasicPasswordStored ? 'A password is available. Leave blank to keep it.' : 'None saved — the Partner API one is used.'}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">API-Key</label>
                        <input
                          type="text"
                          className={inp}
                          value={rtRes.ratetiger_api_key}
                          onChange={e => rf('ratetiger_api_key', e.target.value)}
                          placeholder="from Partner API"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">partner_id</label>
                        <input
                          type="text"
                          className={inp}
                          value={rtRes.ratetiger_partner_id}
                          onChange={e => rf('ratetiger_partner_id', e.target.value)}
                          placeholder="from Partner API"
                        />
                      </div>
                    </div>

                    <details className="mt-4">
                      <summary className="text-xs text-gray-500 cursor-pointer">Extra headers (rarely needed)</summary>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">Header name</label>
                          <input type="text" className={inp} value={rtRes.ratetiger_auth_header_name}
                            onChange={e => rf('ratetiger_auth_header_name', e.target.value)} placeholder="API-Key" />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">Header value</label>
                          <input type="password" className={inp} value={rtRes.ratetiger_auth_header_value}
                            onChange={e => rf('ratetiger_auth_header_value', e.target.value)}
                            placeholder={rtAuthValueStored ? '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022' : ''} />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">Second header name</label>
                          <input type="text" className={inp} value={rtRes.ratetiger_auth_header2_name}
                            onChange={e => rf('ratetiger_auth_header2_name', e.target.value)} />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">Second header value</label>
                          <input type="password" className={inp} value={rtRes.ratetiger_auth_header2_value}
                            onChange={e => rf('ratetiger_auth_header2_value', e.target.value)}
                            placeholder={rtAuth2ValueStored ? '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022' : ''} />
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-gray-400">
                        Sent alongside the token, for anything their endpoint asks for on top of it.
                      </p>
                    </details>
                  </div>

                  {rtResMsg && (
                    <div className={`rounded-lg px-4 py-2.5 text-sm ${rtResMsg.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                      {rtResMsg.text}
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-2">
                    <button
                      type="button"
                      onClick={handleRtResRetry}
                      disabled={rtResRetrying}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                    >
                      {rtResRetrying ? 'Sending…' : 'Send held bookings now'}
                    </button>
                    <button type="submit" disabled={rtResSaving} className="px-5 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
                      {rtResSaving ? 'Saving…' : 'Save RateTiger Settings'}
                    </button>
                  </div>
                </form>
              )}

            </div>
          )}

          {activeTab === 'payment-logs' && (
            <div className="p-6">
              <PaymentLogs />
            </div>
          )}

          {/* RateTiger Logs tab */}
          {activeTab === 'ratetiger-logs' && (
            <div className="p-6">
              <RateTigerLogs />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
