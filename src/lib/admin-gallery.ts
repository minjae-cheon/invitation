import { supabase } from './supabase-admin'
import { AdminLoginError } from './rsvp-admin'

export type Snap = {
  file_path: string
  created_at: string
  guest_name: string | null
  message: string | null
  original_name: string | null
  bytes: number | null
}
export type SnapPage = { photos: number; videos: number; total: number; items: Snap[] }
export const pageSize = 24
export const isVideo = (item: Snap) => /\.(mp4|mov|webm|m4v)$/.test(item.file_path)
const privateFiles = supabase?.storage.from('wedding-snap')

export class GallerySetupError extends Error {}

export async function listSnaps(kind: string, search: string, offset: number, signal: AbortSignal): Promise<SnapPage> {
  if (!supabase) return { photos: 0, videos: 0, total: 0, items: [] }
  const { data, error, status } = await supabase.rpc('list_wedding_snaps', {
    p_kind: kind, p_search: search, p_offset: offset,
  }).abortSignal(signal)
  if (error?.code === 'PGRST202') throw new GallerySetupError()
  if (error?.code === '42501' || status === 401 || status === 403) throw new AdminLoginError()
  if (error || !Array.isArray(data?.items)) throw new Error('스냅 목록을 불러오지 못했어요.')
  return data
}

// Use the object extension assigned by the upload form, regardless of guest metadata.
export function downloadName(item: Snap) {
  const extension = item.file_path.split('.').pop()
  const base = item.original_name?.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}() _-]/gu, '').trim().slice(0, 100)
  return (base || item.file_path.split('/').pop()!.split('.')[0]) + '.' + extension
}

export async function original(item: Snap, signal: AbortSignal): Promise<Blob> {
  if (!privateFiles) throw new Error()
  const { data, error } = await privateFiles.download(item.file_path, {}, { signal, cache: 'no-store' })
  if (error?.status === 401 || error?.status === 403) throw new AdminLoginError()
  if (error || !data) throw new Error()
  return data
}

// Allow range playback without loading the entire original into phone memory.
export async function playbackUrl(item: Snap) {
  if (!privateFiles) throw new Error()
  const { data, error } = await privateFiles.createSignedUrl(item.file_path, 300)
  if (error?.status === 401 || error?.status === 403) throw new AdminLoginError()
  if (error || !data) throw new Error()
  return data.signedUrl
}
