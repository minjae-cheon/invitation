import { ease, lerp, limit, smooth } from './math.js'
import { inkedPage, branches, words, coverLine } from './pages.js'
import { createRenderer } from './dissolve.js'
import { flat } from './flat.js'

const get = (selector) => document.querySelector(selector)
const root = get('#top'),
  desk = get('#desk'),
  space = get('#space')
const controls = get('.controls'),
  turns = get('#turns'),
  ending = get('#ending')
const gallery = get('#album-gallery'),
  intro = get('#intro'),
  ink = get('#ink')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const defaults = JSON.parse(get('.prints').dataset.prints)
const tones = ['#812e37', '#234963', '#812e37', '#425940', '#fff9e6']
let photos = defaults,
  images,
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
  drag = null,
  held = false
let resized,
  idle,
  lastMove = 0,
  skipped = false,
  ready = false
const position = () => limit(scrollY / travel) * 4
const onBook = () => scrollY < travel + desk.clientHeight
const modalOpen = () => !!get('dialog[open]')

function layout() {
  const w = space.clientWidth,
    h = space.clientHeight
  travel = Math.max(1, root.offsetHeight - desk.offsetHeight)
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
  const visible = (1 - ease(Math.sin(t * Math.PI), 0.05, 0.68)) * ease(ms, 3190, 3650)
  const pinned = scrollY <= travel + 2
  controls.classList.toggle('on-book', pinned)
  opacity(controls, pinned ? visible : 1)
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
function tick(now) {
  raf = 0
  if (document.hidden || modalOpen()) return
  const elapsed = now - prevTime
  const target = held ? drag.target : position()
  if (!onBook()) {
    progress = 4
    journey = null
    controls.classList.remove('on-book')
    opacity(controls, 1)
    return
  }
  if (journey) {
    const { dest, from, start, duration, finale } = journey,
      k = limit((now - start) / duration)
    progress = lerp(from, dest, finale ? drift(k) : smooth(k))
    if (k >= 1) journey = null
  } else {
    const staticPage = target === progress && now - startTime > 3700
    if (staticPage && !motion.matches && elapsed < 49 && now - lastMove < 12000) {
      wake()
      return
    }
    const step = Math.max(0, Math.min(elapsed, 120)),
      delta = target - progress
    const inFinale = delta >= 0 ? progress >= 3 : progress > 3
    const speed = held
      ? step / (inFinale ? 1450 : 355)
      : (step / (inFinale ? 1580 : 715)) * Math.max(1, Math.abs(delta) * 1.5)
    const distance = held ? Math.abs(delta) : Math.abs(delta) * (1 - Math.exp(-step / 92))
    progress += motion.matches ? delta : Math.sign(delta) * Math.min(speed, distance)
    if (Math.abs(target - progress) < 0.001) progress = target
  }
  prevTime = now
  scene(now)
  if (journey || progress !== target || (!motion.matches && now - lastMove < 12000)) wake()
}
function goTo(n) {
  clearTimeout(idle)
  const dest = Math.max(0, Math.min(4, n))
  held = false
  skipped = true
  const finale = dest > 3 || progress > 3.002
  const duration = Math.max(220, (finale ? 2200 : 1050) * Math.abs(dest - progress))
  lastMove = performance.now()
  journey = motion.matches ? null : { from: progress, dest, duration, finale, start: lastMove }
  window.scrollTo({ top: (dest * travel) / 4, behavior: 'instant' })
  wake()
}
function replay() {
  clearTimeout(idle)
  journey = null
  held = false
  drag = null
  window.scrollTo({ top: 0, behavior: 'instant' })
  skipped = false
  startTime = prevTime = lastMove = performance.now()
  progress = 0
  intro.hidden = false
  // Restart the pen strokes even if replay is requested before the next paint.
  for (const animation of ink.getAnimations({ subtree: true })) animation.currentTime = 0
  scene(startTime)
  wake()
}

// The browser cancels pointer events as soon as a vertical drag becomes
// native scrolling. A quiet interval between scroll events isn't a release.
let touching = false
let touchOrigin = null
function settle() {
  clearTimeout(idle)
  if (touching || held || journey || scrollY <= 0 || scrollY >= travel) return
  idle = setTimeout(() => {
    if (touching || held || drag || modalOpen() || scrollY >= travel || scrollY <= 0) return
    const target = position()
    let nearest = Math.round(target)
    if (touchOrigin !== null && nearest === touchOrigin && Math.abs(target - touchOrigin) > 0.17)
      nearest += Math.sign(target - touchOrigin)
    touchOrigin = null
    if (Math.abs(target - nearest) > 0.003) goTo(nearest)
  }, 180)
}
function trackTouch(event) {
  touching = event.touches.length > 0
  if (touching) {
    clearTimeout(idle)
    touchOrigin = scrollY <= travel && !modalOpen() ? Math.round(position()) : null
  } else {
    settle()
  }
}

// Only settle the four intervals inside the album. All invitation sections
// below it keep native scrolling, including the browser's fragment navigation.
function onScroll() {
  if (scrollY > 1) skipped = true
  lastMove = performance.now()
  if (journey && Math.abs(position() - journey.dest) > 0.005) journey = null
  wake()
  settle()
}
function album(index) {
  document.dispatchEvent(new CustomEvent('album:open', { detail: { index, images: photos } }))
}
function hit(e) {
  if (!ready || !intro.hidden || Math.abs(progress - Math.round(progress)) > 0.09) return -1
  const box = stage.getBoundingClientRect()
  const x = ((e.clientX - box.left) / box.width) * 390,
    y = ((e.clientY - box.top) / box.height) * paperHeight
  const rects = prints[Math.round(progress)].hits
  for (let j = rects.length - 1; j >= 0; j--) {
    const m = rects[j],
      c = Math.cos(m.roll),
      s = Math.sin(m.roll),
      dx = x - m.x,
      dy = y - m.y
    if (Math.abs(c * dx + s * dy) < m.w * 0.5 && Math.abs(-s * dx + c * dy) < m.h * 0.5) return m.id
  }
  return -1
}
let blockClick = false
space.addEventListener('pointerdown', (e) => {
  if (e.target !== stage || !ready || !e.isPrimary) return
  clearTimeout(idle)
  drag = {
    x: e.clientX,
    y: e.clientY,
    from: progress,
    target: progress,
    was: Math.round(progress),
    id: e.pointerId,
  }
  journey = null
  blockClick = false
})
space.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) {
    if (e.pointerType === 'mouse') stage.style.cursor = hit(e) >= 0 ? 'zoom-in' : ''
    return
  }
  const dx = drag.x - e.clientX,
    dy = drag.y - e.clientY
  if (!held && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    held = true
    stage.setPointerCapture(e.pointerId)
    blockClick = true
    skipped = true
  }
  if (held) {
    drag.target = Math.max(0, Math.min(4, drag.from + (dx / width) * 1.1))
    lastMove = performance.now()
    wake()
  }
})
space.addEventListener('pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const dx = drag.x - e.clientX
  if (held) goTo(drag.was + (Math.abs(dx) > 0.14 * width ? Math.sign(dx) : 0))
  drag = null
  held = false
})
space.addEventListener('pointercancel', () => {
  if (held) goTo(Math.round(progress))
  held = false
  drag = null
})
space.addEventListener('click', (e) => {
  if (!ready || e.target !== stage || blockClick) return
  if (!intro.hidden) {
    skipped = true
    wake()
    return
  }
  const index = hit(e)
  if (index >= 0) album(index)
})
gallery.onclick = () => album(0)
get('#next').onclick = () => goTo(Math.round(position()) + 1)
get('#back').onclick = () => goTo(Math.round(position()) - 1)
get('#again').onclick = replay
window.addEventListener('keydown', (e) => {
  if (!ready || modalOpen() || scrollY > travel + 1 || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.key === 'Tab' || e.key === 'Escape') {
    skipped = true
    wake()
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    goTo(Math.round(position()) + (e.key === 'ArrowRight' ? 1 : -1))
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

// Photos selected for the album never leave this tab. Guest uploads are a
// separate, explicit flow on the snap page.
let originals
const notify = (detail) => window.dispatchEvent(new CustomEvent('notice', { detail }))
get('#pick').onclick = () => get('#photos').click()
get('#photos').onchange = async (e) => {
  const files = [...e.target.files].slice(0, defaults.length)
  e.target.value = ''
  if (!files.length) return
  const selected = []
  get('#pick').disabled = true
  try {
    for (const file of files) {
      let url = URL.createObjectURL(file)
      try {
        let img = await loadImage(url)
        const ratio = 1440 / Math.max(img.naturalWidth, img.naturalHeight)
        if (ratio < 1) {
          const c = document.createElement('canvas')
          c.width = Math.round(img.naturalWidth * ratio)
          c.height = Math.round(img.naturalHeight * ratio)
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
          const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.93))
          URL.revokeObjectURL(url)
          url = URL.createObjectURL(blob)
          img = await loadImage(url)
        }
        selected.push(img)
      } catch {
        URL.revokeObjectURL(url)
      }
    }
    if (!selected.length) {
      notify('사진을 읽지 못했어요. JPG나 PNG로 골라 주세요.')
      return
    }
    for (const { src } of photos) if (src.startsWith('blob:')) URL.revokeObjectURL(src)
    photos = defaults.map((p, i) =>
      selected[i] ? { src: selected[i].src, alt: '선택한 사진 ' + (i + 1) } : p,
    )
    images = originals.map((img, i) => selected[i] || img)
    press()
    replay()
    notify('사진 ' + selected.length + '장을 이 화면에서만 바꿨어요.')
  } finally {
    get('#pick').disabled = false
  }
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
  originals = images = decoded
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
  window.addEventListener('scroll', onScroll, { passive: true })
  for (const event of ['touchstart', 'touchend', 'touchcancel'])
    window.addEventListener(event, trackTouch, { passive: true })
  window.addEventListener('hashchange', () => {
    clearTimeout(idle)
    journey = null
    touchOrigin = null
    progress = position()
    skipped = true
    wake()
  })
  window.addEventListener(
    'wheel',
    () => {
      journey = null
    },
    { passive: true },
  )
  document.addEventListener('visibilitychange', wake)
  document.addEventListener('close', wake, true)
  motion.addEventListener('change', wake)
  prevTime = lastMove = performance.now()
  startTime = Math.max(Number(root.dataset.album), prevTime - 1870)
  skipped = !!location.hash || scrollY > 1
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
