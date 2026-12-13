import { supabase, submitRSVP, addMessage, listMessages, closedNotices, type GuestMessage } from '../lib/supabase'

const demo = !supabase
const dialog = document.querySelector<HTMLDialogElement>('#response-dialog')!
const heading = document.querySelector<HTMLElement>('#response-heading')!
const error = document.querySelector<HTMLElement>('#response-error')!
const done = document.querySelector<HTMLElement>('#response-done')!
const rsvp = document.querySelector<HTMLFormElement>('#rsvp-form')!
const guestbook = document.querySelector<HTMLFormElement>('#guestbook-form')!
const details = document.querySelector<HTMLFieldSetElement>('#attendance-details')!
const notes = document.querySelector<HTMLUListElement>('#guestbook-list')!
const template = document.querySelector<HTMLTemplateElement>('#guestbook-entry')!
const more = document.querySelector<HTMLButtonElement>('#guestbook-more')!
const retry = document.querySelector<HTMLButtonElement>('#guestbook-retry')!
const status = document.querySelector<HTMLElement>('#guestbook-status')!

const pageSize = 3
let entries: GuestMessage[] = []
const koreaDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
})

function appendPage() {
  const start = notes.childElementCount
  for (const entry of entries.slice(start, start + pageSize)) {
    const node = template.content.cloneNode(true) as DocumentFragment
    node.querySelector('strong')!.textContent = entry.name
    node.querySelector('p')!.textContent = entry.message
    const time = node.querySelector('time')!
    time.dateTime = entry.created_at
    time.textContent = koreaDate.format(new Date(entry.created_at))
    notes.append(node)
  }
  more.hidden = notes.childElementCount >= entries.length
}

async function loadNotes() {
  retry.hidden = true
  if (!demo) {
    status.textContent = '축하 글을 불러오고 있어요.'
    try {
      entries = await listMessages()
    } catch {
      status.textContent = '축하 글을 불러오지 못했어요.'
      retry.hidden = false
      return
    }
  }
  status.textContent = entries.length ? '' : '첫 번째 축하 글을 남겨주세요.'
  notes.replaceChildren()
  appendPage()
}

if (demo) {
  document.getElementById('guestbook-demo')!.hidden = false
  entries = [
    { id: '1', name: '서연', message: '둘이 나란히 웃는 모습이 참 예뻐. 결혼 정말 축하해! 🌷', created_at: '2026-12-10' },
    { id: '2', name: '지훈', message: '두 사람의 첫 여름을 함께 축하할 수 있어서 기뻐요. 오래오래 행복하세요!', created_at: '2026-12-09' },
    { id: '3', name: '하늘', message: '평범한 하루도 같이 있으면 즐거운 두 사람. 앞으로도 지금처럼 서로의 가장 좋은 친구가 되어주길!', created_at: '2026-12-08' },
  ]
}
void loadNotes()
void closedNotices().then(notices => {
  for (const kind of ['rsvp', 'guestbook'] as const) {
    const notice = notices[kind]
    if (!notice) continue
    const button = document.querySelector<HTMLButtonElement>(`[data-open="${kind}"]`)!
    button.disabled = true
    button.textContent = notice
  }
})
more.addEventListener('click', appendPage)
retry.addEventListener('click', loadNotes)

function openForm(form: HTMLFormElement) {
  if (dialog.open) return
  document.getElementById('response-demo')!.hidden = !demo
  rsvp.hidden = form !== rsvp
  guestbook.hidden = form !== guestbook
  heading.textContent = form === rsvp ? '참석 여부 전달하기' : '축하 글 남기기'
  error.textContent = ''
  done.hidden = true
  dialog.showModal()
  dialog.scrollTop = 0
}

document.querySelector('#rsvp [data-open="rsvp"]')!.addEventListener('click', () => openForm(rsvp))
document.querySelector('#guestbook [data-open="guestbook"]')!.addEventListener('click', () => openForm(guestbook))
dialog.querySelectorAll('[data-dismiss]').forEach(button => {
  button.addEventListener('click', () => dialog.close())
})
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close()
})

function toggleDetails() {
  details.disabled = details.hidden = new FormData(rsvp).get('attending') === 'no'
}
rsvp.addEventListener('change', toggleDetails)

async function save(form: HTMLFormElement) {
  const data = new FormData(form)
  const name = String(data.get('name')).trim()
  const message = String(data.get('message') ?? '').trim()
  if (!name || (form === guestbook && !message)) {
    error.textContent = !name ? '이름을 입력해 주세요.' : '축하 메시지를 입력해 주세요.'
    return
  }

  const submit = form.querySelector('button')!
  if (submit.disabled) return
  submit.disabled = true
  const label = submit.textContent
  submit.textContent = '보내는 중…'
  error.textContent = ''
  try {
    if (form === rsvp) {
      const attending = data.get('attending') === 'yes'
      if (!demo) await submitRSVP({
        name,
        side: data.get('side') === 'bride' ? 'bride' : 'groom',
        attending,
        guests: attending ? Number(data.get('guests')) : 0,
        meal: attending && data.get('meal') === 'yes',
      })
    } else {
      if (demo) entries.unshift({ id: String(entries.length + 1), name, message, created_at: new Date().toISOString() })
      else await addMessage(name, message)
      void loadNotes()
    }
    form.reset()
    toggleDetails()
    if (!dialog.open || form.hidden) return
    form.hidden = true
    document.getElementById('response-demo')!.hidden = true
    heading.textContent = demo ? '미리보기 완료' : '감사합니다'
    document.getElementById('response-result')!.textContent = form === rsvp
      ? (demo ? '입력한 참석 정보는 저장되지 않았어요.' : '참석 여부를 잘 전달했어요.')
      : (demo ? '작성한 글은 새로고침하면 사라져요.' : '따뜻한 축하 글을 남겨주셨어요.')
    done.hidden = false
    done.querySelector('button')!.focus()
  } catch (cause) {
    if (!form.hidden) error.textContent = cause instanceof Error ? cause.message : '전송하지 못했어요. 다시 시도해 주세요.'
  } finally {
    submit.disabled = false
    submit.textContent = label
  }
}

for (const form of [rsvp, guestbook]) {
  form.addEventListener('submit', event => {
    event.preventDefault()
    void save(form)
  })
}
