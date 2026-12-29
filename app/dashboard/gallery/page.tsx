'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MagnifyingGlassIcon,
  TrashIcon,
  PhotoIcon,
  ArrowTopRightOnSquareIcon,
  ExclamationTriangleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlayIcon,
  VideoCameraIcon,
  ArrowUpTrayIcon,
} from '@heroicons/react/24/outline'
import {
  fetchGallery,
  deleteGalleryImage,
  galleryThumbUrl,
  getApiAssetUrl,
  uploadMedia,
  getUploadLimits,
  DEFAULT_UPLOAD_LIMITS,
  isVideoFile,
  UploadLimits,
  GalleryFile,
  GalleryDetails,
  fetchGalleryDetails,
} from '../../../lib/api'
import { UploadBar } from '../../../components/MediaPicker'
import ConfirmDialog from '../../../components/ConfirmDialog'
import Allow from '../../../components/Allow'

// The address of the API is not worked out here any more. This file read
// NEXT_PUBLIC_API_BASE_URL while every other screen in the panel reads
// NEXT_PUBLIC_API_URL -- only the second is set, so this one quietly fell back
// to localhost and "Open full size" sent people to a server on their own
// machine.
const PER_PAGE = 48

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** One line of the detail panel: what it is on the left, what it says on the
 *  right, and an optional sentence under it for anything that needs more
 *  than a value. */
function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-xs uppercase tracking-wide text-gray-400">{label}</dt>
        <dd className="min-w-0 break-words text-right text-sm text-gray-800">{value}</dd>
      </div>
      {hint && <p className="mt-0.5 text-right text-[11px] leading-snug text-gray-400">{hint}</p>}
    </div>
  )
}

export default function GalleryPage() {
  const [files, setFiles] = useState<GalleryFile[]>([])
  const [folders, setFolders] = useState<string[]>([])
  const [folder, setFolder] = useState('')
  const [total, setTotal] = useState(0)
  const [totalBytes, setTotalBytes] = useState(0)
  const [pages, setPages] = useState(1)
  const [page, setPage] = useState(1)

  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<GalleryFile | null>(null)
  // Fetched when a file is opened rather than with the listing: dimensions
  // mean opening the file, and the listing covers every picture on the disk.
  const [details, setDetails] = useState<GalleryDetails | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  // Which file is being asked about, and whether the question has already
  // been asked once -- the list is a few seconds old, so a file can be put
  // to use between the page drawing it and the delete reaching the server.
  const [pendingDelete, setPendingDelete] = useState<GalleryFile | null>(null)
  const [askedTwice, setAskedTwice] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [percent, setPercent] = useState<number | null>(0)
  const [uploadLabel, setUploadLabel] = useState('')
  // Kept apart from the listing's own error, which load() clears every time
  // it runs -- and it runs immediately after an upload, so a refusal was
  // written and wiped in the same breath. That is the flash with nothing
  // left behind.
  const [uploadError, setUploadError] = useState('')
  const [limits, setLimits] = useState<UploadLimits>(DEFAULT_UPLOAD_LIMITS)
  const uploadRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!preview) { setDetails(null); return }
    const token = localStorage.getItem('adminToken')
    if (!token) return
    let live = true
    setDetails(null)
    setDetailsLoading(true)
    fetchGalleryDetails(token, preview.folder, preview.name)
      .then((r) => { if (live && r.success && r.file) setDetails(r.file) })
      .catch(() => {})
      .finally(() => { if (live) setDetailsLoading(false) })
    return () => { live = false }
  }, [preview])

  // The search box asks the server, so it waits for a pause in typing rather
  // than sending a request per keystroke.
  const [term, setTerm] = useState('')
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current)
    debounce.current = setTimeout(() => { setTerm(search); setPage(1) }, 300)
    return () => { if (debounce.current) clearTimeout(debounce.current) }
  }, [search])

  const load = useCallback(async () => {
    const token = localStorage.getItem('adminToken')
    if (!token) return
    setLoading(true)
    setError('')
    try {
      const result = await fetchGallery(token, { search: term, page, limit: PER_PAGE, folder })
      if (result.success) {
        setFiles(result.files || [])
        setFolders(result.folders || [])
        setTotal(result.total || 0)
        setTotalBytes(result.totalBytes || 0)
        setPages(result.pages || 1)
      } else {
        setError(result.message || 'Could not load the gallery.')
      }
    } catch {
      setError('Could not reach the server.')
    } finally {
      setLoading(false)
    }
  }, [term, page, folder])

  useEffect(() => { load() }, [load])

  useEffect(() => { getUploadLimits().then(setLimits).catch(() => {}) }, [])

  // The library could only ever be filled from somewhere else -- a section
  // editor, a hotel's photos -- so a video or a picture you wanted on hand
  // before deciding where it went had nowhere to go. Which endpoint a file
  // takes is decided by what it is, not by asking the person to say.
  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const list = Array.from(files)
    setUploading(true)
    setUploadError('')

    const failed: string[] = []
    for (let i = 0; i < list.length; i += 1) {
      const file = list[i]
      const video = isVideoFile(file)
      const limitMb = video ? limits.video : limits.image

      // Only a video is judged on the size it arrived at. A picture is shrunk
      // first and judged on what comes out of that -- this turned away a
      // 3.4 MB PNG against a 1 MB limit without ever shrinking it, which is
      // exactly the step that would have brought it to 440 KB. The same
      // photograph saved as a JPEG went through, which is what made it look
      // like PNGs were broken.
      if (video && file.size > limitMb * 1024 * 1024) {
        const mb = Math.round((file.size / 1024 / 1024) * 10) / 10
        failed.push(`${file.name}: ${mb} MB, over the ${limitMb} MB limit`)
        continue
      }

      setUploadLabel(list.length > 1 ? `${file.name} (${i + 1} of ${list.length})` : file.name)
      setPercent(0)
      const result = await uploadMedia(file, setPercent, limitMb)
      if (!result.success) failed.push(`${file.name}: ${result.message || 'refused'}`)
    }

    setUploading(false)
    setUploadLabel('')
    setPage(1)
    // Reloaded first, because load() clears the listing's error -- and the
    // upload's own message has to outlive that.
    await load()
    if (failed.length) setUploadError(failed.join(' · '))
  }

  const remove = (file: GalleryFile) => {
    setAskedTwice(false)
    setPendingDelete(file)
  }

  const closeDelete = () => {
    setPendingDelete(null)
    setAskedTwice(false)
  }

  const confirmDelete = async () => {
    const file = pendingDelete
    const token = localStorage.getItem('adminToken')
    if (!file || !token) return

    setDeleting(file.name)
    try {
      const result = await deleteGalleryImage(token, file.folder, file.name, file.inUse || askedTwice)

      // It was in use after all. Rather than leave the person at a dead end
      // with a message and no button, the same dialog asks again -- with the
      // warning it could not have shown the first time.
      if (!result.success && result.inUse && !askedTwice) {
        setAskedTwice(true)
        return
      }

      if (result.success) {
        closeDelete()
        setPreview(null)
        await load()
      } else {
        setError(result.message || 'Could not delete the image.')
        closeDelete()
      }
    } catch {
      setError('Could not reach the server.')
      closeDelete()
    } finally {
      setDeleting(null)
    }
  }

  const inUseCount = files.filter((f) => f.inUse).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="order-2 sm:order-1">
          <h1 className="text-2xl font-bold text-gray-900">Gallery</h1>
          <p className="mt-1 text-sm text-gray-500">
            Every picture and video uploaded anywhere in the panel. {total} file{total === 1 ? '' : 's'},
            {' '}{formatBytes(totalBytes)} in all.
          </p>
        </div>

        <div className="order-1 sm:order-2">
          <Allow to="write" module="gallery">
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              <ArrowUpTrayIcon className="h-4 w-4" />
              {uploading ? 'Uploading…' : 'Upload'}
            </button>
          </Allow>
          <input
            ref={uploadRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/ogg,video/quicktime"
            className="hidden"
            onChange={(e) => { upload(e.target.files); e.target.value = '' }}
          />
          <p className="mt-1 text-right text-xs text-gray-400">
            Pictures are shrunk here first, to {limits.image} MB · videos to {limits.video} MB
          </p>
        </div>
      </div>

      {uploading && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          {uploadLabel && (
            <p className="truncate border-b border-gray-100 px-5 pt-3 text-xs font-medium text-gray-700">{uploadLabel}</p>
          )}
          <UploadBar percent={percent} />
        </div>
      )}

      {(error || uploadError) && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {uploadError || error}
        </div>
      )}

      {/* Search and folder filter */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by file name…"
            className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <select
          value={folder}
          onChange={(e) => { setFolder(e.target.value); setPage(1) }}
          className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="">All folders (pictures and videos)</option>
          {folders.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
      </div>

      {inUseCount > 0 && (
        <p className="text-xs text-gray-400">
          A green dot means the file is in use somewhere on the site. {inUseCount} on this page.
        </p>
      )}

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-square animate-pulse rounded-lg bg-gray-200" />
          ))}
        </div>
      ) : files.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white py-20 text-center">
          <PhotoIcon className="mx-auto h-10 w-10 text-gray-300" />
          <p className="mt-3 text-sm font-medium text-gray-700">
            {term ? 'Nothing matches that name' : 'Nothing uploaded yet'}
          </p>
          {term && <p className="mt-1 text-sm text-gray-400">Try part of the name instead.</p>}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {files.map((file) => (
            <div
              key={`${file.folder}/${file.name}`}
              className="group relative overflow-hidden rounded-lg border border-gray-200 bg-white"
            >
              <button
                type="button"
                onClick={() => setPreview(file)}
                className="relative block aspect-square w-full bg-gray-50"
                title={file.name}
              >
                {file.kind === 'video' ? (
                  <>
                    {/* No thumbnail to show: the browser is asked for the
                        opening moments only, which is enough to draw a frame
                        and costs far less than the whole file. */}
                    <video
                      src={getApiAssetUrl(file.url)}
                      preload="metadata"
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 ring-1 ring-white/30">
                        <PlayIcon className="h-4 w-4 translate-x-[1px] text-white" />
                      </span>
                    </span>
                  </>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={galleryThumbUrl(file, 320)}
                    alt={file.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                )}
              </button>

              {file.inUse && (
                <span
                  title="In use on the site"
                  className="absolute left-2 top-2 h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-white"
                />
              )}

              <Allow to="delete" module="gallery">
                <button
                  type="button"
                  onClick={() => remove(file)}
                  disabled={deleting === file.name}
                  title="Delete this image"
                  className="absolute right-2 top-2 rounded-md bg-white/90 p-1.5 text-red-500 opacity-0 shadow transition-opacity hover:bg-white group-hover:opacity-100 disabled:opacity-50"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </Allow>

              <div className="px-2 py-1.5">
                <p className="truncate text-[11px] text-gray-600" title={file.name}>{file.name}</p>
                <p className="text-[10px] text-gray-400">
                  {formatBytes(file.size)} · {formatDate(file.uploadedAt)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pager */}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => setPage((p) => Math.max(p - 1, 1))}
            disabled={page <= 1}
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            <ChevronLeftIcon className="h-4 w-4" /> Previous
          </button>
          <span className="text-sm text-gray-500">Page {page} of {pages}</span>
          <button
            onClick={() => setPage((p) => Math.min(p + 1, pages))}
            disabled={page >= pages}
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            Next <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Full size preview */}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
          onClick={() => setPreview(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white md:flex-row"
            onClick={(e) => e.stopPropagation()}
          >
            {/* The picture, as large as the panel beside it allows. */}
            <div className="flex min-h-[40vh] flex-1 items-center justify-center bg-gray-900/5 p-4 md:min-h-0">
              {preview.kind === 'video' ? (
                <video
                  src={getApiAssetUrl(preview.url)}
                  controls
                  autoPlay
                  muted
                  playsInline
                  className="max-h-[80vh] w-auto max-w-full"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={galleryThumbUrl(preview, 1200)}
                  alt={preview.name}
                  className="max-h-[80vh] w-auto max-w-full object-contain"
                />
              )}
            </div>

            {/* What it is. Everything here is read from the file itself when
                it is opened, except the shrink, which is read from what the
                upload wrote down at the time. */}
            <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-t border-gray-100 md:w-80 md:border-l md:border-t-0">
              <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-3">
                <p className="min-w-0 break-words text-sm font-semibold text-gray-900">{preview.name}</p>
                <button
                  onClick={() => setPreview(null)}
                  className="shrink-0 text-xl leading-none text-gray-400 hover:text-gray-700"
                  aria-label="Close"
                >
                  &times;
                </button>
              </div>

              <dl className="divide-y divide-gray-100 px-5 text-sm">
                <Fact label="Folder" value={preview.folder} />
                <Fact
                  label="Type"
                  value={details?.format
                    ? details.format.toUpperCase()
                    : preview.kind === 'video'
                      ? 'Video'
                      : (preview.name.split('.').pop() || '').toUpperCase()}
                />
                <Fact
                  label="Dimensions"
                  value={details?.width && details?.height
                    ? `${details.width} × ${details.height}`
                    : detailsLoading ? 'Reading…' : '—'}
                />
                <Fact label="File size" value={formatBytes(preview.size)} />
                <Fact label="Uploaded" value={formatDate(preview.uploadedAt)} />
                <Fact
                  label="Compressed"
                  value={
                    detailsLoading
                      ? 'Reading…'
                      : details?.shrunk
                        ? `${formatBytes(details.shrunk.before)} → ${formatBytes(details.shrunk.after)}`
                        : 'Left as it was'
                  }
                  hint={
                    details?.shrunk
                      ? `${Math.max(0, Math.round((1 - details.shrunk.after / details.shrunk.before) * 100))}% smaller`
                        + (details.shrunk.reason ? ` — ${details.shrunk.reason}` : '')
                      : details
                        ? 'Either it was already small enough, or it went up before this was recorded.'
                        : undefined
                  }
                />
              </dl>

              {/* Two things worth saying loudly rather than as another row. */}
              {details?.palette && (
                <div className="mx-5 mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                  <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    This PNG holds only 256 colours — what the old upload bug left behind. It
                    cannot be repaired; uploading the original again is the only fix.
                  </span>
                </div>
              )}

              {details && details.width !== null && details.width < 1600 && !details.palette && (
                <div className="mx-5 mt-3 rounded-lg bg-gray-50 px-3 py-2.5 text-xs text-gray-600">
                  Only {details.width}px across. The website draws room and hero pictures much
                  larger than that, so this one will look soft there.
                </div>
              )}

              {preview.inUse && (
                <div className="mx-5 mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                  <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>This file is in use on the site. Deleting it leaves a gap wherever it appears.</span>
                </div>
              )}

              <div className="mt-auto flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3">
                <a
                  href={getApiAssetUrl(preview.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
                >
                  <ArrowTopRightOnSquareIcon className="h-4 w-4" /> Open full size
                </a>
                <Allow to="delete" module="gallery">
                  <button
                    onClick={() => remove(preview)}
                    disabled={deleting === preview.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
                  >
                    <TrashIcon className="h-4 w-4" />
                    {deleting === preview.name ? 'Deleting…' : 'Delete'}
                  </button>
                </Allow>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* In the page rather than the browser's own box: it can name the file
          it means, show why deleting it matters, and look like the rest of
          the panel instead of like something has gone wrong. */}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete?.kind === 'video' ? 'Delete this video?' : 'Delete this picture?'}
        lines={pendingDelete ? [<span key="n" className="break-all font-medium text-gray-700">{pendingDelete.name}</span>] : []}
        warning={
          askedTwice
            ? 'It has been put to use on the site since this page was drawn. Deleting it now will leave a gap wherever it appears.'
            : pendingDelete?.inUse
              ? `This file is in use on the site. Deleting it leaves a broken ${pendingDelete.kind === 'video' ? 'video' : 'picture'} wherever it appears.`
              : 'This cannot be undone.'
        }
        confirmLabel={askedTwice ? 'Delete it anyway' : 'Delete'}
        tone="danger"
        busy={deleting !== null}
        onCancel={closeDelete}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
