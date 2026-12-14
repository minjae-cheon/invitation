import { ease, limit, smooth } from './math.js'
import { inkedPage, branches, words, composition } from './pages.js'
import { createRenderer } from './dissolve.js'
import { flat } from './flat.js'
import { petalDrift } from './petals.js'

const get = (selector) => document.querySelector(selector)
const root = get('#top'), prologue = get('#prologue')
const minimal = root.hasAttribute('data-minimal')
const menu = get('#menu'), intro = get('#intro'), ink = get('#ink')
const petals = get('#petals')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const inStory = () => root.dataset.view === 'story'

// The handwritten introduction dissolves directly into the sea. The three
// illustrated scenes keep their full reading time after each transition.
const leadIn = 1200, writing = 3300
const holds = [leadIn + writing + 650, 4100, 4900, 4300]
const turns = [petals ? 2650 : 1750, 1500, 1500, 3000]
let drawPetals
let stage = get('#stage'), renderer, images, hall, leaves, prints = []
let width, height, cw, ch, sheet
let page = 0, elapsed = 0
let clock = 0, previous = 0, frame = 0, lastDraw = -Infinity
const storyEvents = new AbortController()
const { signal } = storyEvents

function layout() {
  width = prologue.clientWidth
  height = prologue.clientHeight
  cw = Math.round(Math.min(2048, width * Math.max(1.5, devicePixelRatio), Math.sqrt(1750000 * width / height)))
  ch = Math.round(cw * height / width)
  sheet = composition(width, height, get('.controls').getBoundingClientRect().bottom)
}
function print(index) {
  return inkedPage(index, sheet, cw, ch, images, hall, minimal)
}
function press() {
  stage.width = cw
  stage.height = ch
  prints = Array.from({ length: 5 }, (_, i) => print(i))
  renderer.setPages(prints, leaves)
  draw(true)
}
function makeFlat() {
  const next = stage.cloneNode(false)
  stage.replaceWith(next)
  stage = next
  renderer = flat(stage, minimal)
  press()
}
function showPage(n) {
  if (root.dataset.page === String(n)) return
  root.dataset.page = n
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
function closeIntro() {
  intro.hidden = true
  drawPetals = null
  if (petals && !petals.hidden) {
    petals.hidden = true
    petals.width = petals.height = 1
  }
}
function enterInvitation() {
  cancelAnimationFrame(frame)
  storyEvents.abort()
  closeIntro()
  root.dataset.view = 'invitation'
  showPage(4)
  history.scrollRestoration = 'auto'
  history.replaceState({ ...history.state, invitation: true }, '')
  if (hall) showHall()
}
function lettering(t) {
  // A swipe during handwriting fades the existing strokes in place.
  if (!t) intro.style.setProperty('--written', limit((elapsed - leadIn) / writing))
  const fade = petals ? ease(t, 0.06, 0.37) : ease(t, 0, 0.48)
  ink.style.opacity = 1 - fade
  ink.style.transform = `translate(-50%,-50%) translateY(${-12 * fade}px)`
  const wash = petals ? ease(t, 0.04, 0.84) : smooth(t)
  intro.style.setProperty('--reveal', (1 - wash) * 100 + '%')
  if (petals && !drawPetals && (elapsed >= leadIn + writing || t)) {
    drawPetals = petalDrift(petals, minimal)
  }
  if (drawPetals && t) {
    if (!intro.classList.contains('washing')) intro.classList.add('washing')
    drawPetals(t, cw, ch)
  }
}
function draw(force = false) {
  if (!inStory()) return
  const t = limit((elapsed - holds[page]) / turns[page])
  const phase = page === 0 ? 0 : page === 3 ? drift(t) : smooth(t)
  if (page === 0) lettering(t)
  else if (!intro.hidden) closeIntro()
  showPage(Math.min(3, page + Math.round(phase)))
  const still = minimal && page < 3
  if (force || phase || ((page || t) && (!still || lastDraw === -Infinity) && clock - lastDraw > 60)) {
    renderer.render(Math.max(1, page), phase, clock / 1000)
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
function resume() {
  cancelAnimationFrame(frame)
  previous = 0
  if (!signal.aborted && !document.hidden && !menu?.open) frame = requestAnimationFrame(tick)
}
function tick() {
  if (document.hidden || menu?.open || signal.aborted) return
  // Each scene has one reading interval followed by one forward transition.
  const now = performance.now()
  const delta = previous ? now - previous : 0
  previous = now
  clock += delta
  // A slow first paint on mobile must not consume the entire handwriting sequence.
  elapsed += page === 0 ? Math.min(delta, 180) : delta
  if (elapsed >= holds[page] + turns[page]) {
    page++
    if (page === 4) return enterInvitation()
    elapsed = 0
    lastDraw = -Infinity
  }
  draw()
  frame = requestAnimationFrame(tick)
}

function advance() {
  if (elapsed < holds[page]) elapsed = holds[page]
}

function enableStory() {
  // A gesture requests a single turn, independent of scroll momentum. Nothing
  // in this controller handles input once the guest reaches the invitation.
  let gesture = null, lastWheel = -Infinity
  prologue.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.target.closest('a,button')) return
    gesture = { x: e.clientX, y: e.clientY, id: e.pointerId }
    prologue.setPointerCapture(e.pointerId)
  }, { signal })
  // On a fast swipe Chromium can consume the next tap to stop a fling.
  // Only claim single-finger turns here. The invitation keeps native scrolling.
  prologue.addEventListener('touchmove', e => {
    if (gesture && e.touches.length === 1 && e.cancelable) e.preventDefault()
  }, { passive: false, signal })
  prologue.addEventListener('pointercancel', () => { gesture = null }, { signal })
  prologue.addEventListener('pointerup', e => {
    if (gesture?.id !== e.pointerId) return
    const dx = gesture.x - e.clientX, dy = gesture.y - e.clientY
    gesture = null
    const distance = Math.abs(dx) > Math.abs(dy) ? dx : dy
    if (distance > 38) advance()
  }, { signal })
  prologue.addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaY) < 2) return
    const fresh = e.timeStamp - lastWheel > 260
    lastWheel = e.timeStamp
    if (fresh && e.deltaY > 0) advance()
  }, { passive: true, signal })
  window.addEventListener('keydown', e => {
    if (menu?.open || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.repeat) return
    if (e.key === ' ' && e.target.closest('a,button')) return
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
      e.preventDefault()
      advance()
    } else if (e.key === 'End') {
      e.preventDefault()
      enterInvitation()
    }
  }, { signal })
  document.addEventListener('visibilitychange', resume, { signal })
  window.addEventListener('pageshow', resume, { signal })
  menu?.addEventListener('close', resume, { signal })
  // Count the time spent loading the artwork towards the opening pause.
  elapsed = Math.min(leadIn, performance.now() - Number(root.dataset.album))
  draw()
  resume()
}

async function init() {
  // Activate shortcuts before waiting for artwork or GPU setup.
  if (inStory()) {
    // The skip action is available even when the artwork is still downloading.
    setTimeout(() => { root.dataset.started = '' }, Math.max(0, leadIn - (performance.now() - Number(root.dataset.album))))
  }
  motion.addEventListener('change', () => {
    if (motion.matches) enterInvitation()
  }, { signal })
  get('#skip-story').addEventListener('click', enterInvitation, { signal })
  if (menu) document.addEventListener('click', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    if (e.target.closest('#album-gallery, #menu a')) enterInvitation()
  }, { signal })
  window.addEventListener('hashchange', () => {
    if (!location.hash) return
    enterInvitation()
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, { signal })

  let hallY = null
  get('#details').addEventListener('click', () => {
    // Let the native anchor create the history entry and respect reduced motion.
    hallY = location.hash ? null : window.scrollY
    document.documentElement.classList.add('navigating')
    requestAnimationFrame(() => document.documentElement.classList.remove('navigating'))
  })
  window.addEventListener('hashchange', e => {
    // WebKit can finish a smooth anchor scroll after an immediate Back.
    if (hallY === null || new URL(e.oldURL).hash !== '#invitation') return
    const top = hallY
    hallY = null
    if (!location.hash) requestAnimationFrame(() => {
      if (!location.hash) window.scrollTo({ top, behavior: 'instant' })
    })
  })

  const illustration = intro.querySelector('img')
  const pictures = [...get('.prints').querySelectorAll('img')]
  const venue = pictures.pop()
  const fonts = Promise.allSettled([
    document.fonts.load('500 52px "Cormorant Garamond"', '0123456789'),
    document.fonts.load('20px "Gowun Batang"', words.join(' ')),
  ])
  await Promise.all([fonts, venue.decode()])
  if (!root.hasAttribute('data-album')) return
  if (inStory()) {
    const ready = pictures.map(img => img.decode())
    if (illustration) ready.push(illustration.decode().catch(() => illustration.hidden = true))
    await Promise.all(ready)
  }
  if (!root.hasAttribute('data-album')) return
  hall = venue
  layout()
  if (inStory()) {
    images = pictures
    leaves = branches()
    try {
      renderer = createRenderer(stage, minimal)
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
    // With reduced motion the hall opens immediately. Wait until WebKit
    // finishes restoring its scroll offset on reload, then start at the hall.
    if (minimal && motion.matches && performance.getEntriesByType('navigation')[0]?.type === 'reload') {
      if (document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('pageshow', resolve, { once: true }))
      }
      await new Promise(requestAnimationFrame)
      if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }
  root.dataset.ready = 'true'
  let resizeTimer
  function redraw() {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(() => {
      layout()
      if (inStory()) press()
      else showHall()
    }, 180)
  }
  // The picture source can finish changing just after an orientation change.
  venue.addEventListener('load', redraw)
  new ResizeObserver(() => {
    if (width !== prologue.clientWidth || height !== prologue.clientHeight) redraw()
  }).observe(prologue)
}
init().catch(() => {
  storyEvents.abort()
  root.removeAttribute('data-album')
})
