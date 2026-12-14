import { ease, lerp, limit, smooth } from './math.js'
import { inkedPage, branches, words, coverLine } from './pages.js'
import { createRenderer } from './dissolve.js'
import { flat } from './flat.js'

const get = (selector) => document.querySelector(selector)
const root = get('#top'),
  prologue = get('#prologue'),
  desk = get('#desk'),
  space = get('#space')
const controls = get('.controls'),
  turns = get('#turns'),
  ending = get('#ending')
const gallery = get('#album-gallery'),
  intro = get('#intro'),
  ink = get('#ink')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const inStory = () => root.dataset.view === 'story'
const tones = ['#812e37', '#234963', '#812e37', '#425940', '#fff9e6']
let images,
  leaves,
  hall,
  prints = [],
  stage = get('#stage'),
  renderer
let width,
  height,
  paperHeight,
  travel,
  currentPage = -1
let progress = 0,
  startTime,
  prevTime,
  raf = 0,
  journey = null,
  drag = null
let resized,
  idle,
  lastMove = 0,
  skipped = false,
  ready = false
function position() {
  if (!inStory()) return 4
  const page = limit(prologue.scrollTop / travel) * 4
  // scrollTo rounds to device pixels, including on fractional viewport sizes.
  return Math.abs(page - Math.round(page)) * travel <= 4 ? Math.round(page) : page
}
const onBook = () => inStory() || scrollY < desk.clientHeight
const pinned = () => inStory() || scrollY <= 2
const modalOpen = () => !!get('dialog[open]')

function layout() {
  const w = space.clientWidth,
    h = space.clientHeight
  if (inStory()) {
    const previous = travel
    travel = Math.max(1, prologue.scrollHeight - prologue.clientHeight)
    if (ready && previous !== travel) moveTo(progress)
  }
  controls.style.setProperty('--right', (innerWidth - w) * 0.5 + w * 0.03 + 'px')
  controls.style.setProperty(
    '--top',
    'max(env(safe-area-inset-top),' + ((desk.clientHeight - h) * 0.5 + h * 0.015) + 'px)',
  )
  if (w === width && h === height) return
  width = w
  height = h
  if (ready) {
    // Browser toolbars change 100dvh over several frames. Keep the existing texture until settled.
    clearTimeout(resized)
    resized = setTimeout(() => {
      press()
      wake()
    }, 160)
  }
}
function press() {
  paperHeight = (height / width) * 390
  const cw = Math.round(
    Math.min(1040, width * Math.max(1.5, devicePixelRatio || 1), Math.sqrt((1750000 * width) / height)),
  )
  const ch = Math.round((cw * height) / width)
  if (stage.width !== cw || stage.height !== ch) {
    stage.width = cw
    stage.height = ch
  }
  for (const print of prints) print.canvas.width = print.canvas.height = 1
  const svg = ink.querySelector('svg')
  prints = Array.from({ length: 6 }, (_, i) => inkedPage(i, paperHeight, cw, ch, images, hall, svg))
  renderer.setPages(prints, leaves)
  if (ready) scene(performance.now())
}
function makeFlat() {
  const next = stage.cloneNode(false)
  stage.replaceWith(next)
  stage = next
  renderer = flat(stage)
  press()
}
function opacity(el, k) {
  el.style.opacity = k
  el.inert = k < 0.5
  el.style.visibility = k > 0 ? 'visible' : 'hidden'
}
function scene(now) {
  const p = motion.matches ? Math.round(progress) : progress
  const ms = skipped || motion.matches ? 4000 : now - startTime
  const base = Math.min(4, Math.floor(p)),
    pause = base < 3 ? 0.035 : 0.006
  const t = base === 4 ? 0 : limit((p - base - pause) / (1 - 2 * pause))
  const page = Math.min(4, Math.round(p))
  const lift = ease(ms, 1940, 2710),
    reveal = ease(ms, 2650, 3700)
  intro.hidden = reveal >= 1
  if (!intro.hidden) {
    const offset = height * (coverLine.y - 0.5) * lift,
      scale = lerp(1, coverLine.width / (390 * 0.67), lift)
    ink.style.transform = 'translate(-50%,-50%) translateY(' + offset + 'px) scale(' + scale + ')'
    intro.style.setProperty('--reveal', (1 - reveal) * 100 + '%')
    intro.style.opacity = 1 - ease(reveal, 0.8, 1)
  }
  const visible = journey ? 0 : (1 - ease(Math.sin(t * Math.PI), 0.05, 0.68)) * ease(ms, 3190, 3650)
  controls.classList.toggle('on-book', pinned())
  opacity(controls, pinned() ? visible : 1)
  opacity(gallery, visible)
  opacity(turns, page === 4 ? 0 : visible)
  opacity(ending, page === 4 ? visible : 0)
  if (page !== currentPage) {
    currentPage = page
    root.style.setProperty('--buttons', tones[page])
    controls.style.setProperty('--tint', tones[page])
    get('#back').style.visibility = page === 0 ? 'hidden' : ''
    get('#reading').textContent = words[page]
    root.dataset.page = page
  }
  renderer.render(base, t, motion.matches ? 0 : now / 1000)
}

// A steady middle section lets the last scene resolve into individual lights.
function drift(k) {
  const b = 0.135
  if (k < b) return (0.5 * k * k) / (b * (1 - b))
  if (k > 1 - b) return 1 - (0.5 * (1 - k) * (1 - k)) / (b * (1 - b))
  return (k - b * 0.5) / (1 - b)
}
function wake() {
  if (ready && !raf && !document.hidden && !modalOpen()) raf = requestAnimationFrame(tick)
}
// Native scrolling and button turns share one position. Interruptions always
// start at the visible page, even halfway through the long dissolve.
function moveTo(page) {
  prologue.scrollTo({ top: (page * travel) / 4, behavior: 'instant' })
}
// Reuse the final canvas as the first screen of the invitation. Removing the
// prologue's scroll track never shifts the document or restarts the music.
function enterInvitation() {
  interrupt()
  drag = null
  skipped = true
  root.dataset.view = 'invitation'
  history.scrollRestoration = 'auto'
  history.replaceState({ ...history.state, invitation: true }, '')
  wake()
}
function tick(now) {
  raf = 0
  if (document.hidden || modalOpen()) return
  if (journey) {
    const { dest, from, start, duration, finale } = journey
    const k = limit((now - start) / duration)
    moveTo(lerp(from, dest, finale ? drift(k) : smooth(k)))
    if (k >= 1) journey = null
  }
  const target = position()
  if (inStory() && target === 4 && !journey) enterInvitation()
  const still = progress === target && intro.hidden
  // Suspend the canvas while the guest is reading the rest of the invitation.
  if (!onBook() && still && !controls.classList.contains('on-book')) return
  const movedControls = controls.classList.contains('on-book') !== pinned()
  if (!still || movedControls || now - prevTime >= 49 || motion.matches) {
    progress = target
    prevTime = now
    scene(now)
  }
  if (journey || (onBook() && !motion.matches && now - lastMove < 12000)) wake()
}
function interrupt() {
  clearTimeout(idle)
  journey = null
  touchOrigin = null
}
function goTo(n) {
  if (!inStory()) return
  interrupt()
  const dest = Math.max(0, Math.min(4, n))
  const from = position()
  const distance = Math.abs(dest - from)
  skipped = true
  lastMove = performance.now()
  if (motion.matches || distance < 0.003) {
    moveTo(dest)
  } else {
    const finale = dest === 4 || from > 3
    const duration = Math.max(180, (finale ? 2200 : 1050) * Math.min(distance, 1))
    journey = { from, dest, duration, finale, start: lastMove }
  }
  wake()
}
function step(direction) {
  goTo((journey?.dest ?? Math.round(position())) + direction)
}

// Browsers cancel pointer events when they take over a vertical drag.
// Wait for both the finger and scroll momentum before choosing a page.
let touching = false
let touchOrigin = null
function settle() {
  clearTimeout(idle)
  if (touching || drag || journey || prologue.scrollTop <= 0 || prologue.scrollTop >= travel) return
  idle = setTimeout(() => {
    if (touching || drag || journey || modalOpen() || prologue.scrollTop >= travel || prologue.scrollTop <= 0) return
    const target = position()
    let nearest = Math.round(target)
    if (touchOrigin !== null && nearest === touchOrigin && Math.abs(target - touchOrigin) > 0.17)
      nearest += Math.sign(target - touchOrigin)
    touchOrigin = null
    if (target !== nearest) goTo(nearest)
  }, 180)
}
function trackTouch(event) {
  if (!inStory()) return
  touching = event.touches.length > 0
  if (touching) {
    interrupt()
    const start = position()
    if (Number.isInteger(start) && !modalOpen()) touchOrigin = start
  } else {
    settle()
  }
}
function onScroll() {
  if (!inStory()) return
  if (prologue.scrollTop > 1) skipped = true
  if (prologue.scrollTop <= 0 || prologue.scrollTop >= travel) touchOrigin = null
  lastMove = performance.now()
  wake()
  settle()
}
space.addEventListener('pointerdown', (e) => {
  if (e.target !== stage || !ready || !e.isPrimary || !inStory()) return
  interrupt()
  drag = { x: e.clientX, y: e.clientY, from: position(), id: e.pointerId, held: false }
  stage.setPointerCapture(e.pointerId)
})
space.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return
  const dx = drag.x - e.clientX
  const dy = drag.y - e.clientY
  if (!drag.held && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    drag.held = true
    skipped = true
  }
  if (drag.held) moveTo(Math.max(0, Math.min(4, drag.from + (dx / width) * 1.1)))
})
space.addEventListener('pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const { x, from, held } = drag
  drag = null
  const dx = x - e.clientX
  if (held && Math.abs(dx) > 0.14 * width) {
    goTo(dx > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1)
  } else {
    settle()
  }
})
space.addEventListener('pointercancel', () => {
  drag = null
  settle()
})
space.addEventListener('click', (e) => {
  if (!ready || e.target !== stage || intro.hidden) return
  skipped = true
  wake()
})
get('#next').onclick = () => step(1)
get('#back').onclick = () => step(-1)
window.addEventListener('keydown', (e) => {
  if (!ready || modalOpen() || !inStory() || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.key === 'Tab' || e.key === 'Escape') {
    skipped = true
    wake()
  }
  if (e.key === ' ' && e.target.closest('button, a')) return
  if (['ArrowLeft', 'ArrowUp', 'PageUp', 'ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
    e.preventDefault()
    step(['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey) ? -1 : 1)
  } else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    goTo(e.key === 'Home' ? 0 : 4)
  }
})
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(Error('이미지를 열 수 없어요'))
    img.src = src
  })
}

async function init() {
  // Load the exact fonts used by the site, including the Korean subsets painted on canvas.
  const fonts = Promise.allSettled([
    document.fonts.load('500 52px "Cormorant Garamond"', '0123456789'),
    document.fonts.load('20px "Gowun Batang"', words.join(' ')),
  ])
  const pictures = [...get('.prints').querySelectorAll('img')]
  const decoded = await Promise.all(pictures.map((img) => loadImage(img.src)))
  hall = decoded.pop()
  images = decoded
  await fonts
  if (!root.hasAttribute('data-album')) return
  layout()
  leaves = branches()
  try {
    renderer = createRenderer(stage)
    press()
  } catch {
    makeFlat()
  }
  stage.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      makeFlat()
      wake()
    },
    { once: true },
  )
  window.addEventListener('resize', () => {
    layout()
    wake()
  })
  prologue.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('scroll', () => {
    if (inStory()) return
    lastMove = performance.now()
    wake()
  }, { passive: true })
  for (const event of ['touchstart', 'touchend', 'touchcancel'])
    window.addEventListener(event, trackTouch, { passive: true })
  // Expose the destination before native anchor navigation measures it.
  document.addEventListener('click', (e) => {
    if (!inStory() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    if (e.target.closest('#album-gallery, #menu a')) enterInvitation()
  })
  window.addEventListener('hashchange', () => {
    if (!inStory() || !location.hash) return
    enterInvitation()
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  })
  prologue.addEventListener('wheel', interrupt, { passive: true })
  document.addEventListener('visibilitychange', wake)
  document.addEventListener('close', wake, true)
  motion.addEventListener('change', wake)
  prevTime = lastMove = performance.now()
  startTime = Math.max(Number(root.dataset.album), prevTime - 1870)
  if (!inStory() || location.hash) enterInvitation()
  else skipped = prologue.scrollTop > 1
  progress = position()
  scene(prevTime)
  ready = true
  root.dataset.ready = 'true'
  wake()
}
init().catch(() => {
  root.removeAttribute('data-album')
  controls.classList.remove('on-book')
  opacity(controls, 1)
})
