import { AdminLoginError, demo } from '../lib/rsvp-admin'
import {
  acceptedFiles, attachDocument, clearExampleFiles, deleteDocument, documentName, DocumentError,
  DocumentSetupError, listDocuments, originalDocument, photoContent, type Attachment,
} from '../lib/admin-documents'
import { arrangeDocuments, validateDocumentName, type Rename } from '../lib/document-layout'
import { isResultImagePath } from '../lib/preparation'
import { documentLayout, isResultPhoto, saveDocumentLayout } from './preparation'
import { bindDocumentOrder } from './document-order'
import { showExcel } from './document-excel'
import { showPdf } from './document-pdf'
import setupSql from '../../supabase/enable-wedding-documents.sql?raw'

const el = <T extends HTMLElement = HTMLElement>(key: string) => document.getElementById('doc-' + key) as T
const format = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', hourCycle: 'h23',
  hour: '2-digit', minute: '2-digit',
})
const briefDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short' })
const hint = 'PDF, 사진, 한글, 오피스, 텍스트 · 파일당 최대 20MB.'
const fallback = '원본을 저장한 뒤 해당 파일을 지원하는 앱에서 열어 주세요.'
const fileSize = (n: number) => n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'
const message = (error: unknown) => error instanceof DocumentError ? error.message : '처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
const layoutMessage = (error: unknown) => error instanceof Error ? error.message : '파일 목록을 저장하지 못했어요.'

function shelf(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(key: string) => root.querySelector<T>('[data-doc-' + key + ']')!
  const body = get('body')
  const toggle = get<HTMLButtonElement>('toggle')
  function expand(open: boolean) {
    toggle.setAttribute('aria-expanded', String(open))
    body.hidden = !open
  }
  toggle.onclick = () => expand(body.hidden)
  return {
    root, toggle, scope: root.dataset.docScope!, expand, list: get('list'), status: get('status'), count: get('count'),
    help: get('hint'),
    upload: root.hasAttribute('data-doc-existing') ? null : {
      input: get<HTMLInputElement>('input'), add: get<HTMLButtonElement>('add'),
      setup: get<HTMLButtonElement>('sql'), retry: get<HTMLButtonElement>('retry'),
    },
  }
}
type Shelf = ReturnType<typeof shelf>

export function setupDocuments(onAuthFailure: () => void) {
  const shelves = [...document.querySelectorAll<HTMLElement>('[data-doc-scope]')].map(shelf)
  const todoShelf = shelves.find(s => s.scope === 'todo')!
  const archive = el<HTMLDetailsElement>('archive')
  const template = el<HTMLTemplateElement>('entry')
  const rename = el<HTMLDialogElement>('rename-dialog')
  const renameForm = el<HTMLFormElement>('rename-form')
  const renameInput = el<HTMLInputElement>('rename-input')
  const renameSave = el<HTMLButtonElement>('rename-save')
  const renameCancel = el<HTMLButtonElement>('rename-cancel')
  const renameError = el('rename-error')
  const viewer = el<HTMLDialogElement>('viewer')
  const preview = el('preview')
  const native = el<HTMLAnchorElement>('native')
  const download = el<HTMLAnchorElement>('download')
  const confirm = el<HTMLButtonElement>('confirm')
  const cancel = el<HTMLButtonElement>('cancel')
  const close = el<HTMLButtonElement>('close')
  const setup = el<HTMLDialogElement>('setup')
  const retry = el<HTMLButtonElement>('reload')
  const source = el<HTMLTextAreaElement>('source')
  const explanation = el('setup-message')
  const downloads = new Set<string>()
  let documents: Attachment[] = []
  let mode: 'locked' | 'loading' | 'setup' | 'retry' | 'ready' = 'locked'
  let session = new AbortController()
  let reading = new AbortController()
  let viewing = new AbortController()
  let writing = false
  let reload = false
  let url = ''

  function resetRename() {
    renameForm.onsubmit = null
    renameInput.value = renameError.textContent = el('extension').textContent = ''
    renameInput.disabled = renameSave.disabled = renameCancel.disabled = false
  }
  renameCancel.onclick = () => rename.close()
  rename.oncancel = event => { if (renameSave.disabled) event.preventDefault() }
  rename.onclose = () => { if (!rename.open) resetRename() }
  renameInput.oninput = () => { renameError.textContent = '' }

  function release() {
    viewing.abort()
    preview.replaceChildren()
    if (url) URL.revokeObjectURL(url)
    url = ''
    for (const link of [native, download]) {
      link.hidden = true
      link.removeAttribute('href')
    }
    download.removeAttribute('download')
    confirm.onclick = null
    confirm.hidden = cancel.hidden = true
    confirm.disabled = cancel.disabled = close.disabled = false
    el('name').textContent = el('error').textContent = ''
    viewer.removeAttribute('data-large')
  }

  close.onclick = cancel.onclick = () => viewer.close()
  viewer.oncancel = event => { if (confirm.disabled) event.preventDefault() }
  viewer.onclose = () => { if (!viewer.open) release() }

  function open(name: string) {
    release()
    viewing = new AbortController()
    el('name').textContent = name
    viewer.showModal()
    viewer.scrollTop = 0
    return viewing.signal
  }

  function controls() {
    for (const s of shelves) {
      if (s.upload) {
        const { add, input, setup, retry } = s.upload
        add.hidden = mode === 'setup' || mode === 'retry'
        input.disabled = add.disabled = mode !== 'ready' || writing
        setup.hidden = mode !== 'setup'
        retry.hidden = mode !== 'retry'
      } else {
        const empty = !s.list.childElementCount
        // Opening the archive should reveal its contents without another click.
        if (empty || s.root.hidden) s.expand(!empty && archive.contains(s.root))
        s.root.hidden = empty
      }
      s.help.textContent = mode === 'setup' ? '비공개 보관함을 한 번 설정하면 계약서와 관련 문서를 첨부할 수 있어요.' :
        mode === 'retry' ? '첨부파일 목록을 불러오지 못했어요.' : demo ? '미리보기 파일은 이 화면을 닫거나 새로고침하면 사라져요.' : s.upload ? hint : ''
      if (mode === 'ready' && s.list.childElementCount > 1) s.help.textContent += ' 왼쪽 손잡이를 끌거나 눌러 순서를 바꿔요.'
      s.list.querySelectorAll<HTMLButtonElement>('[data-doc-delete], [data-doc-rename], [data-doc-grip], [data-doc-order] button').forEach(button => {
        button.disabled = writing || mode !== 'ready' || button.hasAttribute('data-edge')
      })
    }
    archive.hidden = !archive.querySelector('[data-doc-scope]:not([hidden])')
    if (archive.hidden) archive.open = false
    retry.disabled = mode === 'loading'
  }

  function clear() {
    session.abort()
    session = new AbortController()
    reading.abort()
    rename.close()
    resetRename()
    viewer.close()
    release()
    setup.close()
    source.hidden = true
    source.value = explanation.textContent = ''
    for (const address of downloads) URL.revokeObjectURL(address)
    downloads.clear()
    clearExampleFiles()
    documents = []
    writing = reload = false
    mode = 'locked'
    for (const s of shelves) {
      if (s.upload) s.upload.input.value = ''
      s.count.textContent = s.status.textContent = ''
      s.list.replaceChildren()
      s.expand(false)
    }
    controls()
  }

  function handled(error: unknown) {
    if (error instanceof AdminLoginError) {
      clear()
      onAuthFailure()
      return true
    }
    if (error instanceof DocumentSetupError) {
      mode = 'setup'
      viewer.close()
      documents = []
      for (const s of shelves) {
        s.status.textContent = s.count.textContent = ''
        s.list.replaceChildren()
      }
      controls()
      return true
    }
    return false
  }

  async function show(item: Attachment | File) {
    const name = documentName(item instanceof File ? { file_path: item.name, original_name: item.name } : item)
    const signal = open(name)
    preview.textContent = '불러오는 중…'
    try {
      const file = item instanceof File ? await photoContent(item) : await originalDocument(item, signal)
      if (signal.aborted || !viewer.open) return
      download.href = url = URL.createObjectURL(file)
      download.download = name
      download.hidden = false
      if (file.type.startsWith('image/')) {
        const img = document.createElement('img')
        img.alt = name
        img.onerror = () => { if (!signal.aborted) preview.textContent = fallback }
        img.src = url
        preview.replaceChildren(img)
      } else if (file.type === 'application/pdf' && (await file.slice(0, 5).text()) === '%PDF-') {
        if (signal.aborted) return
        native.href = url
        native.hidden = false
        viewer.setAttribute('data-large', '')
        await showPdf(file, signal)
        return
      } else if (/\.xlsx?$/i.test(name)) {
        viewer.setAttribute('data-large', '')
        showExcel(file, signal)
        return
      } else if (file.type.startsWith('text/')) {
        const limit = 128 * 1024
        const bytes = await file.slice(0, limit).arrayBuffer()
        if (signal.aborted) return
        const pre = document.createElement('pre')
        pre.tabIndex = 0
        // A preview can cut a Korean character mid-sequence at the byte limit.
        const options = { stream: file.size > limit }
        try {
          pre.textContent = new TextDecoder('utf-8', { fatal: true }).decode(bytes, options)
        } catch {
          pre.textContent = new TextDecoder('euc-kr').decode(bytes, options)
        }
        preview.replaceChildren(pre)
        if (file.size > limit) el('error').textContent = '앞부분만 표시했어요. 전체 내용은 원본에서 확인해 주세요.'
      } else {
        if (!signal.aborted) preview.textContent = fallback
        return
      }
      viewer.setAttribute('data-large', '')
    } catch (error) {
      if (signal.aborted || handled(error)) return
      preview.textContent = ''
      el('error').textContent = message(error)
    }
  }

  async function saveOriginal(s: Shelf, item: Attachment, button: HTMLButtonElement) {
    const { signal } = session
    button.disabled = true
    s.status.textContent = '원본을 준비하고 있어요.'
    try {
      const file = await originalDocument(item, signal)
      if (signal.aborted) return
      const link = document.createElement('a')
      const address = URL.createObjectURL(file)
      downloads.add(address)
      link.href = address
      link.download = documentName(item)
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => {
        if (downloads.delete(address)) URL.revokeObjectURL(address)
      }, 30000)
      s.status.textContent = ''
    } catch (error) {
      if (!signal.aborted && !handled(error)) {
        s.expand(true)
        s.status.textContent = message(error)
      }
    } finally {
      button.disabled = false
    }
  }

  function finishWrite() {
    writing = false
    controls()
    if (reload) void load()
  }

  function shelfItems(s: Shelf) {
    return arrangeDocuments(documents.filter(item => item.file_path.startsWith(s.scope + '/')), documentLayout(s.scope))
  }

  function photoUnavailable() {
    if (mode === 'setup') return '비용·정산에서 비공개 보관함을 먼저 설정해 주세요.'
    if (mode === 'retry') return '화면 상단에서 새로고침해 주세요.'
    if (mode === 'locked') return '다시 로그인해 주세요.'
    return '첨부파일을 처리하고 있어요. 잠시 후 다시 시도해 주세요.'
  }

  const resultPhotos = {
    async upload(file: File): Promise<string> {
      if (mode !== 'ready' || writing) throw new DocumentError(photoUnavailable())
      const { signal } = session
      writing = true
      controls()
      try {
        await photoContent(file)
        signal.throwIfAborted()
        const item = await attachDocument(todoShelf.scope, file)
        signal.throwIfAborted()
        documents.unshift(item)
        render(todoShelf)
        return item.file_path
      } catch (error) {
        if (signal.aborted || handled(error)) throw new DocumentError(photoUnavailable())
        throw new DocumentError(message(error))
      } finally {
        if (!signal.aborted) finishWrite()
      }
    },
    open(photo: string | File): void {
      if (mode === 'locked') return
      if (photo instanceof File) return void show(photo)
      const item = mode === 'ready' && isResultImagePath(photo) &&
        shelfItems(todoShelf).find(entry => entry.file_path === photo)
      if (item) return void show(item)
      open('결과 사진')
      el('error').textContent = mode === 'ready' ?
        '보관함에 사진이 없어요. 목록을 새로고침해 주세요.' : photoUnavailable()
    },
  }

  async function saveLayout(s: Shelf, items: Attachment[], change?: Rename) {
    if (!await saveDocumentLayout(s.scope, items, change)) {
      throw new Error('저장할 수 없어요. 잠시 후 다시 시도해 주세요.')
    }
  }

  function askRename(s: Shelf, items: Attachment[], index: number) {
    if (writing || mode !== 'ready') return
    const { signal } = session
    const item = items[index]
    const current = documentName(item)
    const split = current.lastIndexOf('.')
    renameError.textContent = ''
    renameInput.value = current.slice(0, split)
    el('extension').textContent = current.slice(split)
    renameForm.onsubmit = async event => {
      event.preventDefault()
      if (writing || signal.aborted || mode !== 'ready') return
      let name: string
      try {
        name = validateDocumentName(renameInput.value, current)
      } catch (error) {
        renameError.textContent = layoutMessage(error)
        renameInput.focus()
        return
      }
      if (name === current) return rename.close()
      writing = renameInput.disabled = renameSave.disabled = renameCancel.disabled = true
      controls()
      renameError.textContent = '저장 중…'
      try {
        await saveLayout(s, items, { path: item.file_path, name })
        if (signal.aborted) return
        rename.close()
        render(s)
        s.status.textContent = '파일 이름을 변경했어요.'
      } catch (error) {
        if (!signal.aborted && !handled(error)) renameError.textContent = layoutMessage(error)
      } finally {
        if (!signal.aborted) {
          renameInput.disabled = renameSave.disabled = renameCancel.disabled = false
          finishWrite()
          if (rename.open) renameInput.focus()
          else s.list.children[index]?.querySelector<HTMLButtonElement>('[data-doc-rename]')?.focus({ preventScroll: true })
        }
      }
    }
    rename.showModal()
    renameInput.select()
  }

  async function move(s: Shelf, items: Attachment[], from: number, to: number) {
    if (writing || mode !== 'ready' || from === to || !items[to]) return
    const { signal } = session
    const next = [...items]
    next.splice(to, 0, next.splice(from, 1)[0])
    writing = true
    controls()
    // Show the drop immediately. Rebuild from the saved revision on failure.
    const rows = s.list.children
    s.list.insertBefore(rows[from], rows[to > from ? to + 1 : to] ?? null)
    let focus = from
    try {
      await saveLayout(s, next)
      if (signal.aborted) return
      focus = to
      s.status.textContent = '첨부파일 순서를 변경했어요. (' + (to + 1) + ' / ' + next.length + ')'
    } catch (error) {
      if (!signal.aborted && !handled(error)) s.status.textContent = layoutMessage(error)
    } finally {
      if (!signal.aborted) {
        render(s)
        finishWrite()
        const handle = rows[focus]?.querySelector<HTMLButtonElement>('[data-doc-grip]')
        handle?.focus({ preventScroll: true })
        handle?.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  function askRemove(s: Shelf, item: Attachment) {
    if (writing || mode !== 'ready') return
    const signal = open(documentName(item))
    if (s === todoShelf && isResultPhoto(item.file_path)) {
      preview.textContent = '할 일에 연결된 사진이에요. 결과 수정에서 사진을 뺀 뒤 저장하고 다시 삭제해 주세요.'
      return
    }
    preview.textContent = '이 첨부파일을 삭제할까요? 두 사람의 보관함에서 삭제되며 복구할 수 없어요.'
    confirm.hidden = cancel.hidden = false
    cancel.focus()
    confirm.onclick = async () => {
      if (writing || signal.aborted) return
      writing = confirm.disabled = cancel.disabled = close.disabled = true
      controls()
      el('error').textContent = '삭제 중…'
      try {
        await deleteDocument(item)
        if (signal.aborted) return
        documents = documents.filter(entry => entry.file_path !== item.file_path)
        // Storage has already removed the file. A metadata conflict must not
        // suggest that it can be deleted again or put it back on the screen.
        let notice = '첨부파일을 삭제했어요.'
        if (documentLayout(s.scope)) {
          try {
            await saveLayout(s, shelfItems(s))
          } catch (error) {
            if (signal.aborted || handled(error)) return
            notice += ' 목록 정리를 위해 새로고침해 주세요.'
          }
        }
        if (signal.aborted) return
        viewer.close()
        render(s)
        s.status.textContent = notice
      } catch (error) {
        if (!signal.aborted && !handled(error)) el('error').textContent = message(error)
      } finally {
        if (!signal.aborted) {
          confirm.disabled = cancel.disabled = close.disabled = false
          finishWrite()
          if (!viewer.open) {
            const target = s.upload?.add ?? (!s.root.hidden ? s.toggle :
              s === todoShelf ? document.getElementById('todo-add') : archive.querySelector('summary'))
            target?.focus({ preventScroll: true })
          }
        }
      }
    }
  }

  function render(s: Shelf) {
    const items = shelfItems(s)
    s.count.textContent = items.length + '개'
    s.list.replaceChildren(...items.map((item, index) => {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement
      const name = documentName(item)
      const time = new Date(item.created_at)
      const info = (date: Intl.DateTimeFormat) =>
        [Number.isFinite(+time) && date.format(time), item.bytes && fileSize(item.bytes)].filter(Boolean).join(' · ')
      row.querySelector('bdi')!.textContent = name
      row.querySelector('[data-doc-open] small')!.textContent = info(format)
      row.querySelector('[data-doc-summary]')!.textContent = info(briefDate)
      const opener = row.querySelector<HTMLButtonElement>('[data-doc-open]')!
      opener.title = name
      opener.onclick = () => { void show(item) }
      bindDocumentOrder(row, name, index, items.length, to => { void move(s, items, index, to) })
      const edit = row.querySelector<HTMLButtonElement>('[data-doc-rename]')!
      edit.setAttribute('aria-label', name + ' 이름 변경')
      edit.onclick = () => askRename(s, items, index)
      const save = row.querySelector<HTMLButtonElement>('[data-doc-download]')!
      const remove = row.querySelector<HTMLButtonElement>('[data-doc-delete]')!
      save.setAttribute('aria-label', name + ' 원본 저장')
      save.onclick = () => { void saveOriginal(s, item, save) }
      remove.setAttribute('aria-label', name + ' 삭제')
      remove.onclick = () => askRemove(s, item)
      return row
    }))
  }

  function renderAll() {
    if (mode !== 'ready' || writing) return
    for (const s of shelves) render(s)
    controls()
  }

  async function add(s: Shelf, files: File[]) {
    if (!files.length || writing || mode !== 'ready') return
    const { signal } = session
    writing = true
    s.expand(true)
    controls()
    const failed: string[] = []
    try {
      // Sequential writes keep memory bounded when several photos are selected on mobile.
      for (const [index, file] of files.entries()) {
        s.status.textContent = '첨부 중… ' + (index + 1) + ' / ' + files.length
        try {
          const item = await attachDocument(s.scope, file)
          if (signal.aborted) return
          documents.unshift(item)
        } catch (error) {
          if (signal.aborted || handled(error)) return
          failed.push(file.name + ' · ' + message(error))
        }
      }
      render(s)
      const done = files.length - failed.length
      if (failed.length) s.expand(true)
      s.status.textContent = [done && done + '개 파일을 첨부했어요.', ...failed].filter(Boolean).join('\n')
    } finally {
      if (!signal.aborted) finishWrite()
    }
  }

  async function load() {
    if (writing) {
      reload = true
      return
    }
    reload = false
    reading.abort()
    reading = new AbortController()
    const { signal } = reading
    mode = 'loading'
    controls()
    try {
      const result = await listDocuments(signal)
      if (signal.aborted) return
      mode = 'ready'
      documents = result
      for (const s of shelves) s.status.textContent = ''
      setup.close()
      renderAll()
    } catch (error) {
      if (signal.aborted) return
      if (!handled(error)) {
        mode = 'retry'
        controls()
      }
      if (setup.open) explanation.textContent = '아직 연결되지 않았어요. SQL 실행 결과를 확인한 뒤 다시 시도해 주세요.'
    }
  }

  for (const s of shelves) {
    if (!s.upload) continue
    const { input, add: picker } = s.upload
    input.accept = acceptedFiles
    picker.onclick = () => input.click()
    input.onchange = () => {
      const files = Array.from(input.files ?? [])
      input.value = ''
      void add(s, files)
    }
    s.upload.retry.onclick = () => { void load() }
    s.upload.setup.onclick = () => {
      source.hidden = true
      explanation.textContent = ''
      setup.showModal()
    }
  }
  el('dismiss').onclick = () => setup.close()
  el('copy').onclick = async () => {
    const { signal } = session
    try {
      await navigator.clipboard.writeText(setupSql)
      if (!signal.aborted) explanation.textContent = '복사했어요. SQL Editor에 붙여넣어 주세요.'
    } catch {
      if (signal.aborted) return
      source.value = setupSql
      source.hidden = false
      source.select()
      explanation.textContent = '아래 내용을 직접 복사해 주세요.'
    }
  }
  retry.onclick = () => { void load() }
  return { load, clear, renderAll, resultPhotos }
}

export type ResultPhotos = ReturnType<typeof setupDocuments>['resultPhotos']
