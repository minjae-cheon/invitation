const music = document.querySelector<HTMLAudioElement>('.controls audio')!
const button = document.querySelector<HTMLButtonElement>('#music')!
const preference = 'invitation.music'
const labels = {
  pending: '배경음악 듣기',
  playing: '배경음악 일시정지',
  off: '배경음악 다시 재생',
}

const browser = navigator as Navigator & {
  audioSession?: { type: string }
  getAutoplayPolicy?: (element: HTMLMediaElement) => 'allowed' | 'allowed-muted' | 'disallowed'
}

// Request ambient playback where available. Websites cannot read the ring/silent switch.
try {
  if (browser.audioSession) browser.audioSession.type = 'ambient'
} catch { /* Some webviews expose a read-only session. */ }

function wasStopped() {
  try { return localStorage.getItem(preference) === 'off' }
  catch { return false }
}

function rememberStop(stopped: boolean) {
  try {
    if (stopped) localStorage.setItem(preference, 'off')
    else localStorage.removeItem(preference)
  } catch { /* Playback controls also work without persistent storage. */ }
}

function display(state: keyof typeof labels) {
  button.dataset.state = state
  button.setAttribute('aria-pressed', String(state === 'playing'))
  button.setAttribute('aria-label', labels[state])
}

async function start(manual: boolean) {
  try {
    await music.play()
    if (manual && !music.paused) rememberStop(false)
  } catch (error) {
    if (!music.paused || (error instanceof DOMException && error.name === 'AbortError')) return
    display('pending')
    if (manual) {
      window.dispatchEvent(new CustomEvent('notice', { detail: '배경음악을 재생할 수 없어요. 브라우저의 소리 설정을 확인해 주세요.' }))
    }
  }
}

music.addEventListener('playing', () => { if (!music.paused) display('playing') })
music.addEventListener('pause', () => { if (music.paused) display('off') })
music.addEventListener('error', () => display('pending'))

button.addEventListener('click', () => {
  if (!music.paused) {
    rememberStop(true)
    music.pause()
    display('off')
    return
  }
  if (music.error) music.load()
  void start(true)
})

// One attempt on entry. Never use a scroll, menu tap or return to the tab to unlock sound.
function openInvitation() {
  if (wasStopped()) {
    display('off')
    return
  }
  if (document.hidden || music.muted || music.volume === 0 || navigator.userActivation?.hasBeenActive) return
  if (browser.getAutoplayPolicy && browser.getAutoplayPolicy(music) !== 'allowed') return
  void start(false)
}
music.volume = Math.min(music.volume, .65)
openInvitation()
