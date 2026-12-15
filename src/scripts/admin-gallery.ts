import { AdminLoginError, demo } from '../lib/rsvp-admin'
import { downloadName, GallerySetupError, isVideo, listSnaps, original, pageSize, playbackUrl, type Snap } from '../lib/admin-gallery'
import gallerySql from '../../supabase/enable-snap-gallery.sql?raw'

const el = <T extends HTMLElement = HTMLElement>(key: string) => document.getElementById('gallery-' + key) as T
const format = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
})
const shortDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' })
const sender = (item: Snap) => item.guest_name?.trim() || '이름을 남기지 않은 하객'
const fallback = '미리보기가 어려운 파일이에요. 원본을 저장해 확인해 주세요.'

export function setupGallery(onExpired: () => void) {
  const grid = el('grid')
  const kinds = el('tools').querySelectorAll<HTMLButtonElement>('[data-kind]')
  const search = el<HTMLInputElement>('search')
  const tile = el<HTMLTemplateElement>('tile')
  const empty = el('empty')
  const status = el('status')
  const dialog = el<HTMLDialogElement>('viewer')
  const media = el('media')
  const note = el('media-status')
  const download = el<HTMLButtonElement>('download')
  const downloadLabel = download.querySelector('span')!
  let request = new AbortController()
  let kind = 'all'
  let offset = 0
  let items: Snap[] = []
  let active = -1
  let timer: number
  let viewed = 0

  // Keep at most one page of private images. Cards and the viewer share a single fetch.
  const photos = new Map<string, Promise<string>>()
  const urls = new Set<string>()
  function photo(item: Snap) {
    const path = item.file_path
    const existing = photos.get(path)
    if (existing) return existing
    const { signal } = request
    const fetching = original(item, signal).then(blob => {
      signal.throwIfAborted()
      const url = URL.createObjectURL(blob)
      urls.add(url)
      return url
    }).catch(error => {
      if (!signal.aborted) photos.delete(path)
      throw error
    })
    photos.set(path, fetching)
    return fetching
  }

  let fetching = 0
  const pending = new Map<Element, Snap>()
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!grid.contains(target)) continue
      if (isIntersecting) pending.set(target, items[Number((target as HTMLElement).dataset.index)])
      else pending.delete(target)
    }
    fillThumbnails()
  }, { rootMargin: '180px' })

  function fillThumbnails() {
    while (pending.size && fetching < 3) {
      const [frame, item] = pending.entries().next().value!
      pending.delete(frame)
      observer.unobserve(frame)
      const { signal } = request
      const image = frame.querySelector('img')!
      const placeholder = frame.querySelector<HTMLElement>('.placeholder')!
      const failed = () => { placeholder.querySelector('span')!.textContent = '원본 보기' }
      fetching++
      void photo(item).then(url => {
        if (signal.aborted) return
        image.onload = () => {
          placeholder.hidden = true
          image.hidden = false
        }
        image.onerror = failed
        image.src = url
      }).catch(error => {
        if (signal.aborted) return
        if (error instanceof AdminLoginError) onExpired()
        else failed()
      }).finally(() => {
        fetching--
        fillThumbnails()
      })
    }
  }

  function releaseViewer() {
    viewed++
    active = -1
    const video = media.querySelector('video')
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    media.replaceChildren()
    for (const id of ['index', 'sender', 'message', 'info', 'error', 'media-status']) el(id).textContent = ''
    download.disabled = false
    downloadLabel.textContent = '원본 저장'
  }

  function releasePage() {
    clearTimeout(timer)
    request.abort()
    observer.disconnect()
    pending.clear()
    dialog.close()
    releaseViewer()
    photos.clear()
    for (const url of urls) URL.revokeObjectURL(url)
    urls.clear()
    items = []
    grid.replaceChildren()
    el('pages').hidden = el('setup').hidden = empty.hidden = true
    el('tools').hidden = false
    el('copied').textContent = el('page').textContent = status.textContent = ''
    el('panel').removeAttribute('aria-busy')
    for (const button of kinds) {
      button.setAttribute('aria-pressed', String(button.dataset.kind === kind))
      button.querySelector('span')!.textContent = ''
    }
  }

  function renderCard(item: Snap, i: number) {
    const card = tile.content.firstElementChild!.cloneNode(true) as HTMLButtonElement
    const video = isVideo(item)
    const date = new Date(item.created_at)
    const time = card.querySelector('time')!
    time.dateTime = item.created_at
    time.textContent = shortDate.format(date)
    card.querySelector('bdi')!.textContent = item.guest_name?.trim() || '익명'
    card.setAttribute('aria-label', sender(item) + ' · ' + format.format(date) + (video ? ' 영상' : ' 사진') + ' 보기')
    card.querySelector<HTMLElement>('.video')!.hidden = !video
    card.querySelector<HTMLElement>('.placeholder')!.hidden = video
    card.onclick = () => { void show(i) }
    card.dataset.index = String(i)
    grid.append(card)
    if (!video) observer.observe(card)
  }

  async function show(i: number) {
    const item = items[i]
    if (!item) return
    releaseViewer()
    active = i
    const ticket = viewed
    el('sender').textContent = sender(item)
    el('message').textContent = item.message?.trim() ?? ''
    const bytes = item.bytes
    const size = bytes ? ' · ' + (bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB') : ''
    el('info').textContent = format.format(new Date(item.created_at)) + size
    el('index').textContent = (isVideo(item) ? '영상' : '사진') + '  ' + (i + 1) + ' / ' + items.length
    el('prev').hidden = i === 0
    el('next').hidden = i === items.length - 1
    note.textContent = '불러오는 중…'
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    try {
      const video = isVideo(item)
      const url = await (video ? playbackUrl(item) : photo(item))
      if (ticket !== viewed || !dialog.open) return
      const content = document.createElement(video ? 'video' : 'img')
      if (content instanceof HTMLVideoElement) {
        content.controls = content.playsInline = true
        content.preload = 'metadata'
        content.onloadedmetadata = () => { if (ticket === viewed) note.textContent = '' }
      } else {
        content.alt = sender(item) + ' 님이 보낸 사진'
        content.onload = () => { if (ticket === viewed) note.textContent = '' }
      }
      content.onerror = () => {
        if (ticket !== viewed) return
        content.remove()
        note.textContent = fallback
      }
      media.append(content)
      content.src = url
    } catch (error) {
      if (ticket !== viewed) return
      if (error instanceof AdminLoginError) onExpired()
      else note.textContent = fallback
    }
  }

  download.onclick = async () => {
    const item = items[active]
    if (!item) return
    const ticket = viewed
    const { signal } = request
    download.disabled = true
    downloadLabel.textContent = '준비 중…'
    el('error').textContent = ''
    try {
      const video = isVideo(item)
      const file = video ? await original(item, signal) : await photo(item)
      if (ticket !== viewed || !dialog.open) return
      const link = document.createElement('a')
      link.href = typeof file === 'string' ? file : URL.createObjectURL(file)
      link.download = downloadName(item)
      dialog.append(link)
      link.click()
      link.remove()
      if (video) {
        urls.add(link.href)
        window.setTimeout(() => { if (urls.delete(link.href)) URL.revokeObjectURL(link.href) }, 30000)
      }
    } catch (error) {
      if (ticket !== viewed) return
      if (error instanceof AdminLoginError) onExpired()
      else el('error').textContent = '원본을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
    } finally {
      if (ticket === viewed) {
        download.disabled = false
        downloadLabel.textContent = '원본 저장'
      }
    }
  }
  el('close').onclick = () => dialog.close()
  dialog.onclose = () => { if (!dialog.open) releaseViewer() }
  el('prev').onclick = () => { void show(active - 1) }
  el('next').onclick = () => { void show(active + 1) }
  dialog.onkeydown = event => {
    if (event.target instanceof HTMLVideoElement) return
    if (event.key === 'ArrowLeft') void show(active - 1)
    if (event.key === 'ArrowRight') void show(active + 1)
  }

  async function load(start = 0) {
    releasePage()
    request = new AbortController()
    const { signal } = request
    const term = search.value.trim()
    status.textContent = '스냅을 불러오는 중이에요.'
    el('panel').setAttribute('aria-busy', 'true')
    try {
      const page = await listSnaps(kind, term, start, signal)
      if (signal.aborted) return
      if (start && !page.items.length) return void load()
      offset = start
      items = page.items
      status.textContent = ''
      for (const button of kinds) {
        const filter = button.dataset.kind
        const count = filter === 'photo' ? page.photos : filter === 'video' ? page.videos : page.photos + page.videos
        button.querySelector('span')!.textContent = count.toLocaleString('ko-KR')
      }
      if (!items.length) {
        const filtering = Boolean(term || kind !== 'all')
        empty.hidden = false
        empty.querySelector('h3')!.textContent = filtering ? '조건에 맞는 스냅이 없어요' : '아직 도착한 스냅이 없어요'
        empty.querySelector('p')!.textContent = filtering ? '이름이나 파일 종류를 바꿔 보세요.' :
          '하객이 올린 사진과 영상이 여기에 최신순으로 모여요.'
        el('reset').hidden = !filtering
        el('qr').hidden = filtering
      }
      items.forEach(renderCard)
      el('pages').hidden = page.total <= pageSize
      el('page').textContent = (1 + offset / pageSize) + ' / ' + Math.ceil(page.total / pageSize)
      el<HTMLButtonElement>('back').disabled = offset === 0
      el<HTMLButtonElement>('more').disabled = offset + items.length >= page.total
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof AdminLoginError) return onExpired()
      if (error instanceof GallerySetupError) {
        el('tools').hidden = true
        el('setup').hidden = false
        status.textContent = ''
      } else status.textContent = '스냅을 불러오지 못했어요. 위의 새로고침을 눌러 다시 시도해 주세요.'
    } finally {
      if (!signal.aborted) el('panel').removeAttribute('aria-busy')
    }
  }

  function clear() {
    search.value = ''
    kind = 'all'
    offset = 0
    releasePage()
  }
  if (demo) el('caption').textContent = '미리보기에서는 하객 파일을 불러오지 않아요.'
  for (const button of kinds) button.onclick = () => {
    kind = button.dataset.kind!
    void load()
  }
  search.oninput = () => {
    request.abort()
    clearTimeout(timer)
    timer = window.setTimeout(() => { void load() }, 300)
  }
  el('reset').onclick = () => { search.value = ''; kind = 'all'; void load() }
  el('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(gallerySql)
      el('copied').textContent = '복사했어요. SQL Editor에서 붙여넣고 Run을 눌러 주세요.'
    } catch {
      el('copied').textContent = '설정 SQL 보기를 눌러 직접 복사해 주세요.'
    }
  }
  el('reload').onclick = () => { void load() }
  function changePage(start: number) {
    grid.scrollIntoView({ block: 'start' })
    void load(start)
  }
  el('back').onclick = () => changePage(Math.max(0, offset - pageSize))
  el('more').onclick = () => changePage(offset + pageSize)
  return { load, clear }
}
