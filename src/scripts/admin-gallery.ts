import { AdminLoginError, demo } from '../lib/rsvp-admin'
import { GallerySetupError, isVideo, listSnaps, original, pageSize, playbackUrl, type Snap, type SnapPage } from '../lib/admin-gallery'
import { downloadName, zipOriginals, zipParts } from '../lib/gallery-zip'
import gallerySql from '../../supabase/enable-snap-gallery.sql?raw'

const el = <T extends HTMLElement = HTMLElement>(key: string) => document.getElementById('gallery-' + key) as T
const format = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
})
const shortDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' })
const sender = (item: Snap) => item.guest_name?.trim() || '이름을 남기지 않은 하객'
const fallback = '미리보기가 어려운 파일이에요. 원본을 저장해 확인해 주세요.'

type Favorites = {
  paths: () => readonly string[]
  set: (path: string, liked: boolean) => Promise<void>
}

export function setupGallery(onExpired: () => void, favorites: Favorites) {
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
  const heart = el<HTMLButtonElement>('heart')
  const filter = el<HTMLButtonElement>('favorites')
  const zip = el<HTMLButtonElement>('zip')
  const cancel = el<HTMLButtonElement>('cancel')
  const progress = el('bulk-status')
  let onlyFavorites = false
  let refreshOnClose = false
  let saving: string | undefined
  let session = 0
  let selected: Snap[] | undefined
  let bulk: AbortController | undefined
  let parts: Snap[][] = []
  let part = 0
  let bulkUrl: string | undefined
  let request = new AbortController()
  let kind = 'all'
  let offset = 0
  let items: Snap[] = []
  let active = -1
  let timer: number
  let viewed = 0

  function renderHearts() {
    const paths = new Set(favorites.paths())
    function update(button: HTMLButtonElement, item?: Snap) {
      button.disabled = !!(saving || bulk || parts.length)
      button.setAttribute('aria-busy', String(!!item && saving === item.file_path))
      button.setAttribute('aria-pressed', String(!!item && paths.has(item.file_path)))
    }
    update(heart, items[active])
    grid.querySelectorAll<HTMLButtonElement>('.heart').forEach((button, index) => update(button, items[index]))
    el('favorite-tools').hidden = (!onlyFavorites && !paths.size && !empty.hidden) || !el('setup').hidden
    filter.disabled = !paths.size && !onlyFavorites
    filter.setAttribute('aria-pressed', String(onlyFavorites))
    el('count').textContent = paths.size.toLocaleString('ko-KR')
    zip.hidden = !!bulk
    zip.disabled = !!saving || !!bulk || !paths.size
    zip.querySelector('span')!.textContent = part ? `다음 ZIP (${part + 1}/${parts.length})` : '하트 전체 ZIP 받기'
    cancel.hidden = !bulk && !parts.length
  }

  async function toggle(item: Snap) {
    if (saving || bulk || parts.length) return
    const ticket = session
    const path = item.file_path
    const liked = !favorites.paths().includes(path)
    progress.textContent = el('save-error').textContent = el('error').textContent = ''
    saving = path
    renderHearts()
    try {
      await favorites.set(path, liked)
      if (el('panel').hidden) return
      selected = liked ? undefined : selected?.filter(item => item.file_path !== path)
      if (onlyFavorites) {
        if (dialog.open) refreshOnClose = true
        else void load(offset)
      }
    } catch (error) {
      if (ticket !== session) return
      if (error instanceof AdminLoginError) return onExpired()
      el(dialog.open ? 'error' : 'save-error').textContent = '하트를 저장하지 못했어요. 새로고침 후 다시 시도해 주세요.'
    } finally {
      if (ticket === session) saving = undefined
      if (!el('panel').hidden) renderHearts()
    }
  }
  heart.onclick = () => { if (items[active]) void toggle(items[active]) }
  filter.onclick = () => { onlyFavorites = !onlyFavorites; void load() }

  // Resolve saved paths only through the private gallery RPC. A search, page or
  // file type selection must never limit which originals go into the ZIP.
  async function allFavorites(signal: AbortSignal) {
    if (selected) return selected
    const wanted = new Set(favorites.paths())
    const found: Snap[] = []
    for (let start = 0; wanted.size; start += pageSize) {
      const page = await listSnaps('all', '', start, signal)
      signal.throwIfAborted()
      for (const item of page.items) if (wanted.delete(item.file_path)) found.push(item)
      if (!page.items.length || start + pageSize >= page.total) break
    }
    selected = found
    return found
  }

  async function favoritePage(term: string, start: number, signal: AbortSignal): Promise<SnapPage> {
    const matches = (await allFavorites(signal)).filter(item =>
      (item.guest_name || '').toLowerCase().includes(term.toLowerCase()))
    const videos = matches.filter(isVideo).length
    const results = matches.filter(item => kind === 'all' || (kind === 'video') === isVideo(item))
    return { photos: matches.length - videos, videos, total: results.length, items: results.slice(start, start + pageSize) }
  }

  function resetBulk(message = '') {
    bulk = undefined
    part = 0
    parts = []
    progress.textContent = message
  }
  cancel.onclick = () => {
    bulk?.abort()
    resetBulk('ZIP 준비를 취소했어요.')
    renderHearts()
  }
  zip.onclick = async () => {
    if (saving || bulk) return
    bulk = new AbortController()
    const { signal } = bulk
    renderHearts()
    progress.textContent = '하트를 누른 원본을 확인하고 있어요.'
    try {
      if (!parts.length) {
        const all = await allFavorites(signal)
        signal.throwIfAborted()
        parts = zipParts(all)
      }
      if (!parts.length) {
        progress.textContent = '하트를 누른 원본을 찾지 못했어요. 새로고침해 주세요.'
        return
      }
      const files = parts[part]
      const prefix = parts.length > 1 ? `ZIP ${part + 1}/${parts.length} · ` : ''
      const start = parts.slice(0, part).reduce((count, group) => count + group.length, 0)
      const archive = await zipOriginals(files, start, signal, async (item, signal) =>
        previews.get(item.file_path)?.blob ?? original(item, signal), index => {
        progress.textContent = prefix + `원본 ${index + 1}/${files.length}개를 담고 있어요.`
      })
      signal.throwIfAborted()
      const link = document.createElement('a')
      if (bulkUrl) URL.revokeObjectURL(bulkUrl)
      const url = bulkUrl = URL.createObjectURL(archive)
      link.href = url
      link.download = '하객스냅-하트' + (parts.length > 1 ? '-' + (part + 1) : '') + '.zip'
      el('panel').append(link)
      link.click()
      link.remove()
      window.setTimeout(() => {
        if (bulkUrl === url) { URL.revokeObjectURL(url); bulkUrl = undefined }
      }, 60000)
      part++
      if (part < parts.length) {
        progress.textContent = prefix + '용량이 커서 나눠 담았어요. 다음 ZIP도 받아 주세요.'
      } else {
        const count = start + files.length
        const missing = new Set(favorites.paths()).size - count
        resetBulk(`원본 ${count}개 다운로드를 요청했어요.` + (missing > 0 ? ` 원본을 찾지 못한 ${missing}개는 제외했어요.` : ''))
      }
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof AdminLoginError) return onExpired()
      if (!part) parts = []
      progress.textContent = 'ZIP을 준비하지 못했어요. 연결을 확인하고 다시 시도해 주세요.'
    } finally {
      if (!signal.aborted) {
        bulk = undefined
        renderHearts()
      }
    }
  }

  // Keep at most one page of private images. Reuse visible originals after
  // removing a heart, in the viewer and while building a ZIP.
  const photos = new Map<string, Promise<string>>()
  const previews = new Map<string, { url: string; blob: Blob }>()
  const urls = new Set<string>()
  function trimPreviews(keep: Snap[]) {
    for (const [path, { url }] of previews) {
      if (keep.some(item => item.file_path === path)) continue
      URL.revokeObjectURL(url)
      previews.delete(path)
    }
  }
  function photo(item: Snap) {
    const path = item.file_path
    const preview = previews.get(path)
    if (preview) return Promise.resolve(preview.url)
    const existing = photos.get(path)
    if (existing) return existing
    const { signal } = request
    const fetching = original(item, signal).then(blob => {
      signal.throwIfAborted()
      const url = URL.createObjectURL(blob)
      previews.set(path, { url, blob })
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
    media.querySelector('img')?.removeAttribute('src')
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
    refreshOnClose = false
    dialog.close()
    releaseViewer()
    photos.clear()
    for (const url of urls) URL.revokeObjectURL(url)
    urls.clear()
    items = []
    for (const image of grid.querySelectorAll('img[src]')) image.removeAttribute('src')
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
    const card = tile.content.firstElementChild!.cloneNode(true) as HTMLElement
    const open = card.querySelector<HTMLButtonElement>('.tile')!
    const mark = card.querySelector<HTMLButtonElement>('.heart')!
    const video = isVideo(item)
    const date = new Date(item.created_at)
    const time = card.querySelector('time')!
    time.dateTime = item.created_at
    time.textContent = shortDate.format(date)
    card.querySelector('bdi')!.textContent = item.guest_name?.trim() || '익명'
    const label = sender(item) + ' · ' + format.format(date) + (video ? ' 영상' : ' 사진')
    open.setAttribute('aria-label', label + ' 보기')
    mark.setAttribute('aria-label', label + ' 하트')
    card.querySelector<HTMLElement>('.video')!.hidden = !video
    card.querySelector<HTMLElement>('.placeholder')!.hidden = video
    open.onclick = () => { void show(i) }
    mark.onclick = () => { void toggle(item) }
    card.dataset.index = String(i)
    grid.append(card)
    if (!video) observer.observe(card)
  }

  async function show(i: number) {
    const item = items[i]
    if (!item) return
    releaseViewer()
    active = i
    renderHearts()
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
  dialog.onclose = () => {
    if (dialog.open) return
    releaseViewer()
    if (refreshOnClose) void load(offset)
  }
  el('prev').onclick = () => { void show(active - 1) }
  el('next').onclick = () => { void show(active + 1) }
  dialog.onkeydown = event => {
    if (event.target instanceof HTMLVideoElement) return
    if (event.key === 'ArrowLeft') void show(active - 1)
    if (event.key === 'ArrowRight') void show(active + 1)
  }

  async function load(start = 0, fresh = false) {
    releasePage()
    if (fresh) trimPreviews([])
    renderHearts()
    request = new AbortController()
    const { signal } = request
    const term = search.value.trim()
    status.textContent = '스냅을 불러오는 중이에요.'
    el('panel').setAttribute('aria-busy', 'true')
    try {
      const page = await (onlyFavorites ? favoritePage(term, start, signal) : listSnaps(kind, term, start, signal))
      if (signal.aborted) return
      if (start && !page.items.length) return void load()
      offset = start
      items = page.items
      const missing = onlyFavorites && selected ? new Set(favorites.paths()).size - selected.length : 0
      status.textContent = missing > 0 ? `하트 ${missing}개는 원본을 찾지 못했어요. 새로고침해 주세요.` : ''
      for (const button of kinds) {
        const filter = button.dataset.kind
        const count = filter === 'photo' ? page.photos : filter === 'video' ? page.videos : page.photos + page.videos
        button.querySelector('span')!.textContent = count.toLocaleString('ko-KR')
      }
      if (!items.length) {
        const filtering = Boolean(term || kind !== 'all' || onlyFavorites)
        empty.hidden = false
        const noHearts = onlyFavorites && !favorites.paths().length
        empty.querySelector('h3')!.textContent = noHearts ? '하트를 누른 스냅이 없어요' :
          filtering ? '조건에 맞는 스냅이 없어요' : '아직 도착한 스냅이 없어요'
        empty.querySelector('p')!.textContent = noHearts ? '스냅에 하트를 눌러 모아 보세요.' :
          filtering ? '이름이나 파일 종류를 바꿔 보세요.' :
          '하객이 올린 사진과 영상이 여기에 최신순으로 모여요.'
        el('reset').hidden = !filtering
        el('qr').hidden = filtering
      }
      items.forEach(renderCard)
      renderHearts()
      el('pages').hidden = page.total <= pageSize
      el('page').textContent = (1 + offset / pageSize) + ' / ' + Math.ceil(page.total / pageSize)
      el<HTMLButtonElement>('back').disabled = offset === 0
      el<HTMLButtonElement>('more').disabled = offset + items.length >= page.total
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof AdminLoginError) return onExpired()
      if (error instanceof GallerySetupError) {
        el('tools').hidden = el('favorite-tools').hidden = true
        el('setup').hidden = false
        status.textContent = ''
      } else status.textContent = '스냅을 불러오지 못했어요. 위의 새로고침을 눌러 다시 시도해 주세요.'
    } finally {
      if (!signal.aborted) {
        trimPreviews(items)
        el('panel').removeAttribute('aria-busy')
      }
    }
  }

  function clear() {
    session++
    saving = selected = undefined
    onlyFavorites = false
    bulk?.abort()
    resetBulk()
    if (bulkUrl) URL.revokeObjectURL(bulkUrl)
    bulkUrl = undefined
    el('favorite-tools').hidden = true
    el('save-error').textContent = el('count').textContent = ''
    heart.setAttribute('aria-pressed', 'false')
    search.value = ''
    kind = 'all'
    offset = 0
    releasePage()
    trimPreviews([])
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
  el('reset').onclick = () => { search.value = ''; kind = 'all'; onlyFavorites = false; void load() }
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
  return {
    load() {
      // A dashboard refresh may load a different set from another device.
      if (bulk || parts.length) {
        bulk?.abort()
        resetBulk('새로고침으로 ZIP 준비를 취소했어요.')
      } else progress.textContent = ''
      selected = undefined
      el('save-error').textContent = ''
      return load(0, true)
    },
    clear,
  }
}
