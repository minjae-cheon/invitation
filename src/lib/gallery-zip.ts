import type { Snap } from './admin-gallery'

// Use the storage extension and never allow guest metadata to create archive folders.
export function downloadName(item: Snap) {
  const file = item.file_path.split('/').pop()!
  const base = item.original_name?.normalize().replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}() _-]/gu, '').trim()
  // Leave room for the index and extension on filesystems with a 255-byte name limit.
  return (base ? [...base].slice(0, 60).join('') : file.split('.')[0]) + '.' + file.split('.').pop()
}

// Keep large sets of photos and videos in independently downloadable archives.
// A file without size metadata gets its own part. The upload limit is 200 MiB.
export function zipParts(items: Snap[]) {
  const limit = 200 * 1024 ** 2
  const parts: Snap[][] = []
  let remaining = 0
  for (const item of items) {
    const bytes = item.bytes || limit
    if (bytes > remaining) {
      parts.push([])
      remaining = limit
    }
    parts.at(-1)!.push(item)
    remaining -= bytes
  }
  return parts
}

export async function zipOriginals(
  items: Snap[], start: number, signal: AbortSignal,
  original: (item: Snap, signal: AbortSignal) => Promise<Blob>,
  onItem: (index: number) => void,
) {
  const { Zip, ZipPassThrough } = await import('fflate')
  const parts: Blob[] = []
  // Media is already compressed. Avoid building an archive-sized typed array.
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]))
  })
  const step = 1024 ** 2
  try {
    for (const [i, item] of items.entries()) {
      signal.throwIfAborted()
      onItem(i)
      const data = await original(item, signal)
      signal.throwIfAborted()
      if (!data.size || (item.bytes != null && data.size !== item.bytes)) throw new Error('Incomplete file')
      const prefix = String(start + i + 1).padStart(4, '0')
      const entry = new ZipPassThrough(prefix + '_' + downloadName(item))
      zip.add(entry)
      for (let pos = 0; pos < data.size; pos += step) {
        const bytes = await data.slice(pos, pos + step).arrayBuffer()
        signal.throwIfAborted()
        entry.push(new Uint8Array(bytes), pos + step >= data.size)
      }
    }
    zip.end()
    return new Blob(parts, { type: 'application/zip' })
  } catch (error) {
    zip.terminate()
    throw error
  }
}
