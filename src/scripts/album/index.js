import { ease, lerp, limit, smooth } from './math.js'
import { inkedPage, branches, words, coverLine } from './pages.js'
import { createRenderer } from './dissolve.js'
import { flat } from './flat.js'

const get = (selector) => document.querySelector(selector)
const root = get('#top'), desk = get('#desk'), space = get('#space')
const controls = get('.controls'), intro = get('#intro'), ink = get('#ink')
const playback = get('#story-playback'), back = get('#back'), menu = get('#menu')
const bars = [...root.querySelectorAll('.track i')]
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const inStory = () => root.dataset.view === 'story'
const tones = ['#812e37', '#234963', '#812e37', '#425940', '#fff9e6']

// Milliseconds. The first picture gets its full reading time after the ink settles.
const blank = 1200, writing = 3300, revealEnd = 7200
const holds = [revealEnd + 3900, 4100, 4900, 4300]
const turns = [1500, 1500, 1500, 3000]
let stage = get('#stage'), renderer, images, hall, leaves, prints = []
let width, height, cw, ch
let page = 0, held = 0, position = 0, turn = null
let paused = motion.matches, clock = 0, previous = 0, frame = 0, lastDraw = -Infinity
const storyEvents = new AbortController()
const { signal } = storyEvents

function layout() {
  width = space.clientWidth
  height = space.clientHeight
  cw = Math.round(Math.min(1040, width * Math.max(1.5, devicePixelRatio), Math.sqrt(1750000 * width / height)))
  ch = Math.round(cw * height / width)
  controls.style.setProperty('--right', (innerWidth - width) / 2 + width * 0.03 + 'px')
  controls.style.setProperty('--top', 'max(env(safe-area-inset-top),' + ((desk.clientHeight - height) / 2 + height * 0.015) + 'px)')
}
function print(index) {
  return inkedPage(index, height / width * 390, cw, ch, images, hall, ink.querySelector('svg'))
}
function press() {
  stage.width = cw
  stage.height = ch
  prints = Array.from({ length: 6 }, (_, i) => print(i))
  renderer.setPages(prints, leaves)
  draw(true)
}
function makeFlat() {
  const next = stage.cloneNode(false)
  stage.replaceWith(next)
  stage = next
  renderer = flat(stage)
  press()
}
function showPage(n) {
  if (root.dataset.page === String(n)) return
  root.dataset.page = n
  root.style.setProperty('--buttons', tones[n])
  controls.style.setProperty('--tint', tones[n])
  get('#reading').textContent = words[n]
}

// The hall is the last print, already painted at screen resolution. Hand the
// canvas to the document and let the browser scroll it like a normal image.
function showHall() {
  const still = prints[4]?.canvas ?? print(4).canvas
  still.id = 'stage'
  still.dataset.mode = 'still'
  still.setAttribute('aria-hidden', 'true')
  stage.replaceWith(still)
  stage = still
  prints = []
  renderer = images = leaves = null
}
function enterInvitation() {
  cancelAnimationFrame(frame)
  storyEvents.abort()
  intro.hidden = true
  root.dataset.view = 'invitation'
  showPage(4)
  history.scrollRestoration = 'auto'
  history.replaceState({ ...history.state, invitation: true }, '')
  if (hall) showHall()
}
function lettering() {
  if (page || turn || held >= revealEnd) {
    intro.hidden = true
    return
  }
  const lift = ease(held, 5050, 6100)
  const reveal = ease(held, 5850, revealEnd)
  const offset = height * (coverLine.y - 0.5) * lift
  const scale = lerp(1, coverLine.width / (390 * 0.67), lift)
  ink.style.setProperty('--written', limit((held - blank) / writing))
  ink.style.transform = 'translate(-50%,-50%) translateY(' + offset + 'px) scale(' + scale + ')'
  intro.style.setProperty('--reveal', (1 - reveal) * 100 + '%')
  intro.style.opacity = 1 - ease(reveal, 0.8, 1)
}
function draw(force = false) {
  if (!inStory()) return
  lettering()
  if (intro.hidden && !root.hasAttribute('data-started')) root.dataset.started = ''
  const base = Math.floor(position)
  const phase = position - base
  showPage(Math.min(3, Math.round(position)))
  root.toggleAttribute('data-night', position > 3.57)
  const dest = turn?.to ?? page
  if (back.disabled !== (dest === 0)) back.disabled = dest === 0
  // Leave the arrows and playback controls in place throughout a turn.
  const progress = turn ? (turn.to > page ? 1 : 0) : limit(held / holds[page])
  bars.forEach((bar, i) => {
    const fill = i < page ? 1 : i === page ? progress : 0
    bar.style.transform = 'scaleX(' + fill + ')'
  })
  if (force || turn || (intro.hidden && clock - lastDraw > 60)) {
    renderer.render(base, phase, motion.matches ? 0 : clock / 1000)
    lastDraw = clock
  }
}

// A gentle acceleration at either end leaves time for the gold particles.
function drift(k) {
  const b = 0.135
  if (k < b) return 0.5 * k * k / (b * (1 - b))
  if (k > 1 - b) return 1 - 0.5 * (1 - k) * (1 - k) / (b * (1 - b))
  return (k - b * 0.5) / (1 - b)
}
function wake() {
  if (!frame && !signal.aborted && !document.hidden && !menu.open && (!paused || turn?.manual))
    frame = requestAnimationFrame(tick)
}
function syncPlayback() {
  cancelAnimationFrame(frame)
  frame = previous = 0
  playback.toggleAttribute('data-paused', paused)
  playback.setAttribute('aria-label', paused ? '스토리 재생' : '스토리 일시정지')
  wake()
}
function advance(to, manual) {
  if (!inStory()) return
  to = Math.max(0, Math.min(4, to))
  const distance = Math.abs(to - position)
  const finale = to === 4 || position > 3
  const duration = motion.matches ? 0 : (finale ? turns[3] : turns[Math.min(3, page)]) * Math.min(1, distance)
  turn = { from: position, to, elapsed: 0, duration, finale, manual }
  if (manual) {
    previous = 0
    wake()
  }
}
function step(direction) {
  advance((turn?.to ?? page) + direction, true)
}
function tick() {
  frame = 0
  if (document.hidden || menu.open || signal.aborted) return
  // Use elapsed viewing time, even when the device cannot render every frame.
  // Manual pauses, hidden tabs and dialogs reset this clock on resume.
  const now = performance.now()
  const delta = previous ? now - previous : 0
  previous = now
  clock += delta
  if (!turn) {
    held += delta
    if (held >= holds[page]) {
      advance(page + 1, false)
      turn.elapsed = held - holds[page]
    }
  } else {
    turn.elapsed += delta
  }
  if (turn) {
    const t = turn.duration ? limit(turn.elapsed / turn.duration) : 1
    position = lerp(turn.from, turn.to, turn.finale ? drift(t) : smooth(t))
    if (t >= 1) {
      page = turn.to
      turn = null
      if (page === 4) return enterInvitation()
      held = page === 0 ? revealEnd : 0
      lastDraw = -Infinity
    }
  }
  draw()
  wake()
}

function enableStory() {
  // A gesture requests a single turn, independent of scroll momentum. Nothing
  // in this controller handles input once the guest reaches the invitation.
  let gesture = null, lastWheel = -Infinity
  const prologue = get('#prologue')
  prologue.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.target.closest('a,button')) return
    gesture = { x: e.clientX, y: e.clientY, id: e.pointerId }
    prologue.setPointerCapture(e.pointerId)
  }, { signal })
  prologue.addEventListener('pointercancel', () => { gesture = null }, { signal })
  prologue.addEventListener('pointerup', e => {
    if (gesture?.id !== e.pointerId) return
    const dx = gesture.x - e.clientX, dy = gesture.y - e.clientY
    gesture = null
    const distance = Math.abs(dx) > Math.abs(dy) ? dx : dy
    if (Math.abs(distance) > 38) step(Math.sign(distance))
  }, { signal })
  prologue.addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaY) < 2) return
    const fresh = e.timeStamp - lastWheel > 260
    lastWheel = e.timeStamp
    if (fresh) step(Math.sign(e.deltaY))
  }, { passive: true, signal })
  back.addEventListener('click', () => step(-1), { signal })
  get('#next').addEventListener('click', () => step(1), { signal })
  playback.addEventListener('click', () => {
    paused = !paused
    if (turn) turn.manual = false
    syncPlayback()
  }, { signal })
  window.addEventListener('keydown', e => {
    if (menu.open || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
    if (e.key === ' ' && !e.target.closest('a,button')) {
      e.preventDefault()
      playback.click()
    } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) {
      e.preventDefault()
      step(['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key) ? -1 : 1)
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      if (e.key === 'End') enterInvitation()
      else advance(0, true)
    }
  }, { signal })
  document.addEventListener('visibilitychange', syncPlayback, { signal })
  window.addEventListener('pageshow', syncPlayback, { signal })
  menu.addEventListener('close', syncPlayback, { signal })
  motion.addEventListener('change', () => {
    if (motion.matches) {
      paused = true
      syncPlayback()
      step(0)
    }
  }, { signal })
  // Loading the artwork already accounts for part of the initial white pause.
  held = motion.matches ? revealEnd : Math.min(blank, performance.now() - Number(root.dataset.album))
  draw()
  syncPlayback()
}

async function init() {
  // Activate shortcuts before waiting for artwork or GPU setup.
  if (inStory()) {
    // The skip action is available even when the artwork is still downloading.
    setTimeout(() => { root.dataset.started = '' }, Math.max(0, blank - (performance.now() - Number(root.dataset.album))))
  }
  get('#skip-story').addEventListener('click', enterInvitation, { signal })
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    if (e.target.closest('#album-gallery, #menu a')) enterInvitation()
  }, { signal })
  window.addEventListener('hashchange', () => {
    if (!location.hash) return
    enterInvitation()
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, { signal })

  get('#details').addEventListener('click', () => {
    // Let the native anchor create the history entry and respect reduced motion.
    document.documentElement.classList.add('navigating')
    requestAnimationFrame(() => document.documentElement.classList.remove('navigating'))
  })

  layout()
  controls.classList.toggle('on-book', scrollY <= 2)
  new IntersectionObserver(([entry]) => {
    controls.classList.toggle('on-book', entry.intersectionRatio >= 0.98)
  }, { threshold: 0.98 }).observe(desk)
  const pictures = [...get('.prints').querySelectorAll('img')]
  const venue = pictures.pop()
  const fonts = Promise.allSettled([
    document.fonts.load('500 52px "Cormorant Garamond"', '0123456789'),
    document.fonts.load('20px "Gowun Batang"', words.join(' ')),
  ])
  await Promise.all([fonts, venue.decode()])
  if (!root.hasAttribute('data-album')) return
  if (inStory()) await Promise.all(pictures.map(img => img.decode()))
  if (!root.hasAttribute('data-album')) return
  hall = venue
  layout()
  if (inStory()) {
    images = pictures
    leaves = branches()
    try {
      renderer = createRenderer(stage)
      press()
    } catch {
      makeFlat()
    }
    stage.addEventListener('webglcontextlost', e => {
      e.preventDefault()
      makeFlat()
    }, { once: true, signal })
    enableStory()
  } else {
    enterInvitation()
  }
  root.dataset.ready = 'true'
  let resizeTimer
  new ResizeObserver(() => {
    if (width === space.clientWidth && height === space.clientHeight) return
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(() => {
      layout()
      if (inStory()) press()
      else showHall()
    }, 180)
  }).observe(space)
}
init().catch(() => {
  storyEvents.abort()
  root.removeAttribute('data-album')
  controls.classList.remove('on-book')
})
