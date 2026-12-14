import { chandelier } from './chandelier'

const opening = document.querySelector<HTMLElement>('#top')!
const cover = opening.querySelector<HTMLElement>('.cover')!
const canvas = opening.querySelector('canvas')!
const scene = canvas.closest('.aisle')!
const media = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 360px)')
const lighting = chandelier(canvas)
let height = cover.offsetHeight
let inHall = false

// Keep scrolling native. A short scroll or the #hall link opens the doors completely,
// so stopping the gesture partway never leaves two overlapping pictures.
function updateScene() {
  const y = window.scrollY
  const show = media.matches && y > height * (inHall ? .09 : .22)
  if (show !== inHall) {
    inHall = show
    opening.classList.toggle('in-hall', show)
    cover.inert = show
    scene.toggleAttribute('inert', !show)
  }
  lighting.show(show && !document.hidden && y < height * 1.98)
}

function layout() {
  height = cover.offsetHeight
  opening.classList.toggle('arrival', media.matches)
  updateScene()
  scene.toggleAttribute('inert', media.matches && !inHall)
}
layout()
window.addEventListener('scroll', updateScene, { passive: true })
window.addEventListener('resize', layout)
window.addEventListener('pageshow', layout)
document.addEventListener('visibilitychange', updateScene)
media.addEventListener('change', layout)
