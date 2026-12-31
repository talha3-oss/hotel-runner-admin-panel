'use client'

import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { ChevronDownIcon, ChevronUpIcon, EyeIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import {
  API_BASE_URL, fetchMaintenance, previewMaintenance, saveMaintenancePage, setMaintenancePassword, switchMaintenance,
  type Maintenance, type MaintenanceBlock, type MaintenancePage,
} from '../../../lib/api'
import { useCan } from '../../../components/Allow'
import { useConfirm } from '../../../components/ConfirmProvider'
import ImageField from '../../../components/ImageField'
import MediaBox from '../../../components/MediaBox'
import { tellMaintenance } from '../../../components/MaintenanceBanner'

// Closing the website, and what visitors see while it is closed.
//
// The switch and the page are saved apart: changing a word must not close the
// website, and closing it must not publish a half-written page. The password that
// lets the team in is a third thing, saved on its own too.

const RichTextEditor = dynamic(() => import('../../../components/RichTextEditor'), { ssr: false })

const FIELD_LABEL: Record<string, string> = {
  text: 'Heading', body: 'Text', label: 'Words', url: 'Link', heading: 'Line above',
  phone: 'Phone', email: 'Email', at: 'Counts down to', image: 'Picture',
  height: 'Height', size: 'Text size', width: 'Width',
}
const FIELD_HINT: Record<string, string> = {
  url: 'Starts with https://, tel: or mailto:. The website’s own pages are closed too.',
  at: 'In your own time zone. The countdown goes away by itself when the time comes; it does not open the website.',
}
const LOGO_HINT = 'Leave it empty to use the logo from Site Settings.'
const box = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500'

/** The server's moment, as a date-and-time box wants it: local, no zone. */
const localTime = (iso: string) => {
  if (!iso) return ''
  const at = new Date(iso)
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function Switch({ on, onClick, disabled, label }: { on: boolean; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} disabled={disabled}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-red-600' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

export default function MaintenanceMode() {
  const askConfirm = useConfirm()
  const mayEdit = useCan()('settings', 'update')
  const [now, setNow] = useState<Maintenance | null>(null)
  const [page, setPage] = useState<MaintenancePage | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [preview, setPreview] = useState('')
  const [password, setPassword] = useState('')
  const [passwordNote, setPasswordNote] = useState('')

  const show = (result: Maintenance) => { setNow(result); setPage(result.page) }

  useEffect(() => {
    const token = localStorage.getItem('adminToken')
    if (!token) { setError('Admin token not found.'); return }
    fetchMaintenance(token)
      .then((result) => (result.success ? show(result) : setError(result.message || 'Could not read this.')))
      .catch(() => setError('Unable to connect to server.'))
  }, [])

  const changed = useMemo(() => Boolean(now && page && JSON.stringify(page) !== JSON.stringify(now.page)), [now, page])

  if (error) return <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
  if (!now || !page) return <p className="text-sm text-gray-500">Loading…</p>

  /** One press at a time, and whatever goes wrong is said beside the button. */
  const run = async (work: (token: string) => Promise<string>, say = setNote) => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setBusy(true)
    say('')
    try { say(await work(token)) } catch { say('Unable to connect to server.') } finally { setBusy(false) }
  }

  const flip = async () => {
    const closing = !now.on
    const ok = await askConfirm(closing
      ? {
          title: 'Are you sure you want to close the website?',
          lines: [
            'Every visitor will see your maintenance page instead of the website. Nobody can search, book, pay or sign in.',
            'This panel keeps working, and so does RateTiger, so bookings from other sites still come in.',
            'Emails that send guests to the website wait until it is open again.',
            now.hasPassword
              ? 'Anybody with the password can still use the website.'
              : 'No password is set, so your team cannot see the website either.',
            ...(changed ? ['The changes you have not saved are not on the page yet.'] : []),
          ],
          warning: 'The website stays closed until somebody opens it here.',
          confirmLabel: 'Yes, close the website',
        }
      : {
          title: 'Open the website again?',
          lines: ['Visitors will be able to browse, book and pay straight away.'],
          confirmLabel: 'Yes, open the website',
          tone: 'primary',
        })
    if (!ok) return
    await run(async (token) => {
      const result = await switchMaintenance(token, closing)
      if (!result.success) return result.message || 'Could not change that.'
      // The page being written stays as it is on the screen.
      setNow(result)
      tellMaintenance(result.on)
      return result.on ? 'The website is closed.' : 'The website is open.'
    })
  }

  const keepPassword = async (next: string) => {
    // Only somebody who is already in can be put out by this.
    if (now.hasPassword) {
      const ok = await askConfirm({
        title: next ? 'Change the password?' : 'Remove the password?',
        lines: [next
          ? 'Everybody who came in with the old one is put out, and needs the new one.'
          : 'Everybody who came in with it is put out, and nobody can see the website while it is closed.'],
        confirmLabel: next ? 'Yes, change it' : 'Yes, remove it',
      })
      if (!ok) return
    }
    await run(async (token) => {
      const result = await setMaintenancePassword(token, next)
      if (!result.success) return result.message || 'Could not save that.'
      setNow(result)
      setPassword('')
      return next ? 'Password saved.' : 'Password removed.'
    }, setPasswordNote)
  }

  const save = () => run(async (token) => {
    const result = await saveMaintenancePage(token, page)
    if (!result.success) return result.message || 'Could not save that.'
    show(result)
    return 'Saved.'
  })

  const look = () => run(async (token) => {
    const result = await previewMaintenance(token, page)
    if (!result.success || !result.html) return result.message || 'Could not draw that.'
    setPreview(result.html.split('{{assets}}').join(API_BASE_URL))
    return ''
  })

  const change = (next: Partial<MaintenancePage>) => { setPage({ ...page, ...next }); setNote('') }
  const setBlock = (index: number, next: Partial<MaintenanceBlock>) =>
    change({ blocks: page.blocks.map((b, i) => (i === index ? { ...b, ...next } : b)) })
  const move = (index: number, by: number) => {
    const blocks = [...page.blocks]
    const [moved] = blocks.splice(index, 1)
    blocks.splice(index + by, 0, moved)
    change({ blocks })
    setOpen(open === index ? index + by : null)
  }

  const colour = (field: 'background' | 'text' | 'accent', label: string) => (
    <label className="block text-xs font-medium text-gray-600">
      {label}
      <input type="color" value={page[field]} onChange={(e) => change({ [field]: e.target.value })}
             className="mt-1 block h-9 w-full cursor-pointer rounded border border-gray-300 bg-white p-1" />
    </label>
  )

  const input = (b: MaintenanceBlock, i: number, field: string) => {
    const size = now.kinds.find((k) => k.type === b.type)?.sizes[field]
    const value = b[field] ?? ''
    if (size) {
      const px = Number(b[field] ?? size.usual)
      return (
        <>
          <span className="float-right font-mono text-xs text-gray-400">{px}px</span>
          <input type="range" min={size.min} max={size.max} value={px} aria-label={FIELD_LABEL[field]}
                 onChange={(e) => setBlock(i, { [field]: Number(e.target.value) })}
                 className="h-1.5 w-full cursor-pointer accent-primary-600" />
        </>
      )
    }
    if (field === 'image') {
      return <ImageField value={String(value)} onChange={(url) => setBlock(i, { image: url })}
                         hint={b.type === 'logo' ? LOGO_HINT : undefined} previewClass="h-20 w-full" />
    }
    if (field === 'body') {
      return <RichTextEditor value={String(value)} onChange={(html) => setBlock(i, { body: html })} minHeight={110} simple />
    }
    if (field === 'at') {
      return <input type="datetime-local" value={localTime(String(value))} aria-label={FIELD_LABEL[field]} className={box}
                    onChange={(e) => setBlock(i, { at: e.target.value ? new Date(e.target.value).toISOString() : '' })} />
    }
    return <input value={String(value)} aria-label={FIELD_LABEL[field]} className={box}
                  onChange={(e) => setBlock(i, { [field]: e.target.value })} />
  }

  return (
    <div className="space-y-6">
      <div className={`flex items-start justify-between gap-6 rounded-lg border p-5 ${now.on ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-white'}`}>
        <div>
          <h3 className="text-lg font-medium text-gray-900">Maintenance mode</h3>
          <p className="mt-1 text-sm text-gray-600">
            {now.on
              ? `The website is closed. Visitors see the page below, and ${now.hasPassword ? 'only somebody with the password can book' : 'nobody can book'}.`
              : 'The website is open. Turn this on to close it and show the page below instead.'}
          </p>
          {now.on && now.since && (
            <p className="mt-1 text-xs text-gray-500">
              Closed {new Date(now.since).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}{now.by ? ` by ${now.by}` : ''}.
            </p>
          )}
        </div>
        <Switch on={now.on} onClick={flip} disabled={busy || !mayEdit} label="Maintenance mode" />
      </div>

      <fieldset disabled={!mayEdit} className="rounded-lg border border-gray-200 bg-white p-5">
        <h4 className="text-base font-medium text-gray-900">Password for your team</h4>
        <p className="mt-0.5 text-sm text-gray-600">
          {now.hasPassword
            ? 'A password is set. The maintenance page has “Enter using password” on it, and whoever gives it can use the whole website for 7 days.'
            : 'Set one to let your team use the website while it is closed to everybody else.'}
        </p>
        <p className="mt-1 text-xs text-gray-500">Bookings and payments made that way are real ones.</p>
        <form className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(e) => { e.preventDefault(); if (password.trim()) keepPassword(password.trim()) }}>
          <input value={password} onChange={(e) => { setPassword(e.target.value); setPasswordNote('') }}
                 aria-label="Password" autoComplete="off" maxLength={72}
                 placeholder={now.hasPassword ? 'New password' : 'At least 6 characters'}
                 className="w-full max-w-xs rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
          <button type="submit" disabled={busy || !password.trim()}
                  className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50">
            {now.hasPassword ? 'Change password' : 'Save password'}
          </button>
          {now.hasPassword && (
            <button type="button" disabled={busy} onClick={() => keepPassword('')}
                    className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50">
              Remove
            </button>
          )}
          <span className="text-sm text-gray-600">{passwordNote}</span>
        </form>
      </fieldset>

      <fieldset disabled={!mayEdit} className="space-y-5 rounded-lg border border-gray-200 bg-white p-5">
        <div>
          <h4 className="text-base font-medium text-gray-900">The page visitors see</h4>
          <p className="mt-0.5 text-xs text-gray-500">Saving it does not close the website.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {colour('background', 'Background colour')}
          {colour('text', 'Text colour')}
          {colour('accent', 'Button and line colour')}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <MediaBox label="Background picture" value={page.image} onChange={(image) => change({ image })}
                    hint="Shows until the video plays, or by itself if there is no video." />
          <MediaBox kind="video" label="Background video" value={page.video || ''} onChange={(video) => change({ video })}
                    hint="Plays without sound, again and again. MP4 works on every phone. Keep it small: visitors download it." />
        </div>
        {(page.image || page.video) && (
          <label className="block text-xs font-medium text-gray-600">
            Darken the background <span className="font-mono text-gray-400">{page.shade}%</span>
            <input type="range" min={0} max={90} value={page.shade} onChange={(e) => change({ shade: Number(e.target.value) })}
                   className="mt-1 h-1.5 w-full cursor-pointer accent-primary-600" />
          </label>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-700">Sections</p>
          {page.blocks.map((b, i) => {
            const kind = now.kinds.find((k) => k.type === b.type)
            const writable = Boolean(kind?.fields.length)
            return (
              <div key={i} className={`rounded-md border ${b.on ? 'border-gray-200' : 'border-dashed border-gray-300 bg-gray-50'}`}>
                <div className="flex items-center gap-2 px-3 py-2">
                  <div className="flex flex-col text-gray-400">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"
                            className="rounded hover:bg-gray-100 disabled:opacity-25"><ChevronUpIcon className="h-4 w-4" /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === page.blocks.length - 1} aria-label="Move down"
                            className="rounded hover:bg-gray-100 disabled:opacity-25"><ChevronDownIcon className="h-4 w-4" /></button>
                  </div>
                  <button type="button" onClick={() => writable && setOpen(open === i ? null : i)}
                          className={`min-w-0 flex-1 truncate text-left text-sm ${b.on ? 'text-gray-900' : 'text-gray-400'} ${writable ? '' : 'cursor-default'}`}>
                    {kind?.label || b.type}
                    {writable && <span className="ml-2 text-xs text-primary-700">{open === i ? 'Close' : 'Edit'}</span>}
                  </button>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-500">
                    <input type="checkbox" checked={b.on} onChange={() => setBlock(i, { on: !b.on })} className="accent-primary-600" />
                    Shown
                  </label>
                  <button type="button" aria-label="Remove section" className="rounded p-1 text-gray-300 hover:bg-red-50 hover:text-red-600"
                          onClick={() => { change({ blocks: page.blocks.filter((_, at) => at !== i) }); setOpen(null) }}>
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
                {open === i && writable && (
                  <div className="space-y-3 border-t border-gray-100 px-3 py-3">
                    {kind?.fields.map((field) => (
                      <div key={field}>
                        <span className="mb-1 inline-block text-xs font-medium text-gray-600">{FIELD_LABEL[field] || field}</span>
                        {input(b, i, field)}
                        {FIELD_HINT[field] && <p className="mt-1 text-xs text-gray-400">{FIELD_HINT[field]}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <span className="text-xs text-gray-500">Add a section:</span>
            {now.kinds.map((k) => (
              <button key={k.type} type="button" className="rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50"
                      onClick={() => { change({ blocks: [...page.blocks, { type: k.type, on: true }] }); setOpen(k.fields.length ? page.blocks.length : null) }}>
                + {k.label}
              </button>
            ))}
          </div>
        </div>
      </fieldset>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-gray-200 bg-white px-5 py-3">
        {mayEdit && (
          <>
          <button type="button" onClick={save} disabled={busy || !changed}
                  className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50">
            Save page
          </button>
          <button type="button" onClick={look} disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            <EyeIcon className="h-4 w-4" /> Preview
          </button>
          <button type="button" disabled={busy} onClick={() => { change(now.standard); setOpen(null) }}
                  className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50">
            Use the standard page
          </button>
          </>
        )}
        <span className="text-sm text-gray-600">{note || (changed ? 'Not saved yet.' : '')}</span>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4" onClick={() => setPreview('')}>
          <div className="flex h-full max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg bg-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <p className="text-sm text-gray-700">How visitors will see it. Nothing has been saved or closed.</p>
              <button type="button" onClick={() => setPreview('')} aria-label="Close preview" className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            {/* Scripts, because without them a browser will not start a video by
                itself either. It still has no origin, so it can reach nothing
                of this panel's. */}
            <iframe title="Maintenance page preview" sandbox="allow-scripts" srcDoc={preview} className="w-full flex-1 border-0" />
          </div>
        </div>
      )}
    </div>
  )
}
