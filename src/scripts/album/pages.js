import { seed } from './math.js'
import { wedding, koreanDate, koreanTime, year, month, day } from '../../data/wedding'

const date = koreanDate + ' ' + koreanTime
const place = wedding.venue + ' ' + wedding.hall
export const words = [
  wedding.groom + '와 ' + wedding.bride + '의 결혼식',
  ...wedding.story,
  date + '\n' + place,
]

// All page measurements are in typesetting units, 390 across. The press paints
// one flat sheet at device resolution. Its front and reverse are bound to the mesh.
const wine = '#812e37',
  deep = '#493132',
  sea = '#234963',
  green = '#425940'
function sheet(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function path(g, d, fill, stroke, l = 0.65) {
  const p = new Path2D(d)
  if (fill) {
    g.fillStyle = fill
    g.fill(p)
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = l
    g.stroke(p)
  }
}
function mark(g, x, y, s, a, draw) {
  g.save()
  g.translate(x, y)
  g.scale(s, s)
  g.rotate(a)
  draw()
  g.restore()
}
function heart(g, x, y, s, color) {
  mark(g, x, y, s, -0.05, () =>
    path(g, 'M0 5C-1.6 3.6-6 .3-6-2.7C-6-6.2-2-6.9 0-3.55C2.6-7.4 6-5.8 5.9-2.9Q5.7.1 0 5Z', color),
  )
}
// Paired swallows. Wing and tail hatching is drawn at the texture resolution.
function bird(g, c) {
  const cut =
    'M-3 -8 Q-9 -6 -15 -7 C-23 -18 -36 -21 -55 -19 Q-39 -16 -34 -9 L-40 -10 Q-35 -5 -29 -4 L-36 -5 Q-31 1 -26 1 L-30 1 Q-25 5 -21 4 Q-27 10 -43 13 Q-38 14 -29 13 L-42 24 Q-28 17 -19 10 C-11 7 -7 5 -5 0 L.2 -4 L5 -6 L.5 -6 Q1 -12 -3 -8Z'
  path(g, 'M-8 -6 Q-8 -19 -23 -28 Q-19 -20 -20 -16 Q-22 -19 -24 -20 L-23 -14 Q-25 -16 -27 -16 L-26 -9Z', c)
  path(g, cut, c)
  for (const d of [
    'M-1 -5Q-5 -6 -8 -3Q-10 3 -20 8Q-7 5 -5 -1Z',
    'M-25 5Q-17 .2 -18 -3Q-27 -15 -48 -18 Q-31 -17 -16 -5Q-12 .2 -25 5Z',
    'M-36 -10Q-23 -7 -19 -4 Q-24 -6 -36 -10M-32 -5Q-22 -3 -19 -2 Q-24 -2 -32 -5',
    'M-18 -22Q-13 -15 -13 -8 Q-14 -15 -18 -22 M-19 -17Q-16 -14 -16 -10 Q-18 -15 -19 -17',
    'M-34 18L-20 8L-27 14Z',
  ])
    path(g, d, '#fff9ee')
  g.fillStyle = '#fffaf1'
  g.beginPath()
  g.arc(-2.7, -7.4, 0.75, 0, Math.PI * 2)
  g.fill()
}
function crest(g, x, y, s, c) {
  mark(g, x, y, s, 0, () => {
    mark(g, -12, 6, 1, -0.09, () => bird(g, c))
    g.save()
    g.scale(-1, 1)
    mark(g, -12, 6, 1, -0.09, () => bird(g, c))
    g.restore()
    heart(g, 0, -7, 0.76, c)
  })
}
function leaf(g, x, y, length, a, c) {
  mark(g, x, y, length / 20, a, () => {
    path(g, 'M0 0Q-7 -7 -1 -19 Q6 -10 0 0Z', c)
    path(g, 'M0 -1Q-2 -10 -1 -17Q-1 -8 0 -1Z', '#fffcf3')
  })
}
function bud(g, x, y, r, c, paper = '#fcfaf2') {
  mark(g, x, y, r / 10, 0.23, () => {
    for (let i = 0; i < 8; i++)
      mark(g, 0, 0, 1, (i * Math.PI) / 4, () =>
        path(g, 'M0 -1.3C-7 -10 .8 -14 1.7 -9.4Q3 -5 0 -1.3Z', paper, c, 0.82),
      )
    g.beginPath()
    g.arc(0, 0, 2.55, 0, Math.PI * 2)
    g.fillStyle = c
    g.fill()
  })
}
function sprig(g, x, y, s, a, c) {
  mark(g, x, y, s, a, () => {
    path(
      g,
      'M0 0Q10 -23 0 -55Q-5 -68 -2 -84 M3 -40Q14 -54 30 -57 M4 -26 Q-4 -41 -20 -41 M0 -55Q-11 -67 -20 -68',
      null,
      c,
      1,
    )
    for (const p of [
      [3, -12, 23, -0.8],
      [4, -19, 24, 1.12],
      [4, -32, 15, -0.56],
      [13, -50, 19, 0.36],
      [18, -53, 18, 1.56],
      [-9, -39, 17, -0.67],
      [-3, -60, 22, 0.52],
      [-9, -63, 14, -0.12],
      [-3, -71, 15, -0.62],
      [1, -5, 17, 1.18],
    ])
      leaf(g, ...p, c)
    for (const p of [
      [-2, -87, 9],
      [32, -57, 7.6],
      [-21, -41, 6.3],
      [-21, -69, 4.7],
    ])
      bud(g, ...p, c)
  })
}
function wave(g, c) {
  path(g, 'M-25 -10q5 -2 9 3q4 -6 10 -6 M1 -18q4 -2 9 1q2 -5 8 -6', null, c, 1.55)
  for (let j = 0; j < 3; j++) {
    let d = 'M' + (-38 + j * 6) + ' ' + (j * 6 + 3)
    for (let n = 0; n < 6 - j; n++) d += 'q6.3 5.4 12.6 0'
    path(g, d, null, c, 1.35)
  }
}
function label(g, str, x, y, size, font, c, spacing = 0) {
  g.save()
  g.fillStyle = c
  g.font = size + 'px ' + font + ',serif'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  if (spacing && 'letterSpacing' in g) g.letterSpacing = spacing + 'px'
  g.fillText(str, x + spacing * 0.5, y)
  g.restore()
}
// The final greeting is drawn from the same pen paths as the opening.
// It is part of the physical sheet so that it bends with the first page.
export const coverLine = { y: 0.14, width: 236 }
function printGreeting(g, h, ink) {
  const box = ink.viewBox.baseVal
  const scale = coverLine.width / box.width
  mark(g, 195, coverLine.y * h, scale, 0, () => {
    g.translate(-box.width / 2, -box.height / 2)
    for (const stroke of ink.querySelectorAll('path')) {
      path(g, stroke.getAttribute('d'), null, wine, +stroke.getAttribute('stroke-width'))
    }
  })
}
function caption(g, i, y, c, size) {
  const lines = words[i].split('\n')
  for (let j = 0; j < lines.length; j++)
    label(g, lines[j], 195, y + size * (1.86 * j - 0.62), size, '"Gowun Batang"', c, 0.1)
}
function paperTexture() {
  const tile = sheet(274, 274),
    g = tile.getContext('2d'),
    r = seed(884),
    data = g.createImageData(274, 274)
  for (let i = 0; i < data.data.length; i += 4) {
    const v = r() * 60 + r() * 90 + r() * 90
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v
    data.data[i + 3] = 50
  }
  g.putImageData(data, 0, 0)
  for (let i = 0; i < 4400; i++) {
    const x = r() * 274,
      y = r() * 274
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + r() * 4 - 2, y + r() * 3 - 1.5)
    g.strokeStyle = i % 2 ? '#6c563725' : '#ffffff86'
    g.lineWidth = 0.68
    g.stroke()
  }
  return tile
}
const fibre = paperTexture()
function texture(g, h, alpha) {
  g.save()
  g.globalAlpha = alpha
  g.scale(0.58, 0.58)
  g.fillStyle = g.createPattern(fibre, 'repeat')
  g.fillRect(0, 0, 800, h * 2)
  g.restore()
}
function scallop(w, h, step, bulge) {
  const p = new Path2D(),
    corners = [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ]
  p.moveTo(...corners[0])
  for (let i = 0; i < 4; i++) {
    const [x, y] = corners[i],
      [u, v] = corners[(i + 1) % 4],
      n = Math.round(Math.hypot(u - x, v - y) / step)
    const dx = (u - x) / n,
      dy = (v - y) / n
    for (let j = 0; j < n; j++) {
      const a = x + dx * j,
        b = y + dy * j
      p.bezierCurveTo(
        a + dx * 0.19 + dy * bulge,
        b + dy * 0.19 - dx * bulge,
        a + dx * 0.81 + dy * bulge,
        b + dy * 0.81 - dx * bulge,
        a + dx,
        b + dy,
      )
    }
  }
  p.closePath()
  return p
}
function rect(w, h) {
  const p = new Path2D()
  p.rect(-w / 2, -h / 2, w, h)
  return p
}
export function inkedPage(i, h, wpx, hpx, imgs, hall, ink) {
  const canvas = sheet(wpx, hpx),
    g = canvas.getContext('2d'),
    scale = wpx / 390,
    hits = []
  g.scale(scale, hpx / h)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const stock = ['#fcf9f0', '#f4f7f3', '#fbf5eb', '#faf8ef', '#101725', '#f3efe1'][i]
  g.fillStyle = stock
  g.fillRect(0, 0, 390, h)
  function photo(id, x, y, bw, bh, style = 'edge', roll = 0) {
    const im = imgs[id],
      ratio = im.naturalWidth / im.naturalHeight
    const w = Math.min(bw, bh * ratio),
      height = w / ratio
    hits.push({ id, x, y, w, h: height, roll })
    mark(g, x, y, 1, roll, () => {
      const cover = style === 'stamp'
      if (cover || style === 'print') {
        const pad = cover ? 18 : 14
        const boundary = cover ? scallop(w + pad, height + pad, 10, 0.4) : rect(w + pad, height + pad)
        g.save()
        g.shadowColor = cover ? '#55351539' : '#49221232'
        g.shadowOffsetY = 3.5 * scale
        g.shadowOffsetX = 1 * scale
        g.shadowBlur = 8 * scale
        g.fillStyle = '#fffcf7'
        g.fill(boundary)
        g.restore()
        g.strokeStyle = '#75554420'
        g.lineWidth = 0.6
        g.stroke(boundary)
      }
      if (style === 'soft') {
        g.save()
        g.beginPath()
        g.moveTo(-w / 2, -height / 2)
        g.lineTo(w / 2, -height / 2)
        for (let b = 0; b <= w + 2; b += 1)
          g.lineTo(
            w / 2 - b,
            height / 2 + 1.1 * Math.sin(b * 0.27) + 0.55 * Math.sin(b * 2.7) + 1.5 * Math.sin(b * 0.062),
          )
        g.closePath()
        g.clip()
      }
      g.drawImage(im, -w / 2, -height / 2, w, height)
      if (style === 'soft') g.restore()
    })
    return { w, height }
  }
  if (i === 0) {
    printGreeting(g, h, ink)
    photo(0, 195, h * 0.438, 334, h * 0.462)
    const nameLine = h * 0.748
    label(g, wedding.groom, 138, nameLine, 22, '"Gowun Batang"', deep, 2.6)
    label(g, wedding.bride, 252, nameLine, 22, '"Gowun Batang"', deep, 2.6)
    mark(g, 195, nameLine - 8, 1.17, -0.07, () => {
      path(
        g,
        'M0 5.2C-2.1 3.4-6.2 .3-6.2-2.7C-6.2-6.5-2.1-6.9 0-3.5C2.3-7.2 6.2-6.2 6.2-2.8Q6.1 .3 0 5.2Z',
        null,
        wine,
        1.05,
      )
    })
    label(g, date, 195, h * 0.818, 16, '"Gowun Batang"', deep, 0.21)
    label(g, place, 195, h * 0.818 + 29, 15.8, '"Gowun Batang"', deep, 0.28)
  } else if (i === 1) {
    const high = Math.min(394, h * 0.632)
    const top = Math.max(64, (h * 0.697 - high) / 2)
    const w = Math.min(390, (high * imgs[1].naturalWidth) / imgs[1].naturalHeight)
    const edge = w >= 389 && high >= 390
    const yy = edge ? high * 0.5 : Math.max(62, top) + high * 0.5
    photo(1, 195, yy, edge ? 392 : 326, high, edge ? 'soft' : 'print')
    const base = yy + high / 2
    mark(g, 195, base + (h - base) * 0.224, 0.82, 0, () => wave(g, sea))
    caption(g, 1, base + (h - base) * 0.52, sea, 19.2)
  } else if (i === 2) {
    const side = Math.min(215, h * 0.295)
    const drift = Math.min((h * 0.537 - side) * 0.5, side * 0.414)
    sprig(g, 315, h * 0.285, 0.93, 0.32, wine)
    sprig(g, 70, h * 0.636, 0.81, -0.32, wine)
    photo(2, 140, h * 0.365 - drift, side, side, 'print', -0.071)
    photo(3, 251, h * 0.365 + drift, side, side, 'print', 0.063)
    heart(g, 195, h * 0.724, 0.96, wine)
    caption(g, 2, h * 0.811, deep, 18.55)
  } else if (i === 3) {
    const high = h >= 701 ? 390 : 305
    crest(g, 195, h * 0.118, 0.67, green)
    caption(g, 3, h * 0.237, green, 19.1)
    const tight = imgs[4].naturalWidth === imgs[4].naturalHeight && high === 390
    photo(4, 195, h * 0.603, tight ? 392 : 321, high, tight ? 'soft' : 'stamp')
  } else if (i === 4) {
    g.fillStyle = '#101725'
    g.fillRect(0, 0, 390, h)
    const iw = Math.max(390, (h * 0.92 * hall.naturalWidth) / hall.naturalHeight),
      ih = (iw * hall.naturalHeight) / hall.naturalWidth
    const base = h * 0.515 - ih * 0.605
    g.drawImage(hall, (390 - iw) / 2, base, iw, ih)
    const shade = g.createLinearGradient(0, 0, 0, h)
    for (const [p, c] of [
      [0, '#0a101eb8'],
      [0.3, '#0a101e10'],
      [0.51, '#0a101e00'],
      [0.573, '#10172540'],
      [0.698, '#101725f5'],
      [0.745, '#101725'],
      [1, '#101725'],
    ])
      shade.addColorStop(p, c)
    g.fillStyle = shade
    g.fillRect(0, 0, 390, h)
    const milk = '#fff8e8',
      gold = '#efd6a3'
    label(g, wedding.groom, 145, h * 0.146, 20.6, '"Gowun Batang"', milk, 2)
    heart(g, 195, h * 0.138, 0.72, gold)
    label(g, wedding.bride, 245, h * 0.146, 20.6, '"Gowun Batang"', milk, 2)
    label(g, String(year), 111, h * 0.759, 52, '"Cormorant Garamond"', gold)
    label(g, String(month).padStart(2, '0'), 211, h * 0.759, 52, '"Cormorant Garamond"', gold)
    label(g, String(day).padStart(2, '0'), 282, h * 0.759, 52, '"Cormorant Garamond"', gold)
    for (const x of [172, 248]) path(g, 'M' + (x - 6) + ' ' + (h * 0.759 + 2) + 'l12 -37', null, gold, 0.7)
    caption(g, 4, h * 0.844, milk, 16.5)
  } else {
    // Faint two-colour botanical block print on the reverse of the leaves.
    g.globalAlpha = 0.33
    for (let a = -1; a < h / 93 + 2; a++)
      for (let b = -1; b <= 6; b++) {
        sprig(g, b * 76 + (a % 2 ? 38 : 0), a * 93, 0.77, b % 2 ? -0.24 : 0.24, '#708567')
      }
    g.globalAlpha = 1
  }
  if (i < 4) {
    const color = [wine, sea, wine, green][i],
      y = h * 0.956
    for (let j = 0; j < 5; j++) {
      const x = 195 + (j - 2) * 14
      if (j === i) heart(g, x, y, 0.58, color)
      else {
        g.fillStyle = color + '72'
        g.beginPath()
        g.arc(x, y, 1.25, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
  texture(g, h, i === 4 ? 0.12 : 0.27)
  return { canvas, hits, stock }
}
// Dappled shade projected from the foliage above the paper.
export function branches() {
  const c = sheet(512, 768),
    g = c.getContext('2d'),
    r = seed(7593)
  g.fillStyle = '#000'
  g.fillRect(0, 0, 512, 768)
  function fork(x, y, a, l, n) {
    const dx = x + Math.cos(a) * l,
      dy = y + Math.sin(a) * l
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(dx, dy)
    g.lineWidth = n * 1.6
    g.strokeStyle = '#ffd'
    g.stroke()
    if (n > 1) {
      fork(dx, dy, a - 0.24 - r() * 0.43, l * (0.64 + r() * 0.2), n - 1)
      fork(dx, dy, a + 0.28 + r() * 0.36, l * (0.61 + r() * 0.21), n - 1)
    }
    if (n < 4)
      for (let i = 0; i < 5; i++) {
        const f = r()
        g.beginPath()
        g.ellipse(
          x + (dx - x) * f + (r() - 0.5) * 63,
          y + (dy - y) * f + (r() - 0.5) * 43,
          8 + 9 * r(),
          17 + 19 * r(),
          a + r() * 2.4,
          0,
          Math.PI * 2,
        )
        g.fillStyle = '#fff'
        g.fill()
      }
  }
  fork(-80, -8, 0.42, 87, 5)
  fork(516, 864, -1.72, 92, 5)
  const out = sheet(512, 768),
    ctx = out.getContext('2d')
  if ('filter' in ctx) {
    ctx.filter = 'blur(8px)'
    ctx.drawImage(c, 0, 0)
  } else {
    // iOS WebKit can lack Canvas filter support. Diffuse the procedural light
    // mask in three separable passes so no hard-edged silhouettes remain.
    const w = c.width,
      h = c.height,
      light = g.getImageData(0, 0, w, h),
      rgba = light.data
    let a = new Float32Array(w * h),
      b = new Float32Array(w * h)
    for (let i = 0; i < a.length; i++) a[i] = rgba[4 * i]
    function blur(n, step, lines, stride) {
      for (let l = 0; l < lines; l++) {
        const first = l * stride
        let sum = 0
        for (let k = -8; k <= 8; k++) sum += a[first + Math.max(k, 0) * step]
        for (let i = 0; i < n; i++) {
          b[first + i * step] = sum / 17
          sum += a[first + Math.min(n - 1, i + 9) * step] - a[first + Math.max(0, i - 8) * step]
        }
      }
      ;[a, b] = [b, a]
    }
    for (let pass = 0; pass < 3; pass++) {
      blur(w, 1, h, w)
      blur(h, w, w, 1)
    }
    for (let i = 0; i < a.length; i++) rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = a[i]
    ctx.putImageData(light, 0, 0)
  }
  return out
}
