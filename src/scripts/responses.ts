import { supabase, submitRSVP, closedNotice } from '../lib/supabase'

const demo = !supabase
const openButton = document.querySelector<HTMLButtonElement>('[data-open="rsvp"]')!
const dialog = document.querySelector<HTMLDialogElement>('#response-dialog')!
const heading = document.querySelector<HTMLElement>('#response-heading')!
const demoNotice = document.getElementById('response-demo')!
const error = document.querySelector<HTMLElement>('#response-error')!
const done = document.querySelector<HTMLElement>('#response-done')!
const rsvp = document.querySelector<HTMLFormElement>('#rsvp-form')!
const details = document.querySelector<HTMLFieldSetElement>('#attendance-details')!

void closedNotice('rsvp').then(notice => {
  if (!notice) return
  openButton.disabled = true
  openButton.textContent = notice
})

openButton.addEventListener('click', () => {
  if (dialog.open) return
  demoNotice.hidden = !demo
  rsvp.hidden = false
  heading.textContent = '참석 여부 전달하기'
  error.textContent = ''
  done.hidden = true
  dialog.showModal()
  dialog.scrollTop = 0
})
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

rsvp.addEventListener('submit', async event => {
  event.preventDefault()
  const data = new FormData(rsvp)
  const name = String(data.get('name') ?? '').trim()
  if (!name) {
    error.textContent = '이름을 입력해 주세요.'
    return
  }

  const submit = rsvp.querySelector('button')!
  if (submit.disabled) return
  submit.disabled = true
  const label = submit.textContent
  submit.textContent = '보내는 중…'
  error.textContent = ''
  try {
    const attending = data.get('attending') === 'yes'
    if (!demo) await submitRSVP({
      name,
      side: data.get('side') === 'bride' ? 'bride' : 'groom',
      attending,
      guests: attending ? Number(data.get('guests')) : 0,
      meal: attending && data.get('meal') === 'yes',
    })
    rsvp.reset()
    toggleDetails()
    if (!dialog.open) return
    rsvp.hidden = true
    demoNotice.hidden = true
    heading.textContent = demo ? '미리보기 완료' : '감사합니다'
    document.getElementById('response-result')!.textContent = demo
      ? '입력한 참석 정보는 저장되지 않았어요.' : '참석 여부를 잘 전달했어요.'
    done.hidden = false
    done.querySelector('button')!.focus()
  } catch (cause) {
    error.textContent = cause instanceof Error ? cause.message : '전송하지 못했어요. 다시 시도해 주세요.'
  } finally {
    submit.disabled = false
    submit.textContent = label
  }
})
