const music = document.querySelector<HTMLAudioElement>('.controls audio')!
const button = document.querySelector<HTMLButtonElement>('#music')!

function display(playing: boolean) {
  button.dataset.state = playing ? 'playing' : 'off'
  button.setAttribute('aria-pressed', String(playing))
  button.setAttribute('aria-label', playing ? '배경음악 일시정지' : '배경음악 듣기')
}

// Only an intentional tap on the note can start the music.
async function start() {
  try {
    if (music.error) music.load()
    await music.play()
    display(!music.paused)
  } catch (error) {
    if (!music.paused || (error instanceof DOMException && error.name === 'AbortError')) return
    display(false)
    window.dispatchEvent(new CustomEvent('notice', {
      detail: '음악을 재생하지 못했어요. 오른쪽 위 음표를 눌러 다시 시도해 주세요.',
    }))
  }
}

function stop() {
  music.pause()
  display(false)
}

music.volume = Math.min(music.volume, .65)
for (const event of ['play', 'playing', 'pause']) {
  music.addEventListener(event, () => display(!music.paused))
}
music.addEventListener('error', () => display(false))
button.addEventListener('click', event => {
  // Pointer clicks have a click count. Keep focus for keyboard activation.
  if (event.detail > 0) button.blur()
  if (music.paused) void start()
  else stop()
})
button.hidden = false
