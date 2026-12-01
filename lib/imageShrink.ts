// Shrink a picture in the browser, before it is ever sent.
//
// The server already re-encodes everything it is given
// (`imageShrink.service.js`), and that is still the file that matters --
// nothing here replaces it. But the server only gets to see a file that
// survived multer's size limit, and a photograph straight off a phone does
// not: it is refused at the door with "that image is larger than N MB", and
// from the panel that reads exactly like the compression never happened.
//
// So the first pass happens here. A 6000-pixel, 12 MB camera file leaves the
// browser as a 2560-pixel JPEG of a few hundred kilobytes, arrives well under
// any limit, and the server then does its own, better pass over it.
//
// Three rules, the same three the server keeps:
//
//   - It never loses the upload. Every failure path -- no canvas, a format
//     the browser cannot decode, a toBlob that returns nothing -- returns the
//     original file untouched.
//   - It never grows a file. The re-encode is kept only when it is smaller.
//   - It leaves the shape alone. Aspect ratio held, never enlarged.

/** The longest side a picture is allowed to leave the browser with. The same
 *  number the server uses, so an image that passes here is not resized twice
 *  to the same size. */
const MAX_EDGE = 2560

/** Below this there is nothing worth the risk of re-encoding. */
const FLOOR_BYTES = 200 * 1024

/** Formats worth touching. GIF is absent because it can be animated and a
 *  canvas would flatten it to one frame; SVG because it is not a raster. */
const RASTER = /^image\/(jpeg|png|webp|avif)$/i

/** How far quality may fall below what the owner asked for, when the file is
 *  over the limit at the quality they wanted. Dropping quality costs less
 *  than dropping pixels, so quality goes first. */
const QUALITY_DROPS = [0, 10, 20]

/** And then the picture itself gets smaller, in that order. */
const EDGE_DROPS = [1, 0.75, 0.62]

type Decoded = { bitmap: ImageBitmap | null; image: HTMLImageElement | null; width: number; height: number }

/** The picture, however this browser will give it to us.
 *
 *  createImageBitmap with `from-image` is the only one of the two that
 *  applies the EXIF orientation flag, so a photo taken sideways on a phone
 *  comes out upright. Safari used to refuse the option entirely, hence the
 *  <img> fallback -- which loses the rotation but keeps the upload. */
async function decode(file: File): Promise<Decoded | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { bitmap, image: null, width: bitmap.width, height: bitmap.height }
    } catch {
      /* fall through to the <img> path */
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('decode failed'))
      el.src = url
    })
    return { bitmap: null, image, width: image.naturalWidth, height: image.naturalHeight }
  } catch {
    return null
  } finally {
    // Revoked once the bitmap or the element has the pixels; the canvas draw
    // below does not read the URL again.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

/** Whether any pixel is less than fully opaque.
 *
 *  Transparency is the line between PNG and JPEG: a logo or a cut-out put on
 *  a JPEG comes back on a black square. Read from the drawn canvas rather
 *  than the original, so the cost is bounded by MAX_EDGE however large the
 *  file was. A canvas the browser considers tainted throws; an unreadable
 *  canvas is treated as having alpha, which only means the safer format. */
function hasAlpha(ctx: CanvasRenderingContext2D, width: number, height: number) {
  try {
    const { data } = ctx.getImageData(0, 0, width, height)
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
    return false
  } catch {
    return true
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

/**
 * A smaller version of this picture, or the picture itself.
 *
 * `limitBytes` is the ceiling the upload has to come in under -- the admin's
 * own setting. When it is given, quality and then size are stepped down until
 * the file fits or the steps run out; without it one pass is enough.
 */
export async function shrinkImageFile(
  file: File,
  limitBytes?: number,
  /** What Settings → Uploads asks for, 50–95. */
  quality = 82,
  maxEdge = MAX_EDGE
): Promise<File> {
  if (typeof document === 'undefined') return file
  if (!RASTER.test(file.type)) return file

  const overLimit = typeof limitBytes === 'number' && limitBytes > 0 && file.size > limitBytes

  const decoded = await decode(file)
  if (!decoded || !decoded.width || !decoded.height) return file

  const longest = Math.max(decoded.width, decoded.height)

  // Small, correctly sized and within the limit: nothing left to give.
  if (longest <= maxEdge && file.size < FLOOR_BYTES && !overLimit) {
    decoded.bitmap?.close()
    return file
  }

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    decoded.bitmap?.close()
    return file
  }

  let best: File | null = null

  try {
    for (const drop of EDGE_DROPS) {
      const edge = Math.max(480, Math.round(maxEdge * drop))
      const scale = Math.min(1, edge / longest)
      const width = Math.max(1, Math.round(decoded.width * scale))
      const height = Math.max(1, Math.round(decoded.height * scale))

      canvas.width = width
      canvas.height = height
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage((decoded.bitmap || decoded.image) as CanvasImageSource, 0, 0, width, height)

      // An opaque PNG is where nearly all of the waste is -- every pixel
      // stored exactly, for a photograph. JPEG is the right format for it.
      const type = file.type === 'image/png' && hasAlpha(ctx, width, height) ? 'image/png' : 'image/jpeg'
      const name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/png' ? '.png' : '.jpg')

      for (const step of QUALITY_DROPS) {
        const q = Math.max(0.4, (quality - step) / 100)
        const blob = await toBlob(canvas, type, q)
        if (!blob) continue
        if (!best || blob.size < best.size) {
          best = new File([blob], name, { type, lastModified: file.lastModified })
        }
        // PNG ignores quality, so stepping it again only burns time.
        if (type === 'image/png') break
        if (!limitBytes || blob.size <= limitBytes) break
      }

      if (best && (!limitBytes || best.size <= limitBytes)) break
    }
  } catch {
    return file
  } finally {
    decoded.bitmap?.close()
  }

  // The whole point was fewer bytes. Where there are not fewer, the original
  // was the better file -- unless it is over the limit, in which case even a
  // larger re-encode is the only one that will be accepted.
  if (!best) return file
  if (best.size >= file.size && !overLimit) return file
  return best
}

/** Under this on the long edge, a picture will be drawn larger than it is.
 *  A room photograph fills most of a laptop screen and is asked for at twice
 *  that on a retina display; every room picture on the site arrived at about
 *  1000px, which is where the blur came from. */
export const SHARP_ENOUGH = 1600

/** The long edge of a picture, or null when the browser cannot read it. */
export async function imageLongEdge(file: File): Promise<number | null> {
  if (!/^image\//i.test(file.type) || /svg/i.test(file.type)) return null
  const decoded = await decode(file)
  if (!decoded) return null
  decoded.bitmap?.close()
  const edge = Math.max(decoded.width, decoded.height)
  return edge > 0 ? edge : null
}

export const SHRINK_MAX_EDGE = MAX_EDGE
