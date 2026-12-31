'use client'

import { useState } from 'react'
import { PhotoIcon, VideoCameraIcon } from '@heroicons/react/24/outline'
import { getApiAssetUrl } from '../lib/api'
import MediaPicker from './MediaPicker'

/** One field for a picture or a video: pick from the library, or upload.
 *
 *  Every one of these could only ever upload. A photograph already in the
 *  library had to be uploaded a second time to be used a second time, which is
 *  how the library ended up with three copies of the same quad bike. The
 *  library comes first now.
 */
export default function MediaBox({
  value,
  onChange,
  kind = 'image',
  label,
  hint,
}: {
  value: string
  onChange: (url: string) => void
  kind?: 'image' | 'video'
  label?: string
  hint?: string
}) {
  const [picking, setPicking] = useState(false)
  const src = value ? (value.startsWith('http') ? value : getApiAssetUrl(value)) : ''
  const noun = kind === 'video' ? 'video' : 'image'

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label || (kind === 'video' ? 'Background Video (optional)' : 'Background Image')}
      </label>
      {hint && <p className="mb-2 text-xs text-gray-400">{hint}</p>}
      <div className="flex items-center gap-4">
        {src ? (
          kind === 'video' ? (
            <video src={src} controls muted playsInline preload="metadata"
              className="h-24 w-40 rounded-xl border border-gray-200 bg-black object-cover flex-shrink-0" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" className="h-24 w-40 rounded-xl object-cover border border-gray-200 flex-shrink-0" />
          )
        ) : (
          <div className="h-24 w-40 rounded-xl border-2 border-dashed border-gray-300 flex items-center justify-center flex-shrink-0 bg-gray-50">
            {kind === 'video'
              ? <VideoCameraIcon className="h-7 w-7 text-gray-300" />
              : <PhotoIcon className="h-7 w-7 text-gray-300" />}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => setPicking(true)}
            className="px-4 py-2 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50">
            {value ? `Change ${noun}` : `Choose or upload ${noun}`}
          </button>
          {value && (
            <button type="button" onClick={() => onChange('')}
              className="px-4 py-2 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
              Remove
            </button>
          )}
        </div>
      </div>

      {picking && (
        <MediaPicker kind={kind} onPick={onChange} onClose={() => setPicking(false)} />
      )}
    </div>
  )
}
