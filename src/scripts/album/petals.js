import { ease, seed } from './math.js'

const cell = 96, columns = 12, rows = 8, frames = columns * rows

// A curved petal rolls about its long axis. Project the rim and the raised
// centre separately so it keeps a thin crescent shape even when edge-on.
function paint(g, roll) {
  const face = Math.cos(roll)
  const curl = Math.sin(roll)
  const tip = 0.26 * curl
  const fold = -0.34 * curl
  const light = g.createLinearGradient(-1, 0.35, 0.5, -0.4)
  light.addColorStop(0, '#e1ccc1')
  light.addColorStop(0.4, '#fff9ee')
  light.addColorStop(0.78, '#fff')
  light.addColorStop(1, '#f9faff')
  g.beginPath()
  g.moveTo(-1, 0)
  g.bezierCurveTo(-0.66, -0.17 * face, 0.52, -1.14 * face, 0.93, tip - 0.22 * face)
  g.quadraticCurveTo(1.04, tip, 0.84, tip + 0.06 * face)
  g.bezierCurveTo(0.87, tip + 0.5 * face, 0.09, 0.88 * face, -1, 0)
  g.fillStyle = light
  // Soft contact shadow keeps the foreground petals visible over ivory paper.
  g.shadowColor = '#63464135'
  g.shadowOffsetY = 5
  g.shadowBlur = 12
  g.fill()
  g.shadowColor = 'transparent'
  g.strokeStyle = '#98756844'
  g.lineWidth = 0.035
  g.stroke()

  g.beginPath()
  g.moveTo(-1, 0)
  g.quadraticCurveTo(-0.17, fold, 0.84, tip + 0.06 * face)
  g.bezierCurveTo(0.87, tip + 0.5 * face, 0.09, 0.88 * face, -1, 0)
  const shade = g.createLinearGradient(0.15, 0.48, 0.36, -0.21)
  shade.addColorStop(0, '#ccd0e0')
  shade.addColorStop(0.37, '#f3ebe8')
  shade.addColorStop(1, '#fffffb')
  g.fillStyle = shade
  g.fill()
}

// Reuse one sheet of shaded petals for every depth and every frame.
function petalSheet() {
  const sheet = document.createElement('canvas')
  sheet.width = cell * columns
  sheet.height = cell * rows
  const g = sheet.getContext('2d')
  if (!g) return null
  for (let i = 0; i < frames; i++) {
    g.setTransform(32, 0, 0, 32, (i % columns + 0.5) * cell, (Math.floor(i / columns) + 0.5) * cell)
    paint(g, i / frames * Math.PI * 2)
  }
  return sheet
}

export function petalDrift(canvas, minimal = false) {
  const random = seed(612)
  // Stable positions let rotation, menu pauses and the 2D fallback share
  // the exact same breeze without starting a separate animation loop.
  const petals = minimal ? [
    { x: 0.28, y: 0.18, phase: 1.8, depth: 0.32, spin: 1.6, rate: 5, delay: 0.04 },
    { x: 0.21, y: 0.45, phase: 0.5, depth: 0.49, spin: -2, rate: 6, delay: 0.09 },
    { x: 0.76, y: 0.08, phase: 2.1, depth: 0.23, spin: 0.9, rate: 8, delay: 0.16 },
    { x: -0.14, y: 0.12, phase: 3.8, depth: 0.52, spin: -1, rate: 5, delay: 0.25 },
    { x: -0.3, y: -0.1, phase: 4.9, depth: 0.41, spin: 2.3, rate: 6, delay: 0.3 },
  ] : Array.from({ length: 34 }, (_, i) => {
    const depth = (i / 33) ** 2
    return {
      depth, x: random() * 1.32 - 0.24 - depth * 0.17, y: random() * 0.68 - 0.1,
      phase: random() * Math.PI * 2, spin: (random() - 0.5) * 6,
      rate: 5 + random() * 6, delay: random() * 0.21,
    }
  })
  // A few lead petals skim the edge of the portrait. A lighter second
  // group drifts over the water after the portrait is gone.
  for (let i = 0; !minimal && i < 5; i++) {
    const p = petals[18 + 3 * i]
    petals.push({ ...p, x: 0.12 + 0.107 * i, y: i % 2 ? 0.48 : 0.208, delay: i * 0.028 })
    petals.push({ ...p, x: -0.46 + 0.045 * i, y: -0.04 - i * 0.035, phase: p.phase + 2 })
  }
  const g = canvas.getContext('2d')
  const sheet = petalSheet()
  return (t, w, h) => {
    if (!g || !sheet) return
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    canvas.hidden = false
    g.clearRect(0, 0, w, h)
    const size = Math.min(w, h)
    const wide = w / h >= 0.8
    const eyes = wide ? 0.31 : 0.48 - 0.16 * w / h
    const wind = t + 0.22 * ease(t, 0.17, 0.65)
    for (const p of petals) {
      const speed = 0.52 + 0.79 * p.depth
      const flutter = p.phase + p.rate * t
      const x = (p.x + speed * (wind - 0.41)) * w + size * 0.067 * Math.sin(flutter)
      const y = (p.y + (0.29 + 0.25 * p.depth) * t * t + 0.09 * t) * h + size * 0.058 * Math.cos(flutter)
      const r = size * (0.012 + 0.044 * p.depth)
      if (x < -r || x > w + r || y < -r || y > h + r) continue
      const acrossFaces = 1 - ease(Math.abs(y / h - eyes), wide ? 0.086 : 0.056, 0.12)
      const acrossText = wide
        ? (1 - ease(Math.abs(y / h - 0.57), 0.09, 0.17)) * ease(x / w, 0.43, 0.54)
        : ease(y / h, 0.61, 0.7)
      const clear = (1 - acrossFaces * (1 - ease(t, 0.4, 0.51))) * (1 - acrossText * ease(t, 0.4, 0.58))
      const alpha = clear * ease(t, p.delay, p.delay + 0.17) * (1 - ease(t, 0.65 + p.delay * 0.65, 1))
      if (!alpha) continue
      g.save()
      g.globalAlpha = alpha * (0.64 + 0.35 * Math.sqrt(p.depth))
      g.translate(x, y)
      g.rotate(p.phase + p.spin * t + 0.62 * Math.sin(flutter))
      const frame = Math.round(flutter * 0.84 * frames / (2 * Math.PI)) % frames
      g.drawImage(sheet, frame % columns * cell, Math.floor(frame / columns) * cell, cell, cell,
        -1.5 * r, -1.5 * r, 3 * r, 3 * r)
      g.restore()
    }
  }
}
