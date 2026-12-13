import { supabase, closedNotices } from '../lib/supabase'
import { maxSnapMB, snapAccept, uploadSnap, validateSnap } from '../lib/upload'

const maxFiles = 10
const demo = !supabase
const form = document.querySelector<HTMLFormElement>('#snap-form')!
const picker = form.querySelector<HTMLInputElement>('#snap-files')!
const selection = form.querySelector<HTMLElement>('#snap-selection')!
const list = form.querySelector<HTMLUListElement>('#snap-list')!
const template = form.querySelector<HTMLTemplateElement>('#snap-item')!
const clear = form.querySelector<HTMLButtonElement>('#snap-clear')!
const author = form.querySelector<HTMLInputElement>('#snap-name')!
const message = form.querySelector<HTMLTextAreaElement>('#snap-message')!
const send = form.querySelector<HTMLButtonElement>('#snap-send')!
const stop = form.querySelector<HTMLButtonElement>('#snap-stop')!
const feedback = form.querySelector<HTMLElement>('#snap-status')!
const error = form.querySelector<HTMLElement>('#snap-error')!
const success = document.querySelector<HTMLElement>('#snap-done')!

type Item = {
  file: File
  row: HTMLLIElement
  url: string
  done: boolean
}

let items: Item[] = []
let current: AbortController | undefined
let sessionId: string | undefined

form.querySelector<HTMLElement>('#snap-demo')!.hidden = !demo
void closedNotices().then(({ snap }) => {
  if (!snap || current || items.length) return
  const notice = document.getElementById('snap-closed')!
  notice.textContent = snap
  notice.hidden = false
  form.hidden = true
})
picker.accept = snapAccept
form.querySelector('#snap-limit')!.textContent =
  `한 번에 ${maxFiles}개까지 · 파일당 최대 ${maxSnapMB}MB`

function syncControls() {
  const busy = !!current
  const pending = items.filter(item => !item.done).length
  const sent = items.length - pending
  selection.hidden = !items.length
  form.querySelector('#snap-count')!.textContent = `선택한 파일 ${items.length} / ${maxFiles}`
  clear.disabled = picker.disabled = busy
  for (const { row } of items) row.querySelector('button')!.disabled = busy
  clear.textContent = sent ? '목록 비우기' : '선택 해제'
  author.readOnly = message.readOnly = busy
  send.disabled = busy || !pending
  stop.hidden = !busy
  send.textContent = busy
    ? (demo ? '미리보기 중…' : '보내는 중…')
    : demo ? '전송 미리보기' : sent || items.some(i => i.row.dataset.state === 'failed')
      ? '남은 파일 보내기' : '선물 보내기'
}

function discard(item: Item) {
  URL.revokeObjectURL(item.url)
  item.row.remove()
  items = items.filter(i => i !== item)
  if (!items.length) sessionId = undefined
  feedback.textContent = error.textContent = ''
}

function append(file: File) {
  const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement
  const item = { row, file, url: URL.createObjectURL(file), done: false }
  items.push(item)
  row.querySelector('.filename')!.textContent = file.name
  row.querySelector('.state')!.textContent = file.size < 1024 ** 2
    ? Math.ceil(file.size / 1024) + ' KB'
    : (file.size / 1024 ** 2).toFixed(1) + ' MB'
  row.querySelector('progress')!.setAttribute('aria-label', file.name + ' 진행률')
  const remove = row.querySelector('button')!
  remove.setAttribute('aria-label', file.name + ' 선택 취소')
  remove.onclick = () => {
    discard(item)
    syncControls()
    picker.focus()
  }

  const preview = row.querySelector<HTMLElement>('.preview')!
  const isVideo = file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(file.name)
  const media = document.createElement(isVideo ? 'video' : 'img')
  if (media instanceof HTMLVideoElement) {
    media.muted = media.playsInline = true
    media.preload = 'metadata'
  } else {
    media.alt = ''
    media.decoding = 'async'
  }
  // Some mobile browsers can upload an original HEIC/MOV despite lacking a preview codec.
  media.onerror = () => { preview.textContent = isVideo ? '영상' : '사진' }
  media.src = item.url + (isVideo ? '#t=0.01' : '')
  preview.append(media)
  list.append(row)
}

picker.onchange = () => {
  error.textContent = feedback.textContent = ''
  const notices = new Set<string>()
  for (const file of Array.from(picker.files ?? [])) {
    if (items.length === maxFiles) {
      notices.add(`한 번에 ${maxFiles}개까지 선택할 수 있어요.`)
      break
    }
    const problem = validateSnap(file)
    if (problem) {
      notices.add(problem)
    } else if (items.some(i => i.file.name === file.name && i.file.size === file.size &&
      i.file.lastModified === file.lastModified)) {
      notices.add('이미 선택한 파일은 제외했어요.')
    } else {
      append(file)
    }
  }
  picker.value = ''
  error.textContent = Array.from(notices).join(' ')
  syncControls()
}

clear.onclick = () => {
  items.forEach(discard)
  syncControls()
}

async function previewUpload(onProgress: (percent: number) => void, signal: AbortSignal) {
  for (let i = 1; i <= 10; i++) {
    await new Promise(resolve => setTimeout(resolve, 65))
    signal.throwIfAborted()
    onProgress(i * 10)
  }
}

stop.onclick = () => current?.abort()
form.onsubmit = async event => {
  event.preventDefault()
  if (current || !items.length) return
  const controller = new AbortController()
  const { signal } = controller
  current = controller
  syncControls()
  error.textContent = ''
  // Only transmit the next file when the previous one finishes, including on retries.
  for (const [index, item] of items.entries()) {
    if (item.done || signal.aborted) continue
    const label = item.row.querySelector<HTMLElement>('.state')!
    const progress = item.row.querySelector('progress')!
    const onProgress = (percent: number) => {
      progress.value = percent
      label.textContent = Math.round(percent) + '%'
    }
    feedback.textContent = `${items.length}개 중 ${index + 1}번째 ${demo ? '미리보기' : '전송'} 중 · 화면을 닫지 마세요.`
    item.row.dataset.state = 'sending'
    progress.hidden = false
    onProgress(0)
    try {
      if (demo) {
        await previewUpload(onProgress, signal)
      } else {
        sessionId ??= crypto.randomUUID()
        await uploadSnap(item.file, {
          name: author.value.trim(), message: message.value.trim(), sessionId, onProgress, signal,
        })
      }
      item.done = true
      item.row.dataset.state = 'done'
      label.textContent = demo ? '미리보기 완료' : '전송 완료'
      item.row.querySelector('button')!.hidden = true
    } catch {
      item.row.dataset.state = 'failed'
      label.textContent = signal.aborted ? '중지됨' : '전송 실패'
    } finally {
      progress.hidden = true
    }
  }
  current = undefined
  const pending = items.filter(item => !item.done).length
  if (pending) {
    feedback.textContent = `${items.length - pending}개 완료 · ${pending}개 남음`
    error.textContent = signal.aborted
      ? '중지했어요. 남은 파일만 다시 보낼 수 있어요.'
      : '전송하지 못한 파일이 있어요. 인터넷 연결과 접수 기간을 확인해 주세요.'
  } else {
    const title = success.querySelector('h2')!
    title.textContent = demo ? '미리보기를 마쳤어요.' : '소중한 순간, 잘 받았어요.'
    success.querySelector('#snap-result')!.textContent = demo
      ? '파일과 입력 내용은 어디에도 전송되지 않았어요.'
      : `보내주신 ${items.length}개의 선물, 오래도록 간직할게요.`
    form.hidden = true
    success.hidden = false
    items.forEach(discard)
    form.reset()
    title.focus()
  }
  syncControls()
}

document.querySelector<HTMLButtonElement>('#snap-more')!.onclick = () => {
  success.hidden = true
  form.hidden = false
  picker.focus()
}

syncControls()
