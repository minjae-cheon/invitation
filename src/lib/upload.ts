import { supabase, supabaseKey, supabaseUrl } from './supabase'

const MB = 1024 * 1024
const chunkSize = 6 * MB
const bucket = 'wedding-snap'
const maxMB = Number(import.meta.env.PUBLIC_SNAP_MAX_MB)
export const maxSnapMB = maxMB > 0 && maxMB <= 200 ? maxMB : 200

const formats = new Map([
  ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'],
  ['webp', 'image/webp'], ['heic', 'image/heic'], ['heif', 'image/heif'],
  ['mp4', 'video/mp4'], ['mov', 'video/quicktime'], ['webm', 'video/webm'], ['m4v', 'video/x-m4v'],
])
export const snapAccept = [...formats].map(([ext, type]) => `.${ext},${type}`).join(',')

function format(file: File) {
  // Some mobile file pickers supply no MIME type for HEIF or MOV.
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const type = !file.type || file.type === 'application/octet-stream' ? formats.get(ext) : file.type
  return [...formats].find(([, mime]) => mime === type)
}

export function validateSnap(file: File): string | null {
  if (!file.size) return '비어 있는 파일이에요.'
  if (!format(file)) return 'JPG, PNG, WebP, HEIC, HEIF 사진이나 MP4, MOV, WebM, M4V 영상을 선택해 주세요.'
  if (file.size > maxSnapMB * MB) return `파일 하나당 ${maxSnapMB}MB 이하로 선택해 주세요.`
  return null
}

type UploadOptions = {
  name?: string
  message?: string
  sessionId?: string
  onProgress?: (percent: number) => void
  signal?: AbortSignal
}

export async function uploadSnap(file: File, options: UploadOptions = {}): Promise<void> {
  if (!supabase) throw new Error('아직 사진 저장소가 연결되지 않았어요.')
  const { signal, onProgress, sessionId = crypto.randomUUID() } = options
  signal?.throwIfAborted()
  const reason = validateSnap(file)
  if (reason) throw new Error(reason)
  const [extension, contentType] = format(file)!
  const path = `${sessionId}/${crypto.randomUUID()}.${extension}`
  const metadata = JSON.stringify({
    name: options.name?.trim().slice(0, 30) || '',
    message: options.message?.trim().slice(0, 500) || '',
    originalName: file.name,
  })
  const progress = (sent: number, total: number) => {
    if (total > 0) onProgress?.(Math.min(99, Math.floor(sent / total * 100)))
  }
  const failed = new Error('전송하지 못했어요. 접수 기간과 인터넷 연결을 확인해 주세요.')
  const storage = `${supabaseUrl}/storage/v1`
  onProgress?.(0)

  if (file.size <= chunkSize) {
    // Standard Storage upload over XHR to support progress and cancellation.
    const body = new FormData()
    body.append('cacheControl', '3600')
    body.append('metadata', metadata)
    body.append('file', file.slice(0, file.size, contentType), file.name)
    const xhr = new XMLHttpRequest()
    const cancel = () => xhr.abort()
    await new Promise<void>((resolve, reject) => {
      xhr.open('POST', `${storage}/object/${bucket}/${path}`)
      xhr.setRequestHeader('apikey', supabaseKey)
      xhr.upload.onprogress = event => progress(event.loaded, event.total)
      xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(failed)
      xhr.onerror = xhr.ontimeout = () => reject(failed)
      xhr.timeout = 120_000
      xhr.onabort = () => reject(signal?.reason)
      signal?.addEventListener('abort', cancel, { once: true })
      xhr.send(body)
    }).finally(() => signal?.removeEventListener('abort', cancel))
  } else {
    // TUS retries from the last confirmed offset without persisting guest metadata locally.
    const { Upload } = await import('tus-js-client')
    signal?.throwIfAborted()
    let cancel: () => void
    await new Promise<void>((resolve, reject) => {
      const upload = new Upload(file, {
        endpoint: `${storage}/upload/resumable`,
        headers: { apikey: supabaseKey },
        metadata: { bucketName: bucket, objectName: path, contentType, cacheControl: '3600', metadata },
        chunkSize,
        uploadDataDuringCreation: true,
        storeFingerprintForResuming: false,
        retryDelays: [1000, 3000, 5000, 10000],
        onProgress: progress,
        onSuccess: () => resolve(),
        onError: () => reject(failed),
      })
      cancel = () => {
        void upload.abort()
        reject(signal?.reason)
      }
      signal?.addEventListener('abort', cancel, { once: true })
      upload.start()
    }).finally(() => signal?.removeEventListener('abort', cancel))
  }
  onProgress?.(100)
}
