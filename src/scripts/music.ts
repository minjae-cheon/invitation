const music = document.querySelector<HTMLAudioElement>('.controls audio')!
const button = document.querySelector<HTMLButtonElement>('#music')!
const withMusic = document.querySelector<HTMLAnchorElement>('#enter-music')!
const quiet = document.querySelector<HTMLAnchorElement>('#enter-quiet')!

function display(playing: boolean) {
  button.dataset.state = playing ? 'playing' : 'off'
  button.setAttribute('aria-pressed', String(playing))
  button.setAttribute('aria-label', playing ? '배경음악 일시정지' : '배경음악 듣기')
}

// Call play() in the original tap, before the link scrolls to the story.
async function start() {
  button.hidden = false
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
  button.hidden = false
  music.pause()
  display(false)
}

music.volume = Math.min(music.volume, .65)
for (const event of ['play', 'playing', 'pause']) {
  music.addEventListener(event, () => display(!music.paused))
}
music.addEventListener('error', () => display(false))
button.addEventListener('click', () => {
  if (music.paused) void start()
  else stop()
})
withMusic.addEventListener('click', start)
quiet.addEventListener('click', stop)
withMusic.hidden = false

// Guests can also scroll past the cover or arrive at a shared section link.
if ('IntersectionObserver' in window) {
  const cover = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio >= .5) return
    button.hidden = false
    cover.disconnect()
  }, { threshold: .5 })
  cover.observe(document.getElementById('top')!)
} else {
  button.hidden = false
}
