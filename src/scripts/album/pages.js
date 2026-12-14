import { seed } from './math.js'
import { wedding, koreanDate, koreanTime, year, month, day, weekday } from '../../data/wedding'

const date = koreanDate + ' ' + koreanTime
const place = wedding.venue + ' ' + wedding.hall
export const words = [
  '우리, 결혼합니다',
  ...wedding.story,
  wedding.groom + '와 ' + wedding.bride + '의 결혼식\n' + date + '\n' + place,
]

// The press paints one flat sheet at device resolution. Its front and reverse
// are bound to the page mesh during each turn.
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
// Wide sheets pair each illustration with its text side by side.
export function composition(width, height, toolbarBottom) {
  const ratio = width / height
  const wide = ratio >= 0.8
  const w = wide ? Math.max(580, Math.min(960, 540 * ratio), 390 * ratio) : 390
  const h = w / ratio
  const safeTop = (toolbarBottom + 10) * w / width
  return { w, h, wide, safeTop }
}

function caption(g, i, y, c, size, x = 195) {
  // The hall already shows the full date in display type above these lines.
  const lines = i === 4 ? [weekday + '요일 ' + koreanTime, place] : words[i].split('\n')
  for (let j = 0; j < lines.length; j++)
    label(g, lines[j], x, y + size * (1.86 * j - 0.62), size, '"Gowun Batang"', c, 0.1)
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
function texture(g, w, h, alpha) {
  g.save()
  g.globalAlpha = alpha
  g.scale(0.58, 0.58)
  g.fillStyle = g.createPattern(fibre, 'repeat')
  g.fillRect(0, 0, w * 2, h * 2)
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
function couple(g, x, y, color, accent) {
  label(g, wedding.groom, x - 54, y, 21, '"Gowun Batang"', color, 2)
  heart(g, x, y - 8, 0.78, accent)
  label(g, wedding.bride, x + 54, y, 21, '"Gowun Batang"', color, 2)
}

function ceremonyDate(g, x, y, color) {
  const parts = [String(year), String(month).padStart(2, '0'), String(day).padStart(2, '0')]
  const offsets = [-84, 16, 87]
  parts.forEach((str, j) => label(g, str, x + offsets[j], y, 52, '"Cormorant Garamond"', color))
  for (const dx of [-23, 53]) path(g, 'M' + (x + dx - 6) + ' ' + (y + 2) + 'l12 -37', null, color, 0.7)
}

function spread(g, i, { w, h }, photo) {
  const x = w * 0.735
  if (i === 2) {
    const side = Math.min(w * 0.293, h * 0.50)
    const small = side * wedding.cafeBrideScale
    photo(1, w * 0.262 - side * 0.29, h * 0.5 - side * 0.29, side, side, 'print', -0.079)
    photo(2, w * 0.262 + side * 0.32, h * 0.5 + side * 0.30, small, small, 'print', 0.065)
  } else {
    const size = Math.min(w * 0.44, h * 0.78)
    photo(i === 3 ? 3 : 0, w * 0.267, h * 0.52, size, size, i === 3 ? 'stamp' : 'print', -0.023)
  }
  if (i === 1) mark(g, x, h * 0.376, 0.86, 0, () => wave(g, sea))
  if (i === 2) heart(g, x, h * 0.376, 1.2, wine)
  if (i === 3) crest(g, x, h * 0.376, 0.72, green)
  caption(g, i, h * 0.56, [null, sea, deep, green][i], Math.min(22, w * 0.0255), x)
}

function wideHall(g, { w, h }, hall) {
  const ratio = hall.naturalWidth / hall.naturalHeight
  const iw = Math.max(w, h * ratio), ih = iw / ratio
  g.drawImage(hall, (w - iw) / 2, (h - ih) * 0.65, iw, ih)
  const shade = g.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#0a101e99')
  shade.addColorStop(0.44, '#0a101e55')
  shade.addColorStop(0.58, '#0a101e00')
  shade.addColorStop(0.80, '#10172500')
  shade.addColorStop(1, '#101725ee')
  g.fillStyle = shade
  g.fillRect(0, 0, w, h)
  const milk = '#fff8e8', gold = '#efd6a3'
  const y = h * 0.31
  couple(g, w / 2, y - 56, milk, gold)
  ceremonyDate(g, w / 2, y, gold)
  caption(g, 4, y + 44, milk, 16.5, w / 2)
}

// The minimal sequence uses one paper colour and a fixed caption position
// for the first two scenes. Leave the lower half of the path for the finale.
function minimalScene(g, i, { w, h, wide, safeTop }, photo) {
  const x = wide ? w * 0.27 : w / 2
  const textX = wide ? w * 0.73 : x
  const textY = wide ? h * 0.5 : i === 3 ? Math.max(safeTop + 42, h * 0.234) : h * 0.773
  const y = wide ? h * 0.5 : i === 3 ? h * 0.614 : h * 0.415
  const size = wide ? Math.min(w * 0.43, h * 0.76) : Math.min(w + 2, h * 0.54)
  if (i === 2) {
    const large = size * 0.568, small = large * wedding.cafeBrideScale
    photo(1, x - size * 0.151, y - size * 0.167, large, large)
    photo(2, x + size * 0.196, y + size * 0.21, small, small, 'inset')
  } else {
    const full = !wide && size >= w
    photo(i === 1 ? 0 : 3, x, y, size, size, full ? 'wash' : 'edge')
  }
  caption(g, i, textY, '#423a35', wide ? Math.min(22, w * 0.025) : 18.8, textX)
}

export function inkedPage(i, layout, wpx, hpx, imgs, hall, minimal = false) {
  const { w: width, h, wide, safeTop } = layout
  const canvas = sheet(wpx, hpx),
    g = canvas.getContext('2d'),
    scale = wpx / width,
    hits = []
  g.scale(scale, hpx / h)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  // Slot 0 holds the common reverse. Slots 1–4 match the scenes after the pen overlay.
  const stock = minimal && i < 4 ? '#fffdf8' : ['#f3efe1', '#f4f7f3', '#fbf5eb', '#faf8ef', '#101725'][i]
  g.fillStyle = stock
  g.fillRect(0, 0, width, h)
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
      if (style === 'inset') {
        g.fillStyle = stock
        g.fillRect(-w / 2 - 5, -height / 2 - 5, w + 10, height + 10)
      }
      g.drawImage(im, -w / 2, -height / 2, w, height)
      if (style === 'wash') {
        const fringe = g.createLinearGradient(0, -height / 2, 0, height / 2)
        fringe.addColorStop(0, stock)
        fringe.addColorStop(0.14, stock + '00')
        fringe.addColorStop(0.78, stock + '00')
        fringe.addColorStop(1, stock)
        g.fillStyle = fringe
        g.fillRect(-w / 2 - 1, -height / 2 - 1, w + 2, height + 2)
      }
      if (style === 'soft') g.restore()
    })
    return { w, height }
  }
  if (minimal && i < 4) {
    if (i > 0) minimalScene(g, i, layout, photo)
  } else if (i === 0) {
    // Faint two-colour botanical block print on the reverse of the leaves.
    g.globalAlpha = 0.33
    for (let a = -1; a < h / 93 + 2; a++)
      for (let b = -1; b <= width / 76 + 1; b++) {
        sprig(g, b * 76 + (a % 2 ? 38 : 0), a * 93, 0.77, b % 2 ? -0.24 : 0.24, '#708567')
      }
    g.globalAlpha = 1
  } else if (wide && i < 4) {
    spread(g, i, layout, photo)
  } else if (wide && i === 4) {
    wideHall(g, layout, hall)
  } else if (i === 1) {
    const edge = h >= 620 && imgs[0].naturalWidth === imgs[0].naturalHeight
    const high = edge ? 392 : Math.min(326, h - safeTop - 186)
    const top = edge ? 0 : safeTop + 10
    const { height } = photo(0, 195, top + high / 2, high, high, edge ? 'soft' : 'print')
    const base = top + (high + height) / 2
    mark(g, 195, base + (h - base) * 0.245, 0.82, 0, () => wave(g, sea))
    caption(g, 1, base + (h - base) * (edge ? 0.54 : 0.626), sea, 19.2)
  } else if (i === 2) {
    const height = Math.min(395, h * 0.54, h * 0.72 - safeTop - 50)
    const side = height * 0.56, drift = height * 0.22
    const center = Math.max(h * 0.383, safeTop + 16 + height / 2)
    const small = side * wedding.cafeBrideScale
    sprig(g, 315, h * 0.285, 0.93, 0.32, wine)
    sprig(g, 70, h * 0.636, 0.81, -0.32, wine)
    photo(1, 140, center - drift, side, side, 'print', -0.071)
    photo(2, 260, center + drift - 5, small, small, 'print', 0.063)
    heart(g, 195, h * 0.724, 0.96, wine)
    caption(g, 2, h * 0.811, deep, 18.55)
  } else if (i === 3) {
    const crestY = Math.max(safeTop + 18, h * 0.118)
    const textY = Math.max(crestY + 66, h * 0.237)
    const high = Math.min(h >= 701 ? 390 : 305, h * 0.92 - textY - 60)
    crest(g, 195, crestY, 0.67, green)
    caption(g, 3, textY, green, 19.1)
    const tight = imgs[3].naturalWidth === imgs[3].naturalHeight && high === 390
    photo(3, 195, Math.max(h * 0.61, textY + 60 + high / 2), tight ? 392 : 321, high, tight ? 'soft' : 'stamp')
  } else if (i === 4) {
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
    couple(g, 195, Math.max(safeTop + 23, h * 0.146), milk, gold)
    ceremonyDate(g, 195, h * 0.746, gold)
    caption(g, 4, h * 0.836, milk, 16.5)
  }
  if (!minimal || i === 4) texture(g, width, h, i === 4 ? 0.12 : 0.27)
  return { canvas, hits, stock, width }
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
