import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import readExif from 'exif-reader'
import sharp from 'sharp'
import { RequestError } from '../lib/errors.js'

/** The longest side, and the round ones in lists. */
const largePx = 1600
const smallPx = 240
/** Enough for any phone. Stops a small file that unpacks into a huge picture. */
const limitInputPixels = 120_000_000

/** The day on the camera's own clock, if the picture says. */
function dayTaken(exif: Buffer | undefined): string | undefined {
  if (!exif) return undefined
  try {
    // It has no time zone, and is given as if it were UTC.
    const taken = readExif(exif).Photo?.DateTimeOriginal
    return taken?.toISOString().slice(0, 10)
  } catch {
    return undefined
  }
}

/**
 * Makes the two pictures that are kept. Both are drawn again from the pixels, so nothing else in
 * the file, such as where it was taken, is carried over.
 */
export async function readPhoto(original: Buffer) {
  try {
    const picture = sharp(original, { limitInputPixels })
    const { exif } = await picture.metadata()
    const [large, small] = await Promise.all([
      picture
        .clone()
        .autoOrient()
        .resize(largePx, largePx, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer({ resolveWithObject: true }),
      picture.clone().autoOrient().resize(smallPx, smallPx).webp({ quality: 75 }).toBuffer(),
    ])
    const { width, height } = large.info
    return { large: large.data, small, width, height, on: dayTaken(exif) }
  } catch {
    throw new RequestError(400, "Potluck can't read that file. Use a JPEG, PNG or WebP photo.")
  }
}

/** The picture files. Each is written once and never changed. */
export function photoFiles(dir: string) {
  const root = resolve(dir)
  const path = (id: string, size: 'large' | 'small') =>
    join(root, size === 'large' ? `${id}.webp` : `${id}-small.webp`)

  const remove = async (id: string) => {
    await Promise.all([rm(path(id, 'large'), { force: true }), rm(path(id, 'small'), { force: true })])
  }

  async function write(to: string, data: Buffer) {
    // Renamed when complete, so half a picture is never shown or backed up.
    await writeFile(`${to}.partial`, data, { mode: 0o600 })
    await rename(`${to}.partial`, to)
  }

  return {
    path,
    remove,
    has: (id: string) => access(path(id, 'large')).then(() => true, () => false),
    async save(id: string, { large, small }: { large: Buffer; small: Buffer }) {
      await mkdir(root, { recursive: true })
      await write(path(id, 'large'), large)
      await write(path(id, 'small'), small)
    },
  }
}

export type PhotoFiles = ReturnType<typeof photoFiles>
