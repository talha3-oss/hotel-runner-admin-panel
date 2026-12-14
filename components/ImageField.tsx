'use client'

import { useRef, useState } from 'react'
import {
  PhotoIcon,
  ArrowUpTrayIcon,
  RectangleStackIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import MediaPicker from './MediaPicker'
import { getApiAssetUrl, getUploadLimits, uploadMedia } from '../lib/api'
import { SHARP_ENOUGH, imageLongEdge } from '../lib/imageShrink'

// One way to put a picture in a field, everywhere in the panel.
//
// Half the screens here offered the library and half offered a bare
// <input type="file">, so whether a photograph already on the server could be
// re-used depended on which form you happened to be in -- and the forms that
// could not re-use it uploaded a second copy instead. Hotels, Rooms,
// Locations, Blog and Extras were all on the wrong side of that line.
//
// Both ways are here: Upload sends a new file, Gallery opens the library. The
// file goes through `uploadMedia` either way, which shrinks it in the browser
// and hands it to a server that shrinks it again.

/** What a picked file is reported as: the stored path, not a full URL. */
type Picked = (url: string) => void

/** Said after the upload, not instead of it: the picture is saved either way.
 *  It is here because a screenshot of a photograph looks perfect in this
 *  panel, where it is drawn 130px wide, and soft on the website, where the
 *  same file fills half a screen. */
export function smallPictureNote(edge: number | null) {
  if (edge === null || edge >= SHARP_ENOUGH) return ''
  return `Saved, but this picture is only ${edge}px across. The website draws room and `
    + `hero pictures much larger than that, so it will look soft. `
    + `${SHARP_ENOUGH}px or more on the long side is what they want.`
}

function useUpload(onPicked: Picked, allowSvg?: boolean) {
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState<number | null>(0)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  const send = async (file: File | undefined | null) => {
    if (!file) return
    setBusy(true)
    setPercent(0)
    setError('')
    setNote('')
    const limits = await getUploadLimits()
    // Measured before the shrink, which is the size the person actually has.
    const edge = await imageLongEdge(file).catch(() => null)
    const result = await uploadMedia(file, setPercent, limits.image, allowSvg)
    setBusy(false)
    if (result.success && result.data?.fileUrl) {
      onPicked(result.data.fileUrl)
      setNote(smallPictureNote(edge))
    } else {
      setError(result.message || 'Could not upload that picture.')
    }
  }

  return { busy, percent, error, setError, note, send }
}

/** The two buttons, and the file input behind the first of them. */
function PickButtons({
  onUpload,
  onGallery,
  busy,
  allowSvg,
  multiple,
}: {
  onUpload: (files: FileList | null) => void
  onGallery: () => void
  busy: boolean
  allowSvg?: boolean
  multiple?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        <ArrowUpTrayIcon className="h-4 w-4" />
        Upload
      </button>
      <button
        type="button"
        onClick={onGallery}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        <RectangleStackIcon className="h-4 w-4" />
        Choose from gallery
      </button>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={`image/jpeg,image/png,image/webp,image/gif,image/avif${allowSvg ? ',image/svg+xml' : ''}`}
        className="hidden"
        onChange={(e) => {
          onUpload(e.target.files)
          // Cleared so the same file can be picked again after it is removed;
          // an input fires no change event when the choice has not changed.
          e.target.value = ''
        }}
      />
    </div>
  )
}

function Progress({ percent }: { percent: number | null }) {
  return (
    <div className="mt-2">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
        <div
          className={`h-full rounded-full bg-primary-600 ${
            typeof percent === 'number' ? 'transition-[width] duration-200' : 'w-1/3 animate-pulse'
          }`}
          style={typeof percent === 'number' ? { width: `${percent}%` } : undefined}
        />
      </div>
      <p className="mt-1 text-[11px] text-gray-400">
        {typeof percent === 'number' && percent >= 100 ? 'Finishing up…' : 'Shrinking and uploading…'}
      </p>
    </div>
  )
}

/** One picture: a preview, Upload, Choose from gallery, and Remove. */
export default function ImageField({
  value,
  onChange,
  label,
  hint,
  allowSvg,
  previewClass = 'h-32 w-full',
}: {
  value: string
  onChange: (url: string) => void
  label?: string
  hint?: string
  allowSvg?: boolean
  previewClass?: string
}) {
  const [picking, setPicking] = useState(false)
  const { busy, percent, error, setError, note, send } = useUpload((url) => onChange(url), allowSvg)

  return (
    <div>
      {label && <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>}
      {hint && <p className="mb-2 text-xs text-gray-400">{hint}</p>}

      <div className="grid gap-3 lg:grid-cols-[180px,1fr]">
        <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-2">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={getApiAssetUrl(value)} alt="" className={`${previewClass} rounded object-cover`} />
          ) : (
            <div className={`${previewClass} flex items-center justify-center rounded bg-white text-gray-300`}>
              <PhotoIcon className="h-10 w-10" />
            </div>
          )}
        </div>

        <div className="flex flex-col justify-center">
          <PickButtons
            busy={busy}
            allowSvg={allowSvg}
            onGallery={() => { setError(''); setPicking(true) }}
            onUpload={(files) => send(files?.[0])}
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="mt-2 self-start text-xs text-red-600 hover:underline"
            >
              Remove
            </button>
          )}
          {busy && <Progress percent={percent} />}
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
          {note && <p className="mt-2 text-xs text-amber-700">{note}</p>}
        </div>
      </div>

      {picking && (
        <MediaPicker
          kind="image"
          allowSvg={allowSvg}
          onPick={(url) => onChange(url)}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}

/** Several pictures, added to rather than replaced. Same two ways in. */
export function ImageListField({
  value,
  onChange,
  label,
  hint,
}: {
  value: string[]
  onChange: (urls: string[]) => void
  label?: string
  hint?: string
}) {
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState<number | null>(0)
  const [done, setDone] = useState(0)
  const [total, setTotal] = useState(0)
  // Which tile is being carried, and which one it is currently over. Both
  // are only for drawing; the list itself does not move until the drop.
  const [carrying, setCarrying] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)

  /** The order is the order. The first picture is the cover on a room and
   *  the first one in the strip on a hotel page, and until now the only way
   *  to change either was to remove everything and add it back in the order
   *  you wanted. */
  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= value.length || to >= value.length) return
    const next = value.slice()
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onChange(next)
  }

  // Appended, never assigned. Replacing the list is how adding one photo to a
  // gallery of twelve used to leave the hotel with one.
  const add = (url: string) => {
    if (!url || value.includes(url)) return
    onChange([...value, url])
  }

  const sendAll = async (files: FileList | null) => {
    const list = Array.from(files || [])
    if (list.length === 0) return
    setBusy(true)
    setError('')
    setNote('')
    setTotal(list.length)
    const limits = await getUploadLimits()
    const added: string[] = []
    let smallest: number | null = null
    for (let i = 0; i < list.length; i += 1) {
      setDone(i)
      setPercent(0)
      const edge = await imageLongEdge(list[i]).catch(() => null)
      if (edge !== null && (smallest === null || edge < smallest)) smallest = edge
      const result = await uploadMedia(list[i], setPercent, limits.image)
      if (result.success && result.data?.fileUrl) added.push(result.data.fileUrl)
      else setError(result.message || `Could not upload ${list[i].name}.`)
    }
    setBusy(false)
    setNote(added.length ? smallPictureNote(smallest) : '')
    setTotal(0)
    if (added.length) onChange([...value, ...added.filter((u) => !value.includes(u))])
  }

  return (
    <div>
      {label && <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>}
      {hint && <p className="mb-2 text-xs text-gray-400">{hint}</p>}

      <PickButtons
        busy={busy}
        multiple
        onGallery={() => { setError(''); setPicking(true) }}
        onUpload={sendAll}
      />

      {busy && (
        <>
          <Progress percent={percent} />
          {total > 1 && (
            <p className="mt-1 text-[11px] text-gray-400">Picture {done + 1} of {total}</p>
          )}
        </>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {note && <p className="mt-2 text-xs text-amber-700">{note}</p>}

      {value.length > 0 && (
        <>
          <p className="mt-3 text-xs text-gray-400">
            Drag a picture to put it somewhere else in the order
            {value.length > 1 && ' — the first one is the cover'}.
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-2 md:grid-cols-5">
            {value.map((path, i) => (
              <div
                key={path}
                draggable
                onDragStart={(e) => { setCarrying(i); e.dataTransfer.effectAllowed = 'move' }}
                onDragEnd={() => { setCarrying(null); setOver(null) }}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(i) }}
                onDragLeave={() => setOver((prev) => (prev === i ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault()
                  if (carrying !== null) move(carrying, i)
                  setCarrying(null)
                  setOver(null)
                }}
                className={`group relative cursor-grab rounded active:cursor-grabbing ${
                  carrying === i ? 'opacity-40' : ''
                } ${over === i && carrying !== null && carrying !== i ? 'ring-2 ring-primary-500' : ''}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getApiAssetUrl(path)}
                  alt=""
                  draggable={false}
                  className="h-20 w-full rounded border border-gray-200 object-cover"
                />

                {i === 0 && value.length > 1 && (
                  <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
                    Cover
                  </span>
                )}

                {/* Dragging does not work on a touch screen without a good
                    deal more than this, and the panel is used on one. These
                    do the same job one step at a time. */}
                {value.length > 1 && (
                  <div className="pointer-events-none absolute inset-x-0 top-1 flex justify-between px-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => move(i, i - 1)}
                      disabled={i === 0}
                      title="Move earlier"
                      className="pointer-events-auto rounded bg-white/90 px-1 text-xs leading-5 text-gray-700 shadow ring-1 ring-gray-200 disabled:invisible"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, i + 1)}
                      disabled={i === value.length - 1}
                      title="Move later"
                      className="pointer-events-auto rounded bg-white/90 px-1 text-xs leading-5 text-gray-700 shadow ring-1 ring-gray-200 disabled:invisible"
                    >
                      ›
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onChange(value.filter((p) => p !== path))}
                  title="Remove from the gallery"
                  className="absolute -right-1.5 -top-1.5 rounded-full bg-white p-0.5 text-red-500 opacity-0 shadow ring-1 ring-gray-200 transition-opacity group-hover:opacity-100"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {picking && (
        <MediaPicker
          kind="image"
          onPick={add}
          // A gallery takes as many as are ticked. Appending them in one call
          // rather than one at a time: `add` reads `value` as it was when the
          // picker opened, so a loop over it would keep only the last.
          multiple
          onPickMany={(urls) => {
            const fresh = urls.filter((u) => u && !value.includes(u))
            if (fresh.length) onChange([...value, ...fresh])
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}
