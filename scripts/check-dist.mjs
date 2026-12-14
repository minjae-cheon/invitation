import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

const site = new URL('https://minjae-cheon.github.io/invitation/')
const dist = new URL('../dist/', import.meta.url)
const read = path => readFileSync(new URL(path, dist), 'utf8')
const checked = new Set()

// Resolve references as the browser will on the GitHub Pages project path.
function checkResource(ref, parent) {
  const url = new URL(ref, parent)
  if (url.origin !== site.origin || checked.has(url.pathname)) return
  assert(url.pathname.startsWith(site.pathname), `Outside the project path: ${ref}`)
  checked.add(url.pathname)
  const path = url.pathname.slice(site.pathname.length) + (url.pathname.endsWith('/') ? 'index.html' : '')
  const file = statSync(new URL(path, dist), { throwIfNoEntry: false })
  assert(file?.isFile() && file.size, `Missing or empty asset: ${url.pathname}`)
  if (path.endsWith('.css')) {
    for (const [, asset] of read(path).matchAll(/url\(\s*["']?([^"'\s)]+)/g)) checkResource(asset, url)
  }
}

function checkPage(route) {
  const html = read(route + 'index.html')
  const url = new URL(route, site)
  assert(html.includes(`rel="canonical" href="${url.href}"`), `Wrong canonical URL for ${url.href}`)
  const image = html.match(/property="og:image" content="([^"]+)"/)?.[1]
  assert(image?.startsWith(site.href), `Missing or invalid sharing image for ${url.href}`)
  checkResource(image, url)
  for (const [, ref] of html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)) checkResource(ref, url)
  for (const [, list] of html.matchAll(/\ssrcset="([^"]+)"/g)) {
    for (const item of list.split(',')) checkResource(item.trim().split(/\s+/)[0], url)
  }
  return html
}

const home = checkPage('')
const snap = checkPage('snap/')
const music = home.match(/<audio\b[^>]*>/)?.[0] ?? ''
assert.match(music, /src="\/invitation\/audio\/[^"]+\.mp3"/, 'Missing local background music')
assert.match(music, /preload="metadata"/)
assert.match(music, /\bloop\b/)
assert.doesNotMatch(music, /\bautoplay\b/, 'Keep the invitation silent until the guest chooses music')
assert.doesNotMatch(music, /\bmuted\b/)
const musicButton = home.match(/<button\b[^>]*id="music"[^>]*>/)?.[0] ?? ''
assert.match(musicButton, /aria-pressed="false"/)
assert.match(musicButton, /aria-label="배경음악 듣기"/)
assert.match(musicButton, /data-state="off"/)
assert.doesNotMatch(home, /id="enter-(music|quiet)"|음악과 함께 열기|조용히 열기/, 'Unexpected music choice on the cover')
const opening = home.match(/<header[^>]*id="top"[^>]*>(.*?)<\/header>/s)?.[1] ?? ''
// The viewer also loads photos that have no <img> in the static story.
const manifest = opening.match(/\sdata-prints="([^"]+)"/)?.[1]
assert(manifest, 'Missing opening album')
const prints = JSON.parse(manifest.replaceAll('&quot;', '"').replaceAll('&amp;', '&'))
assert(Array.isArray(prints) && prints.length >= 5, 'The cover and three spreads need five photos')
for (const { src, alt } of prints) {
  assert(src.startsWith(site.pathname + 'images/') && alt.trim(), 'Invalid album image or missing description')
  checkResource(src, site)
}
const story = opening.match(/<section\b[^>]*id="story"[^>]*>(.*?)<\/section>/s)?.[1] ?? ''
assert.equal((story.match(/<figcaption\b/g) ?? []).length, 3, 'Expected three illustrated spreads')
const fallback = [...opening.split('id="hall"')[0].matchAll(/<img\b[^>]*\ssrc="([^"]+)"/g)]
assert.deepEqual(fallback.map(m => m[1]), prints.slice(0, 5).map(p => p.src), 'Static story differs from the album')
assert.match(opening, /id="story".*?id="hall".*?images\/laonzena\.webp/s, 'Missing hall after the story')
assert.match(opening, /<canvas\b[^>]*id="stage"/, 'Missing animated album')
for (const id of ['album-gallery', 'back', 'next', 'again', 'pick']) {
  assert(opening.includes(`id="${id}"`), `Missing album control: ${id}`)
}
assert.match(opening, /<input\b(?=[^>]*id="photos")(?=[^>]*type="file")(?=[^>]*accept="image\/\*")/, 'Missing local album preview input')
assert.match(opening, /<a\b(?=[^>]*id="details")(?=[^>]*href="#invitation")/, 'Missing link from the hall to the invitation')
assert.match(home, /<\/header>.*?<main\b[^>]*>\s*<section\b[^>]*id="invitation"/s, 'Invitation should follow the album')
const musicTitle = musicButton.match(/title="([^"]+)"/)?.[1]
assert(musicTitle && home.includes(`배경음악 · ${musicTitle}</small>`), 'Music title missing or inconsistent')
assert.doesNotMatch(home + snap, /guest[ -]?book|방명록|축하 글 남기기/i, 'Guestbook still present')
const rsvpForm = home.match(/<form[^>]*id="rsvp-form"[^>]*>(.*?)<\/form>/s)?.[1] ?? ''
const message = rsvpForm.match(/<textarea[^>]*name="message"[^>]*>/)?.[0] ?? ''
assert.match(message, /maxlength="300"/, 'Missing RSVP message or length limit')
assert.doesNotMatch(message, /\brequired\b/, 'RSVP message must be optional')
for (const page of [home, snap]) {
  assert(page.includes('images/guest-snap.webp'), 'Missing guest snap illustration')
  assert(!page.includes('images/hands.webp'), 'Old wedding band illustration still present')
}
assert(home.includes('href="/invitation/snap/"'), 'Missing guest snap link')
assert(snap.includes('href="/invitation/"') && snap.includes('id="snap-files"'), 'Incomplete guest snap page')
for (const id of ['story', 'hall', 'invitation', 'gallery', 'calendar', 'location', 'rsvp', 'accounts']) {
  assert(home.includes(`href="#${id}"`) && home.includes(`id="${id}"`), `Missing menu link or section: ${id}`)
}
assert.match(home, /aria-label="우리, 결혼합니다"/, 'Missing handwritten opening')
assert(home.includes('마음 전하실 곳'), 'Missing gift information')
const gallery = home.match(/<section[^>]*id="gallery"[^>]*>(.*?)<\/section>/s)?.[1]
assert.match(gallery ?? '', /<img\s[^>]*src="[^"]+"/, 'Empty gallery')

assert(home.includes('href="/invitation/wedding.ics"'), 'Missing calendar link')
const calendar = read('wedding.ics')
const datetime = home.match(/<time datetime="([^"]+)"/)?.[1]
assert(datetime, 'Missing wedding date')
const start = new Date(datetime).toISOString().replace(/[-:]/g, '').replace('.000Z', 'Z')
assert.match(calendar, /^BEGIN:VCALENDAR.*BEGIN:VEVENT.*END:VEVENT.*END:VCALENDAR\s*$/s)
assert(calendar.includes('DTSTART:' + start), 'Calendar start differs from the invitation')
assert.match(read('snap-qr.svg'), /<svg\b[^>]*viewBox=.*<path\b[^>]* d="[^"]+".*<\/svg>/s, 'Invalid QR SVG')

console.log(`Verified both pages, ${prints.length} album photos, ${checked.size} local resources, music, calendar and QR SVG.`)
