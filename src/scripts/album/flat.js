import { ease, lerp, seed } from './math.js'

// Canvas fallback. Reflect the paper about the moving crease and keep the
// botanical design attached to its back throughout the turn.
export function flat(el, minimal = false) {
  const g = el.getContext('2d'),
    random = seed(9227)
  const dust = Array.from({ length: 240 }, () => [random(), random(), random(), random()])
  let sheets
  el.dataset.mode = '2D'
  function draw(i, opacity = 1) {
    if (opacity <= 0) return
    g.globalAlpha = opacity
    g.drawImage(sheets[i].canvas, 0, 0, el.width, el.height)
    g.globalAlpha = 1
  }
  function curl(i, t, w, h) {
    const slope = 0.21 * (1 - t) * (1 - 0.7 * t) + 0.02,
      angle = Math.atan(slope)
    const offset = h * 0.5 * slope,
      x = w * (1 - t) + offset * (1 - 2 * t)
    draw(i + 1)
    g.save()
    g.globalAlpha = ease(t, 0, 0.1) * (1 - ease(t, 0.78, 1))
    const shadow = g.createLinearGradient(x, h / 2, x + w * 0.23, h / 2 + w * 0.23 * slope)
    shadow.addColorStop(0, '#33251380')
    shadow.addColorStop(0.24, '#3325133f')
    shadow.addColorStop(1, '#33251300')
    g.fillStyle = shadow
    g.fillRect(0, 0, w, h)
    g.restore()

    g.save()
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(x + offset, 0)
    g.lineTo(x - offset, h)
    g.lineTo(0, h)
    g.closePath()
    g.clip()
    draw(i)
    const light = g.createLinearGradient(x, h / 2, x + w * 0.16, h / 2 + w * 0.16 * slope)
    light.addColorStop(0, '#44362645')
    light.addColorStop(0.22, '#fffef64b')
    light.addColorStop(1, '#fffef600')
    g.translate(x, h / 2)
    g.rotate(2 * angle)
    g.scale(-1, 1)
    g.translate(-x, -h / 2)
    draw(0) // Common reverse
    g.fillStyle = light
    g.fillRect(0, 0, w, h)
    g.restore()
  }
  function render(i, t) {
    const { width: w, height: h } = el
    if (i >= 4 || t <= 0) return draw(i)
    if (t >= 1) return draw(i + 1)
    if (minimal && i < 3) {
      g.fillStyle = '#fffdf8'
      g.fillRect(0, 0, w, h)
      return draw(t < 0.5 ? i : i + 1, Math.abs(2 * t - 1))
    }
    if (i < 3) return curl(i, t, w, h)
    g.fillStyle = sheets[3].stock
    g.fillRect(0, 0, w, h)
    draw(3, 1 - ease(t, 0.03, 0.55))
    draw(4, ease(t, 0.4, 0.98))
    const strength = ease(t, 0.14, 0.58) * (1 - ease(t, 0.62, 0.97))
    if (!strength) return
    g.fillStyle = '#ffdc92'
    for (const [u, v, r, f] of dust) {
      const y = v * 0.72 + 0.12 - t * 0.21 * r
      const aisle = 0.5 + Math.sign(u - 0.5) * (0.48 - y * 0.9)
      const x = lerp(u, aisle + (r - 0.5) * 0.13, ease(t, 0.35, 0.95))
      g.globalAlpha = strength * (0.51 + 0.36 * Math.cos(6.28 * f + 14 * t))
      g.beginPath()
      g.arc(x * w, y * h, w * (0.001 + 0.0027 * r * r), 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
  }
  return {
    setPages(arr) {
      sheets = arr
    },
    render,
  }
}
